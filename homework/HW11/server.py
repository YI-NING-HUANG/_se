#!/usr/bin/env python3
"""HW11 作品總覽：本機／區網伺服器（靜態網站 + 展示頁 + 原始碼瀏覽 + 互動 API）。

用法：
    python server.py                 # http://127.0.0.1:8011/ ，預設自動開瀏覽器
    python server.py --no-open       # 不自動開瀏覽器
    python server.py --port 9000     # 換連接埠
    python server.py --host 127.0.0.1
    python server.py --build         # 先重建靜態頁面再啟動
"""

from __future__ import annotations

import argparse
import html
import importlib
import importlib.util
import json
import math
import mimetypes
import os
import re
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.parse
import webbrowser
from dataclasses import asdict
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

SITE = Path(__file__).resolve().parent
HOMEWORK = SITE.parent
DATA_DIR = SITE / ".data"
DEFAULT_HOST = "0.0.0.0"
DEFAULT_PORT = 8011
HW02_API_VERSION = 2

DEMO_MOUNTS = {
    "/demos/hw03/": HOMEWORK / "HW03" / "demo" / "site",
    "/demos/hw07/": HOMEWORK / "HW07" / "static",
    "/demos/hw08/": HOMEWORK / "HW08" / "demo" / "site",
    "/demos/hw09/": HOMEWORK / "HW09" / "public",
}

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
    ".py": "text/plain; charset=utf-8",
    ".sh": "text/plain; charset=utf-8",
    ".bat": "text/plain; charset=utf-8",
    ".sql": "text/plain; charset=utf-8",
    ".rs": "text/plain; charset=utf-8",
    ".toml": "text/plain; charset=utf-8",
    ".yml": "text/plain; charset=utf-8",
    ".yaml": "text/plain; charset=utf-8",
    ".csv": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".wasm": "application/wasm",
}

HIDDEN_NAMES = {"__pycache__", "node_modules"}


# ---------------------------------------------------------------------------
# Errors & small helpers
# ---------------------------------------------------------------------------


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def load_module(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, str(path))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"無法載入模組：{path}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def safe_join(root: Path, rel: str) -> Path | None:
    """把相對路徑安全地接在 root 下，拒絕 ..、絕對路徑與逃脫 root 的路徑。"""
    rel = urllib.parse.unquote(rel).replace("\\", "/")
    if rel.startswith("/") or re.match(r"^[A-Za-z]:", rel):
        return None
    parts = [p for p in rel.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        return None
    base = root.resolve()
    target = root.joinpath(*parts)
    try:
        resolved = target.resolve()
    except OSError:
        return None
    base_s = os.path.normcase(str(base))
    res_s = os.path.normcase(str(resolved))
    if res_s != base_s and not res_s.startswith(base_s + os.sep):
        return None
    return target


def guess_type(path: Path) -> str:
    ext = path.suffix.lower()
    if ext in CONTENT_TYPES:
        return CONTENT_TYPES[ext]
    guessed, _ = mimetypes.guess_type(str(path))
    if not guessed:
        return "application/octet-stream"
    if guessed.startswith("text/") and "charset" not in guessed:
        return guessed + "; charset=utf-8"
    return guessed


def human_size(n: int) -> str:
    if n < 1024:
        return f"{n} B"
    value = float(n)
    for unit in ("KB", "MB", "GB"):
        value /= 1024.0
        if value < 1024.0 or unit == "GB":
            return f"{value:.1f} {unit}"
    return f"{n} B"


def read_json_object(raw: bytes) -> dict:
    if not raw:
        return {}
    try:
        data = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ApiError(400, "請求內容不是有效的 JSON")
    if not isinstance(data, dict):
        raise ApiError(400, "請求內容必須是 JSON 物件")
    return data


def num_field(
    data: dict,
    key: str,
    default,
    *,
    cast=float,
    lo=None,
    hi=None,
    label: str | None = None,
):
    name = label or key
    if key not in data or data[key] is None or data[key] == "":
        value = default
    else:
        raw = data[key]
        if isinstance(raw, bool):
            raise ApiError(400, f"{name} 必須是數字")
        try:
            value = cast(raw)
        except (TypeError, ValueError):
            raise ApiError(400, f"{name} 必須是數字")
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        raise ApiError(400, f"{name} 必須是有限數值")
    if lo is not None and value < lo:
        raise ApiError(400, f"{name} 需在 {lo}–{hi} 之間")
    if hi is not None and value > hi:
        raise ApiError(400, f"{name} 需在 {lo}–{hi} 之間")
    return value


# ---------------------------------------------------------------------------
# HW02 school backend
# ---------------------------------------------------------------------------

BACKEND_LOCK = threading.RLock()
_hw02_mod = None
_dino_mod = None
_leaderboard = None
_cafeteria_sim = None


def hw02_module():
    global _hw02_mod
    if _hw02_mod is None:
        _hw02_mod = load_module("hw11_hw02_school", HOMEWORK / "HW02" / "app3" / "school.py")
    return _hw02_mod


def hw02_db() -> Path:
    return DATA_DIR / "hw02_school.db"


def hw02_db_is_current(db: Path) -> bool:
    try:
        con = sqlite3.connect(str(db))
        try:
            tables = {
                row[0]
                for row in con.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )
            }
            if not {"users", "user_profiles", "lms_materials",
                    "service_requests"} <= tables:
                return False
            if con.execute(
                "SELECT 1 FROM users WHERE id='t003' AND role='teacher'"
            ).fetchone() is None:
                return False
            if con.execute(
                "SELECT 1 FROM courses WHERE id='CS203'"
            ).fetchone() is None:
                return False
            return con.execute(
                "SELECT 1 FROM enrollments WHERE student_id='s002' AND course_id='CS203'"
            ).fetchone() is not None
        finally:
            con.close()
    except sqlite3.Error:
        return False


def ensure_hw02_db() -> Path:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    db = hw02_db()
    if not db.exists() or not hw02_db_is_current(db):
        with BACKEND_LOCK:
            if not db.exists() or not hw02_db_is_current(db):
                hw02_module().seed_db(str(db))
    return db


def hw02_user(db: Path, uid: str):
    if not uid:
        raise ApiError(400, "缺少帳號 uid")
    user = hw02_module().get_user(str(db), uid)
    if not user:
        raise ApiError(404, "查無此帳號")
    return user


def hw02_teacher(db: Path, tid: str) -> dict:
    user = hw02_user(db, tid)
    if user.get("role") != "teacher":
        raise ApiError(400, "此帳號不是教師")
    return user


def hw02_teacher_course(db: Path, tid: str, cid: str) -> dict:
    if not cid:
        raise ApiError(400, "缺少課號 cid")
    user = hw02_teacher(db, tid)
    school = hw02_module()
    courses = school.teacher_courses(str(db), user["name"])
    for c in courses:
        if c["id"] == cid:
            return c
    raise ApiError(404, "查無此教師的這門課程")


def hw02_meta_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    depts = school.list_depts(str(db))
    users = [{"id": u[0], "name": u[1], "role": u[3]} for u in school.SEED_USERS]
    return 200, {
        "ok": True,
        "api_version": HW02_API_VERSION,
        "users": users,
        "depts": depts,
        "max_credits": school.MAX_CREDITS,
    }


def hw02_student_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = query.get("uid", [""])[0]
    user = hw02_user(db, uid)
    if user.get("role") != "student":
        raise ApiError(400, "此帳號不是學生")
    schedule = school.get_schedule(str(db), uid)
    credits = school.total_credits(str(db), uid)
    grades = school.get_grades(str(db), uid)
    avg, gpa, graded = school.calc_gpa(str(db), uid)
    syllabi = [
        syl for syl in (
            school.get_syllabus(str(db), c["id"]) for c in schedule
        ) if syl
    ]
    return 200, {
        "ok": True,
        "student": {"id": user["id"], "name": user["name"]},
        "schedule": schedule,
        "syllabi": syllabi,
        "credits": credits,
        "max_credits": school.MAX_CREDITS,
        "grades": grades,
        "avg": avg,
        "gpa": gpa,
        "graded": graded,
    }


def hw02_courses_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = query.get("uid", [""])[0].strip()
    kw = query.get("kw", [""])[0].strip()[:60]
    dept = query.get("dept", [""])[0].strip()[:60]
    courses = school.list_courses(str(db), kw, dept)
    mine: set[str] = set()
    if uid:
        try:
            if school.get_user(str(db), uid):
                mine = {c["id"] for c in school.get_schedule(str(db), uid)}
        except Exception:
            mine = set()
    for c in courses:
        c["mine"] = c["id"] in mine
        c["full"] = c["enrolled"] >= c["capacity"]
    return 200, {"ok": True, "courses": courses}


def hw02_teaching_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    tid = query.get("tid", [""])[0]
    user = hw02_teacher(db, tid)
    courses = school.teacher_courses(str(db), user["name"])
    return 200, {
        "ok": True,
        "teacher": {"id": user["id"], "name": user["name"]},
        "courses": courses,
    }


def hw02_roster_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    tid = query.get("tid", [""])[0]
    cid = query.get("cid", [""])[0]
    course = hw02_teacher_course(db, tid, cid)
    roster = school.course_roster(str(db), cid)
    return 200, {"ok": True, "course": course, "roster": roster}


def _course_id_ok(cid: str) -> bool:
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{2,12}", cid))


def _time_slot_ok(slot: str) -> bool:
    return bool(re.fullmatch(r"[一二三四五六日][1-9][0-9]?", slot))


def hw02_select_post(data: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = str(data.get("uid") or "")
    cid = str(data.get("cid") or "")
    user = hw02_user(db, uid)
    if user.get("role") != "student":
        raise ApiError(400, "只有學生可以選課")
    if not cid:
        raise ApiError(400, "缺少課號 cid")
    with BACKEND_LOCK:
        ok, msg = school.select_course(str(db), uid, cid)
    if not ok:
        raise ApiError(400, msg)
    return 200, {"ok": True, "message": msg}


def hw02_drop_post(data: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = str(data.get("uid") or "")
    cid = str(data.get("cid") or "")
    user = hw02_user(db, uid)
    if user.get("role") != "student":
        raise ApiError(400, "只有學生可以退選")
    if not cid:
        raise ApiError(400, "缺少課號 cid")
    with BACKEND_LOCK:
        ok, msg = school.drop_course(str(db), uid, cid)
    if not ok:
        raise ApiError(400, msg)
    return 200, {"ok": True, "message": msg}


def hw02_score_post(data: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    tid = str(data.get("tid") or "")
    cid = str(data.get("cid") or "")
    sid = str(data.get("sid") or "")
    hw02_teacher_course(db, tid, cid)
    if not sid:
        raise ApiError(400, "缺少學生帳號 sid")
    raw = data.get("score")
    if isinstance(raw, bool) or raw is None or raw == "":
        raise ApiError(400, "分數須為 0~100 的整數")
    try:
        score = int(raw)
        if isinstance(raw, float) and raw != score:
            raise ValueError
    except (TypeError, ValueError):
        raise ApiError(400, "分數須為 0~100 的整數")
    with BACKEND_LOCK:
        ok, msg = school.set_score(str(db), cid, sid, score)
    if not ok:
        raise ApiError(400, msg)
    return 200, {"ok": True, "message": msg}


def hw02_course_post(data: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    user = hw02_user(db, str(data.get("uid") or ""))
    if user.get("role") != "admin":
        raise ApiError(400, "只有管理員可以開課")
    cid = str(data.get("cid") or "").strip()
    dept = str(data.get("dept") or "").strip()
    name = str(data.get("name") or "").strip()
    teacher = str(data.get("teacher") or "").strip()
    time_slot = str(data.get("time_slot") or "").strip()
    if not _course_id_ok(cid):
        raise ApiError(400, "課號需為 2–12 碼英數字（可含 - _）")
    if not dept or len(dept) > 30:
        raise ApiError(400, "科系不可空白（最多 30 字）")
    if not name or len(name) > 60:
        raise ApiError(400, "課名不可空白（最多 60 字）")
    if not teacher or len(teacher) > 40:
        raise ApiError(400, "教師不可空白（最多 40 字）")
    if not _time_slot_ok(time_slot):
        raise ApiError(400, "時間格式需像 一34、二56（星期 + 節次）")
    credits = num_field(data, "credits", 3, cast=int, lo=1, hi=6, label="學分")
    capacity = num_field(data, "capacity", 30, cast=int, lo=1, hi=200, label="人數上限")
    with BACKEND_LOCK:
        ok, msg = school.add_course(
            str(db), cid, dept, name, teacher, credits, capacity, time_slot
        )
    if not ok:
        raise ApiError(400, msg)
    return 200, {"ok": True, "message": msg, "cid": cid}


def hw02_dashboard_get(query: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = query.get("uid", [""])[0]
    user = hw02_user(db, uid)
    role = user.get("role")
    if role == "student":
        data = school.student_dashboard(str(db), uid)
    elif role == "teacher":
        data = school.teacher_dashboard(str(db), uid)
    elif role == "admin":
        data = school.admin_dashboard(str(db), uid)
    else:
        raise ApiError(400, "不支援的角色")
    data["role"] = role
    if role in ("teacher", "admin"):
        data["service_queue"] = school.list_service_requests(str(db))
    return 200, {"ok": True, **data}


def hw02_reset_post(data: dict):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with BACKEND_LOCK:
        hw02_module().seed_db(str(hw02_db()))
    return 200, {"ok": True, "message": "已還原為種子資料"}


def _str_field(data: dict, key: str, default: str = "") -> str:
    value = data.get(key, default)
    if value is None:
        return default
    return str(value).strip()


def hw02_action_post(data: dict):
    db = ensure_hw02_db()
    school = hw02_module()
    uid = _str_field(data, "uid")
    action = _str_field(data, "action")
    user = hw02_user(db, uid)
    dbp = str(db)

    def active(approve_key: str = "approve") -> str:
        value = data.get(approve_key)
        if value in (None, ""):
            return "0"
        if isinstance(value, bool):
            return "1" if value else "0"
        return str(value).strip()

    if action == "select":
        if user.get("role") != "student":
            raise ApiError(400, "只有學生可以選課")
        call = lambda: school.select_course(dbp, uid, _str_field(data, "cid"))
    elif action == "drop":
        if user.get("role") != "student":
            raise ApiError(400, "只有學生可以退選")
        call = lambda: school.drop_course(dbp, uid, _str_field(data, "cid"))
    elif action == "update_profile":
        call = lambda: school.update_profile(
            dbp, uid, _str_field(data, "email"), _str_field(data, "phone"),
            _str_field(data, "address"),
        )
    elif action == "upload_syllabus":
        call = lambda: school.upload_syllabus(
            dbp, uid, _str_field(data, "course_id"),
            _str_field(data, "description"), _str_field(data, "objectives"),
            _str_field(data, "grading"), _str_field(data, "schedule"),
            _str_field(data, "materials"),
        )
    elif action == "submit_evaluation":
        call = lambda: school.submit_evaluation(
            dbp, uid, _str_field(data, "course_id"),
            _str_field(data, "rating"), _str_field(data, "comment"),
        )
    elif action == "request_add":
        call = lambda: school.request_add_course(
            dbp, uid, _str_field(data, "course_id"), _str_field(data, "reason"),
        )
    elif action == "review_add":
        call = lambda: school.review_add_request(
            dbp, uid, _str_field(data, "req_id"), active(),
            _str_field(data, "note"),
        )
    elif action == "record_attendance":
        call = lambda: school.record_attendance(
            dbp, uid, _str_field(data, "course_id"),
            _str_field(data, "student_id"), _str_field(data, "date"),
            _str_field(data, "status"), _str_field(data, "note"),
        )
    elif action == "apply_leave":
        call = lambda: school.apply_leave(
            dbp, uid, _str_field(data, "course_id"), _str_field(data, "date"),
            _str_field(data, "reason"),
        )
    elif action == "review_leave":
        call = lambda: school.review_leave(
            dbp, uid, _str_field(data, "leave_id"), active(),
            _str_field(data, "note"),
        )
    elif action == "add_life":
        call = lambda: school.add_life_record(
            dbp, uid, _str_field(data, "student_id"), _str_field(data, "kind"),
            _str_field(data, "title"), _str_field(data, "detail"),
            data.get("points") or 0, _str_field(data, "date"),
        )
    elif action == "apply_dorm":
        call = lambda: school.apply_dorm(
            dbp, uid, _str_field(data, "semester"), _str_field(data, "building"),
            _str_field(data, "reason"),
        )
    elif action == "apply_parking":
        call = lambda: school.apply_parking(
            dbp, uid, _str_field(data, "vehicle_type"), _str_field(data, "plate"),
        )
    elif action == "pay_bill":
        call = lambda: school.pay_bill(dbp, uid, _str_field(data, "bill_id"))
    elif action == "apply_loan":
        call = lambda: school.apply_loan(
            dbp, uid, _str_field(data, "semester"), _str_field(data, "amount"),
            _str_field(data, "note"),
        )
    elif action == "apply_scholarship":
        call = lambda: school.apply_scholarship(
            dbp, uid, _str_field(data, "scholarship_id"),
            _str_field(data, "statement"),
        )
    elif action == "review_scholarship":
        call = lambda: school.review_scholarship(
            dbp, uid, _str_field(data, "app_id"), active(),
            _str_field(data, "note"),
        )
    elif action == "add_material":
        call = lambda: school.add_material(
            dbp, uid, _str_field(data, "course_id"), _str_field(data, "title"),
            _str_field(data, "kind") or "講義", _str_field(data, "content"),
        )
    elif action == "create_assignment":
        call = lambda: school.create_assignment(
            dbp, uid, _str_field(data, "course_id"), _str_field(data, "title"),
            _str_field(data, "description"), _str_field(data, "due_date"),
        )
    elif action == "submit_assignment":
        call = lambda: school.submit_assignment(
            dbp, uid, _str_field(data, "assignment_id"),
            _str_field(data, "content"),
        )
    elif action == "grade_submission":
        call = lambda: school.grade_submission(
            dbp, uid, _str_field(data, "submission_id"),
            _str_field(data, "score"), _str_field(data, "feedback"),
        )
    elif action == "post_announcement":
        call = lambda: school.add_announcement(
            dbp, uid, _str_field(data, "title"), _str_field(data, "content"),
            _str_field(data, "audience") or "all",
        )
    elif action == "service_request":
        call = lambda: school.submit_service_request(
            dbp, uid, _str_field(data, "request_type"),
            _str_field(data, "detail"),
        )
    elif action == "review_service":
        call = lambda: school.reply_service_request(
            dbp, uid, _str_field(data, "req_id"), _str_field(data, "reply"),
            _str_field(data, "status") or "completed",
        )
    elif action == "review_dorm":
        call = lambda: school.review_dorm(
            dbp, uid, _str_field(data, "app_id"), active(),
            _str_field(data, "note"),
        )
    elif action == "review_parking":
        call = lambda: school.review_parking(
            dbp, uid, _str_field(data, "app_id"), active(),
            _str_field(data, "note"),
        )
    elif action == "review_loan":
        call = lambda: school.review_loan(
            dbp, uid, _str_field(data, "app_id"), active(),
            _str_field(data, "note"),
        )
    else:
        raise ApiError(400, "不支援的操作")

    if not user:
        raise ApiError(404, "查無此帳號")
    try:
        with BACKEND_LOCK:
            ok, msg = call()
    except (sqlite3.Error, ValueError) as exc:
        raise ApiError(400, f"操作失敗：{exc}")
    if not ok:
        raise ApiError(400, msg)
    return 200, {"ok": True, "message": msg, "action": action}


# ---------------------------------------------------------------------------
# Dino leaderboard backend (HW07 / HW09 share one local DB)
# ---------------------------------------------------------------------------


def dino_module():
    global _dino_mod
    if _dino_mod is None:
        _dino_mod = load_module("hw11_hw07_app", HOMEWORK / "HW07" / "app.py")
    return _dino_mod


def leaderboard():
    global _leaderboard
    if _leaderboard is None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with BACKEND_LOCK:
            if _leaderboard is None:
                _leaderboard = dino_module().Leaderboard(DATA_DIR / "dino_scores.db")
    return _leaderboard


def dino_scores_get(query: dict):
    raw = query.get("limit", ["10"])[0]
    try:
        limit = int(raw)
    except ValueError:
        raise ApiError(400, "limit 必須是整數")
    limit = max(1, min(limit, 100))
    lb = leaderboard()
    with BACKEND_LOCK:
        scores = lb.top(limit)
        stats = lb.stats()
    return 200, {"ok": True, "scores": scores, "stats": stats}


def dino_stats_get(query: dict):
    lb = leaderboard()
    with BACKEND_LOCK:
        stats = lb.stats()
    return 200, {"ok": True, "stats": stats}


def dino_health_get(query: dict):
    return 200, {
        "ok": True,
        "service": "dino-run",
        "version": "1.0",
        "time": now_iso(),
    }


def dino_scores_post(data: dict):
    mod = dino_module()
    name = mod.clean_name(data.get("name"))
    if name is None:
        raise ApiError(400, "名字需為 1–16 個字元")
    score = mod.valid_score(data.get("score"))
    if score is None:
        raise ApiError(400, "分數需為 0–1000000 的整數")
    lb = leaderboard()
    with BACKEND_LOCK:
        record, rank = lb.add(name, score)
        top = lb.top(10)
    return 201, {"ok": True, "record": record, "rank": rank, "scores": top}


# ---------------------------------------------------------------------------
# HW10 cafeteria simulation backend
# ---------------------------------------------------------------------------


def cafeteria_sim():
    global _cafeteria_sim
    if _cafeteria_sim is None:
        hw10 = HOMEWORK / "HW10"
        venv = hw10 / ".venv"
        candidates = [hw10, venv / "Lib" / "site-packages"]
        candidates += sorted(venv.glob("lib/python*/site-packages"))
        for p in reversed(candidates):
            if p.exists() and str(p) not in sys.path:
                sys.path.insert(0, str(p))
        try:
            _cafeteria_sim = importlib.import_module("cafeteria_sim")
        except Exception as exc:  # pragma: no cover - depends on local env
            raise ApiError(
                500,
                "無法載入 HW10 cafeteria_sim（需要 HW10/.venv 的 simpy）：" + str(exc),
            )
    return _cafeteria_sim


def hw10_config(data: dict):
    cs = cafeteria_sim()
    kwargs = {
        "arrival_rate_per_hour": num_field(
            data, "arrival_rate_per_hour", 120.0, lo=10, hi=600, label="到達率"
        ),
        "order_windows": num_field(
            data, "order_windows", 3, cast=int, lo=1, hi=12, label="點餐窗口數"
        ),
        "order_mean_s": num_field(
            data, "order_mean_s", 75.0, lo=5, hi=600, label="點餐平均服務時間"
        ),
        "pickup_servers": num_field(
            data, "pickup_servers", 2, cast=int, lo=1, hi=12, label="取餐台數"
        ),
        "pickup_mean_s": num_field(
            data, "pickup_mean_s", 45.0, lo=5, hi=600, label="取餐平均服務時間"
        ),
        "duration_minutes": num_field(
            data, "duration_minutes", 120.0, lo=5, hi=240, label="模擬長度"
        ),
        "warmup_minutes": num_field(
            data, "warmup_minutes", 10.0, lo=0, hi=60, label="暖機時間"
        ),
        "seed": num_field(
            data, "seed", 42, cast=int, lo=0, hi=2_000_000_000, label="隨機種子"
        ),
    }
    if kwargs["warmup_minutes"] >= kwargs["duration_minutes"]:
        raise ApiError(400, "暖機時間必須小於模擬長度")
    try:
        return cs.SimulationConfig(**kwargs)
    except ValueError as exc:
        raise ApiError(400, str(exc))


def hw10_run_post(data: dict):
    cs = cafeteria_sim()
    cfg = hw10_config(data)
    t0 = time.perf_counter()
    result = cs.run_simulation(cfg)
    duration_ms = round((time.perf_counter() - t0) * 1000, 1)
    return 200, {
        "ok": True,
        "config": asdict(result.config),
        "metrics": dict(result.metrics),
        "customers": [asdict(c) for c in result.customers],
        "replications": result.replications,
        "duration_ms": duration_ms,
    }


def hw10_compare_post(data: dict):
    cs = cafeteria_sim()
    cfg = hw10_config(data)
    reps = num_field(data, "replications", 3, cast=int, lo=1, hi=5, label="重現次數")
    t0 = time.perf_counter()
    scenarios = cs.compare_windows(cfg, [1, 2, 3, 4, 5], reps)
    duration_ms = round((time.perf_counter() - t0) * 1000, 1)
    return 200, {
        "ok": True,
        "replications": reps,
        "base_order_windows": cfg.order_windows,
        "scenarios": [
            {
                "label": s.label,
                "order_windows": s.config.order_windows,
                "metrics": dict(s.metrics),
                "replications": s.replications,
            }
            for s in scenarios
        ],
        "duration_ms": duration_ms,
    }


def hw10_optimize_post(data: dict):
    cs = cafeteria_sim()
    cfg = hw10_config(data)
    target_mean = (
        num_field(data, "target_mean_wait_s", None, lo=0, hi=3600, label="平均等待目標")
        if data.get("target_mean_wait_s") not in (None, "")
        else None
    )
    target_p95 = (
        num_field(data, "target_p95_wait_s", None, lo=0, hi=3600, label="P95 等待目標")
        if data.get("target_p95_wait_s") not in (None, "")
        else None
    )
    if target_mean is None and target_p95 is None:
        raise ApiError(400, "平均等待目標與 P95 目標至少要填一個")
    max_windows = num_field(
        data, "max_order_windows", 6, cast=int, lo=1, hi=6, label="最大窗口數"
    )
    max_servers = num_field(
        data, "max_pickup_servers", 4, cast=int, lo=1, hi=4, label="最大取餐台數"
    )
    reps = num_field(data, "replications", 3, cast=int, lo=1, hi=5, label="重現次數")
    t0 = time.perf_counter()
    try:
        result = cs.optimize_staffing(
            cfg,
            max_order_windows=max_windows,
            max_pickup_servers=max_servers,
            target_mean_wait_s=target_mean,
            target_p95_wait_s=target_p95,
            replications=reps,
        )
    except ValueError as exc:
        raise ApiError(400, str(exc))
    duration_ms = round((time.perf_counter() - t0) * 1000, 1)
    payload = result.to_dict()
    payload.update(
        {
            "ok": True,
            "max_order_windows": max_windows,
            "max_pickup_servers": max_servers,
            "duration_ms": duration_ms,
        }
    )
    return 200, payload


# ---------------------------------------------------------------------------
# HW01 mycurl backend
# ---------------------------------------------------------------------------

MYCURL_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}
MYCURL_OUTPUT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,40}\.(html|json|txt|md|out)$")


def hw01_run_post(data: dict):
    mycurl = HOMEWORK / "HW01" / "mycurl" / "mycurl.py"
    if not mycurl.exists():
        raise ApiError(500, "找不到 HW01/mycurl/mycurl.py")

    method = str(data.get("method") or "GET").upper()
    if method not in MYCURL_METHODS:
        raise ApiError(400, "不支援的 HTTP 方法")

    url = str(data.get("url") or "").strip()
    if not url or len(url) > 2048:
        raise ApiError(400, "URL 不可空白（最多 2048 字元）")
    if any(ch.isspace() or ord(ch) < 32 for ch in url):
        raise ApiError(400, "URL 不可包含空白或控制字元")

    headers_raw = data.get("headers") or []
    if not isinstance(headers_raw, list) or len(headers_raw) > 20:
        raise ApiError(400, "headers 必須是最多 20 行的陣列")
    headers: list[str] = []
    for h in headers_raw:
        if not isinstance(h, str):
            raise ApiError(400, "header 必須是字串")
        h = h.strip()
        if not h:
            continue
        if len(h) > 512 or any(ord(ch) < 32 and ch not in "\t" for ch in h):
            raise ApiError(400, "header 格式不正確")
        if ":" not in h or h.startswith(":"):
            raise ApiError(400, 'header 需為 "Key: Value" 格式')
        headers.append(h)

    mode = str(data.get("mode") or "none")
    if mode not in ("none", "data", "json"):
        raise ApiError(400, "body 模式不正確")
    body = str(data.get("body") or "")
    if len(body) > 8000:
        raise ApiError(400, "body 過長（上限 8000 字元）")
    if mode == "data":
        if not body:
            raise ApiError(400, "data 模式需要 body")
        if body.lstrip().startswith("@"):
            raise ApiError(400, "不允許 @file 讀取本機檔案")
    elif mode == "json":
        if not body:
            raise ApiError(400, "json 模式需要 body")
        try:
            json.loads(body)
        except json.JSONDecodeError as exc:
            raise ApiError(400, f"JSON body 格式錯誤：{exc.msg}")

    output = data.get("output")
    if output not in (None, ""):
        output = str(output).strip()
        if not MYCURL_OUTPUT_RE.fullmatch(output):
            raise ApiError(400, "輸出檔名需為短檔名，且副檔名為 .html/.json/.txt/.md/.out")
    else:
        output = None

    if url.startswith("/"):
        url_abs = f"http://127.0.0.1:{REQUEST_PORT[0]}{url}"
    elif url.startswith(("http://", "https://")):
        url_abs = url
    else:
        raise ApiError(400, "URL 需以 http://、https:// 或 / 開頭")

    argv: list[str] = [sys.executable, str(mycurl)]
    if method != "GET" or mode != "none":
        argv += ["-X", method]
    for h in headers:
        argv += ["-H", h]
    if mode == "json":
        argv += ["--json", body]
    elif mode == "data":
        argv += ["-d", body]
    if data.get("include"):
        argv.append("-i")
    if data.get("verbose"):
        argv.append("-v")
    if data.get("follow"):
        argv.append("-L")
    if data.get("fail"):
        argv.append("--fail")
    if output:
        argv += ["-o", output]
    argv += ["--timeout", "20", url_abs]

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONDONTWRITEBYTECODE"] = "1"
    t0 = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="hw11-mycurl-") as tmp:
        try:
            proc = subprocess.run(
                argv,
                cwd=tmp,
                env=env,
                capture_output=True,
                timeout=25,
            )
            exit_code = proc.returncode
            stdout = proc.stdout.decode("utf-8", errors="replace")
            stderr = proc.stderr.decode("utf-8", errors="replace")
        except subprocess.TimeoutExpired as exc:
            exit_code = 124
            stdout = (exc.stdout or b"").decode("utf-8", errors="replace")
            stderr = (exc.stderr or b"").decode("utf-8", errors="replace")
            stderr += "\nmycurl: 執行逾時（25 秒），已中止。"
        except OSError as exc:
            raise ApiError(500, f"無法啟動 mycurl：{exc}")

        file_info = None
        if output:
            out_path = Path(tmp) / output
            try:
                inside = out_path.resolve().parent == Path(tmp).resolve()
            except OSError:
                inside = False
            if inside and out_path.is_file():
                raw = out_path.read_bytes()
                file_info = {
                    "name": output,
                    "bytes": len(raw),
                    "content": raw[:20000].decode("utf-8", errors="replace"),
                }
    duration_ms = round((time.perf_counter() - t0) * 1000, 1)

    display = ["python", "mycurl/mycurl.py"]
    if method != "GET" or mode != "none":
        display += ["-X", method]
    for h in headers:
        display += ["-H", f'"{h}"']
    if mode == "json":
        display += ["--json", "'" + re.sub(r"\s*\n\s*", " ", body) + "'"]
    elif mode == "data":
        display += ["-d", "'" + re.sub(r"\s*\n\s*", " ", body) + "'"]
    if data.get("include"):
        display.append("-i")
    if data.get("verbose"):
        display.append("-v")
    if data.get("follow"):
        display.append("-L")
    if data.get("fail"):
        display.append("--fail")
    if output:
        display += ["-o", output]
    display.append(url)

    return 200, {
        "ok": True,
        "command": " ".join(display),
        "exit_code": exit_code,
        "duration_ms": duration_ms,
        "stdout": stdout[:40000],
        "stderr": stderr[:12000],
        "file": file_info,
        "request_url": url_abs if url.startswith("/") else url,
    }


# ---------------------------------------------------------------------------
# Source browser & HTML pages
# ---------------------------------------------------------------------------


def source_href(target: Path, name: str, is_dir: bool, url_path: str) -> tuple[str, str]:
    """回傳 (主要連結 href, 備註連結 href or "")。"""
    base = url_path if url_path.endswith("/") else url_path + "/"
    quoted = urllib.parse.quote(name)
    if is_dir:
        return base + quoted + "/", ""
    link = base + quoted
    if name == "README.md":
        parent = target.parent
        if parent == HOMEWORK:
            return "/docs/homework.html", link + "?raw=1"
        if parent.parent == HOMEWORK and re.fullmatch(r"HW\d+", parent.name):
            num = parent.name[2:].lower()
            return f"/docs/hw{num}.html", link + "?raw=1"
    return link, ""


def render_source_listing(target: Path, url_path: str) -> str:
    try:
        rel = target.resolve().relative_to(HOMEWORK.resolve())
    except ValueError:
        rel = Path(".")
    rel_parts = [] if str(rel) == "." else list(rel.parts)

    crumb_html = ['<a href="/source/">homework</a>']
    acc = "/source/"
    for part in rel_parts:
        acc += urllib.parse.quote(part) + "/"
        crumb_html.append(f'<a href="{html.escape(acc)}">{html.escape(part)}</a>')
    crumbs = ' <span class="muted" aria-hidden="true">/</span> '.join(crumb_html)

    display_path = "homework/" + "/".join(rel_parts) if rel_parts else "homework/"
    title = display_path.rstrip("/") + "/"

    extra_links = ['<a class="btn btn-ghost" href="/index.html#catalog">回作品目錄</a>']
    if len(rel_parts) == 1 and re.fullmatch(r"HW\d+", rel_parts[0]):
        num = rel_parts[0][2:].lower()
        extra_links.append(
            f'<a class="btn btn-ghost" href="/works/hw{num}.html">互動展示</a>'
            f'<a class="btn btn-ghost" href="/docs/hw{num}.html">渲染 README</a>'
        )

    rows = []
    try:
        entries = sorted(
            target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())
        )
    except OSError:
        entries = []
    for entry in entries:
        name = entry.name
        if name.startswith(".") or name in HIDDEN_NAMES:
            continue
        is_dir = entry.is_dir()
        href, alt = source_href(entry, name, is_dir, url_path)
        if is_dir:
            kind = '<span class="badge">資料夾</span>'
            size = "—"
            shown = name + "/"
        else:
            ext = entry.suffix.lower().lstrip(".")
            kind = f'<span class="badge ok">{html.escape(ext or "檔")}</span>'
            try:
                size = human_size(entry.stat().st_size)
            except OSError:
                size = "—"
            shown = name
        alt_html = (
            f' <a class="muted" href="{html.escape(alt)}">原始檔</a>' if alt else ""
        )
        rows.append(
            "<tr>"
            f'<td><a href="{html.escape(href)}">{html.escape(shown)}</a>{alt_html}</td>'
            f"<td>{kind}</td>"
            f'<td class="num">{size}</td>'
            "</tr>"
        )

    if not rows:
        body = '<tr><td colspan="3" class="empty-row">這個資料夾是空的（或只有隱藏檔）。</td></tr>'
    else:
        body = "".join(rows)

    parent_html = ""
    if rel_parts:
        parent = "/source/"
        if len(rel_parts) > 1:
            parent += "/".join(urllib.parse.quote(p) for p in rel_parts[:-1]) + "/"
        parent_html = f'<a class="btn btn-ghost" href="{html.escape(parent)}">↑ 上一層</a>'

    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} — 原始碼瀏覽</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/base.css">
<link rel="stylesheet" href="/assets/labs.css">
</head>
<body>
<main class="container" style="padding-block: 28px 48px">
  <p class="muted" style="margin-bottom: 10px"><a href="/index.html">HW11 作品總覽</a> · 原始碼瀏覽（唯讀）</p>
  <nav class="crumbs" aria-label="路徑" style="margin-bottom: 14px">{crumbs}</nav>
  <div class="panel">
    <div class="panel-head">
      <h3 style="overflow-wrap:anywhere">/{html.escape(display_path)}</h3>
      <div class="work-actions" style="margin:0">{parent_html}{''.join(extra_links)}</div>
    </div>
    <div class="school-table-wrap">
      <table class="school-table">
        <thead><tr><th>名稱</th><th>類型</th><th class="num">大小</th></tr></thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  </div>
  <p class="muted" style="margin-top:16px">此頁僅瀏覽檔案，不會修改任何作業原始檔。README.md 預設導向渲染版本，可點「原始檔」看 Markdown 原文。</p>
</main>
</body>
</html>
"""


def error_page_html(status: int, title: str, message: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{status} · {html.escape(title)}</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/base.css">
<link rel="stylesheet" href="/assets/labs.css">
</head>
<body>
<main class="container" style="padding-block: 64px; max-width: 720px">
  <p class="eyebrow">HTTP {status}</p>
  <h1 style="font-size: clamp(1.8rem, 4vw, 2.4rem); margin: 6px 0 12px">{html.escape(title)}</h1>
  <p class="muted" style="margin-bottom: 22px">{html.escape(message)}</p>
  <div class="work-actions" style="margin:0">
    <a class="btn btn-primary" href="/index.html#catalog">回到作品目錄</a>
    <a class="btn btn-ghost" href="/source/">看原始碼資料夾</a>
    <a class="btn btn-ghost" href="/">首頁</a>
  </div>
</main>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------

REQUEST_PORT = [DEFAULT_PORT]

API_GET_ROUTES = {
    "/api/health": lambda q: (
        200,
        {
            "ok": True,
            "service": "dino-run",
            "version": "1.0",
            "portfolio": "hw11",
            "time": now_iso(),
        },
    ),
    "/api/scores": dino_scores_get,
    "/api/stats": dino_stats_get,
    "/api/hw02/meta": hw02_meta_get,
    "/api/hw02/dashboard": hw02_dashboard_get,
    "/api/hw02/student": hw02_student_get,
    "/api/hw02/courses": hw02_courses_get,
    "/api/hw02/teaching": hw02_teaching_get,
    "/api/hw02/roster": hw02_roster_get,
}

API_POST_ROUTES = {
    "/api/hw01/run": hw01_run_post,
    "/api/hw02/select": hw02_select_post,
    "/api/hw02/drop": hw02_drop_post,
    "/api/hw02/score": hw02_score_post,
    "/api/hw02/course": hw02_course_post,
    "/api/hw02/action": hw02_action_post,
    "/api/hw02/reset": hw02_reset_post,
    "/api/scores": dino_scores_post,
    "/api/hw10/run": hw10_run_post,
    "/api/hw10/compare": hw10_compare_post,
    "/api/hw10/optimize": hw10_optimize_post,
}


class PortfolioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "HW11Portfolio/1.0"
    sys_version = ""

    def log_message(self, fmt: str, *args: object) -> None:
        sys.stderr.write(
            "[%s] %s %s\n" % (time.strftime("%H:%M:%S"), self.address_string(), fmt % args)
        )

    # -- response helpers ---------------------------------------------------

    def send_bytes(
        self,
        status: int,
        data: bytes,
        content_type: str,
        extra: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD" and data:
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def send_json(self, status: int, payload, *, pretty: bool = False) -> None:
        if pretty:
            text = json.dumps(payload, ensure_ascii=False, indent=2)
        else:
            text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        self.send_bytes(
            status,
            text.encode("utf-8"),
            "application/json; charset=utf-8",
            {"Cache-Control": "no-store"},
        )

    def send_html(self, status: int, text: str) -> None:
        self.send_bytes(
            status,
            text.encode("utf-8"),
            "text/html; charset=utf-8",
            {"Cache-Control": "no-cache"},
        )

    def send_redirect(self, location: str, status: int = 302) -> None:
        self.send_response(status)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def send_404(self, message: str = "找不到這個頁面，可能是連結過期或路徑打錯。") -> None:
        self.send_html(404, error_page_html(404, "找不到頁面", message))

    def serve_file(self, path: Path) -> None:
        try:
            if not path.is_file():
                return self.send_404()
            data = path.read_bytes()
        except OSError:
            return self.send_404()
        self.send_bytes(
            200, data, guess_type(path), {"Cache-Control": "no-cache"}
        )

    # -- body helpers -------------------------------------------------------

    def read_raw_body(self, limit: int = 256 * 1024) -> bytes:
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            return b""
        try:
            length = int(raw_len)
        except ValueError:
            self.close_connection = True
            raise ApiError(400, "Content-Length 無效")
        if length < 0:
            self.close_connection = True
            raise ApiError(400, "Content-Length 無效")
        if length > limit:
            self.close_connection = True
            raise ApiError(413, f"請求內容過大（上限 {limit} bytes）")
        if not length:
            return b""
        try:
            return self.rfile.read(length)
        except OSError:
            self.close_connection = True
            raise ApiError(400, "讀取請求內容失敗")

    # -- routing ------------------------------------------------------------

    def handle_read(self) -> None:
        try:
            parsed = urlsplit(self.path)
            path = parsed.path
            query = parse_qs(parsed.query, keep_blank_values=True)
            if path == "/":
                return self.serve_file(SITE / "index.html")
            if path == "/api/echo":
                return self.api_echo(query, b"")
            if path.startswith("/api/"):
                return self.api_get(path, query)
            if path == "/favicon.ico":
                return self.serve_file(SITE / "assets" / "favicon.svg")
            if path.startswith("/demos/"):
                return self.serve_demo(path)
            if path == "/source" or path.startswith("/source/"):
                return self.serve_source(path, query)
            target = safe_join(SITE, path.lstrip("/"))
            if target is None:
                return self.send_404("這個路徑不允許存取。")
            if target.is_dir():
                if not path.endswith("/"):
                    return self.send_redirect(path + "/")
                return self.send_404("這個目錄沒有索引頁；請從作品目錄進入。")
            if not target.is_file():
                return self.send_404()
            return self.serve_file(target)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except ApiError as exc:
            self.send_json(exc.status, {"ok": False, "error": exc.message})
        except Exception:
            traceback.print_exc()
            if getattr(self, "path", "").startswith("/api/"):
                self.send_json(500, {"ok": False, "error": "伺服器內部錯誤"})
            else:
                self.send_html(500, error_page_html(500, "伺服器內部錯誤", "請看伺服器終端機的錯誤訊息。"))

    def do_GET(self) -> None:
        self.handle_read()

    def do_HEAD(self) -> None:
        self.handle_read()

    def do_POST(self) -> None:
        self.handle_write()

    def do_PUT(self) -> None:
        self.handle_write()

    def do_PATCH(self) -> None:
        self.handle_write()

    def do_DELETE(self) -> None:
        self.handle_write()

    def handle_write(self) -> None:
        method = self.command
        parsed = urlsplit(self.path)
        path = parsed.path
        try:
            if method not in ("POST", "PUT", "PATCH", "DELETE"):
                raise ApiError(405, "不支援的方法")
            raw = self.read_raw_body()
            if path == "/api/echo":
                return self.api_echo(parse_qs(parsed.query, keep_blank_values=True), raw)
            if not path.startswith("/api/"):
                raise ApiError(405, f"此路徑不支援 {method}")
            if method != "POST":
                raise ApiError(405, "這個 API 僅接受 POST")
            route = API_POST_ROUTES.get(path)
            if route is None:
                raise ApiError(404, "找不到這個 API 端點")
            data = read_json_object(raw)
            status, payload = route(data)
            return self.send_json(status, payload)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except ApiError as exc:
            if path.startswith("/api/"):
                self.send_json(exc.status, {"ok": False, "error": exc.message})
            else:
                self.send_html(
                    exc.status,
                    error_page_html(exc.status, "請求無法處理", exc.message),
                )
        except Exception:
            traceback.print_exc()
            if path.startswith("/api/"):
                self.send_json(500, {"ok": False, "error": "伺服器內部錯誤"})
            else:
                self.send_html(500, error_page_html(500, "伺服器內部錯誤", "請看伺服器終端機的錯誤訊息。"))

    # -- API ----------------------------------------------------------------

    def api_get(self, path: str, query: dict) -> None:
        route = API_GET_ROUTES.get(path)
        if route is None:
            if path.startswith("/api/hw10/"):
                raise ApiError(405, "此 API 僅接受 POST")
            raise ApiError(404, "找不到這個 API 端點")
        status, payload = route(query)
        self.send_json(status, payload)

    def api_echo(self, query: dict, raw: bytes) -> None:
        ctype = self.headers.get("Content-Type", "")
        text = raw.decode("utf-8", errors="replace")
        body_value: object = text
        if text and "json" in ctype.lower():
            try:
                body_value = json.loads(text)
            except json.JSONDecodeError:
                body_value = text
        headers = {k: v for k, v in self.headers.items()}
        payload = {
            "ok": True,
            "service": "hw11-echo",
            "method": self.command,
            "path": urlsplit(self.path).path,
            "query": query,
            "headers": headers,
            "content_type": ctype,
            "body": body_value,
            "content_length": len(raw),
            "time": now_iso(),
        }
        self.send_json(200, payload, pretty=True)

    # -- demos & source -----------------------------------------------------

    def serve_demo(self, path: str) -> None:
        for prefix, root in DEMO_MOUNTS.items():
            base = prefix.rstrip("/")
            if path == base:
                return self.send_redirect(prefix)
            if path.startswith(prefix):
                rest = path[len(prefix):]
                target = safe_join(root, rest)
                if target is None:
                    return self.send_404("這個路徑不允許存取。")
                if target.is_dir():
                    if not path.endswith("/"):
                        return self.send_redirect(path + "/")
                    target = target / "index.html"
                if not target.is_file():
                    return self.send_404()
                return self.serve_file(target)
        return self.send_404("找不到這個展示頁。")

    def serve_source(self, path: str, query: dict) -> None:
        if path == "/source" or path == "/source/":
            target = HOMEWORK
        else:
            target = safe_join(HOMEWORK, path[len("/source/"):])
        if target is None:
            return self.send_404("這個路徑不允許存取。")
        if target.is_dir():
            if path != "/source/" and not path.endswith("/"):
                loc = path + "/"
                if query:
                    loc += "?" + urllib.parse.urlencode(query, doseq=True)
                return self.send_redirect(loc)
            return self.send_html(200, render_source_listing(target, path))
        if not target.is_file():
            return self.send_404()
        if target.name == "README.md" and query.get("raw", ["0"])[0] not in ("1", "true"):
            if target.parent == HOMEWORK:
                return self.send_redirect("/docs/homework.html")
            if target.parent.parent == HOMEWORK and re.fullmatch(r"HW\d+", target.parent.name):
                num = target.parent.name[2:].lower()
                return self.send_redirect(f"/docs/hw{num}.html")
        return self.serve_file(target)


class PortfolioServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------


def lan_ips() -> list[str]:
    ips: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.add(ip)
    except OSError:
        pass
    try:
        probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            probe.connect(("8.8.8.8", 80))
            ip = probe.getsockname()[0]
            if ip and not ip.startswith("127."):
                ips.add(ip)
        finally:
            probe.close()
    except OSError:
        pass
    return sorted(ips, key=lambda ip: (ip.startswith("172."), ip))


def ensure_site_built(force: bool = False) -> None:
    index = SITE / "index.html"
    if force or not index.exists():
        sys.path.insert(0, str(SITE))
        import build  # type: ignore

        build.build()


def open_browser_later(url: str) -> None:
    def _open() -> None:
        time.sleep(0.6)
        try:
            webbrowser.open(url)
        except Exception:
            pass

    threading.Thread(target=_open, daemon=True).start()


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
        except Exception:
            pass

    parser = argparse.ArgumentParser(
        description="HW11 作品總覽：本機／區網伺服器（靜態網站 + 互動 API）"
    )
    parser.add_argument("--host", default=DEFAULT_HOST, help="綁定位址（預設 0.0.0.0，同區網可連）")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help="連接埠（預設 8011）")
    parser.add_argument("--open", action="store_true", help="啟動後自動開啟瀏覽器")
    parser.add_argument("--no-open", action="store_true", help="不要自動開啟瀏覽器")
    parser.add_argument("--build", action="store_true", help="啟動前先重建靜態頁面")
    args = parser.parse_args(argv)

    if not 1 <= args.port <= 65535:
        print("連接埠需在 1–65535 之間", file=sys.stderr)
        return 2

    os.chdir(SITE)
    try:
        ensure_site_built(force=args.build)
    except Exception as exc:
        print(f"無法建立靜態頁面（build.py 失敗）：{exc}", file=sys.stderr)
        traceback.print_exc()
        return 1

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    REQUEST_PORT[0] = args.port

    try:
        httpd = PortfolioServer((args.host, args.port), PortfolioHandler)
    except OSError as exc:
        print(f"無法綁定 {args.host}:{args.port}（{exc}）", file=sys.stderr)
        print("可能已有其他程式使用此連接埠，請改用：python server.py --port 8012", file=sys.stderr)
        return 1

    local_url = f"http://127.0.0.1:{args.port}/"
    lan = lan_ips()
    print("=" * 62)
    print("  HW11 作品總覽伺服器已啟動")
    print("=" * 62)
    print(f"  本機：    {local_url}")
    if args.host in ("0.0.0.0", ""):
        if lan:
            for ip in lan:
                print(f"  區網：    http://{ip}:{args.port}/")
        else:
            print("  區網：    （找不到區網 IP，僅本機可用）")
    elif args.host not in ("127.0.0.1", "localhost"):
        print(f"  區網：    http://{args.host}:{args.port}/")
    print(f"  作品目錄： {local_url}#catalog")
    print("  互動 API： /api/hw01/run、/api/hw02/*、/api/scores、/api/hw10/*")
    print("  停止：    Ctrl+C")
    print("=" * 62)
    print("  小提示：請以伺服器網址開啟頁面；直接雙擊 HTML（file://）僅能閱讀文件。")
    sys.stdout.flush()

    open_target = (
        local_url
        if args.host in ("0.0.0.0", "", "127.0.0.1", "localhost")
        else f"http://{args.host}:{args.port}/"
    )
    should_open = args.open or (
        not args.no_open and os.name == "nt" and os.environ.get("HW11_NO_BROWSER") != "1"
    )
    if should_open and not os.environ.get("CI"):
        open_browser_later(open_target)

    try:
        httpd.serve_forever(poll_interval=0.3)
    except KeyboardInterrupt:
        print("\n正在停止伺服器…")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
