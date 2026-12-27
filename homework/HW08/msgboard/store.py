"SQLite 儲存與行動看板資料組裝。"

from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timedelta
from typing import Any, Optional

from .classify import classify_message

SCHEMA = """
CREATE TABLE IF NOT EXISTS messages (
    message_id TEXT PRIMARY KEY,
    sender TEXT NOT NULL,
    body TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    edited_at TEXT,
    source TEXT NOT NULL DEFAULT 'group',
    category TEXT NOT NULL,
    urgency TEXT NOT NULL,
    action TEXT NOT NULL,
    who TEXT NOT NULL,
    deadline TEXT NOT NULL,
    due_at TEXT,
    reason TEXT NOT NULL,
    is_change INTEGER NOT NULL DEFAULT 0,
    redacted INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'new'
);
CREATE TABLE IF NOT EXISTS acknowledgements (
    message_id TEXT PRIMARY KEY,
    state TEXT NOT NULL,
    acked_at TEXT NOT NULL,
    FOREIGN KEY (message_id) REFERENCES messages(message_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_messages_sent_at ON messages(sent_at);
"""


def _ensure_aware(moment: Optional[datetime]) -> datetime:
    if moment is None:
        return datetime.now().astimezone()
    if moment.tzinfo is None:
        return moment.astimezone()
    return moment


def _iso(moment: datetime) -> str:
    return _ensure_aware(moment).isoformat(timespec="seconds")


def _parse_iso(value: str) -> datetime:
    return _ensure_aware(datetime.fromisoformat(value))


class MessageStore:
    def __init__(self, db_path: str | os.PathLike[str] = ":memory:") -> None:
        self.db_path = str(db_path)
        self.connection = sqlite3.connect(self.db_path)
        self.connection.row_factory = sqlite3.Row
        self.connection.execute("PRAGMA foreign_keys = ON")
        self.connection.executescript(SCHEMA)

    def close(self) -> None:
        self.connection.close()

    def __enter__(self) -> "MessageStore":
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    def ingest(
        self,
        message_id: str,
        sender: str,
        body: str,
        sent_at: datetime,
        edited_at: Optional[datetime] = None,
        source: str = "group",
    ) -> dict[str, Any]:
        sent = _ensure_aware(sent_at)
        edited = _ensure_aware(edited_at) if edited_at else None
        result = classify_message(body, sent, sender=sender)
        status = "modified" if edited else "new"
        existing = self.connection.execute(
            "SELECT body, edited_at FROM messages WHERE message_id = ?", (message_id,)
        ).fetchone()
        if existing and (existing["body"] != body or existing["edited_at"] != (_iso(edited) if edited else None)):
            self.connection.execute(
                "DELETE FROM acknowledgements WHERE message_id = ?", (message_id,)
            )
        self.connection.execute(
            """
            INSERT INTO messages (
                message_id, sender, body, sent_at, edited_at, source, category, urgency,
                action, who, deadline, due_at, reason, is_change, redacted, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(message_id) DO UPDATE SET
                sender = excluded.sender,
                body = excluded.body,
                sent_at = excluded.sent_at,
                edited_at = excluded.edited_at,
                source = excluded.source,
                category = excluded.category,
                urgency = excluded.urgency,
                action = excluded.action,
                who = excluded.who,
                deadline = excluded.deadline,
                due_at = excluded.due_at,
                reason = excluded.reason,
                is_change = excluded.is_change,
                redacted = excluded.redacted,
                status = excluded.status
            """,
            (
                message_id,
                sender,
                body,
                _iso(sent),
                _iso(edited) if edited else None,
                source,
                result["category"],
                result["urgency"],
                result["action"],
                result["who"],
                result["deadline"],
                result["due_at"],
                result["reason"],
                int(bool(result["is_change"])),
                int(bool(result["redacted"])),
                status,
            ),
        )
        self.connection.commit()
        return self.get_card(message_id) or {}

    def get_message(self, message_id: str) -> Optional[dict[str, Any]]:
        row = self.connection.execute(
            "SELECT * FROM messages WHERE message_id = ?", (message_id,)
        ).fetchone()
        return dict(row) if row else None

    def get_card(self, message_id: str) -> Optional[dict[str, Any]]:
        row = self.connection.execute(
            """
            SELECT m.*, a.state AS ack_state
            FROM messages m
            LEFT JOIN acknowledgements a ON a.message_id = m.message_id
            WHERE m.message_id = ?
            """,
            (message_id,),
        ).fetchone()
        return self._card_from_row(row) if row else None

    def message_count(self) -> int:
        row = self.connection.execute("SELECT COUNT(*) AS count FROM messages").fetchone()
        return int(row["count"])

    @staticmethod
    def _card_from_row(row: sqlite3.Row) -> dict[str, Any]:
        sent = _parse_iso(row["sent_at"])
        edited = _parse_iso(row["edited_at"]) if row["edited_at"] else None
        status = "modified" if edited else "new"
        return {
            "id": row["message_id"],
            "sender": row["sender"],
            "category": row["category"],
            "urgency": row["urgency"],
            "action": row["action"],
            "who": row["who"],
            "deadline": row["deadline"],
            "due_at": row["due_at"],
            "reason": row["reason"],
            "is_change": bool(row["is_change"]),
            "redacted": bool(row["redacted"]),
            "sent_at": _iso(sent),
            "edited_at": _iso(edited) if edited else None,
            "status": status,
            "status_label": "已修改" if status == "modified" else "新",
            "ack_state": row["ack_state"],
            "original_time": sent.strftime("%H:%M"),
            "edited_time": edited.strftime("%H:%M") if edited else None,
        }

    def board(self, now: Optional[datetime] = None) -> dict[str, Any]:
        reference = _ensure_aware(now)
        since = reference - timedelta(hours=24)
        rows = self.connection.execute(
            """
            SELECT m.*, a.state AS ack_state
            FROM messages m
            LEFT JOIN acknowledgements a ON a.message_id = m.message_id
            ORDER BY m.sent_at ASC
            """
        ).fetchall()

        tasks: list[dict[str, Any]] = []
        urgent: list[dict[str, Any]] = []
        chat_count = 0
        total_count = 0
        confirmed_urgent = 0
        done_tasks = 0

        for row in rows:
            sent = _parse_iso(row["sent_at"])
            if sent < since or sent > reference:
                continue
            total_count += 1
            card = self._card_from_row(row)
            if card["category"] == "chat":
                chat_count += 1
                continue
            if card["category"] == "urgent":
                if card["ack_state"] == "confirmed":
                    confirmed_urgent += 1
                else:
                    urgent.append(card)
                continue
            if card["category"] == "task":
                if card["ack_state"] in ("done", "confirmed"):
                    done_tasks += 1
                else:
                    tasks.append(card)

        tasks.sort(key=lambda card: (card["due_at"] is None, card["due_at"] or "", card["sent_at"]))
        urgent.sort(key=lambda card: card["sent_at"], reverse=True)
        return {
            "generated_at": _iso(reference),
            "main": tasks,
            "todo": tasks,
            "urgent": urgent,
            "summary": {
                "total_messages": total_count,
                "chat_filtered": chat_count,
                "active_tasks": len(tasks),
                "active_urgent": len(urgent),
                "done_tasks": done_tasks,
                "confirmed_urgent": confirmed_urgent,
            },
        }

    def acknowledge(
        self,
        message_id: str,
        state: str = "confirmed",
        at: Optional[datetime] = None,
    ) -> dict[str, Any]:
        message = self.get_message(message_id)
        if not message:
            raise KeyError(f"找不到訊息：{message_id}")
        category = message["category"]
        if category == "urgent":
            if state != "confirmed":
                raise ValueError("紅標快訊只能人工確認（confirmed）")
        elif category == "task":
            if state not in ("done", "confirmed"):
                raise ValueError("待辦只能標記完成或確認")
        else:
            raise ValueError("閒聊不會進入看板，也無需確認")
        self.connection.execute(
            """
            INSERT INTO acknowledgements (message_id, state, acked_at)
            VALUES (?, ?, ?)
            ON CONFLICT(message_id) DO UPDATE SET
                state = excluded.state,
                acked_at = excluded.acked_at
            """,
            (message_id, state, _iso(_ensure_aware(at))),
        )
        self.connection.commit()
        return self.get_card(message_id) or {}

    def undo_ack(self, message_id: str) -> Optional[dict[str, Any]]:
        if not self.get_message(message_id):
            raise KeyError(f"找不到訊息：{message_id}")
        self.connection.execute(
            "DELETE FROM acknowledgements WHERE message_id = ?", (message_id,)
        )
        self.connection.commit()
        return self.get_card(message_id)
