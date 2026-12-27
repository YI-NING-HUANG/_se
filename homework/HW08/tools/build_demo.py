"由內建種子資料重新產生 demo/site/data.js。"

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from msgboard import demo_payload


def main() -> int:
    payload = demo_payload()
    output = ROOT / "demo" / "site" / "data.js"
    output.parent.mkdir(parents=True, exist_ok=True)
    content = "window.MSG_BOARD_SEED = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n"
    output.write_text(content, encoding="utf-8")
    print(f"Wrote {output.relative_to(ROOT)} ({len(payload['messages'])} cards)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
