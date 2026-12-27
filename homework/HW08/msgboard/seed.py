"內建 24 小時群組訊息種子資料與展示資料組裝。"

from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from typing import Any, Optional

from .store import MessageStore

DEMO_REFERENCE = datetime(2026, 12, 27, 12, 30, tzinfo=timezone(timedelta(hours=8)))

SEED_MESSAGES: list[dict[str, Any]] = [
    {
        "id": "msg-01",
        "sender": "王姐",
        "time": "08:05",
        "body": "早安大家，今天記得帶識別證喔 😊",
    },
    {
        "id": "msg-02",
        "sender": "組長",
        "time": "08:20",
        "body": "緊急！明天集合地點改到 A 棟 3 樓，請大家互相通知",
    },
    {
        "id": "msg-03",
        "sender": "阿明",
        "time": "08:40",
        "body": "哈哈昨天那個貼圖太好笑了 😂😂",
    },
    {
        "id": "msg-04",
        "sender": "美玲",
        "time": "09:10",
        "body": "麻煩小林今天下午3點前把盤點表交給主任",
    },
    {
        "id": "msg-05",
        "sender": "小林",
        "time": "09:15",
        "body": "收到，我中午前會弄好",
    },
    {
        "id": "msg-06",
        "sender": "王姐",
        "time": "09:30",
        "body": "今天午餐加訂便當，要的人12:40前跟我說 🙏",
    },
    {
        "id": "msg-07",
        "sender": "美玲",
        "time": "10:05",
        "body": "盤點表已上傳，請大家確認",
    },
    {
        "id": "msg-08",
        "sender": "主任",
        "time": "10:30",
        "body": "緊急通知：下午停水到4點，請先儲水",
    },
    {
        "id": "msg-09",
        "sender": "阿明",
        "time": "10:45",
        "body": "👍👍 (貼圖)",
    },
    {
        "id": "msg-10",
        "sender": "王姐",
        "time": "11:00",
        "edit_time": "11:08",
        "body": "下午2點的會議改到3點，請準時參加",
    },
    {
        "id": "msg-11",
        "sender": "組長",
        "time": "11:20",
        "body": "明天早上8點前回報志工排班，麻煩阿明整理名單",
    },
    {
        "id": "msg-12",
        "sender": "小林",
        "time": "11:40",
        "body": "謝謝大家幫忙，辛苦了 🙏",
    },
    {
        "id": "msg-13",
        "sender": "主任",
        "time": "12:05",
        "body": "緊急：B 棟電梯故障，請改走樓梯，不要使用電梯",
    },
    {
        "id": "msg-14",
        "sender": "美玲",
        "time": "12:20",
        "body": "便當數量改為 12 個，取消原本的 15 個",
    },
    {
        "id": "msg-15",
        "sender": "美玲",
        "time": "12:25",
        "body": "請阿明回電 0912-345-678 給主任確認貨況",
    },
]


def _compose(day: datetime, clock: str) -> datetime:
    parsed = time.fromisoformat(clock)
    return day.replace(
        hour=parsed.hour,
        minute=parsed.minute,
        second=0,
        microsecond=0,
    )


def seed_store(
    store: MessageStore,
    now: Optional[datetime] = None,
) -> datetime:
    reference = now or DEMO_REFERENCE
    if reference.tzinfo is None:
        reference = reference.astimezone()
    day = reference.replace(hour=0, minute=0, second=0, microsecond=0)
    for item in SEED_MESSAGES:
        sent_at = _compose(day, item["time"])
        edited_at = _compose(day, item["edit_time"]) if item.get("edit_time") else None
        store.ingest(
            item["id"],
            item["sender"],
            item["body"],
            sent_at,
            edited_at=edited_at,
            source="demo-group",
        )
    return reference


def demo_payload(now: Optional[datetime] = None) -> dict[str, Any]:
    reference = now or DEMO_REFERENCE
    if reference.tzinfo is None:
        reference = reference.astimezone()
    with MessageStore(":memory:") as store:
        seeded_at = seed_store(store, reference)
        board = store.board(seeded_at)
    messages = board["main"] + board["urgent"]
    return {
        "reference_date": seeded_at.date().isoformat(),
        "reference_time": seeded_at.strftime("%H:%M"),
        "messages": messages,
        "summary": board["summary"],
    }
