"命令列入口：輸出內建示範看板資料。"

from __future__ import annotations

import argparse
import json
from typing import Optional, Sequence

from .seed import demo_payload


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m msgboard")
    parser.add_argument(
        "command",
        nargs="?",
        default="demo",
        choices=("demo",),
        help="demo：以內建 24 小時訊息產生看板 JSON",
    )
    parser.add_argument("--json", action="store_true", help="輸出完整 JSON")
    args = parser.parse_args(argv)
    payload = demo_payload()
    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0
    summary = payload["summary"]
    print(
        f"過去 24 小時 {summary['total_messages']} 則訊息 → "
        f"{summary['active_tasks']} 張主卡、{summary['active_urgent']} 則紅標快訊、"
        f"{summary['chat_filtered']} 則閒聊已過濾"
    )
    for card in payload["messages"]:
        zone = "紅標" if card["category"] == "urgent" else "主卡"
        deadline = f"｜期限 {card['deadline']}" if card["deadline"] else ""
        print(f"[{zone}] {card['original_time']} {card['action']}（對象：{card['who']}{deadline}）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
