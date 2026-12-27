#!/usr/bin/env python3
"""Build the HW11 portfolio site from homework/HW11/README.md and the weekly READMEs.

Run from anywhere:

    python build.py

Outputs:
    index.html          landing page with catalog, run card and stack overview
    works/hwNN.html     showcase page for each week (interactive lab + README section)
    docs/hwNN.html      full rendered README for each week
    docs/homework.html  rendered homework/README.md index
"""
from __future__ import annotations

import hashlib
import html
import importlib.util
import json
import os
import posixpath
import re
import sqlite3
import tempfile
from pathlib import Path
from typing import Iterable
from urllib.parse import urlparse

SITE = Path(__file__).resolve().parent
HOMEWORK = SITE.parent
REPO = HOMEWORK.parent
README = SITE / "README.md"

# ---------------------------------------------------------------------------
# Site data
# ---------------------------------------------------------------------------

WEEKS = [
    {
        "n": 1,
        "folder": "HW01",
        "title": "mycurl — 類 curl 的 CLI",
        "desc": "用純 Python 標準庫實作 mycurl：GET/POST、自訂標頭、JSON、存檔、重新導向與 --fail 結束碼，附 mycurl2 網頁版。",
        "status": "PASS=14 FAIL=0",
        "accent": "#0f766e",
        "tags": ["python", "interactive"],
        "keywords": "curl http cli urllib 命令列 python api 請求 echo mycurl argparse ssl",
        "lab": "hw01",
    },
    {
        "n": 2,
        "folder": "HW02",
        "title": "校務系統 Web 應用（三個版本）",
        "desc": "從 v1.0 選課核心到 v1.3：成績與 GPA、老師登分、管理員開課，再到角色分離的學生／教師六大領域服務台與老師 t003，三個版本各有完整測試。",
        "status": "app3 v1.3 · PASS=14",
        "accent": "#1d4ed8",
        "tags": ["python", "web", "interactive"],
        "keywords": "校務系統 選課 加選 退選 擋修 衝堂 成績 gpa 老師 登分 管理員 開課 六大領域 lms 請假 獎助學金 sqlite",
        "lab": "hw02",
    },
    {
        "n": 3,
        "folder": "HW03",
        "title": "ForumKeep 公開論壇離線保存",
        "desc": "把公開、唯讀的論壇爬成可離線閱讀的靜態網站，含 SQLite 索引、素材下載與站點驗證，另附離線展示站。",
        "status": "36 tests · PASS=10",
        "accent": "#6d28d9",
        "tags": ["python", "web", "interactive"],
        "keywords": "forumkeep 論壇 離線 封存 爬蟲 bfs sqlite 戰國策 下載 公開內容",
        "lab": "hw03",
    },
    {
        "n": 4,
        "folder": "HW04",
        "title": "Git flow / GitHub flow 與 Pull Request",
        "desc": "Forking Workflow 實作紀錄：開分支 developGitBranch、commit 004c1a0、merge 回 fork 的 main，最後發出 PR #1。",
        "status": "PR #1 Open",
        "accent": "#c2410c",
        "tags": ["devops", "interactive"],
        "keywords": "git github fork pull request pr branch merge fast-forward reflog 版本控制",
        "lab": "hw04",
    },
    {
        "n": 5,
        "folder": "HW05",
        "title": "第五週未提供",
        "desc": "repo 中沒有 HW05 資料夾；目錄保留週次空缺，這一頁用時間軸帶你快速跳到前後其他作品。",
        "status": "未提供",
        "accent": "#475569",
        "tags": [],
        "keywords": "hw5 未提供 缺漏 時間軸",
        "lab": "hw05",
        "muted": True,
    },
    {
        "n": 6,
        "folder": "HW06",
        "title": "Docker Compose 微服務系統",
        "desc": "nginx 逆代理 + Node.js、Flask、Rust Axum 與 PostgreSQL 的 5 服務系統：留言板 CRUD、跨服務健康檢查與運算 API。",
        "status": "5 服務 · CRUD",
        "accent": "#0369a1",
        "tags": ["devops", "web", "interactive"],
        "keywords": "docker compose 微服務 nginx node express python flask rust axum postgresql postgres 容器 reverse proxy",
        "lab": "hw06",
    },
    {
        "n": 7,
        "folder": "HW07",
        "title": "DINO RUN 離線小恐龍 PWA",
        "desc": "純原生 Canvas 無限跑酷：跳躍與蹲下、翼龍、日夜變化、Web Audio 音效，加上 SQLite 排行榜與 Service Worker 離線遊玩。",
        "status": "43 tests",
        "accent": "#15803d",
        "tags": ["web", "interactive"],
        "keywords": "dino run 小恐龍 遊戲 canvas pwa service worker sqlite 排行榜 playwright 離線",
        "lab": "hw07",
    },
    {
        "n": 8,
        "folder": "HW08",
        "title": "群組訊息 → 行動看板",
        "desc": "把混雜的群組訊息分流成少量主卡、人工確認紅標與今日待辦摘要；示範看板具 15 秒輪播、高對比大字、鎖定防誤觸與隱私遮罩。",
        "status": "22 tests · 三區看板",
        "accent": "#7c2d12",
        "tags": ["python", "web", "interactive"],
        "keywords": "msgboard 群組訊息 行動看板 高對比 無障礙 紅標快訊 sqlite 輪播 隱私 防誤觸 閒聊過濾",
        "lab": "hw08",
    },
    {
        "n": 9,
        "folder": "HW09",
        "title": "DINO RUN on Cloudflare + D1",
        "desc": "把 HW7 的小恐龍搬到 Cloudflare：Static Assets 前端 + Workers 排行榜 API + D1 資料庫，並提供單檔 HTML 分享版。",
        "status": "22 tests PASS=22",
        "accent": "#be123c",
        "tags": ["web", "devops", "interactive"],
        "keywords": "dino run 小恐龍 cloudflare workers d1 wrangler 靜態 assets 部署 排行榜 serverless",
        "lab": "hw09",
    },
    {
        "n": 10,
        "folder": "HW10",
        "title": "cafeteria-sim 排隊模擬套件",
        "desc": "SimPy 離散事件模擬：調整點餐窗口與取餐台、重播顧客動線、比較窗口數、用 optimize_staffing 找最低成本方案，已發佈 PyPI 0.1.1。",
        "status": "35 tests · PyPI 0.1.1",
        "accent": "#4338ca",
        "tags": ["python", "interactive"],
        "keywords": "cafeteria sim 排隊 模擬 simpy 離散事件 最佳化 optimize pypi pyproject twine 餐廳 學餐",
        "lab": "hw10",
    },
    {
        "n": 11,
        "folder": "HW11",
        "title": "作業總覽、PyPI 發佈與 AI 使用說明",
        "desc": "這份互動總覽網站、cafeteria-sim 的 PyPI 發佈流程紀錄，以及給 AI 助手使用的提示詞與協作規則。",
        "status": "總覽 · PyPI · AI",
        "accent": "#0d9488",
        "tags": ["devops", "interactive"],
        "keywords": "總覽 pypi 發佈 twine ai 提示詞 prompt 說明 markdown 首頁",
        "lab": "hw11",
    },
]

WEEK_BY_N = {w["n"]: w for w in WEEKS}


def docs_name(n: int) -> str:
    return f"hw{n:02d}.html"


DOCS_EXIST: set[str] = set()


# ---------------------------------------------------------------------------
# Markdown rendering (small, dependency-free, tuned for these READMEs)
# ---------------------------------------------------------------------------

SEP_RE = re.compile(r"^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$")
LIST_RE = re.compile(r"^(\s*)([-*+]|\d+\.)\s+(.*)$")
CJK_END = re.compile(r"[\u2e80-\u9fff\uff00-\uffef]$")
CJK_START = re.compile(r"^[\u2e80-\u9fff\uff00-\uffef]")


def is_cjk_boundary(left: str, right: str) -> bool:
    return bool(CJK_END.search(left) or CJK_START.search(right))


def smart_join(parts: Iterable[str]) -> str:
    out = ""
    for raw in parts:
        part = raw.strip()
        if not part:
            continue
        if not out:
            out = part
        elif is_cjk_boundary(out, part):
            out += part
        else:
            out += " " + part
    return out


def slugify(text: str, used: set[str]) -> str:
    base = re.sub(r"[`*_\[\]()#<>]", "", text).strip().lower()
    base = re.sub(r"\s+", "-", base)
    base = re.sub(r"[^\w-]", "", base)
    base = re.sub(r"-{2,}", "-", base).strip("-") or "section"
    slug = base
    counter = 2
    while slug in used:
        slug = f"{base}-{counter}"
        counter += 1
    used.add(slug)
    return slug


def resolve_href(href: str, base_dir: Path, from_dir: str) -> str:
    href = href.strip()
    if not href or href.startswith("#"):
        return href
    if href.startswith(("http://", "https://", "mailto:", "tel:", "data:")):
        return href
    parsed = urlparse(href)
    path_part = parsed.path
    if not path_part:
        return href
    frag = ("#" + parsed.fragment) if parsed.fragment else ""
    raw_target = os.path.normpath(os.path.join(str(base_dir), path_part))
    target = Path(raw_target)
    try:
        target.relative_to(HOMEWORK)
    except ValueError:
        return href

    dir_hint = path_part.endswith("/") or target.is_dir()
    site_rel: str | None = None
    if target == HOMEWORK / "README.md" and "docs/homework.html" in DOCS_EXIST:
        site_rel = "docs/homework.html"
    elif (
        target.name == "README.md"
        and target.parent.parent == HOMEWORK
        and re.fullmatch(r"HW\d+", target.parent.name)
        and f"docs/{target.parent.name.lower()}.html" in DOCS_EXIST
    ):
        site_rel = f"docs/{target.parent.name.lower()}.html"
    else:
        rel = target.relative_to(HOMEWORK).as_posix()
        site_rel = "source/" + rel

    rel_path = posixpath.relpath(site_rel.rstrip("/"), from_dir or ".")
    if dir_hint and site_rel != "docs/homework.html" and not site_rel.startswith("docs/"):
        rel_path += "/"
    return rel_path + frag


def format_bold(text: str) -> str:
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)


def render_inline(text: str, base_dir: Path, from_dir: str) -> str:
    codes: list[str] = []

    def stash(match: re.Match[str]) -> str:
        codes.append(match.group(1))
        return f"\x00{len(codes) - 1}\x00"

    s = re.sub(r"`([^`]+)`", stash, text)
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    def link_repl(match: re.Match[str]) -> str:
        label, href = match.group(1), match.group(2)
        resolved = resolve_href(href, base_dir, from_dir)
        external = href.startswith(("http://", "https://"))
        attrs = ' target="_blank" rel="noopener"' if external else ""
        return f'<a href="{html.escape(resolved, quote=True)}"{attrs}>{format_bold(label)}</a>'

    s = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link_repl, s)
    s = format_bold(s)
    s = re.sub(
        r"&lt;(https?://[^\s&]+)&gt;",
        lambda m: f'<a href="{m.group(1)}" target="_blank" rel="noopener">{m.group(1)}</a>',
        s,
    )

    def bare_url_repl(match: re.Match[str]) -> str:
        url = match.group(1)
        trail = ""
        while url and url[-1] in ".,;:":
            trail = url[-1] + trail
            url = url[:-1]
        if not url or url in ("http://", "https://"):
            return match.group(0)
        return f'<a href="{url}" target="_blank" rel="noopener">{url}</a>{trail}'

    s = re.sub(
        r"(?<![\"'>])(https?://[A-Za-z0-9\-._~:/?#@!$&*+,;=%]+)",
        bare_url_repl,
        s,
    )
    for i, code in enumerate(codes):
        s = s.replace(f"\x00{i}\x00", "<code>" + html.escape(code) + "</code>")
    return s


class MarkdownRenderer:
    def __init__(
        self,
        base_dir: Path,
        from_dir: str,
        *,
        id_prefix: str = "",
        toc_levels: tuple[int, ...] = (2, 3),
        keep_h1: bool = False,
    ) -> None:
        self.base_dir = base_dir
        self.from_dir = from_dir
        self.id_prefix = id_prefix
        self.toc_levels = toc_levels
        self.keep_h1 = keep_h1
        self.used_ids: set[str] = set()
        self.code_count = 0
        self.toc: list[tuple[int, str, str]] = []

    def inline(self, text: str) -> str:
        return render_inline(text, self.base_dir, self.from_dir)

    def code_block(self, lang: str, code: str) -> str:
        self.code_count += 1
        cid = f"{self.id_prefix}code-{self.code_count}"
        label = lang or "text"
        return (
            '<div class="code-block"><div class="code-head">'
            f"<span>{html.escape(label)}</span>"
            f'<button class="copy-btn" type="button" data-copy="" data-copy-target="#{cid}" '
            f'data-copy-msg="已複製 {html.escape(label, quote=True)} 程式碼">複製</button>'
            f"</div><pre><code id=\"{cid}\">{html.escape(code)}</code></pre></div>"
        )

    def table(self, header: list[str], rows: list[list[str]]) -> str:
        head_html = "".join(f"<th>{self.inline(cell)}</th>" for cell in header)
        body_rows = []
        for row in rows:
            cells = row + [""] * (len(header) - len(row))
            body_rows.append(
                "<tr>" + "".join(f"<td>{self.inline(c)}</td>" for c in cells[: len(header)]) + "</tr>"
            )
        return (
            '<div class="table-wrap"><table><thead><tr>'
            + head_html
            + "</tr></thead><tbody>"
            + "".join(body_rows)
            + "</tbody></table></div>"
        )

    def render_item_lines(self, lines: list[str]) -> str:
        first = lines[0].strip() if lines else ""
        raw_rest = [ln.replace("	", "    ") for ln in lines[1:]]
        nonblank = [ln for ln in raw_rest if ln.strip()]
        min_indent = min((len(ln) - len(ln.lstrip(" ")) for ln in nonblank), default=0)
        ded = [first] + [
            (ln[min_indent:] if ln.strip() else "") for ln in raw_rest
        ]

        blocks: list[tuple[str, str]] = []
        para: list[str] = []

        def flush_para() -> None:
            if para:
                text = smart_join([part.strip() for part in para])
                blocks.append(("text", self.inline(text)))
                para.clear()

        i = 0
        n = len(ded)
        while i < n:
            line = ded[i]
            stripped = line.strip()
            if not stripped:
                flush_para()
                i += 1
                continue
            if stripped.startswith("```"):
                flush_para()
                lang = stripped[3:].strip() or "text"
                i += 1
                code_lines: list[str] = []
                while i < n and not ded[i].strip().startswith("```"):
                    code_lines.append(ded[i])
                    i += 1
                if i < n:
                    i += 1
                blocks.append(("code", self.code_block(lang, "\n".join(code_lines))))
                continue
            if LIST_RE.match(line):
                flush_para()
                sub: list[str] = []
                while i < n:
                    cur = ded[i]
                    if not cur.strip():
                        j = i + 1
                        while j < n and not ded[j].strip():
                            j += 1
                        if j < n and (ded[j].startswith("  ") or LIST_RE.match(ded[j])):
                            sub.append("")
                            i += 1
                            continue
                        break
                    if LIST_RE.match(cur) or cur.startswith("  "):
                        sub.append(cur)
                        i += 1
                        continue
                    break
                blocks.append(("list", self.render_list(sub)))
                continue
            para.append(line)
            i += 1
        flush_para()

        if not blocks:
            return ""
        if len(blocks) == 1 and blocks[0][0] == "text":
            return blocks[0][1]
        parts: list[str] = []
        for idx, (kind, rendered) in enumerate(blocks):
            if kind == "text":
                parts.append(rendered if idx == 0 else f"<p>{rendered}</p>")
            else:
                parts.append(rendered)
        return "".join(parts)

    def render_list(self, raw_lines: list[str]) -> str:
        expanded = [ln.replace("	", "    ") for ln in raw_lines]
        base: int | None = None
        for ln in expanded:
            m = LIST_RE.match(ln)
            if m:
                indent = len(m.group(1))
                base = indent if base is None else min(base, indent)
        if base is None:
            return ""
        groups: list[tuple[str, list[tuple[str, list[str]]]]] = []
        for ln in expanded:
            m = LIST_RE.match(ln)
            if m and len(m.group(1)) == base:
                tag = "ol" if m.group(2)[0].isdigit() else "ul"
                if not groups or groups[-1][0] != tag:
                    groups.append((tag, []))
                groups[-1][1].append((m.group(2), [m.group(3)]))
            elif groups:
                groups[-1][1][-1][1].append(ln)
        html_parts: list[str] = []
        for tag, items in groups:
            li_parts: list[str] = []
            for _marker, lines in items:
                content = self.render_item_lines(lines)
                li_parts.append(f"<li>{content}</li>")
            html_parts.append(f"<{tag}>" + "".join(li_parts) + f"</{tag}>")
        return "".join(html_parts)

    def starts_block(self, line: str, next_line: str | None) -> bool:
        stripped = line.strip()
        if not stripped:
            return True
        if re.match(r"^(#{1,6})\s+", line):
            return True
        if stripped.startswith("```"):
            return True
        if re.match(r"^(-{3,}|\*{3,}|_{3,})$", stripped):
            return True
        if stripped.startswith(">"):
            return True
        if re.match(r"^\s*([-*+]|\d+\.)\s+", line):
            return True
        if re.match(r"^<a\s+(id|name)=", stripped, re.I) and stripped.endswith("</a>"):
            return True
        if "|" in line and next_line is not None and SEP_RE.match(next_line.strip()):
            return True
        return False

    def render(self, text: str) -> str:
        lines = text.splitlines()
        out: list[str] = []
        i = 0
        n = len(lines)
        while i < n:
            line = lines[i]
            stripped = line.strip()
            if not stripped:
                i += 1
                continue

            if re.match(r"^<a\s+(id|name)=", stripped, re.I) and stripped.endswith("</a>"):
                out.append(stripped)
                i += 1
                continue

            if stripped.startswith("```"):
                lang = stripped[3:].strip() or "text"
                i += 1
                code_lines: list[str] = []
                while i < n and not lines[i].strip().startswith("```"):
                    code_lines.append(lines[i])
                    i += 1
                i += 1
                out.append(self.code_block(lang, "\n".join(code_lines)))
                continue

            m = re.match(r"^(#{1,6})\s+(.*?)\s*#*\s*$", line)
            if m:
                level = len(m.group(1))
                text_md = m.group(2)
                plain = re.sub(r"[`*]", "", text_md)
                hid = slugify(plain, self.used_ids)
                if level == 1:
                    if self.keep_h1:
                        out.append(f'<h1 id="{self.id_prefix}{hid}">{self.inline(text_md)}</h1>')
                    elif self.toc_levels:
                        self.toc.append((1, f"{self.id_prefix}{hid}", plain))
                    i += 1
                    continue
                tag = f"h{min(level, 6)}"
                out.append(f'<{tag} id="{self.id_prefix}{hid}">{self.inline(text_md)}</{tag}>')
                if level in self.toc_levels:
                    self.toc.append((level, f"{self.id_prefix}{hid}", plain))
                i += 1
                continue

            if re.match(r"^(-{3,}|\*{3,}|_{3,})$", stripped):
                out.append("<hr>")
                i += 1
                continue

            next_line = lines[i + 1] if i + 1 < n else None
            if "|" in line and next_line is not None and SEP_RE.match(next_line.strip()):
                header = split_table_row(line)
                i += 2
                rows: list[list[str]] = []
                while i < n and lines[i].strip() and "|" in lines[i]:
                    rows.append(split_table_row(lines[i]))
                    i += 1
                out.append(self.table(header, rows))
                continue

            if stripped.startswith(">"):
                quote_lines: list[str] = []
                while i < n and lines[i].strip().startswith(">"):
                    quote_lines.append(re.sub(r"^\s*>\s?", "", lines[i]).rstrip())
                    i += 1
                paras: list[list[str]] = []
                cur: list[str] = []
                for q in quote_lines:
                    if q.strip():
                        cur.append(q)
                    elif cur:
                        paras.append(cur)
                        cur = []
                if cur:
                    paras.append(cur)
                inner = "".join(
                    "<p>" + "<br>".join(self.inline(x) for x in p) + "</p>" for p in paras
                )
                out.append(f"<blockquote>{inner}</blockquote>")
                continue

            if re.match(r"^\s*([-*+]|\d+\.)\s+", line):
                list_lines: list[str] = []
                while i < n:
                    cur_line = lines[i]
                    if not cur_line.strip():
                        j = i + 1
                        while j < n and not lines[j].strip():
                            j += 1
                        if (
                            j < n
                            and j - i == 1
                            and (
                                re.match(r"^\s*([-*+]|\d+\.)\s+", lines[j])
                                or re.match(r"^\s{2,}\S", lines[j])
                            )
                        ):
                            list_lines.append("")
                            i += 1
                            continue
                        break
                    if re.match(r"^\s*([-*+]|\d+\.)\s+", cur_line) or re.match(r"^\s{2,}\S", cur_line):
                        list_lines.append(cur_line)
                        i += 1
                        continue
                    break
                out.append(self.render_list(list_lines))
                continue

            para: list[str] = []
            while i < n:
                cur_line = lines[i]
                if not cur_line.strip():
                    break
                nxt = lines[i + 1] if i + 1 < n else None
                if para and self.starts_block(cur_line, nxt):
                    break
                para.append(cur_line)
                i += 1
            out.append("<p>" + self.inline(smart_join(para)) + "</p>")
        return "\n".join(out)


def split_table_row(line: str) -> list[str]:
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [cell.strip() for cell in line.split("|")]


def render_markdown(
    text: str,
    base_dir: Path,
    from_dir: str,
    *,
    id_prefix: str = "",
    toc_levels: tuple[int, ...] = (2, 3),
    keep_h1: bool = False,
) -> tuple[str, list[tuple[int, str, str]]]:
    renderer = MarkdownRenderer(
        base_dir,
        from_dir,
        id_prefix=id_prefix,
        toc_levels=toc_levels,
        keep_h1=keep_h1,
    )
    body = renderer.render(text)
    return body, renderer.toc


# ---------------------------------------------------------------------------
# Parsing HW11/README.md
# ---------------------------------------------------------------------------


def split_week_sections(text: str) -> dict[int, list[str]]:
    sections: dict[int, list[str]] = {}
    current: int | None = None
    buf: list[str] = []
    for line in text.splitlines():
        m = re.match(r"^## (HW(\d+))[：:](.*)$", line)
        if m:
            if current is not None:
                sections[current] = buf
            current = int(m.group(2))
            buf = []
            continue
        if re.match(r"^## ", line):
            if current is not None:
                sections[current] = buf
                current = None
            continue
        if current is not None:
            buf.append(line)
    if current is not None:
        sections[current] = buf
    return sections


def clean_week_section(buf: list[str]) -> tuple[dict[str, str], list[str]]:
    lines = list(buf)
    while lines and not lines[0].strip():
        lines.pop(0)
    meta_lines: list[str] = []
    if lines and lines[0].strip().startswith("|"):
        idx = 0
        while idx < len(lines) and lines[idx].strip().startswith("|"):
            idx += 1
        meta_lines = lines[:idx]
        lines = lines[idx:]
    meta: dict[str, str] = {}
    for row in meta_lines:
        cells = split_table_row(row)
        if len(cells) < 2:
            continue
        key = cells[0]
        if key in ("項目", "") or set(key) <= set("-: "):
            continue
        meta[key] = cells[1]
    cleaned = [
        line
        for line in lines
        if not re.match(r"^\s*\[回目錄\]\(#toc\)", line)
    ]
    while cleaned and (
        not cleaned[-1].strip()
        or re.match(r"^-{3,}\s*$", cleaned[-1].strip())
        or re.match(r'^<a\s+id="hw\d+"></a>\s*$', cleaned[-1].strip())
    ):
        cleaned.pop()
    while cleaned and not cleaned[0].strip():
        cleaned.pop(0)
    return meta, cleaned


def extract_top_sections(text: str) -> dict[str, str]:
    """Return top-level ## sections that are not HWn chapters."""
    result: dict[str, str] = {}
    lines = text.splitlines()
    current: str | None = None
    buf: list[str] = []
    for line in lines:
        m = re.match(r"^## (.+?)\s*$", line)
        if m and not re.match(r"^HW\d+[：:]", m.group(1)):
            if current is not None:
                result[current] = "\n".join(buf).strip()
            current = m.group(1).strip()
            buf = []
            continue
        if m:
            if current is not None:
                result[current] = "\n".join(buf).strip()
                current = None
            continue
        if current is not None:
            buf.append(line)
    if current is not None:
        result[current] = "\n".join(buf).strip()
    return result


# ---------------------------------------------------------------------------
# Page chrome
# ---------------------------------------------------------------------------

THEME_BOOTSTRAP = (
    "<script>"
    "(function(){var t='light';try{var s=localStorage.getItem('hw11-theme');"
    "if(s==='dark'||s==='light'){t=s;}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){t='dark';}}"
    "catch(e){}document.documentElement.setAttribute('data-theme',t);"
    "document.documentElement.classList.add('js');})();"
    "</script>"
)


def page(
    *,
    title: str,
    description: str,
    accent: str,
    depth: str,
    body: str,
    scripts: Iterable[str] = (),
    show_labs: bool = True,
) -> str:
    css = f'<link rel="stylesheet" href="{depth}assets/base.css">'
    if show_labs:
        css += f'\n  <link rel="stylesheet" href="{depth}assets/labs.css">'
    script_tags = f'<script src="{depth}assets/app.js"></script>'
    for name in scripts:
        script_tags += f'\n  <script src="{depth}assets/{name}"></script>'
    full_title = f"{title} · 現代軟體工程作品總覽" if title else "現代軟體工程作品總覽（HW1–HW11）"
    return f"""<!DOCTYPE html>
<html lang="zh-Hant" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(full_title)}</title>
  <meta name="description" content="{html.escape(description, quote=True)}">
  <meta name="color-scheme" content="light dark">
  <link rel="icon" href="{depth}assets/favicon.svg" type="image/svg+xml">
  {THEME_BOOTSTRAP}
  {css}
  <style>:root {{ --accent: {accent}; }}</style>
</head>
<body>
  <a class="skip-link" href="#main">跳至主要內容</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="{depth}index.html">
        <span class="brand-mark" aria-hidden="true">&lt;/&gt;</span>
        <span class="brand-text">
          <strong>現代軟體工程 · 作品總覽</strong>
          <small>HW1–HW11 · 互動展示</small>
        </span>
      </a>
      <nav class="site-nav" aria-label="主要導覽">
        <a href="{depth}index.html#catalog">作品目錄</a>
        <a class="nav-secondary" href="{depth}index.html#run">本機啟動</a>
        <a class="nav-secondary" href="{depth}index.html#stack">技術棧</a>
        <button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="切換深色／淺色主題" title="切換主題">
          <span class="sun" aria-hidden="true">☀</span>
          <span class="moon" aria-hidden="true">☾</span>
        </button>
      </nav>
    </div>
  </header>
  {body}
  <footer class="site-footer">
    <div class="container footer-inner">
      <p>© <span data-year>2026</span> 現代軟體工程作業總覽 · HW11 · 所有資料取自 repo 內的原始 README 與程式。</p>
      <div class="footer-links">
        <a href="{depth}index.html#catalog">作品目錄</a>
        <a href="{depth}docs/hw11.html">HW11 原始文件</a>
        <a href="{depth}index.html#run">本機啟動</a>
        <a href="https://pypi.org/project/cafeteria-sim/" target="_blank" rel="noopener">PyPI cafeteria-sim ↗</a>
      </div>
    </div>
  </footer>
  {script_tags}
</body>
</html>
"""


def offline_banner() -> str:
    return (
        '<div class="offline-banner" role="note">'
        "目前以 <code>file://</code> 直接開啟檔案：頁面、文件與內建種子資料的展示（如 HW02、HW08）可直接使用；"
        "需要本機後端的互動實驗室與 API，請在 <code>homework/HW11</code> 執行 <code>python server.py</code>，"
        "再開 <code>http://127.0.0.1:8011/</code>。"
        "</div>"
    )


def backend_guide(
    week: int,
    note: str,
    *,
    partial: bool = False,
    title: str | None = None,
    static_note: str | None = None,
    offline_demo: bool = False,
) -> str:
    url = f"http://127.0.0.1:8011/works/hw{week:02d}.html"
    if title is None:
        title = "完整功能（排行榜／API）需要本機後端" if partial else "完整功能需要本機後端"
    if static_note is None:
        static_note = (
            "靜態託管（GitHub Pages）或直接雙擊 HTML（file://）沒有這個後端；"
            "請下載 repo 後在本機啟動（在 repo 根目錄）："
        )
    demo_attr = " data-offline-demo" if offline_demo else ""
    meta_attr = ' data-hw02-meta="../api/hw02/meta"' if offline_demo else ""
    return f"""
    <div class="backend-guide" data-backend-guide data-health="../api/health"{demo_attr}{meta_attr} role="note">
      <div class="backend-guide-head">
        <strong>{title}</strong>
        <span class="status-dot" data-backend-status>檢查後端中…</span>
      </div>
      <div class="backend-guide-detail">
        <p>{note} {static_note}</p>
        <pre class="terminal-pre">cd homework/HW11
python server.py
# Windows 也可直接雙擊 homework\\HW11\\start.bat；macOS / Linux 可在 HW11 用 bash start.sh
# 啟動後開 {url}</pre>
        <div class="lab-actions" style="margin-top:6px">
          <button class="btn btn-primary btn-sm" type="button" data-copy="cd homework/HW11&#10;python server.py" data-copy-msg="已複製啟動指令">複製啟動指令</button>
          <button class="btn btn-ghost btn-sm" type="button" data-copy="{url}" data-copy-msg="已複製本機網址">複製本機網址</button>
        </div>
        <p class="hint">同一區網的其他電腦可用終端機印出的 LAN 網址（例如 <code>http://192.168.x.x:8011/works/hw{week:02d}.html</code>）。完整步驟見 README 與本頁下方「限制與備註」。</p>
      </div>
    </div>
"""


# ---------------------------------------------------------------------------
# Interactive lab HTML
# ---------------------------------------------------------------------------


def lab_shell(eyebrow: str, title: str, intro: str, inner: str, backend: str = "") -> str:
    return f"""
<section class="interactive-section" id="lab" aria-labelledby="lab-title">
  <div class="container">
    <div class="interactive-head">
      <p class="eyebrow">{eyebrow}</p>
      <h2 id="lab-title">{title}</h2>
      <p>{intro}</p>
    </div>
    {backend}
    {inner}
  </div>
</section>
"""


def lab_hw01() -> str:
    presets = [
        ("get-echo", "GET /api/echo"),
        ("post-json", "POST JSON"),
        ("headers-include", "-H + -i"),
        ("verbose-trace", "-v 除錯"),
        ("post-form", "-d 表單"),
        ("notfound-fail", "404 + --fail"),
        ("save-file", "-o 存檔"),
    ]
    preset_buttons = "".join(
        f'<button class="chip" type="button" data-preset="{key}">{label}</button>'
        for key, label in presets
    )
    extra_html = """
      <div class="explain-stack">
        <div class="panel explain-panel">
          <div class="panel-head">
            <h3>一眼看懂 mycurl：用途、來龍去脈與動機</h3>
            <span class="badge ok">Python 標準庫 · 零依賴</span>
          </div>
          <div class="concept-grid">
            <div class="concept-card">
              <span class="concept-tag">用途</span>
              <strong>最小可用版的 curl</strong>
              <p>在終端機給它 URL 與選項，發出 GET／POST 等 HTTP 請求，把回應內容印到螢幕、存成檔案，或檢查狀態碼與標頭。</p>
            </div>
            <div class="concept-card">
              <span class="concept-tag">來龍去脈</span>
              <strong>HW1 → mycurl → mycurl2 → HW11</strong>
              <p>HW1 作業要求做一個類 curl 的程式。先用 <code>urllib + ssl + argparse</code> 做出 CLI 核心，再把同一套核心包成 HTML 報告與本機網頁介面，最後由這個總覽網站做成互動工作台。</p>
            </div>
            <div class="concept-card">
              <span class="concept-tag">動機</span>
              <strong>親手做一圈最常用的 HTTP</strong>
              <p>curl 功能龐大、原始碼複雜。只用標準庫從零做出核心，才能搞懂請求／回應、標頭、導向、逾時、結束碼，以及 stdout／stderr 分流的實務細節。</p>
            </div>
          </div>
          <div class="flow-diagram" role="img" aria-label="互動頁執行流程：瀏覽器表單送給 server.py，server.py 啟動 mycurl.py 子行程，mycurl.py 向目標 URL 發 HTTP 請求，結果原路回傳到頁面">
            <div class="flow-step">
              <span class="flow-num">1</span>
              <strong>瀏覽器表單</strong>
              <small>方法、URL、標頭、body、選項</small>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-step">
              <span class="flow-num">2</span>
              <strong>server.py</strong>
              <small>白名單檢查、組出 argv</small>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-step is-core">
              <span class="flow-num">3</span>
              <strong>mycurl.py 子行程</strong>
              <small>真正的原版程式，在暫存資料夾執行</small>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-step">
              <span class="flow-num">4</span>
              <strong>目標 URL</strong>
              <small>HTTP 請求／回應</small>
            </div>
            <span class="flow-arrow" aria-hidden="true">→</span>
            <div class="flow-step">
              <span class="flow-num">5</span>
              <strong>回傳頁面</strong>
              <small>exit code、stdout、stderr、存檔預覽</small>
            </div>
          </div>
          <p class="hint">步驟 3 是真的執行 <code>homework/HW01/mycurl/mycurl.py</code>，不是用 JavaScript 重製；所以 stdout、stderr、結束碼都與 CLI 一致。純靜態頁（例如 GitHub Pages）沒有步驟 2 的伺服器，只能閱讀與複製指令，不能實際執行。</p>
          <div class="code-strip" aria-label="結束碼對齊 curl">
            <span><b>0</b>成功</span>
            <span><b>2</b>參數錯誤</span>
            <span><b>7</b>連線失敗</span>
            <span><b>22</b>HTTP 錯誤（+ --fail）</span>
            <span><b>23</b>寫檔失敗</span>
            <span><b>26</b>讀檔失敗</span>
            <span><b>28</b>逾時</span>
          </div>
        </div>

        <div class="lab-grid">
          <div class="panel">
            <div class="panel-head">
              <h3>參數速查表</h3>
              <span class="badge">18 個 CLI 參數</span>
            </div>
            <div class="table-wrap">
              <table class="plain-table flag-table">
                <thead><tr><th>參數</th><th>作用</th><th>互動頁</th></tr></thead>
                <tbody>
                  <tr><td><code>URL</code></td><td>目標網址；可填完整 <code>http(s)://</code> 或本頁相對路徑 <code>/api/echo</code>（自動接上本機伺服器）</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-X, --request</code></td><td>指定 HTTP 方法；有 <code>-d</code>／<code>--json</code> 預設 POST，否則 GET</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-H, --header</code></td><td>自訂請求標頭 <code>Key: Value</code>，可重複</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-d, --data</code></td><td>送出表單／原始 body，可重複以 <code>&amp;</code> 連接；<code>@檔案</code> 從檔案讀取</td><td><span class="badge warn">受控</span> 不允許 <code>@file</code></td></tr>
                  <tr><td><code>--json JSON</code></td><td>送 JSON body，並自動加 <code>Content-Type: application/json</code></td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-o, --output</code></td><td>把回應 body 存到檔案（改印到螢幕以外的地方）</td><td><span class="badge warn">受控</span> 短檔名白名單</td></tr>
                  <tr><td><code>-O, --remote-name</code></td><td>用 URL 最後一段當作存檔檔名</td><td><span class="badge">僅 CLI</span></td></tr>
                  <tr><td><code>-i, --include</code></td><td>輸出包含回應標頭</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-v, --verbose</code></td><td>把請求／回應過程印到 stderr（<code>&gt;</code>／<code>&lt;</code>）</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-L, --location</code></td><td>跟隨 3xx 重新導向</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>--max-redirs N</code></td><td>搭配 <code>-L</code>，最多跟隨幾次導向（預設 5）</td><td><span class="badge">僅 CLI</span></td></tr>
                  <tr><td><code>--timeout SEC</code></td><td>請求逾時秒數（預設 30）</td><td><span class="badge warn">受控</span> 本頁固定 20 秒</td></tr>
                  <tr><td><code>-u, --user user:pass</code></td><td>HTTP Basic 認證</td><td><span class="badge">僅 CLI</span></td></tr>
                  <tr><td><code>-A, --user-agent</code></td><td>自訂 User-Agent（預設 <code>mycurl/0.1.0</code>）</td><td><span class="badge warn">替代</span> 可用 <code>-H</code> 設 User-Agent</td></tr>
                  <tr><td><code>-k, --insecure</code></td><td>略過 SSL 憑證驗證（測試用）</td><td><span class="badge">僅 CLI</span></td></tr>
                  <tr><td><code>--fail</code></td><td>HTTP ≥ 400 時結束碼 22，且不在 stdout 輸出 body</td><td><span class="badge ok">可操作</span></td></tr>
                  <tr><td><code>-s, --silent</code></td><td>安靜模式，不輸出錯誤訊息</td><td><span class="badge">僅 CLI</span></td></tr>
                  <tr><td><code>--version</code></td><td>顯示 mycurl 版本</td><td><span class="badge">僅 CLI</span></td></tr>
                </tbody>
              </table>
            </div>
            <p class="hint">狀態說明：<span class="badge ok">可操作</span> 表單可送出；<span class="badge warn">受控</span> 使用固定值或白名單；<span class="badge">僅 CLI</span> 因安全或體驗考量未開放，請在本機終端機執行。另有 <code>--help</code> 會列出全部參數。</p>
          </div>

          <div class="panel">
            <div class="panel-head"><h3>為什麼原版不能直接放進瀏覽器？</h3></div>
            <div class="why-grid">
              <div class="why-card">
                <strong>沒有本機行程與檔案系統</strong>
                <p>原版是 CLI：需要 Python 子行程、工作目錄、stdout／stderr、檔案讀寫與 exit code；瀏覽器沙箱不提供這些。</p>
              </div>
              <div class="why-card">
                <strong>fetch 不是 curl</strong>
                <p>跨網域受 CORS 限制、不能設定 User-Agent／Host／Cookie 等禁止標頭、不能像 <code>-k</code> 一樣略過 TLS 驗證，也拿不到 curl 式結束碼與原始導向鏈。</p>
              </div>
              <div class="why-card">
                <strong>公開網站的安全界線</strong>
                <p><code>-d @file</code> 讀本機檔、任意 <code>-o</code>／<code>-O</code> 寫檔、<code>-u</code> 輸入帳密、<code>-k</code> 關閉憑證檢查，都不適合開放給任何人。</p>
              </div>
            </div>
            <h4>三種執行方式對照</h4>
            <div class="table-wrap">
              <table class="plain-table compare-table">
                <thead><tr><th>能力</th><th>原版 CLI</th><th>HW11 互動頁</th><th>純靜態頁</th></tr></thead>
                <tbody>
                  <tr><td>跑真正的 <code>mycurl.py</code></td><td><span class="badge ok">可</span></td><td><span class="badge ok">可（server 代跑）</span></td><td><span class="badge err">不可</span></td></tr>
                  <tr><td>任意外網 URL</td><td><span class="badge ok">可</span></td><td><span class="badge ok">可（伺服器代為連線）</span></td><td><span class="badge err">不可（CORS）</span></td></tr>
                  <tr><td>全部 CLI 參數</td><td><span class="badge ok">可</span></td><td><span class="badge warn">部分（安全白名單）</span></td><td><span class="badge err">不可</span></td></tr>
                  <tr><td>讀寫任意本機檔案</td><td><span class="badge ok">可</span></td><td><span class="badge err">不開放</span></td><td><span class="badge err">不可</span></td></tr>
                  <tr><td>看 exit code／stdout／stderr</td><td><span class="badge ok">可</span></td><td><span class="badge ok">可</span></td><td><span class="badge err">不可</span></td></tr>
                </tbody>
              </table>
            </div>
            <p class="hint">本頁由 <code>server.py</code> 在暫存資料夾啟動子行程，固定 <code>--timeout 20</code>、子行程上限 25 秒；<code>-o</code> 只接受 <code>.html/.json/.txt/.md/.out</code> 短檔名，<code>-d @file</code> 直接拒絕。</p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>工具一覽：這包裡有哪些東西</h3>
            <span class="badge">homework/HW01/mycurl/</span>
          </div>
          <div class="tool-grid">
            <div class="tool-card">
              <code>mycurl.py</code>
              <strong>主程式 CLI</strong>
              <p>argparse 參數解析、urllib 請求、手動跟隨導向、bytes 輸出與結束碼；核心約 309 行。</p>
            </div>
            <div class="tool-card">
              <code>mycurl2.py</code>
              <strong>超集與網頁加值</strong>
              <p>直接沿用 mycurl 核心，另加 <code>--html-out FILE</code>（HTML 報告）、<code>--serve [PORT]</code>（只聽 127.0.0.1，預設 8080）、<code>--demo-out FILE</code>（產生介紹頁）與 <code>--source</code>／<code>--title</code>。</p>
            </div>
            <div class="tool-card">
              <code>test.sh</code>
              <strong>一鍵檢測</strong>
              <p>檢查版本、說明、單元測試、實機請求、兩支程式輸出一致性與網頁加值；最新結果 PASS=14 FAIL=0。</p>
            </div>
            <div class="tool-card">
              <code>tests/</code>
              <strong>13 個單元測試</strong>
              <p>自帶本機 <code>http.server</code>，測試 GET／POST／標頭／導向／404／<code>-o</code>／<code>--fail</code>；不需外網。</p>
            </div>
            <div class="tool-card">
              <code>index.html</code>
              <strong>介紹頁</strong>
              <p>由 <code>mycurl2.py --demo-out</code> 產生，含 curl 對照、使用範例、實作重點與測試結果。</p>
            </div>
            <div class="tool-card">
              <code>mycurl.html</code> / <code>mycurl2.html</code>
              <strong>原始碼瀏覽頁</strong>
              <p>可直接在瀏覽器讀兩支程式的原始碼；詳細說明在 <code>mycurl/README.md</code>。</p>
            </div>
          </div>
        </div>
      </div>
"""
    inner = f"""
    <div class="lab">
      <div class="lab-grid">
        <div class="panel">
          <div class="panel-head">
            <h3>① 設定請求</h3>
            <span class="status-dot" id="hw01-status">待命</span>
          </div>
          <div class="preset-row" role="group" aria-label="指令預設">
            {preset_buttons}
          </div>
          <form id="hw01-form" class="lab-form" novalidate>
            <div class="field-row">
              <label class="field field-sm">方法
                <select id="h01-method">
                  <option>GET</option><option>POST</option><option>PUT</option>
                  <option>PATCH</option><option>DELETE</option><option>HEAD</option>
                </select>
              </label>
              <label class="field field-grow">URL（相對路徑指向本伺服器，或完整 http/https 網址）
                <input id="h01-url" type="text" value="/api/echo" spellcheck="false" autocomplete="off">
              </label>
            </div>
            <div class="field-row">
              <label class="field field-grow">請求標頭（每行一個 <code>Key: Value</code>）
                <textarea id="h01-headers" rows="2" spellcheck="false" placeholder="X-Token: abc123"></textarea>
              </label>
            </div>
            <div class="field-row">
              <label class="field field-sm">Body 模式
                <select id="h01-mode">
                  <option value="none">無 body</option>
                  <option value="data">-d 表單資料</option>
                  <option value="json">--json JSON</option>
                </select>
              </label>
              <label class="field field-grow">Body 內容
                <textarea id="h01-body" rows="2" spellcheck="false" placeholder="name=student&amp;course=software-engineering"></textarea>
              </label>
            </div>
            <div class="check-grid">
              <label class="check"><input type="checkbox" id="h01-include"> -i 顯示回應標頭</label>
              <label class="check"><input type="checkbox" id="h01-verbose"> -v 顯示請求過程（stderr）</label>
              <label class="check"><input type="checkbox" id="h01-follow"> -L 跟隨 3xx 重新導向</label>
              <label class="check"><input type="checkbox" id="h01-fail"> --fail HTTP ≥ 400 回結束碼 22</label>
              <label class="check"><input type="checkbox" id="h01-save"> -o 把回應 body 存成檔案</label>
            </div>
            <div class="field-row" style="margin-top:12px">
              <label class="field field-sm">-o 存檔檔名
                <input id="h01-output" type="text" value="echo.html" spellcheck="false" disabled>
              </label>
            </div>
            <div class="lab-actions">
              <button class="btn btn-primary" type="submit" id="hw01-run">執行 mycurl</button>
              <button class="btn btn-ghost" type="button" id="hw01-copy">複製指令</button>
            </div>
          </form>
        </div>
        <div class="panel">
          <div class="panel-head"><h3>② 指令與輸出</h3></div>
          <div class="terminal"><span class="term-prompt">$</span><code id="hw01-command"></code></div>
          <div class="result-grid">
            <div class="result-box"><span>結束碼 exit code</span><strong id="hw01-exit">—</strong></div>
            <div class="result-box"><span>執行時間</span><strong id="hw01-ms">—</strong></div>
            <div class="result-box" style="grid-column:1/-1"><span>以 -o 儲存的檔案</span><strong id="hw01-file">—</strong></div>
          </div>
          <h4>stdout</h4>
          <pre class="terminal-pre" id="hw01-stdout"></pre>
          <h4>stderr（-v 的除錯訊息）</h4>
          <pre class="terminal-pre" id="hw01-stderr"></pre>
          <div id="hw01-file-wrap" hidden>
            <h4>儲存檔案內容預覽</h4>
            <pre class="terminal-pre" id="hw01-file-content"></pre>
          </div>
          <p class="hint">執行時由伺服器把 <code>mycurl/mycurl.py</code> 放進暫存資料夾、以真正的子行程跑一次（逾時 25 秒）。URL 填相對路徑會自動接上本伺服器；<code>-d @file</code> 與任意參數不會被接受。</p>
        </div>
      </div>
      {extra_html}
    </div>
"""
    return lab_shell(
        "互動實驗室 · HW01 · Python 標準庫",
        "送一個真正的 HTTP 請求：mycurl 請求工作台",
        "表單會組出 <code>mycurl/mycurl.py</code> 的指令，並由本機伺服器實際執行。stdout、stderr、結束碼與 <code>-o</code> 存下的檔案都原樣顯示；下方再用圖表與速查表說清楚每個參數、工具，以及為什麼原版 CLI 不能直接放進瀏覽器。",
        inner,
        backend=backend_guide(1, "「執行 mycurl」由 <code>server.py</code> 啟動真的 <code>mycurl.py</code> 子行程；沒有後端時無法執行。"),
    )


_HW02_SCHOOL_MODULE = None
_HW02_SEED_JSON: str | None = None


def _hw02_school_module():
    global _HW02_SCHOOL_MODULE
    if _HW02_SCHOOL_MODULE is None:
        module_path = HOMEWORK / "HW02" / "app3" / "school.py"
        spec = importlib.util.spec_from_file_location("hw11_hw02_school_seed", module_path)
        if spec is None or spec.loader is None:
            raise RuntimeError("無法載入 HW02 school.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        _HW02_SCHOOL_MODULE = module
    return _HW02_SCHOOL_MODULE


def hw02_seed_json() -> str:
    global _HW02_SEED_JSON
    if _HW02_SEED_JSON is not None:
        return _HW02_SEED_JSON
    school = _hw02_school_module()
    with tempfile.TemporaryDirectory() as tmp:
        db_path = Path(tmp) / "hw02_seed.db"
        school.seed_db(str(db_path))
        con = sqlite3.connect(db_path)
        con.row_factory = sqlite3.Row
        try:
            table_names = [
                row[0]
                for row in con.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                    " AND name NOT LIKE 'sqlite_%' ORDER BY rowid"
                )
            ]
            data = {
                name: [
                    dict(row)
                    for row in con.execute(f'SELECT * FROM "{name}" ORDER BY rowid')
                ]
                for name in table_names
            }
        finally:
            con.close()
    payload = {
        "version": 1,
        "max_credits": school.MAX_CREDITS,
        "graduation_credits": school.GRADUATION_CREDITS,
        "tables": data,
    }
    core = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    payload["signature"] = hashlib.sha256(core.encode("utf-8")).hexdigest()[:16]
    encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    _HW02_SEED_JSON = encoded.replace("</", "<\\/")
    return _HW02_SEED_JSON


def lab_hw02() -> str:
    inner = """
    <div data-school-app>
      <div class="school-top" style="margin-bottom:14px">
        <div class="role-switch" role="group" aria-label="角色切換">
          <button class="role-btn is-active" type="button" data-role="student" aria-pressed="true">學生</button>
          <button class="role-btn" type="button" data-role="teacher" aria-pressed="false">老師</button>
          <button class="role-btn" type="button" data-role="admin" aria-pressed="false">管理員</button>
        </div>
        <div class="account-switch">
          <label class="inline-field">手選帳號 <select id="school-account" aria-label="選擇帳號"></select></label>
          <span class="status-dot" id="school-status">連線中…</span>
          <button class="btn-mini" type="button" id="school-reset">還原種子資料</button>
        </div>
      </div>
      <div class="school-banner">
        <strong id="school-name">—</strong>
        <span id="school-role-label"></span>
        <span class="badge" id="school-mode-badge">v1.3 · 連線中…</span>
      </div>
      <div class="offline-banner school-fallback-note" id="school-fallback-note" role="status" hidden></div>

      <div class="panel school-role-panel" data-role-panel="student">
        <div class="panel-head">
          <h3>學生端 · 六大領域</h3>
          <span class="hint" style="margin:0">學生介面與老師介面分開；登入後只能操作學生權限內的資料</span>
        </div>
        <div class="school-tabs" id="student-tabs" role="tablist" aria-label="學生六大領域">
          <button class="school-tab is-active" type="button" data-role-tab="student" data-tab-key="courses">一、課務與選課</button>
          <button class="school-tab" type="button" data-role-tab="student" data-tab-key="grades">二、成績與學籍</button>
          <button class="school-tab" type="button" data-role-tab="student" data-tab-key="life">三、出缺席與生活</button>
          <button class="school-tab" type="button" data-role-tab="student" data-tab-key="finance">四、財務與補助</button>
          <button class="school-tab" type="button" data-role-tab="student" data-tab-key="lms">五、數位學習 LMS</button>
          <button class="school-tab" type="button" data-role-tab="student" data-tab-key="admin">六、一般行政與公告</button>
        </div>
        <div class="school-tab-body" id="student-view"><p class="loading-row">載入中…</p></div>
      </div>

      <div class="panel school-role-panel" data-role-panel="teacher" hidden>
        <div class="panel-head">
          <h3>教師端 · 六大領域</h3>
          <span class="hint" style="margin:0">老師只能登分、審核與維護自己任教的課程</span>
        </div>
        <div class="school-tabs" id="teacher-tabs" role="tablist" aria-label="教師六大領域">
          <button class="school-tab is-active" type="button" data-role-tab="teacher" data-tab-key="courses">一、課務與選課</button>
          <button class="school-tab" type="button" data-role-tab="teacher" data-tab-key="grades">二、成績與學籍</button>
          <button class="school-tab" type="button" data-role-tab="teacher" data-tab-key="life">三、出缺席與生活</button>
          <button class="school-tab" type="button" data-role-tab="teacher" data-tab-key="finance">四、財務與補助</button>
          <button class="school-tab" type="button" data-role-tab="teacher" data-tab-key="lms">五、數位學習 LMS</button>
          <button class="school-tab" type="button" data-role-tab="teacher" data-tab-key="admin">六、一般行政與公告</button>
        </div>
        <div class="school-tab-body" id="teacher-view"><p class="loading-row">載入中…</p></div>
      </div>

      <div class="panel school-role-panel" data-role-panel="admin" hidden>
        <div class="panel-head">
          <h3>管理員端 · 開課與跨單位審核</h3>
          <span class="hint" style="margin:0">管理員不進學生／老師頁面，只處理開課與申請審核</span>
        </div>
        <div class="school-tabs" id="admin-tabs" role="tablist" aria-label="管理員功能">
          <button class="school-tab is-active" type="button" data-role-tab="admin" data-tab-key="courses">課務與開課</button>
          <button class="school-tab" type="button" data-role-tab="admin" data-tab-key="finance">財務與補助審核</button>
          <button class="school-tab" type="button" data-role-tab="admin" data-tab-key="life">生活與住宿審核</button>
          <button class="school-tab" type="button" data-role-tab="admin" data-tab-key="admin">公告、行政與個人資料</button>
        </div>
        <div class="school-tab-body" id="admin-view"><p class="loading-row">載入中…</p></div>
      </div>

      <p class="hint">本機執行 <code>python server.py</code> 時，這個展示直接呼叫 HW02 的 <code>app3/school.py</code>，資料庫是 <code>HW11/.data/hw02_school.db</code>，不會改到原作業的 <code>school.db</code>；若沒有後端（GitHub Pages 或直接開檔），會自動切換成瀏覽器內建的同一份 v1.3 種子資料與操作規則。學生 s001–s003、老師 t001–t003（含許明哲）、管理員 admin 都能用上方「手選帳號」切換；不同角色看到的頁面與可執行的功能不同，越權操作會被拒絕。</p>
    </div>
    <div class="panel school-usage-guide" id="school-usage-guide">
      <div class="panel-head">
        <h3>建議操作方式（第一次看就上手）</h3>
        <span class="hint" style="margin:0">三個角色、六大領域都可直接點選；變更只會影響展示資料，按「還原種子資料」可復原。</span>
      </div>
      <ol>
        <li><strong>先選角色與帳號：</strong>上方切換「學生／老師／管理員」，再用「手選帳號」選 <code>s001</code>–<code>s003</code>、<code>t001</code>–<code>t003</code> 或 <code>admin</code>。看到「已載入 … 的資料」與模式標示後即可操作；頁面上方提示會說明目前使用真實後端或瀏覽器內建展示資料。</li>
        <li><strong>學生（建議 s001）：</strong>在「一、課務與選課」看課表並按每列「看課綱」展開內容，往下查課程目錄並試加選／退選；可試 <code>CS101</code>（上限 2 人）與 <code>CS201</code>（同為一34，會被衝堂擋下）。再切「二」看成績與排名、提出行政申請；「三」看出缺席、請假與生活紀錄；「四」繳費、申請貸款或獎助學金；「五」看 s001 的 GE101／EN101 教材、繳交或重新繳交作業；「六」看公告與行政申請。切到 s002 可看到已選 CS203 與作業，s003 則有 CS201 加簽申請等待審核。</li>
        <li><strong>老師（建議 t001 或 t003）：</strong>「一」看任教課程（t001 有 CS101、CS201、CS203；t003 有 CS302）、課綱與加簽審核；「二」選課程載入名單並輸入分數登分；「三」登記出缺席、審核請假與新增生活紀錄；「四」查看獎助學金與貸款申請；「五」新增教材／作業並批改學生繳交（t001 的 CS203 已有 s002 作業可批改）；「六」發布公告、回覆行政申請與維護個人資料。</li>
        <li><strong>管理員：</strong>在「課務與開課」新增課程（課號 2–12 碼英數字、時間像 <code>一34</code>）；在「財務與補助審核」「生活與住宿審核」處理 s001／s002 的待審申請；在「公告、行政與個人資料」發布公告與回覆申請。</li>
        <li><strong>模式與還原：</strong>靜態開啟（GitHub Pages／<code>file://</code>）或偵測到本機後端版本過舊時，會自動切換為瀏覽器內建種子資料並顯示提示，所有操作仍可進行；若要改用真實 Python + SQLite，請在 <code>homework/HW11</code> 執行 <code>python server.py</code> 後重新開頁。按「還原種子資料」會還原目前使用的資料庫或瀏覽器資料。</li>
      </ol>
      <p class="hint">操作只會寫入展示用資料庫 <code>homework/HW11/.data/hw02_school.db</code> 或此瀏覽器的 <code>localStorage</code>，不會修改 <code>homework/HW02/app3/school.db</code>。所有帳號與資料皆為虛構展示資料。</p>
    </div>
"""
    seed_script = f"<script>window.HW02_OFFLINE_SEED = {hw02_seed_json()};</script>"
    return lab_shell(
        "互動實驗室 · HW02 · 真實後端＋離線展示",
        "校務系統 v1.3：學生與教師分開的六大領域服務台",
        "介面依角色分離：學生選課、看成績、請假、繳費、申請補助與交作業；老師維護課綱、登分、點名、審核加簽／請假／獎助學金與批改作業；管理員開課並審核跨單位申請。本機有 <code>server.py</code> 時直接呼叫真的 <code>app3/school.py</code> 與 SQLite；沒有後端時自動改用瀏覽器內建的 v1.3 種子資料，操作規則相同，仍可直接互動。",
        inner + seed_script,
        backend=backend_guide(
            2,
            "本機啟動時，六大領域的查詢與操作都直接呼叫真的 <code>app3/school.py</code> 與 SQLite；若偵測到舊版本機後端（API 版本不符或缺新端點），會自動改用內建 v1.3 種子資料並在頁面上方提示，重新啟動 <code>homework/HW11/server.py</code> 即可恢復真實後端。",
            title="本機模式使用真實後端；沒有後端或版本過舊時自動使用內建展示資料",
            static_note=(
                "靜態託管（GitHub Pages）或直接雙擊 HTML（file://）時，HW02 會自動切換成瀏覽器內建的 "
                "v1.3 種子資料與相同操作規則，所有角色分頁仍可直接互動。若想改由真實 Python 後端執行，"
                "請下載 repo 後在本機啟動（在 repo 根目錄）："
            ),
            offline_demo=True,
        ),
    )


def frame_toolbar(title: str, subtitle: str) -> str:
    return f"""
      <div class="demo-toolbar">
        <div>
          <strong>{title}</strong>
          <span class="muted">{subtitle}</span>
        </div>
        <div class="demo-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-demo-action="reload">重新載入</button>
          <button class="btn btn-ghost btn-sm" type="button" data-demo-action="newtab">另開分頁 ↗</button>
          <button class="btn btn-ghost btn-sm" type="button" data-demo-action="fullscreen">全螢幕</button>
        </div>
      </div>
"""


def demo_lab_hw03() -> str:
    pages = [
        ("../demos/hw03/", "首頁"),
        ("../demos/hw03/forums.html", "論壇列表"),
        ("../demos/hw03/threads.html", "討論串"),
        ("../demos/hw03/search.html", "搜尋"),
        ("../demos/hw03/assets.html", "素材"),
    ]
    chips = "".join(
        f'<button class="chip{" is-active" if i == 0 else ""}" type="button" data-demo-src="{src}" '
        f'aria-pressed="{"true" if i == 0 else "false"}">{label}</button>'
        for i, (src, label) in enumerate(pages)
    )
    inner = f"""
    <div class="demo-frame-lab" data-demo>
      {frame_toolbar("ForumKeep：離線保存的公開論壇", "HW03 真實封存成果 · 唯讀靜態網站，可直接在框內點連結、切換頁面與搜尋")}
      <iframe class="demo-frame" src="../demos/hw03/" data-default-src="../demos/hw03/" title="HW03 ForumKeep 離線論壇展示" loading="lazy"></iframe>
      <div class="frame-links"><span>快速跳轉：</span>{chips}</div>
      <p class="frame-note">這不是截圖，而是直接嵌入 <code>homework/HW03/demo/site/</code>：一份由 ForumKeep 產生的離線論壇，含論壇列表、討論串頁、素材頁與站內搜尋。框內操作屬於唯讀瀏覽；想從頭建立封存，請看下方 README 的 <code>python -m forumkeep</code> 指令。</p>
    </div>
"""
    return lab_shell(
        "原始展示 · HW03 · 直接在頁面裡逛封存站",
        "ForumKeep 封存成果：不用切視窗，直接試用",
        "把 HW03 產生的離線網站掛進展示頁；工具列可重新載入、另開分頁或全螢幕，下方快速跳轉可切到各子頁。",
        inner,
    )


def game_meta(week_label: str) -> str:
    return f"""
      <div class="game-meta" data-api-console>
        <div class="panel-head" style="margin:0">
          <strong>排行榜 API 測試台（{week_label}）</strong>
          <span class="status-dot" data-api-status>待命</span>
        </div>
        <div class="api-quick">
          <span>快速測試：</span>
          <button class="chip" type="button" data-api-get="/api/scores?limit=5">GET /api/scores?limit=5</button>
          <button class="chip" type="button" data-api-get="/api/stats">GET /api/stats</button>
          <button class="chip" type="button" data-api-get="/api/health">GET /api/health</button>
        </div>
        <form class="inline-form" data-score-form>
          <label>名字 <input name="name" type="text" maxlength="16" value="訪客" autocomplete="off"></label>
          <label>分數 <input name="score" type="number" min="0" max="1000000" step="1" value="128"></label>
          <button class="btn btn-primary btn-sm" type="submit">POST 新增分數</button>
        </form>
        <pre class="terminal-pre" data-api-out style="margin:0;max-height:230px"></pre>
        <p class="hint" style="margin:0">遊戲的 <code>game.js</code> 就是呼叫畫面上這幾個 <code>/api/…</code> 端點；分數會寫進 <code>HW11/.data/dino_scores.db</code>，HW7 與 HW9 兩個小恐龍共用同一份排行榜。名字限 1–16 字、分數限 0–1000000。</p>
      </div>
"""


def demo_lab_hw07() -> str:
    inner = f"""
    <div class="demo-frame-lab" data-demo>
      {frame_toolbar("DINO RUN：離線小恐龍 PWA", "HW07 真實遊戲 · Canvas + Service Worker + SQLite 排行榜（43 tests）")}
      <iframe class="demo-frame demo-frame-game" src="../demos/hw07/" data-default-src="../demos/hw07/" title="HW07 DINO RUN 小恐龍遊戲" loading="lazy"></iframe>
      {game_meta("HW07 · Python + SQLite 後端")}
      <p class="frame-note">操作：按 <strong>空白鍵 / ↑ / W</strong> 跳躍，<strong>↓ / S</strong> 蹲下閃避翼龍（手機可用畫面上的 JUMP / DUCK 按鈕與點擊跳躍）。遊戲結束後輸入名字送出，分數會立刻列入框內排行榜與下方 API 測試台；若 Service Worker 已註冊，重新整理後離線也能玩。原始靜態檔位於 <code>homework/HW07/static/</code>。</p>
      <p class="frame-note"><strong>三層測試證據（43 passed）</strong>：<a href="https://yi-ning-huang.github.io/_se/homework/HW07/tests/test-dashboard.html" target="_blank" rel="noopener">開啟視覺化測試總覽 ↗</a>，可看 18 單元 + 19 系統 + 6 E2E 的範圍、流程重播與原始報告；本機啟動 <code>server.py</code> 時，同一份頁面位於 <code>http://127.0.0.1:8011/source/HW07/tests/test-dashboard.html</code>。</p>
    </div>
"""
    return lab_shell(
        "原始展示 · HW07 · 直接玩真的小恐龍",
        "DINO RUN：在作品頁裡直接開玩",
        "嵌入 HW07 的原始遊戲（不是重製版）。玩完可送出名字到真正的 SQLite 排行榜，並用下方測試台查看 API 回傳。",
        inner,
        backend=backend_guide(7, "遊戲本身是靜態檔，線上仍可玩；送出分數、排行榜與 API 測試台需要 <code>server.py</code> 的 Python + SQLite 後端。", partial=True),
    )


def demo_lab_hw08() -> str:
    inner = f"""
    <div class="demo-frame-lab" data-demo>
      {frame_toolbar("msgboard：群組訊息 → 行動看板", "HW08 真實看板成果 · 15 則訊息分流、22 個 unittest 的高對比展示")}
      <iframe class="demo-frame" src="../demos/hw08/" data-default-src="../demos/hw08/" title="HW08 msgboard 群組訊息行動看板展示" loading="lazy"></iframe>
      <p class="frame-note">嵌入的是 <code>homework/HW08/demo/site/</code>：由 15 則示範群組訊息分流成 6 張主卡、5 則需人工確認的紅標與 4 則被過濾的閒聊。框內可直接操作主卡前後切換、暫停輪播、完成待辦、紅標「我知道了」、模擬新快訊、深色高對比與鎖定操作；主卡每 15 秒整卡淡入切換，不顯示完整聊天串或原始電話。</p>
    </div>
"""
    return lab_shell(
        "原始展示 · HW08 · 群組訊息 → 行動看板",
        "msgboard 行動看板：分流、人工確認與無障礙操作",
        "把 HW08 產生的高對比三區看板掛進展示頁；主卡、紅標、待辦比例約 56%／24%／20%，提示音與語音預設關閉，紅標必須人工確認才消失。",
        inner,
    )


def demo_lab_hw09() -> str:
    inner = f"""
    <div class="demo-frame-lab" data-demo>
      {frame_toolbar("DINO RUN on Cloudflare：Workers + D1", "HW09 真實遊戲 · 同一套小恐龍 + Cloudflare 排行榜 API（22 tests）")}
      <iframe class="demo-frame demo-frame-game" src="../demos/hw09/" data-default-src="../demos/hw09/" title="HW09 DINO RUN on Cloudflare 遊戲" loading="lazy"></iframe>
      <p class="frame-note"><strong>Cloudflare 網址</strong>：<a href="https://hw9-dino-run.deciduous-device.workers.dev" target="_blank" rel="noopener">https://hw9-dino-run.deciduous-device.workers.dev</a>（HW09 部署於 Cloudflare Workers + D1）</p>
      {game_meta("HW09 · Workers + D1 版本")}
      <p class="frame-note">這是 HW09 的 <code>public/</code> 原始前端：玩法與 HW07 相同，但排行榜 API 的正式部署在 Cloudflare Workers + D1。本機展示由伺服器提供相同契約的 <code>/api/scores</code>、<code>/api/stats</code>、<code>/api/health</code>，所以分數會和 HW07 共用同一個 SQLite 檔。想看單檔 HTML 分享版與 <code>wrangler</code> 部署步驟，請見下方 README。</p>
    </div>
"""
    return lab_shell(
        "原始展示 · HW09 · 上雲版小恐龍",
        "DINO RUN on Cloudflare：Workers + D1 版直接玩",
        "嵌入 HW09 的原始前端，並由本機伺服器模擬 Workers 的排行榜 API 契約；工具列可全螢幕或另開分頁。",
        inner,
        backend=backend_guide(9, "遊戲本身是靜態檔，線上仍可玩；排行榜 API 測試台在本機由 <code>server.py</code> 提供與 Workers 相同契約，需要 Python 後端。", partial=True),
    )


def timeline_html(current: int | None = None) -> str:
    cells = []
    for w in WEEKS:
        n = w["n"]
        if w.get("muted") or n == 5:
            cells.append(
                f'<span class="timeline-item is-gap" title="HW5 未提供">W{n:02d}<small>未提供</small></span>'
            )
            continue
        cls = "is-current" if n == current else ""
        cells.append(
            f'<a class="{cls}" href="../works/hw{n:02d}.html">W{n:02d}<small>{html.escape(w["folder"])}</small></a>'
        )
    return '<div class="timeline">' + "".join(cells) + "</div>"


def lab_hw05() -> str:
    inner = f"""
    <div class="lab">
      <div class="panel">
        <div class="panel-head">
          <h3>十一週時間軸</h3>
          <span class="hint" style="margin:0">W05 空缺保留，不重新編號</span>
        </div>
        {timeline_html(5)}
        <p class="hint">repo 裡沒有 <code>HW05</code> 資料夾，所以目錄保留第 11 週的位置空缺（虛線框）。這不影響其他週的編號與連結：HW10、HW11 之後直接接後續週次。</p>
      </div>
      <div class="lab-grid">
        <a class="week-card" style="--accent:#c2410c" href="../works/hw04.html">
          <div class="week-card-top"><span class="week-num">W04</span><span class="week-status">PR #1 Open</span></div>
          <h3>← 上一週：Git flow 與 Pull Request</h3>
          <p>跟著互動模擬器走過 fork、功能分支、commit 004c1a0、merge 與 PR #1。</p>
          <div class="week-card-foot"><span class="card-cta">前往 HW4 展示 <span>→</span></span></div>
        </a>
        <a class="week-card" style="--accent:#0369a1" href="../works/hw06.html">
          <div class="week-card-top"><span class="week-num">W06</span><span class="week-status">5 服務 · CRUD</span></div>
          <h3>下一週：Docker Compose 微服務系統 →</h3>
          <p>點擊架構圖認識 nginx、Node、Python、Rust、PostgreSQL，再用 API 模擬器送請求。</p>
          <div class="week-card-foot"><span class="card-cta">前往 HW6 展示 <span>→</span></span></div>
        </a>
      </div>
    </div>
"""
    return lab_shell(
        "週次說明 · HW05",
        "第五週：repo 中沒有這份作業",
        "保留原文說明：「repo 中沒有 HW5 資料夾，因此本總覽不列 HW5 章節。後續的 HW6–HW10 依實際存在的資料夾編號整理。」",
        inner,
    )


def lab_hw04() -> str:
    inner = """
    <div class="lab-grid lab-grid-wide">
      <div class="panel">
        <div class="panel-head">
          <h3>分支狀態圖</h3>
          <span class="hint" style="margin:0" id="git-progress">步驟 1 / 10</span>
        </div>
        <div class="git-graph" id="git-graph" aria-live="polite"></div>
        <div class="git-controls">
          <button class="btn btn-ghost btn-sm" type="button" data-git-action="reset">重設</button>
          <button class="btn btn-ghost btn-sm" type="button" data-git-action="prev">← 上一步</button>
          <button class="btn btn-primary btn-sm" type="button" data-git-action="next">下一步 →</button>
          <button class="btn btn-ghost btn-sm" type="button" data-git-action="end">跳到最後</button>
        </div>
        <div class="git-explainer" id="git-explainer" aria-live="polite"></div>
        <div class="pr-card" id="git-pr" hidden></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>流程步驟</h3></div>
        <ol class="git-steps" id="git-steps"></ol>
        <h4>累積的終端機指令</h4>
        <pre class="terminal-pre" id="git-terminal"></pre>
        <p class="hint">每一步都對應 HW04 README 的流程與指令；快轉、倒轉或直接點左側步驟，觀察三個分支指標的變化。</p>
      </div>
    </div>
"""
    return lab_shell(
        "互動實驗室 · HW04 · 分支與 PR 模擬器",
        "走一遍 GitHub Flow：從 fork 到 Pull Request #1",
        "這份作業沒有應用程式碼，成果是 Git 協作流程的實作紀錄。用步驟模擬器重播 fork、功能分支、commit 004c1a0、fast-forward merge 與 PR。",
        inner,
    )


def lab_hw06() -> str:
    inner = """
    <div class="lab">
      <div class="lab-grid">
        <div class="panel">
          <div class="panel-head">
            <h3>微服務架構圖</h3>
            <span class="hint" style="margin:0">點擊節點看它的職責</span>
          </div>
          <div class="arch-diagram" id="arch-diagram" role="group" aria-label="HW06 微服務架構">
            <div class="arch-row">
              <button class="arch-node arch-browser" type="button" data-node="browser"><strong>Browser</strong><small>HTML / CSS / JS</small></button>
            </div>
            <div class="arch-arrow" aria-hidden="true">↓ 所有請求送往 :8080</div>
            <div class="arch-gateway">
              <button class="arch-node" type="button" data-node="nginx"><strong>nginx</strong><small>reverse proxy :8080</small></button>
            </div>
            <div class="arch-arrow" aria-hidden="true">↓ 依路徑分流</div>
            <div class="arch-split">
              <button class="arch-node" type="button" data-node="node"><strong>Node.js</strong><small>Express :3000</small></button>
              <button class="arch-node" type="button" data-node="python"><strong>Python</strong><small>Flask :5000</small></button>
              <button class="arch-node" type="button" data-node="rust"><strong>Rust</strong><small>Axum :8000</small></button>
            </div>
            <div class="arch-arrow" aria-hidden="true">↓ pg 連線（Node → PostgreSQL）</div>
            <div class="arch-row">
              <button class="arch-node" type="button" data-node="postgres"><strong>PostgreSQL</strong><small>db :5432</small></button>
            </div>
          </div>
          <div class="git-explainer" id="arch-info" aria-live="polite"></div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>API 模擬器</h3>
            <span class="status-dot" id="hw06-status">待命</span>
          </div>
          <p class="hint" style="margin-top:0">點一個端點，看請求怎麼經過 nginx 抵達服務。這是<strong>前端模擬</strong>（依照實際路由與回應格式），不需要啟動 Docker；留言存在瀏覽器 <code>localStorage</code>。想跑真正的容器，請看下方 README 的 <code>docker compose up</code>。</p>
          <div class="preset-row" style="margin-top:12px" role="group" aria-label="API 端點">
            <button class="chip" type="button" data-hw06-endpoint="nginx-health">GET /nginx-health</button>
            <button class="chip" type="button" data-hw06-endpoint="node-health">GET /api/health</button>
            <button class="chip" type="button" data-hw06-endpoint="node-status">GET /api/status</button>
            <button class="chip" type="button" data-hw06-endpoint="services">GET /api/services</button>
            <button class="chip" type="button" data-hw06-endpoint="notes-list">GET /api/notes</button>
            <button class="chip" type="button" data-hw06-endpoint="python-compute">POST /python/api/compute</button>
            <button class="chip" type="button" data-hw06-endpoint="rust-fib">GET /rust/api/fib</button>
          </div>
          <div class="field-row" style="margin-top:12px">
            <label class="field field-sm">Python 運算 n（0–1000）
              <input id="hw06-compute-n" type="number" min="0" max="1000" step="1" value="10">
            </label>
            <label class="field field-sm">Rust fib n（0–90）
              <input id="hw06-fib-n" type="number" min="0" max="90" step="1" value="20">
            </label>
          </div>
          <div class="field-row" style="margin-top:10px">
            <label class="field field-grow">新增留言 content
              <input id="hw06-note-content" type="text" placeholder="測試 POST /api/notes" autocomplete="off">
            </label>
            <label class="field field-sm">author
              <input id="hw06-note-author" type="text" value="web" autocomplete="off">
            </label>
          </div>
          <div class="lab-actions">
            <button class="btn btn-primary btn-sm" type="button" data-hw06-endpoint="notes-create">POST /api/notes（新增留言）</button>
            <button class="btn btn-ghost btn-sm" type="button" data-hw06-endpoint="notes-list">重新載入留言</button>
          </div>
          <div class="request-line" id="hw06-request">尚未送出請求</div>
          <pre class="terminal-pre" id="hw06-out"></pre>
          <h4>留言板（模擬 Postgres notes 資料表）</h4>
          <div class="note-list" id="hw06-notes"></div>
          <div class="lab-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-notes-reset>還原種子留言</button>
          </div>
        </div>
      </div>
    </div>
"""
    return lab_shell(
        "互動實驗室 · HW06 · 微服務架構與 API 模擬",
        "點架構圖、送 API 請求：看懂 5 個服務怎麼分工",
        "左邊點節點看它在 <code>docker-compose.yml</code> 裡的角色；右邊點端點送請求，觀察 nginx 路由到 Node、Python、Rust 與 PostgreSQL 的結果。",
        inner,
    )


def lab_hw10() -> str:
    inner = """
    <div class="lab">
      <div class="lab-grid sim-grid">
        <div class="panel">
          <div class="panel-head">
            <h3>模擬參數</h3>
            <span class="status-dot" id="sim-status">待命</span>
          </div>
          <form id="hw10-sim-form" class="control-grid" novalidate>
            <label class="control">
              <span>到達率 <output for="sim-arrival">120 人/時</output></span>
              <input id="sim-arrival" type="range" min="30" max="300" step="10" value="120">
              <small>arrival_rate_per_hour：每小時抵達的顧客數</small>
            </label>
            <label class="control">
              <span>點餐窗口數 <output for="sim-windows">3 個</output></span>
              <input id="sim-windows" type="range" min="1" max="6" step="1" value="3">
              <small>order_windows：同時服務的點餐窗口</small>
            </label>
            <label class="control">
              <span>點餐平均服務時間 <output for="sim-order-mean">75 秒</output></span>
              <input id="sim-order-mean" type="range" min="30" max="180" step="5" value="75">
              <small>order_mean_s：指數分布的平均服務時間</small>
            </label>
            <label class="control">
              <span>取餐台數（shared） <output for="sim-pickup-servers">2 個</output></span>
              <input id="sim-pickup-servers" type="range" min="1" max="6" step="1" value="2">
              <small>pickup_servers：共用取餐台數量</small>
            </label>
            <label class="control">
              <span>取餐平均服務時間 <output for="sim-pickup-mean">45 秒</output></span>
              <input id="sim-pickup-mean" type="range" min="15" max="120" step="5" value="45">
              <small>pickup_mean_s：指數分布的平均服務時間</small>
            </label>
            <label class="control">
              <span>模擬長度 <output for="sim-duration">60 分鐘</output></span>
              <input id="sim-duration" type="range" min="15" max="180" step="5" value="60">
              <small>duration_minutes：規劃時間範圍</small>
            </label>
            <label class="control">
              <span>暖身時間 <output for="sim-warmup">5 分鐘</output></span>
              <input id="sim-warmup" type="range" min="0" max="30" step="1" value="5">
              <small>warmup_minutes：不列入統計，必須小於模擬長度</small>
            </label>
            <label class="control">
              <span>隨機種子</span>
              <input id="sim-seed" type="number" min="0" max="1000000" step="1" value="42">
              <small>seed：相同種子可重現相同結果</small>
            </label>
            <div class="lab-actions" style="margin-top:2px">
              <button class="btn btn-primary" type="submit" id="sim-run">執行模擬</button>
              <button class="btn btn-ghost" type="button" id="sim-reset">還原預設</button>
            </div>
          </form>
          <details class="cli-detail">
            <summary>對應的 CLI 指令</summary>
            <div class="terminal"><span class="term-prompt">$</span><code id="sim-cli"></code></div>
          </details>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>模擬結果</h3>
            <span class="hint" style="margin:0">SimPy 離散事件模擬 · 伺服器即時計算</span>
          </div>
          <div class="metric-cards">
            <div class="metric is-accent" data-metric="total_wait_mean_s"><span>平均總等待</span><strong>—</strong><small>total_wait_mean_s</small></div>
            <div class="metric" data-metric="total_wait_p95_s"><span>P95 總等待</span><strong>—</strong><small>total_wait_p95_s</small></div>
            <div class="metric" data-metric="completion_rate"><span>完成率</span><strong>—</strong><small>completion_rate</small></div>
            <div class="metric" data-metric="throughput_per_hour"><span>每小時吞吐量</span><strong>—</strong><small>throughput_per_hour</small></div>
            <div class="metric" data-metric="order_utilization"><span>點餐窗口使用率</span><strong>—</strong><small>order_utilization</small></div>
            <div class="metric" data-metric="pickup_utilization"><span>取餐台使用率</span><strong>—</strong><small>pickup_utilization</small></div>
          </div>
          <div class="sim-metrics-extra" id="sim-extra"></div>
          <h4>顧客動線時間軸（實際模擬結果）</h4>
          <div class="result-actions">
            <button class="btn btn-ghost btn-sm" type="button" id="sim-play">▶ 播放</button>
            <label class="inline-field">速度
              <select id="sim-speed">
                <option value="1">1×</option>
                <option value="4" selected>4×</option>
                <option value="10">10×</option>
              </select>
            </label>
            <input id="sim-scrub" type="range" min="0" max="3600" step="10" value="3600" aria-label="模擬時間軸">
            <span class="hint" id="sim-time-label" style="margin:0;font-family:var(--font-mono)">00:00</span>
          </div>
          <div class="sim-stage"><canvas id="sim-canvas" width="800" height="360" role="img" aria-label="顧客排隊動線時間軸"></canvas></div>
          <div class="canvas-legend">
            <span><i class="dot wait"></i>等待（點餐佇列／取餐佇列）</span>
            <span><i class="dot order"></i>點餐服務</span>
            <span><i class="dot pickup"></i>取餐服務</span>
            <span><i class="dot done"></i>完成離開</span>
          </div>
          <p class="hint" id="sim-hover" style="margin-top:6px">將滑鼠移到顧客的長條上可查看等待時間；點擊長條可跳到該顧客離開的時間。</p>
        </div>
      </div>

      <div class="lab-grid">
        <div class="panel">
          <div class="panel-head">
            <h3>窗口數比較（compare_windows）</h3>
            <span class="status-dot" id="sim-compare-status">待命</span>
          </div>
          <p class="hint" style="margin-top:0">固定上方其他參數，只改變點餐窗口數 1–5，每個情境跑 3 次重現（共同隨機數），比較平均總等待時間。</p>
          <div class="lab-actions">
            <button class="btn btn-primary btn-sm" type="button" id="sim-compare-run">比較 1–5 個窗口</button>
          </div>
          <div class="sim-chart-wrap">
            <h4>平均總等待時間（秒）</h4>
            <div class="compare-chart" id="sim-compare-chart"><p class="hint" style="margin:0">按下按鈕執行比較。</p></div>
            <p class="compare-note" id="sim-compare-note"></p>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>人力最佳化（optimize_staffing）</h3>
            <span class="status-dot" id="opt-status">待命</span>
          </div>
          <p class="hint" style="margin-top:0">窮舉點餐窗口（1 到上限）與取餐台的組合，找出同時滿足等待目標且成本最低的方案。成本：每個點餐窗口 $150/時、每個取餐台 $100/時。</p>
          <form id="sim-optimize-form" class="lab-form" novalidate>
            <div class="optimize-form" style="margin-top:12px">
              <label class="field">平均總等待目標（秒）<input id="opt-target-mean" type="number" min="0" step="1" value="90"></label>
              <label class="field">P95 目標（秒，可留空）<input id="opt-target-p95" type="number" min="0" step="1" value="180"></label>
              <label class="field">最大窗口數<input id="opt-max-windows" type="number" min="1" max="6" step="1" value="6"></label>
              <label class="field">最大取餐台數<input id="opt-max-servers" type="number" min="1" max="4" step="1" value="4"></label>
              <label class="field">重現次數<input id="opt-reps" type="number" min="1" max="5" step="1" value="3"></label>
            </div>
            <div class="lab-actions" style="margin-top:10px">
              <button class="btn btn-primary btn-sm" type="submit">找出最低成本方案</button>
            </div>
          </form>
          <div class="plan-card" id="opt-plan" hidden style="margin-top:12px"></div>
          <div class="sim-chart-wrap">
            <h4>方案排行（前 6 名，達標優先）</h4>
            <div class="school-table-wrap">
              <table class="school-table" style="min-width:0">
                <thead><tr><th>#</th><th>窗口 / 取餐台</th><th>成本/時</th><th>平均等待</th><th>P95 等待</th><th>結果</th></tr></thead>
                <tbody id="opt-table"><tr><td colspan="6" class="empty-row">尚未執行最佳化。</td></tr></tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <p class="hint">這個展示直接 import HW10 的 <code>cafeteria_sim</code> 套件（SimPy 4.1.2 位於 <code>HW10/.venv</code>），呼叫 <code>run_simulation</code>、<code>compare_windows</code>、<code>optimize_staffing</code>。指標定義與 CLI 相同：到達率是人/小時、服務時間是秒、模擬長度是分鐘；等候指標 <code>total_wait_*</code> 只含排隊，<code>system_time_*</code> 才是從到達至離開。</p>
    </div>
"""
    return lab_shell(
        "互動實驗室 · HW10 · 真實 SimPy 模擬",
        "調整參數、重播顧客動線，再讓最佳化找出最低成本人力",
        "伺服器端直接執行 <code>cafeteria_sim</code>：拉動滑桿改變到達率、窗口與服務時間，看指標、時間軸動畫、窗口比較與人力最佳化怎麼變。",
        inner,
        backend=backend_guide(10, "「執行模擬／比較／最佳化」由 <code>server.py</code> 執行真的 <code>cafeteria_sim</code> 套件；沒有後端時無法執行。"),
    )


def lab_hw11() -> str:
    rules = [
        ("role", "先用資深工程師角色整理需求、限制與風險", True),
        ("scope", "只改必要檔案，不動無關程式碼", True),
        ("tests", "先說明驗證方式，完成後實際執行測試", True),
        ("security", "不確定 API／版本時先查證，不憑空假設", True),
        ("explain", "用繁體中文解釋取捨與已知限制", True),
        ("incremental", "分成可獨立驗證的小步驟實作", False),
        ("git", "提供建議 commit 訊息與重現指令", False),
        ("docs", "同步更新 README 與使用範例", False),
    ]
    checks = "".join(
        f'<label class="check"><input type="checkbox" data-prompt-rule="{key}"'
        f'{" checked" if checked else ""}> {label}</label>'
        for key, label, checked in rules
    )
    inner = f"""
    <div class="lab-grid lab-grid-wide">
      <div class="panel">
        <div class="panel-head">
          <h3>AI 提示詞產生器</h3>
          <span class="status-dot" id="prompt-status">即時產生</span>
        </div>
        <p class="hint" style="margin-top:0">選擇任務類型、填入問題，勾選你希望 AI 遵守的合作規則，下方會即時組出可直接貼上的提示詞。這正是 HW11 要示範的：把 AI 當協作夥伴，先講清楚限制與驗證方式。</p>
        <div class="preset-row" style="margin-top:12px" role="group" aria-label="提示詞範例">
          <button class="chip is-active" type="button" data-prompt-preset="feature">新增功能</button>
          <button class="chip" type="button" data-prompt-preset="bugfix">修 bug</button>
          <button class="chip" type="button" data-prompt-preset="refactor">重構</button>
          <button class="chip" type="button" data-prompt-preset="test">補測試</button>
          <button class="chip" type="button" data-prompt-preset="review">程式碼審查</button>
          <button class="chip" type="button" data-prompt-preset="release">發佈套件</button>
        </div>
        <form id="prompt-form" class="lab-form" novalidate>
          <div class="field-row">
            <label class="field field-sm">任務類型
              <select id="prompt-scenario">
                <option value="feature">新增功能</option>
                <option value="bugfix">修 bug</option>
                <option value="refactor">重構</option>
                <option value="test">補測試</option>
                <option value="review">程式碼審查</option>
                <option value="release">發佈套件</option>
              </select>
            </label>
            <label class="field field-sm">規則呈現方式
              <select id="prompt-style">
                <option value="bullets">條列（-）</option>
                <option value="numbered">編號（1.）</option>
              </select>
            </label>
          </div>
          <label class="field" style="margin-top:12px">問題與需求
            <textarea id="prompt-problem" rows="5" placeholder="例：校園二手書交換系統，需要刊登、搜尋與預約…"></textarea>
          </label>
          <label class="field" style="margin-top:12px">背景與限制（選填）
            <textarea id="prompt-context" rows="2" placeholder="例：只能使用 Python 標準庫；不能改動既有測試。"></textarea>
          </label>
          <h4>合作規則</h4>
          <div class="check-grid">{checks}</div>
          <div class="lab-actions">
            <button class="btn btn-primary" type="submit">產生提示詞</button>
            <button class="btn btn-ghost" type="button" id="prompt-copy">複製提示詞</button>
          </div>
        </form>
      </div>

      <div>
        <div class="panel" style="margin-bottom:18px">
          <div class="panel-head">
            <h3>產生的提示詞</h3>
            <span class="hint" style="margin:0" id="prompt-length">0 字</span>
          </div>
          <pre class="terminal-pre" id="prompt-output" style="max-height:360px"></pre>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>PyPI 發佈流程：cafeteria-sim 0.1.1</h3>
            <span class="hint" style="margin:0" id="release-progress">步驟 1 / 7</span>
          </div>
          <ol class="release-steps" id="release-steps"></ol>
          <div class="git-controls" style="margin-bottom:12px">
            <button class="btn btn-ghost btn-sm" type="button" data-release-action="prev">← 上一步</button>
            <button class="btn btn-primary btn-sm" type="button" data-release-action="next">下一步 →</button>
            <button class="btn btn-ghost btn-sm" type="button" data-release-action="reset">重設</button>
          </div>
          <div class="release-detail" id="release-detail" aria-live="polite"></div>
          <h4>累積的終端機指令</h4>
          <pre class="terminal-pre" id="release-terminal"></pre>
          <p class="hint">流程取自 HW10 README 的「測試、打包與發佈」：test.sh PASS=14 FAIL=0、35 個 unittest 通過、build 與 twine check 成功、已發佈至 PyPI 0.1.1。</p>
        </div>
      </div>
    </div>
"""
    return lab_shell(
        "互動實驗室 · HW11 · AI 協作與發佈流程",
        "產生你的 AI 提示詞，並重播 PyPI 0.1.1 的發佈步驟",
        "左邊把「問題 + 合作規則 + 完成標準」即時組成提示詞；右邊是 <code>cafeteria-sim</code> 從測試到上傳 PyPI 的七個步驟。",
        inner,
    )


LAB_BUILDERS = {
    "hw01": lab_hw01,
    "hw02": lab_hw02,
    "hw03": demo_lab_hw03,
    "hw04": lab_hw04,
    "hw05": lab_hw05,
    "hw06": lab_hw06,
    "hw07": demo_lab_hw07,
    "hw08": demo_lab_hw08,
    "hw09": demo_lab_hw09,
    "hw10": lab_hw10,
    "hw11": lab_hw11,
}

LAB_SCRIPTS = {
    "hw01": ["hw01.js"],
    "hw02": ["hw02-offline.js", "hw02.js"],
    "hw03": [],
    "hw04": ["hw04.js"],
    "hw05": [],
    "hw06": ["hw06.js"],
    "hw07": [],
    "hw08": [],
    "hw09": [],
    "hw10": ["hw10.js"],
    "hw11": ["hw11.js"],
}


# ---------------------------------------------------------------------------
# Landing page
# ---------------------------------------------------------------------------


def week_card(w: dict) -> str:
    n = w["n"]
    classes = "week-card reveal" + (" is-muted" if w.get("muted") else "")
    tags = " ".join(w["tags"])
    tag_html = "".join(f'<span class="tag">{html.escape(t)}</span>' for t in w["tags"])
    hint = "空白週次 · 查看說明" if w.get("muted") else "原始 README"
    return f"""
      <a class="{classes}" style="--accent:{w['accent']}" href="works/hw{n:02d}.html"
         data-week-card data-tags="{tags}" data-keywords="{html.escape(w['keywords'], quote=True)}">
        <div class="week-card-top">
          <span class="week-num">W{n:02d}</span>
          <span class="week-status">{html.escape(w['status'])}</span>
        </div>
        <h3>{html.escape(w['title'])}</h3>
        <p>{html.escape(w['desc'])}</p>
        <div class="tag-row">{tag_html}</div>
        <div class="week-card-foot">
          <span class="card-cta">{"查看週次說明" if w.get("muted") else "進入互動展示"} <span>→</span></span>
          <span class="mini-hint">{hint}</span>
        </div>
      </a>"""


def build_landing(readme_text: str, top_sections: dict[str, str]) -> str:
    cards = "".join(week_card(w) for w in WEEKS)

    stack_rows = [
        ("程式語言", "Python、JavaScript、Rust、SQL、Bash", "HW1–HW10"),
        ("後端", "Python 標準庫、Flask、Node.js、Axum、Cloudflare Workers", "HW2、HW6、HW7、HW9"),
        ("前端", "HTML/CSS/JavaScript、Canvas、PWA、Service Worker", "HW1、HW2、HW7、HW8、HW9"),
        ("資料庫", "SQLite、PostgreSQL、Cloudflare D1", "HW2、HW3、HW6、HW7、HW8、HW9"),
        ("容器與部署", "Docker、Docker Compose、nginx、Wrangler", "HW6、HW9"),
        ("測試", "unittest、Playwright、Bash test.sh", "HW1、HW2、HW3、HW7、HW8、HW10"),
        ("套件與發佈", "pyproject.toml、build、twine、PyPI", "HW10、HW11"),
        ("版本控制", "Git、GitHub Flow、Pull Request", "全部作業"),
    ]
    stack_cards = "".join(
        f"""
      <article class="stack-item reveal">
        <h3>{html.escape(area)}</h3>
        <p>{html.escape(tech)}</p>
        <div class="tag-row"><span class="tag">{html.escape(weeks)}</span></div>
      </article>"""
        for area, tech, weeks in stack_rows
    )

    quick_md = ""
    for name in ("快速連結", "授權與資料權利"):
        if name in top_sections:
            sec = top_sections[name]
            sec = re.sub(r"^\s*\[回目錄\]\(#toc\).*$", "", sec, flags=re.M).strip()
            quick_md += f"\n\n## {name}\n\n{sec}\n"
    quick_html, _ = render_markdown(quick_md, SITE, ".", toc_levels=())

    preview_weeks = "".join(f'<span class="pw">W{n:02d}</span>' for n in range(1, 12))

    body = f"""
  <main id="main">
    <section class="hero">
      <div class="container hero-inner">
        <div>
          <p class="eyebrow">Software Engineering · HW1–HW11 Portfolio</p>
          <h1>把十一個禮拜的<br><span class="grad">軟體工程實作</span>收進一個地方</h1>
          <p class="lede">從手寫 HTTP 客戶端、校務系統、離線論壇典藏、Git 協作、微服務、小恐龍遊戲，到排隊模擬套件——每一週都有可操作的互動展示：點開就能真的跑一次、玩一場、拉動參數看結果。</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="#catalog">瀏覽作品目錄</a>
            <a class="btn btn-ghost" href="#run">在本機／區網啟動</a>
            <a class="btn btn-ghost" href="#stack">技術棧與快速連結</a>
          </div>
          <div class="hero-stats">
            <div><strong>11</strong><span>週次目錄（含 HW5 空缺）</span></div>
            <div><strong>6</strong><span>即時互動實驗室</span></div>
            <div><strong>4</strong><span>原站 iframe 展示</span></div>
            <div><strong>0</strong><span>外部框架依賴</span></div>
          </div>
        </div>
        <div class="hero-visual">
          <div class="glow glow-a"></div>
          <div class="glow glow-b"></div>
          <div class="preview-card" aria-hidden="true">
            <div class="preview-bar"><span></span><span></span><span></span><em>~/homework/HW11</em></div>
            <div class="preview-body">
              <div class="preview-cmd"><span>$</span>python server.py --port 8011</div>
              <div class="preview-urls">
                <span>本機</span><code>http://127.0.0.1:8011/</code>
                <span>區網</span><code>http://&lt;你的 IP&gt;:8011/</code>
                <span>靜態</span><code>index.html / works / docs</code>
              </div>
              <div class="preview-weeks">{preview_weeks}</div>
              <div class="preview-note">每一張作品卡都通往一個展示頁：上方是可操作的互動環境，下方是該週 README 的重點整理。</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="catalog" aria-labelledby="catalog-title">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">作品目錄</p>
          <h2 id="catalog-title">選一張卡片，直接進入該週的互動展示</h2>
          <p>第一眼看到的就是每一週的作品。卡片可搜尋、可依標籤篩選；點進去先操作互動環境，再往下讀完整重點。</p>
        </div>
        <div class="catalog-tools">
          <label class="search-box">
            <span class="sr-only">搜尋作品</span>
            <input type="search" placeholder="搜尋主題、技術或關鍵字，例如 docker、sqlite、git、pypi…" data-catalog-search autocomplete="off">
          </label>
          <div class="filter-chips" role="group" aria-label="依類型篩選">
            <button class="chip is-active" type="button" data-filter="all" aria-pressed="true">全部</button>
            <button class="chip" type="button" data-filter="python" aria-pressed="false">Python</button>
            <button class="chip" type="button" data-filter="web" aria-pressed="false">Web / 前端</button>
            <button class="chip" type="button" data-filter="devops" aria-pressed="false">DevOps / 雲端</button>
            <button class="chip" type="button" data-filter="interactive" aria-pressed="false">可互動</button>
          </div>
        </div>
        <p class="catalog-count" data-catalog-count>顯示 {len(WEEKS)} / {len(WEEKS)} 週</p>
        <div class="week-grid">{cards}
        </div>
        <p class="empty-state" data-catalog-empty hidden>找不到符合的作業，試試其他關鍵字或切換到「全部」。</p>
      </div>
    </section>

    <section class="section" id="run" aria-labelledby="run-title">
      <div class="container">
        <div class="run-card reveal">
          <div>
            <p class="eyebrow">本機與區域網路啟動</p>
            <h2 id="run-title">一個指令，把整套展示連同後端跑起來</h2>
            <p>互動實驗室需要伺服器：HW01 會真的執行 mycurl、HW02 操作 SQLite 複本（無後端時自動切換瀏覽器內建展示資料）、HW10 呼叫 SimPy、HW7／HW9 的排行榜共用同一個 API。伺服器預設監聽 <code>0.0.0.0:8011</code>，啟動時會印出本機與區域網路 URL，同 Wi-Fi 的手機／平板也能打開。</p>
            <p class="mini-hint" style="text-align:left;margin-top:12px">也可以雙擊 <code>start.bat</code>（Windows）或執行 <code>bash start.sh</code>。若只需要靜態頁面，直接開 <code>index.html</code> 也能瀏覽目錄與文件。</p>
          </div>
          <div>
            <div class="code-block">
              <div class="code-head">
                <span>terminal · homework/HW11</span>
                <button class="copy-btn" type="button" data-copy="cd homework/HW11&#10;python server.py">複製</button>
              </div>
              <pre><code>cd homework/HW11
python server.py
# 自訂埠號或只聽本機：
# python server.py --port 8011 --host 0.0.0.0
# python server.py --host 127.0.0.1 --no-open</code></pre>
            </div>
            <p class="hint">常用選項：<code>--port</code> 換埠號、<code>--host 127.0.0.1</code> 僅本機、<code>--open</code> 自動開瀏覽器（Windows 預設會開）、<code>--build</code> 先重新產生靜態頁。防火牆第一次詢問時請允許私人網路存取。</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="stack" aria-labelledby="stack-title">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">跨作業技術棧</p>
          <h2 id="stack-title">十週作品用到了哪些技術？</h2>
          <p>橫跨 Python、JavaScript、Rust、SQL 與 Bash，從命令列工具、Web 應用、離線典藏、容器化微服務到雲端部署與套件發佈。</p>
        </div>
        <div class="stack-grid">{stack_cards}
        </div>
        <div class="panel reveal" style="margin-top:26px;padding:26px 28px">
          <div class="prose">{quick_html}</div>
        </div>
      </div>
    </section>
  </main>
"""
    return page(
        title="",
        description="HW1–HW11 現代軟體工程作品總覽：互動展示 mycurl、校務系統、ForumKeep、Git flow、Docker 微服務、DINO RUN、排隊模擬套件與 PyPI 發佈。",
        accent="#0d9488",
        depth="",
        body=offline_banner() + body,
    )


# ---------------------------------------------------------------------------
# Work pages and docs pages
# ---------------------------------------------------------------------------


def toc_html(toc: list[tuple[int, str, str]]) -> str:
    if not toc:
        return '<p class="toc-empty">這份文件沒有小節標題。</p>'
    items = []
    for level, hid, text in toc:
        cls = "toc-top" if level <= 2 else "toc-sub"
        items.append(f'<li class="{cls}"><a href="#{hid}">{html.escape(text)}</a></li>')
    return '<ul>' + "".join(items) + "</ul>"


def week_switcher(current: int) -> str:
    links = []
    for w in WEEKS:
        n = w["n"]
        if n == current:
            links.append(f'<a class="is-current" href="hw{n:02d}.html" aria-current="page">W{n:02d}</a>')
        elif w.get("muted"):
            links.append(f'<a class="is-empty" href="hw{n:02d}.html" title="HW5 未提供">W{n:02d}</a>')
        else:
            links.append(f'<a href="hw{n:02d}.html">W{n:02d}</a>')
    return '<div class="week-switcher" aria-label="切換週次">' + "".join(links) + "</div>"


def prev_next_html(n: int, base: str = "", docs: bool = False) -> str:
    prev_w = WEEK_BY_N.get(n - 1)
    next_w = WEEK_BY_N.get(n + 1)

    def href(w: dict) -> str:
        name = f"hw{w['n']:02d}.html"
        if docs and f"docs/{name}" not in DOCS_EXIST:
            return f"{base}../works/{name}"
        return f"{base}{name}"

    def cell(w: dict | None, is_next: bool) -> str:
        if not w:
            return '<a class="is-empty" href="#main" tabindex="-1" aria-hidden="true"></a>'
        cls = "is-next" if is_next else ""
        label = "下一週 →" if is_next else "← 上一週"
        return (
            f'<a class="{cls}" href="{href(w)}">'
            f'<span class="pn-label">{label} · HW{w["n"]}</span>'
            f'<span class="pn-title">{html.escape(w["title"])}</span></a>'
        )

    return f'<nav class="prev-next" aria-label="前後週導覽">{cell(prev_w, False)}{cell(next_w, True)}</nav>'


WEEK_SUPPLEMENTS: dict[int, str] = {
    1: """### 補充：原始題目對照與展示邊界

- **原始題目重點（依 HW01/README.md）**：用 Python 標準庫實作類 curl CLI，涵蓋 `-X/-H/-d/--json/-o/-O/-i/-v/-L/--max-redirs/--timeout/-u/-A/-k/--fail/-s` 與 curl 對齊的結束碼；`mycurl2.py` 另加 `--html-out`、`--serve`、`--demo-out`。
- **本頁已呈現**：上方實驗室直接執行真的 `mycurl.py`，可操作方法、URL、標頭、body、`-i/-v/-L/--fail/-o`，並看到真實 exit code、stdout、stderr 與存檔預覽；參數、工具與流程圖也在上方完整列出。
- **未直接呈現**：`-d @file`、`-O`、`-u`、`-A`、`-k`、`-s`、`--max-redirs` 與任意存檔路徑未放進表單（安全與輸入考量），請在本機終端機使用；`--serve` 會另開 8080，需自行執行。詳細原因與替代方式見上方「為什麼原版不能直接放進瀏覽器？」。
- **純靜態頁限制**：GitHub Pages 沒有 `server.py` 可代跑，只能閱讀文件與複製指令。""",
    2: """### 補充：原始題目對照

- **原始題目重點（依 HW02/README.md 的版本門檻）**：校務系統分三版演進（v1.0 選課核心 → v1.1 成績／GPA → v1.3 角色分離六大領域）；每版都要有自己的 `test.sh`／`test-report.txt`，該版全過才能開下一版，且下一版要含上一版回歸測試。
- **本頁已呈現**：上方實驗室直接呼叫真的 v1.3 `app3/school.py`，可切換學生 `s001`–`s003`、老師 `t001`–`t003` 與 `admin`。學生端與教師端各有六大領域（課務與選課、成績與學籍、出缺席與生活、財務與補助、數位學習 LMS、一般行政與公告），操作涵蓋加退選擋修、登分、課綱、評量、加簽、點名、請假、住宿停車、繳費貸款獎助學金、教材作業批改與公告審核；資料寫在 HW11 的 SQLite，不會改到原作業資料。
- **未直接呈現**：v1.0、v1.1 的獨立介面與三份版本測試報告不在此重播；請看原始碼資料夾與 `test/` 的 `test.sh`、`test2.sh`、`test3.sh`、`test-all.sh`。完整 app3 測試結果為 24 個 unittest 通過、`PASS=14 FAIL=0`。""",
    3: """### 補充：原始題目對照

- **原始題目重點（依 HW03/README.md）**：以 Python 標準庫實作公開、唯讀論壇離線保存工具：BFS 沿站內連結抓頁、SQLite 續傳、下載圖片／附件／CSS／字型、產生離線靜態網站，並有 `status`／`verify`／`export`、遵守 `robots.txt` 與限速。
- **本頁已呈現**：上方 iframe 是真正的離線展示站，可直接點擊首頁、論壇列表、討論串、搜尋與素材頁。
- **未直接呈現**：實際爬取、續傳、素材下載與 `verify` 是 CLI 流程，靜態 iframe 無法執行；示範站也不包含登入、會員、私訊等非公開內容。""",
    4: """### 補充：原始題目對照

- **原始題目重點（依 HW04/README.md 的題目對應）**：完成 GitHub Flow／Forking Workflow 的 1 分支、2 合併、3 fork、4 pull request。
- **本頁已呈現**：上方模擬器重播 fork → `developGitBranch` → commit `004c1a0` → fast-forward merge → PR #1，可前進／後退並看分支圖與累積的終端機指令；頁面也連到真實的 fork、分支與 PR。
- **未直接呈現**：在 GitHub 網頁上按 Fork、開 PR 與維護者合併是真實平台操作，無法在靜態頁內重演；以連到的 GitHub 紀錄為證。""",
    6: """### 補充：原始題目對照

- **原始題目重點（依 HW06/README.md）**：以 Docker Compose 建置 nginx + Node.js + Python + Rust + PostgreSQL 五服務系統，包含 Dockerfile（Rust multi-stage）、nginx 反向代理、留言板 CRUD 與跨服務健康檢查 API。
- **本頁已呈現**：架構圖可點節點看職責；API 模擬器依實際路由與回應格式示範 nginx → 三後端 → PostgreSQL 的互動。
- **未直接呈現**：實驗室的 API 與留言板是前端模擬（資料存在瀏覽器 `localStorage`），沒有真的啟動容器；真正的 `docker compose up`、PostgreSQL 與多階段建置需在本機 Docker 執行，步驟見原始 README。""",
    7: """### 補充：原始題目對照

- **原始題目重點（依 HW07/README.md）**：純原生 Canvas 無限跑酷 PWA；Server 以 Python 標準庫 + SQLite 提供排行榜 API，並有 Server 單元測試、Web API 系統測試與 Playwright E2E 測試。
- **本頁已呈現**：上方 iframe 直接跑 HW07 原始遊戲，含跳躍／蹲下、翼龍、日夜變化、音效與 PWA；排行榜 API 測試台可送出／查詢真的 SQLite 分數。
- **三層測試視覺化**：18 單元 + 19 系統 + 6 E2E 的測試範圍、流程重播與原始報告整理在 `HW07/tests/test-dashboard.html`；可開[線上視覺化總覽](https://yi-ning-huang.github.io/_se/homework/HW07/tests/test-dashboard.html)，本機則開 `http://127.0.0.1:8011/source/HW07/tests/test-dashboard.html`。
- **未直接呈現**：實際重跑完整測試與 Service Worker 離線切換仍需在原始碼環境執行；測試範圍與結果見原始 README、測試報告與上述視覺化總覽。""",
    8: """### 補充：原始題目對照與展示邊界

- **原始題目重點（依 HW08/README.md）**：把高頻混雜的群組訊息轉成低認知負擔行動看板：主卡／紅標／待辦約 56%／24%／20%，主卡一次一張並於 15 秒後整卡淡入切換；紅標需人工按「我知道了」才移除；過濾貼圖、純回覆與閒聊；高對比大字、鎖定誤觸、提示音／語音預設關閉與個資遮罩。
- **本頁已呈現**：上方 iframe 是真正的 `homework/HW08/demo/site/` 展示，15 則示範訊息分流成 6 張主卡、5 則紅標與 4 則閒聊；框內可直接操作前後切換、暫停、完成待辦、紅標確認、模擬新快訊、深色高對比、鎖定與重設。
- **未直接呈現**：實際場域的 15 分鐘規則驗證、20 分鐘高對比／反光測試與一週漏看紀錄需在現場進行；Python 分類、SQLite 與 CLI 可用 `python -m unittest`、`python -m msgboard demo --json` 執行，靜態 iframe 不跑後端。""",
    9: """### 補充：原始題目對照

- **原始題目重點（依 HW09/README.md）**：把 HW07 的 DINO RUN 搬上 Cloudflare：Static Assets 託管前端、Workers 實作排行榜 API、D1 儲存分數，並提供 Wrangler 部署與單檔 HTML 分享版。
- **本頁已呈現**：上方 iframe 直接跑 HW09 原始前端與排行榜測試台；本機由 `server.py` 提供相同契約的 `/api/scores`、`/api/stats`、`/api/health`，資料與 HW07 共用 SQLite。
- **未直接呈現**：真正的 Cloudflare Workers／D1 部署與 `wrangler deploy` 需在自己的 Cloudflare 帳號執行；HW09 的 Cloudflare 線上網址為 <https://hw9-dino-run.deciduous-device.workers.dev>，頁面示範的是相同 API 契約的本機版本，部署步驟見原始 README。""",
    10: """### 補充：原始題目對照

- **原始題目重點（依 HW10/README.md）**：以 SimPy 做學餐排隊離散事件模擬套件 `cafeteria-sim`：多點餐窗口、共用／獨立取餐、balk／renege、暖機、重現性、窗口數比較與成本最佳化，並發佈到 PyPI（目前 0.1.1）。
- **本頁已呈現**：上方實驗室直接以伺服器執行真的 `cafeteria_sim` 套件，可調參數看排隊曲線、窗口比較與成本方案；原始碼與 PyPI 版本資訊在下方 README。
- **未直接呈現**：`pip install cafeteria-sim`、CLI 子指令、wheel 建置與 Twine 發佈流程不在網頁內執行；請在本機依 README 的指令操作。""",
}


def build_work_page(w: dict, meta: dict[str, str], section_md: str) -> str:
    n = w["n"]
    folder = w["folder"]
    heading_title = w["title"]
    accent = w["accent"]
    folder_exists = (HOMEWORK / folder).exists()
    has_doc = f"docs/{docs_name(n)}" in DOCS_EXIST

    chips = []
    for key in ("主題", "技術", "測試", "成果", "進入點"):
        if key in meta:
            chips.append(
                f'<span class="meta-chip"><b>{html.escape(key)}</b>{render_inline(meta[key], SITE, "works")}</span>'
            )
    if not chips:
        chips.append(f'<span class="meta-chip"><b>主題</b>{html.escape(w["desc"])}</span>')

    if has_doc:
        snippet = f'<pre class="terminal-pre" id="snippet-doc">cd homework/HW11\npython server.py\n# 開 http://127.0.0.1:8011/works/hw{n:02d}.html</pre>'
    else:
        snippet = '<p class="hint" style="margin-top:0">這一週沒有原始 README；下方保留了總覽文件的說明。</p>'

    side_links = []
    if has_doc:
        side_links.append(f'<a href="../docs/{docs_name(n)}">完整原始 README <span>↗</span></a>')
    if folder_exists:
        side_links.append(f'<a href="../source/{folder}/">原始碼資料夾 <span>↗</span></a>')
    side_links.append('<a href="../index.html#catalog">回作品目錄 <span>→</span></a>')

    meta_chip = ""
    if has_doc:
        meta_chip = f'<a class="btn btn-primary" href="../docs/{docs_name(n)}">讀完整原始 README</a>'
    source_chip = ""
    if folder_exists:
        source_chip = f'<a class="btn btn-ghost" href="../source/{folder}/">看原始碼資料夾 ↗</a>'

    lab_html = LAB_BUILDERS[w["lab"]]() if w["lab"] in LAB_BUILDERS else ""

    body_md = "\n".join(section_md)
    supplement = WEEK_SUPPLEMENTS.get(n)
    if supplement:
        body_md = f"{body_md}\n\n{supplement}"
    prose_html, toc = render_markdown(
        body_md,
        SITE,
        "works",
        id_prefix="ov-",
        toc_levels=(3,),
    )

    if w.get("muted"):
        prose_html = (
            '<h3 id="ov-missing">未提供說明</h3>'
            "<p>repo 中沒有 <code>HW05</code> 資料夾，因此總覽文件不列 HW5 章節；"
            "後續的 HW6–HW10 依實際存在的資料夾編號整理。這是刻意的空缺，不是漏掉，也不會重新編號後面的作業。</p>"
            '<h3 id="ov-next">接下來去哪裡</h3>'
            "<ul><li>想看 <strong>Git 協作</strong>：前往 <a href=\"hw04.html\">HW4 展示頁</a> 的分支模擬器。</li>"
            "<li>想看 <strong>微服務</strong>：前往 <a href=\"hw06.html\">HW6 展示頁</a> 點架構圖與 API 模擬器。</li>"
            "<li>想從頭挑：回 <a href=\"../index.html#catalog\">作品目錄</a>。</li></ul>"
        )
        toc = [
            (3, "ov-missing", "未提供說明"),
            (3, "ov-next", "接下來去哪裡"),
        ]

    toc_links = []
    if has_doc:
        toc_links.append(f'<a href="../docs/{docs_name(n)}">完整原始 README →</a>')
    if folder_exists:
        toc_links.append(f'<a href="../source/{folder}/">原始碼資料夾 →</a>')
    toc_links.append('<a href="../index.html#catalog">回作品目錄 →</a>')

    body = f"""
  <main id="main">
    <section class="work-hero">
      <div class="container">
        <nav class="crumbs" aria-label="麵包屑">
          <a href="../index.html">首頁</a><span aria-hidden="true">/</span>
          <a href="../index.html#catalog">作品目錄</a><span aria-hidden="true">/</span>
          <span>HW{n} · {html.escape(folder)}</span>
        </nav>
        <div class="work-hero-grid">
          <div>
            <div class="work-kicker">
              <span class="week-badge">WEEK {n:02d} · {html.escape(folder)}</span>
              <span class="pill">{html.escape(w["status"])}</span>
              {('<span class="pill">互動展示</span>') if w["lab"] not in ("", None) else ""}
            </div>
            <h1>{html.escape(heading_title)}</h1>
            <p class="lede">{html.escape(w["desc"])}</p>
            <div class="meta-chips">{''.join(chips)}</div>
            <div class="work-actions">
              {meta_chip}
              {source_chip}
              <a class="btn btn-ghost" href="#lab">跳到互動展示 ↓</a>
              <a class="btn btn-ghost" href="#overview">跳到重點整理 ↓</a>
            </div>
          </div>
          <aside class="work-side-card" aria-label="週次導覽與快速連結">
            <h2>切換週次</h2>
            {week_switcher(n)}
            <h2>快速連結</h2>
            <div class="side-links">{''.join(side_links)}</div>
            <h2 style="margin-top:16px">本機啟動</h2>
            {snippet}
          </aside>
        </div>
      </div>
    </section>

    {lab_html}

    <section class="work-body" id="overview">
      <div class="container">
        <article class="prose" aria-label="本週重點整理">
          {prose_html}
        </article>
        <aside class="toc" aria-label="本頁目錄">
          <p class="toc-title">本頁目錄</p>
          {toc_html(toc)}
          <div class="toc-links">{''.join(toc_links)}</div>
        </aside>
      </div>
    </section>

    <div class="container">
      {prev_next_html(n, base="")}
    </div>
  </main>
"""
    return page(
        title=f"HW{n} · {heading_title}",
        description=f"HW{n}（{folder}）{w['desc']}",
        accent=accent,
        depth="../",
        body=offline_banner() + body,
        scripts=LAB_SCRIPTS[w["lab"]],
    )


def build_docs_page(
    *,
    doc_file: str,
    week: dict | None,
    accent: str,
    source_label: str,
    readme_path: Path,
    base_dir: Path,
) -> str:
    text = readme_path.read_text(encoding="utf-8")
    lines = text.splitlines()
    title = readme_path.stem
    body_lines = list(lines)
    for idx, line in enumerate(lines):
        m = re.match(r"^#\s+(.*?)\s*$", line)
        if m:
            title = re.sub(r"[`*]", "", m.group(1)).strip()
            body_lines = lines[idx + 1 :]
            break
    body_md = "\n".join(body_lines)
    html_body, toc = render_markdown(
        body_md,
        base_dir,
        "docs",
        id_prefix="doc-",
        toc_levels=(2, 3),
        keep_h1=False,
    )

    if week:
        n = week["n"]
        folder = week["folder"]
        crumbs = (
            '<a href="../index.html">首頁</a><span aria-hidden="true">/</span>'
            f'<a href="../index.html#catalog">作品目錄</a><span aria-hidden="true">/</span>'
            f'<a href="../works/hw{n:02d}.html">HW{n} 展示</a><span aria-hidden="true">/</span>'
            "<span>原始 README</span>"
        )
        kicker = f'<span class="week-badge">HW{n:02d} · {html.escape(folder)}</span><span class="pill">原始 README</span>'
        actions = (
            f'<a class="btn btn-primary" href="../works/hw{n:02d}.html">← 回 HW{n} 互動展示</a>'
            f'<a class="btn btn-ghost" href="../source/{folder}/">看原始碼資料夾 ↗</a>'
            '<a class="btn btn-ghost" href="homework.html">作業索引文件</a>'
        )
        toc_links = (
            f'<a href="../works/hw{n:02d}.html">回 HW{n} 互動展示 →</a>'
            f'<a href="../source/{folder}/">原始碼資料夾 →</a>'
            '<a href="homework.html">作業索引文件 →</a>'
            '<a href="../index.html#catalog">回作品目錄 →</a>'
        )
        prev_next = prev_next_html(n, base="", docs=True)
        page_title = f"HW{n} 原始 README · {title}"
    else:
        crumbs = (
            '<a href="../index.html">首頁</a><span aria-hidden="true">/</span>'
            '<a href="../index.html#catalog">作品目錄</a><span aria-hidden="true">/</span>'
            "<span>作業索引文件</span>"
        )
        kicker = '<span class="week-badge">homework</span><span class="pill">作業索引</span>'
        actions = (
            '<a class="btn btn-primary" href="../index.html#catalog">← 回作品目錄</a>'
            '<a class="btn btn-ghost" href="../source/">看 homework 資料夾 ↗</a>'
            '<a class="btn btn-ghost" href="hw11.html">HW11 原始 README</a>'
        )
        toc_links = (
            '<a href="../index.html#catalog">回作品目錄 →</a>'
            '<a href="../source/">homework 資料夾 →</a>'
            '<a href="hw11.html">HW11 原始 README →</a>'
        )
        prev_next = ""
        page_title = f"作業索引 · {title}"

    body = f"""
  <main id="main">
    <section class="work-hero">
      <div class="container">
        <nav class="crumbs" aria-label="麵包屑">{crumbs}</nav>
        <div class="work-kicker">{kicker}</div>
        <h1>{html.escape(title)}</h1>
        <p class="lede">這是 <code>{html.escape(source_label)}</code> 的完整原始內容，連結與路徑已自動改寫成本站可開啟的位置；原始碼檔案由伺服器的 <code>/source/</code> 路由提供。</p>
        <div class="work-actions">{actions}</div>
      </div>
    </section>

    <section class="work-body">
      <div class="container">
        <article class="prose doc-body" aria-label="原始文件內容">
          {html_body}
        </article>
        <aside class="toc" aria-label="文件目錄">
          <p class="toc-title">文件目錄</p>
          {toc_html(toc)}
          <div class="toc-links">{toc_links}</div>
        </aside>
      </div>
    </section>

    <div class="container">
      {prev_next}
    </div>
  </main>
"""
    return page(
        title=page_title,
        description=f"{source_label} 的完整內容（由 HW11 展示站自動渲染）。",
        accent=accent,
        depth="../",
        body=offline_banner() + body,
        scripts=(),
    )


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------


def build() -> None:
    readme_text = README.read_text(encoding="utf-8")
    works_dir = SITE / "works"
    docs_dir = SITE / "docs"
    works_dir.mkdir(exist_ok=True)
    docs_dir.mkdir(exist_ok=True)

    # Which docs pages will exist?
    DOCS_EXIST.clear()
    DOCS_EXIST.add("docs/homework.html")
    for w in WEEKS:
        if (HOMEWORK / w["folder"] / "README.md").exists():
            DOCS_EXIST.add(f"docs/{docs_name(w['n'])}")
    if DOCS_EXIST and "docs/hw11.html" not in DOCS_EXIST:
        DOCS_EXIST.add("docs/hw11.html")

    sections = split_week_sections(readme_text)
    top_sections = extract_top_sections(readme_text)

    # Landing
    landing = build_landing(readme_text, top_sections)
    (SITE / "index.html").write_text(landing, encoding="utf-8")

    # Work pages
    built_works = 0
    for w in WEEKS:
        n = w["n"]
        raw = sections.get(n, [])
        meta, cleaned = clean_week_section(raw)
        if not cleaned and w.get("muted"):
            cleaned = ["（此週未提供。）"]
        work_html = build_work_page(w, meta, cleaned)
        (works_dir / f"hw{n:02d}.html").write_text(work_html, encoding="utf-8")
        built_works += 1

    # Docs pages
    built_docs = 0
    for w in WEEKS:
        n = w["n"]
        src = HOMEWORK / w["folder"] / "README.md"
        if not src.exists():
            continue
        doc_html = build_docs_page(
            doc_file=docs_name(n),
            week=w,
            accent=w["accent"],
            source_label=f"homework/{w['folder']}/README.md",
            readme_path=src,
            base_dir=src.parent,
        )
        (docs_dir / docs_name(n)).write_text(doc_html, encoding="utf-8")
        built_docs += 1

    hw_index = HOMEWORK / "README.md"
    if hw_index.exists():
        doc_html = build_docs_page(
            doc_file="homework.html",
            week=None,
            accent="#0d9488",
            source_label="homework/README.md",
            readme_path=hw_index,
            base_dir=HOMEWORK,
        )
        (docs_dir / "homework.html").write_text(doc_html, encoding="utf-8")
        built_docs += 1

    print(f"Built index.html, {built_works} work pages, {built_docs} docs pages into {SITE}")


if __name__ == "__main__":
    build()
