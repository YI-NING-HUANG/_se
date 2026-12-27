#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

python tools/build_demo.py
python -m unittest discover -s tests -v
