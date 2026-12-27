import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from msgboard import (
    DEMO_REFERENCE,
    MessageStore,
    classify_message,
    clean_body,
    demo_payload,
    redact_sensitive,
    seed_store,
)
from msgboard.cli import main as cli_main


SENT = datetime(2026, 12, 27, 9, 0, tzinfo=timezone(timedelta(hours=8)))


class ClassifyTests(unittest.TestCase):
    def test_urgent_change_extracts_new_time(self):
        result = classify_message("下午2點的會議改到3點，請準時參加", SENT)
        self.assertEqual(result["category"], "urgent")
        self.assertEqual(result["urgency"], "high")
        self.assertEqual(result["reason"], "取消或異動")
        self.assertTrue(result["is_change"])
        self.assertEqual(result["deadline"], "下午3點")
        self.assertIn("15:00", result["due_at"])

    def test_task_extracts_person_and_deadline(self):
        result = classify_message("麻煩小林今天下午3點前把盤點表交給主任", SENT, sender="美玲")
        self.assertEqual(result["category"], "task")
        self.assertEqual(result["who"], "小林")
        self.assertEqual(result["deadline"], "今天下午3點前")
        self.assertIn("15:00", result["due_at"])
        self.assertIn("盤點表", result["action"])

    def test_task_combines_date_word_and_clock(self):
        result = classify_message("今天午餐加訂便當，要的人12:40前跟我說 🙏", SENT, sender="王姐")
        self.assertEqual(result["category"], "task")
        self.assertEqual(result["who"], "王姐")
        self.assertEqual(result["deadline"], "今天 12:40前")
        self.assertIn("12:40", result["due_at"])

    def test_afternoon_context_applies_to_water_cutoff(self):
        result = classify_message("緊急通知：下午停水到4點，請先儲水", SENT)
        self.assertEqual(result["category"], "urgent")
        self.assertEqual(result["reason"], "緊急")
        self.assertEqual(result["deadline"], "下午4點")
        self.assertIn("16:00", result["due_at"])

    def test_urgent_cancel_and_quantity_change(self):
        result = classify_message("便當數量改為 12 個，取消原本的 15 個", SENT)
        self.assertEqual(result["category"], "urgent")
        self.assertEqual(result["reason"], "取消或異動")
        self.assertTrue(result["is_change"])

    def test_chat_emoji_stickers_and_ack_replies_are_filtered(self):
        samples = [
            "哈哈昨天那個貼圖太好笑了 😂😂",
            "👍👍 (貼圖)",
            "謝謝大家幫忙，辛苦了 🙏",
            "收到，我中午前會弄好",
            "早安大家 😊",
        ]
        for sample in samples:
            with self.subTest(sample=sample):
                result = classify_message(sample, SENT, sender="阿明")
                self.assertEqual(result["category"], "chat")
                self.assertEqual(result["action"], "")
                self.assertEqual(result["urgency"], "low")

    def test_ack_prefix_does_not_hide_real_request(self):
        result = classify_message("收到，請大家今天下班前繳交表單", SENT)
        self.assertEqual(result["category"], "task")
        self.assertEqual(result["deadline"], "今天")
        self.assertIn("繳交表單", result["action"])

    def test_clean_body_removes_stickers_and_emoji(self):
        self.assertEqual(clean_body("早安 😊 (貼圖) 今天記得帶識別證"), "早安 今天記得帶識別證")

    def test_sensitive_data_is_redacted_from_action(self):
        cases = {
            "請阿明回電 0912-345-678 給主任": "[電話已隱藏]",
            "請美玲寄 test@example.com 給主任": "[信箱已隱藏]",
            "請小林加入我的 LINE ID: abc12345": "[LINE ID 已隱藏]",
            "請阿明核對證號 A123456789": "[證號已隱藏]",
        }
        for text, marker in cases.items():
            with self.subTest(text=text):
                result = classify_message(text, SENT, sender="王姐")
                self.assertEqual(result["category"], "task")
                self.assertIn(marker, result["action"])
                self.assertTrue(result["redacted"])
                self.assertNotIn("0912", result["action"])
                self.assertNotIn("test@example.com", result["action"])
                self.assertNotIn("abc12345", result["action"])
                self.assertNotIn("A123456789", result["action"])
        self.assertEqual(redact_sensitive("電話 02-1234-5678"), "電話 [電話已隱藏]")


class StoreTests(unittest.TestCase):
    def setUp(self):
        self.store = MessageStore(":memory:")
        self.reference = seed_store(self.store, DEMO_REFERENCE)

    def tearDown(self):
        self.store.close()

    def test_seed_board_has_three_zones_and_filtered_chat(self):
        board = self.store.board(self.reference)
        self.assertEqual(
            board["summary"],
            {
                "total_messages": 15,
                "chat_filtered": 4,
                "active_tasks": 6,
                "active_urgent": 5,
                "done_tasks": 0,
                "confirmed_urgent": 0,
            },
        )
        self.assertEqual(len(board["main"]), 6)
        self.assertEqual(len(board["todo"]), 6)
        self.assertEqual(len(board["urgent"]), 5)
        self.assertEqual(board["main"][0]["id"], "msg-06")
        self.assertEqual(board["urgent"][0]["id"], "msg-14")
        self.assertTrue(all(card["category"] == "task" for card in board["main"]))
        self.assertTrue(all(card["category"] == "urgent" for card in board["urgent"]))

    def test_modified_status_and_original_time_are_exposed(self):
        board = self.store.board(self.reference)
        urgent_by_id = {card["id"]: card for card in board["urgent"]}
        changed = urgent_by_id["msg-10"]
        self.assertEqual(changed["status"], "modified")
        self.assertEqual(changed["status_label"], "已修改")
        self.assertEqual(changed["original_time"], "11:00")
        self.assertEqual(changed["edited_time"], "11:08")
        self.assertEqual(urgent_by_id["msg-02"]["status_label"], "新")

    def test_board_never_exposes_raw_body_or_phone(self):
        board = self.store.board(self.reference)
        serialized = json.dumps(board, ensure_ascii=False)
        self.assertNotIn("0912-345-678", serialized)
        self.assertIn("[電話已隱藏]", serialized)
        for card in board["main"] + board["urgent"]:
            self.assertNotIn("body", card)
        raw = self.store.get_message("msg-15")
        self.assertIn("0912-345-678", raw["body"])

    def test_urgent_requires_manual_confirmation(self):
        with self.assertRaises(ValueError):
            self.store.acknowledge("msg-14", "done")
        self.store.acknowledge("msg-14", "confirmed", at=self.reference)
        board = self.store.board(self.reference)
        self.assertEqual(len(board["urgent"]), 4)
        self.assertNotIn("msg-14", [card["id"] for card in board["urgent"]])
        self.assertEqual(board["summary"]["confirmed_urgent"], 1)
        self.store.undo_ack("msg-14")
        self.assertEqual(len(self.store.board(self.reference)["urgent"]), 5)

    def test_task_completion_moves_card_out_of_active_zones(self):
        self.store.acknowledge("msg-06", "done", at=self.reference)
        board = self.store.board(self.reference)
        self.assertEqual(board["summary"]["active_tasks"], 5)
        self.assertEqual(board["summary"]["done_tasks"], 1)
        self.assertNotIn("msg-06", [card["id"] for card in board["main"]])
        self.assertNotIn("msg-06", [card["id"] for card in board["todo"]])
        self.assertEqual(len(board["urgent"]), 5)

    def test_chat_cannot_be_acknowledged(self):
        with self.assertRaises(ValueError):
            self.store.acknowledge("msg-03", "confirmed")

    def test_missing_message_raises_key_error(self):
        with self.assertRaises(KeyError):
            self.store.acknowledge("missing", "confirmed")

    def test_edit_reopens_acknowledgement_and_marks_modified(self):
        store = MessageStore(":memory:")
        self.addCleanup(store.close)
        store.ingest("edit-1", "組長", "請阿明今天下午3點前回報名單", SENT)
        store.acknowledge("edit-1", "done", at=SENT)
        self.assertEqual(store.board(SENT)["summary"]["active_tasks"], 0)
        edited_at = SENT + timedelta(minutes=8)
        store.ingest(
            "edit-1",
            "組長",
            "請阿明今天下午3點前回報完整名單與附件",
            SENT,
            edited_at=edited_at,
        )
        board = store.board(edited_at)
        self.assertEqual(board["summary"]["active_tasks"], 1)
        card = board["main"][0]
        self.assertEqual(card["status"], "modified")
        self.assertEqual(card["status_label"], "已修改")
        self.assertEqual(card["edited_time"], "09:08")
        self.assertEqual(card["who"], "阿明")

    def test_messages_outside_24_hour_window_are_not_on_board(self):
        old = SENT - timedelta(days=2)
        self.store.ingest("old-1", "主任", "請大家明天前完成盤點", old)
        board = self.store.board(SENT)
        self.assertNotIn("old-1", [card["id"] for card in board["main"]])


class DemoArtifactTests(unittest.TestCase):
    def test_demo_payload_matches_seed_summary_and_privacy(self):
        payload = demo_payload()
        self.assertEqual(payload["reference_date"], "2026-12-27")
        self.assertEqual(payload["reference_time"], "12:30")
        self.assertEqual(payload["summary"]["total_messages"], 15)
        self.assertEqual(len(payload["messages"]), 11)
        serialized = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn("0912-345-678", serialized)
        self.assertNotIn('"body"', serialized)

    def test_generated_data_js_is_up_to_date(self):
        data_file = ROOT / "demo" / "site" / "data.js"
        self.assertTrue(data_file.exists())
        text = data_file.read_text(encoding="utf-8")
        prefix = "window.MSG_BOARD_SEED = "
        self.assertTrue(text.startswith(prefix))
        parsed = json.loads(text[len(prefix):].rstrip().rstrip(";"))
        self.assertEqual(parsed, demo_payload())

    def test_demo_site_contains_accessibility_and_board_controls(self):
        site = ROOT / "demo" / "site"
        html = (site / "index.html").read_text(encoding="utf-8")
        css = (site / "styles.css").read_text(encoding="utf-8")
        js = (site / "app.js").read_text(encoding="utf-8")
        for label in ("主卡區", "紅標快訊", "今日待辦", "我知道了", "鎖定操作", "提示音", "語音", "全螢幕"):
            self.assertIn(label, html)
        self.assertIn('aria-live="polite"', html)
        self.assertIn("56fr 24fr 20fr", css)
        self.assertIn('[data-theme="dark"]', css)
        self.assertIn("prefers-reduced-motion", css)
        self.assertIn("DWELL_MS = 15000", js)
        self.assertIn("speechSynthesis", js)
        self.assertIn("requestFullscreen", js)
        self.assertIn("is-locked", js)
        self.assertNotIn("<marquee", html.lower())

    def test_cli_demo_output_is_private_and_helpful(self):
        buffer = io.StringIO()
        with redirect_stdout(buffer):
            code = cli_main(["demo"])
        self.assertEqual(code, 0)
        output = buffer.getvalue()
        self.assertIn("過去 24 小時 15 則訊息 → 6 張主卡、5 則紅標快訊、4 則閒聊已過濾", output)
        self.assertIn("紅標", output)
        self.assertNotIn("0912-345-678", output)
        buffer = io.StringIO()
        with redirect_stdout(buffer):
            code = cli_main(["demo", "--json"])
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(buffer.getvalue()), demo_payload())


if __name__ == "__main__":
    unittest.main()
