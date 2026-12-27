#!/usr/bin/env python3
"""HW2 app3: 金大校務系統 v1.3 (學生 + 老師 + 管理員期末擴充).

用法:
  python app.py --initdb                 # 重建 school.db + 灌假資料
  python app.py --serve [PORT]           # 開網頁, 預設 8080, 只聽 127.0.0.1
  python app.py --demo-out index.html    # 產生靜態展示頁
  python app.py --version / --help
"""
import argparse
import html
import json
import os
import urllib.parse
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer

import school

VERSION = "1.3.0"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "school.db")
HOME_BY_ROLE = {"student": "/courses", "teacher": "/teaching",
                "admin": "/addcourse"}


def current_sid(handler):
    cookie = handler.headers.get("Cookie", "")
    c = SimpleCookie()
    try:
        c.load(cookie)
    except Exception:
        return ""
    return c["sid"].value if "sid" in c else ""


def esc(value):
    return html.escape(str(value if value is not None else ""))


def nav_for(role):
    base = "<a class='logout' href='/logout'>登出</a>"
    if role == "teacher":
        return ("<nav><a class='teaching' href='/teaching'>我的開課</a>"
                "<a class='teacher' href='/teacher'>教師中心</a>"
                "<a class='profile' href='/profile'>個人資料</a>"
                + base + "</nav><hr>")
    if role == "admin":
        return ("<nav><a class='addcourse' href='/addcourse'>開課管理</a>"
                "<a class='courses' href='/courses'>課程一覽</a>"
                "<a class='requests' href='/requests'>申請審核</a>"
                "<a class='profile' href='/profile'>個人資料</a>"
                + base + "</nav><hr>")
    return ("<nav><a class='courses' href='/courses'>課程</a>"
            "<a class='schedule' href='/schedule'>我的課表</a>"
            "<a class='grades' href='/grades'>我的成績</a>"
            "<a class='student' href='/student'>學習中心</a>"
            "<a class='profile' href='/profile'>個人資料</a>"
            + base + "</nav><hr>")


def send_html(handler, body, status=200, extra_headers=None, role="student"):
    data = ("<!doctype html><html lang='zh-Hant'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>金大校務系統 v1.3</title>"
            "<style>body{font-family:sans-serif;max-width:1080px;margin:24px auto;"
            "padding:0 16px;background:#f7f9fc;line-height:1.55}"
            "table{border-collapse:collapse;width:100%;background:#fff;margin:8px 0}"
            "td,th{border:1px solid #ccc;padding:6px 8px;font-size:14px;vertical-align:top}"
            "th{background:#eef2f7}"
            "nav{background:#1a56db;padding:10px 12px;border-radius:8px}"
            "nav a{display:inline-block;margin-right:8px;padding:6px 14px;"
            "border-radius:6px;color:#fff;text-decoration:none;font-weight:bold}"
            "nav a.courses{background:#0b9e4b}nav a.schedule{background:#e67e0e}"
            "nav a.grades{background:#7c3aed}nav a.logout{background:#c0392b}"
            "nav a.teaching{background:#0e7490}nav a.addcourse{background:#4f46e5}"
            "nav a.student,nav a.teacher,nav a.profile,nav a.requests"
            "{background:#334155}"
            ".msg{color:#b00;font-weight:bold}.ok{color:#067647}"
            "section{background:#fff;border:1px solid #d7dee8;border-radius:10px;"
            "padding:14px 16px;margin:14px 0}"
            "h2{margin-top:20px}h3{margin:14px 0 6px}"
            "form.inline{display:inline-block;margin:2px 4px 2px 0}"
            "form.quick{display:inline-block;margin:2px 4px 2px 0}"
            "input,select,textarea{padding:4px 6px;margin:2px 0}"
            "textarea{width:100%;box-sizing:border-box}"
            "button{padding:4px 10px;cursor:pointer}"
            ".badge{display:inline-block;padding:1px 7px;border-radius:9px;"
            "background:#e2e8f0;font-size:12px}.badge.ok{background:#dcfce7;color:#166534}"
            ".badge.warn{background:#fee2e2;color:#991b1b}"
            ".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}"
            ".muted{color:#64748b}</style>"
            "</head><body>"
            + nav_for(role) + body + "</body></html>")
    raw = data.encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "text/html; charset=utf-8")
    handler.send_header("Content-Length", str(len(raw)))
    for k, v in (extra_headers or {}).items():
        handler.send_header(k, v)
    handler.end_headers()
    handler.wfile.write(raw)


def login_page(msg=""):
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    role_label = {"student": "學生", "teacher": "老師", "admin": "管理員"}
    quick = []
    for uid, name, password, role in school.SEED_USERS:
        quick.append(
            "<form class='quick' method='post' action='/login'>"
            "<input type='hidden' name='uid' value='%s'>"
            "<input type='hidden' name='password' value='%s'>"
            "<button>%s %s（%s）</button></form>"
            % (esc(uid), esc(password), esc(role_label.get(role, role)),
               esc(uid), esc(name)))
    return ("<h2>金大校務系統 v1.3 登入</h2>" + m +
            "<form method='post' action='/login'>"
            "帳號 <input name='uid' value='s001'> 密碼 "
            "<input type='password' name='password' value='1234'>"
            "<button>登入</button></form>"
            "<p>展示帳號：學生 s001/s002/s003（密碼 1234）；"
            "老師 t001/t002/t003（密碼 1234）；管理員 admin（密碼 admin123）</p>"
            "<h3>展示帳號快速登入（手選角色帳號）</h3>"
            + "".join(quick) +
            "<p>學生與老師登入後會看到不同導覽與功能：學生有選課、成績、"
            "出缺席、財務補助、LMS 與行政申請；老師有授課、加簽審核、"
            "課綱、評量回饋、點名、成績、補助審核與教材作業管理。</p>")


def badge(text, kind=""):
    return "<span class='badge %s'>%s</span>" % (esc(kind), esc(text))


def msg_html(msg, ok=False):
    if not msg:
        return ""
    return "<p class='%s'>%s</p>" % ("ok" if ok else "msg", esc(msg))


def hidden(op, **fields):
    parts = ["<input type='hidden' name='op' value='%s'>" % esc(op)]
    for key, value in fields.items():
        parts.append("<input type='hidden' name='%s' value='%s'>" % (
            esc(key), esc(value)))
    return "".join(parts)


def course_options(db, selected=""):
    out = []
    for c in school.list_courses(db):
        sel = " selected" if c["id"] == selected else ""
        out.append("<option value='%s'%s>%s %s</option>" % (
            esc(c["id"]), sel, esc(c["id"]), esc(c["name"])))
    return "".join(out)


def student_options():
    return "".join(
        "<option value='%s'>%s %s</option>" % (esc(u[0]), esc(u[0]), esc(u[1]))
        for u in school.SEED_USERS if u[3] == "student")


def courses_page(db, sid, msg="", keyword="", dept="", can_select=True):
    rows = school.list_courses(db, keyword, dept)
    depts = school.list_depts(db)
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    q = html.escape(keyword)
    opts = "<option value=''>全部科系</option>" + "".join(
        "<option value='%s'%s>%s</option>" % (
            html.escape(d), " selected" if d == dept else "", html.escape(d))
        for d in depts)
    h = ["<h2>課程查詢 / 選課 (學號:%s)</h2>" % html.escape(sid), m,
         "<form method='get' action='/courses'>"
         "<select name='dept' onchange='this.form.submit()'>%s</select> "
         "<input name='q' value='%s' placeholder='課號/課名/老師'>"
         "<button>搜尋</button></form>" % (opts, q),
         "<table><tr><th>課號</th><th>科系</th><th>課名</th><th>老師</th><th>學分</th>"
         "<th>時間</th><th>已選/上限</th><th>操作</th></tr>"]
    for c in rows:
        if can_select:
            act = ("<form style='display:inline' method='post' action='/select'>"
                   "<input type='hidden' name='course_id' value='%s'>"
                   "<button>加選</button></form> "
                   "<form style='display:inline' method='post' action='/drop'>"
                   "<input type='hidden' name='course_id' value='%s'>"
                   "<button>退選</button></form> "
                   "<a href='/syllabus?course=%s'>課綱</a>"
                   % (html.escape(c["id"]), html.escape(c["id"]),
                      urllib.parse.quote(c["id"])))
        else:
            act = "<a href='/syllabus?course=%s'>課綱</a>" % urllib.parse.quote(c["id"])
        h.append("<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
                 "<td>%s</td>"
                 "<td>%s/%s</td><td>%s</td></tr>" % (
                     html.escape(c["id"]), html.escape(c["dept"]),
                     html.escape(c["name"]),
                     html.escape(c["teacher"]), c["credits"],
                     html.escape(c["time_slot"]), c["enrolled"], c["capacity"],
                     act))
    h.append("</table>")
    return "".join(h)


def schedule_page(db, sid, msg=""):
    rows = school.get_schedule(db, sid)
    total = sum(r["credits"] for r in rows)
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    h = ["<h2>我的課表 (學號:%s, 共 %d 學分)</h2>" % (html.escape(sid), total), m,
         "<table><tr><th>課號</th><th>課名</th><th>學分</th><th>時間</th>"
         "<th>操作</th></tr>"]
    for c in rows:
        h.append("<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>"
                 "<form method='post' action='/drop'>"
                 "<input type='hidden' name='course_id' value='%s'>"
                 "<button>退選</button></form></td></tr>" % (
                     html.escape(c["id"]), html.escape(c["name"]),
                     c["credits"], html.escape(c["time_slot"]),
                     html.escape(c["id"])))
    h.append("</table>")
    return "".join(h)


def grades_page(db, sid):
    rows = school.get_grades(db, sid)
    avg, gpa, n = school.calc_gpa(db, sid)
    h = ["<h2>我的成績 (學號:%s)</h2>" % html.escape(sid)]
    if n:
        h.append("<p>已登分 %d 門, 學分加權平均 %s 分, GPA %s</p>"
                 % (n, avg, gpa))
    else:
        h.append("<p>尚無登分紀錄</p>")
    h.append("<table><tr><th>課號</th><th>科系</th><th>課名</th><th>學分</th>"
             "<th>分數</th><th>等第</th></tr>")
    for r in rows:
        sc = "尚未登分" if r["score"] is None else str(r["score"])
        pt = "-" if r["score"] is None else str(school.score_to_point(r["score"]))
        h.append("<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
                 "<td>%s</td></tr>" % (
                     html.escape(r["id"]), html.escape(r["dept"]),
                     html.escape(r["name"]), r["credits"], sc, pt))
    h.append("</table>")
    return "".join(h)


def teaching_page(db, user, msg=""):
    rows = school.teacher_courses(db, user["name"])
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    h = ["<h2>我的開課 (老師:%s)</h2>" % html.escape(user["name"]), m,
         "<table><tr><th>課號</th><th>科系</th><th>課名</th><th>學分</th>"
         "<th>時間</th><th>已選/上限</th><th>登分</th></tr>"]
    for c in rows:
        h.append("<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
                 "<td>%s/%s</td>"
                 "<td><a href='/gradebook?course=%s'>點名登分</a></td></tr>" % (
                     html.escape(c["id"]), html.escape(c["dept"]),
                     html.escape(c["name"]), c["credits"],
                     html.escape(c["time_slot"]), c["enrolled"], c["capacity"],
                     urllib.parse.quote(c["id"])))
    h.append("</table>")
    return "".join(h)


def gradebook_page(db, course_id, msg=""):
    roster = school.course_roster(db, course_id)
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    h = ["<h2>點名登分 (%s)</h2>" % html.escape(course_id), m,
         "<table><tr><th>學號</th><th>姓名</th><th>目前分數</th><th>登分</th></tr>"]
    for r in roster:
        sc = "尚未登分" if r["score"] is None else str(r["score"])
        h.append("<tr><td>%s</td><td>%s</td><td>%s</td><td>"
                 "<form method='post' action='/setscore'>"
                 "<input type='hidden' name='course_id' value='%s'>"
                 "<input type='hidden' name='student_id' value='%s'>"
                 "<input name='score' size='4' placeholder='0~100'>"
                 "<button>送出</button></form></td></tr>" % (
                     html.escape(r["student_id"]),
                     html.escape(r["student_name"]), sc,
                     html.escape(course_id),
                     html.escape(r["student_id"])))
    if not roster:
        h.append("<tr><td colspan='4'>尚無學生選此課程</td></tr>")
    h.append("</table>")
    return "".join(h)


def addcourse_page(db, msg=""):
    depts = school.list_depts(db)
    opts = "".join("<option>%s</option>" % html.escape(d) for d in depts)
    m = "<p class='msg'>%s</p>" % html.escape(msg) if msg else ""
    return ("<h2>開課管理 (管理員)</h2>" + m +
            "<form method='post' action='/addcourse'>"
            "課號 <input name='course_id'> "
            "科系 <select name='dept'>%s</select><br>"
            "課名 <input name='name'> 老師 <input name='teacher'><br>"
            "學分 <input name='credits' size='3' value='3'> "
            "上限 <input name='capacity' size='4' value='30'> "
            "時間 <input name='time_slot' size='6' placeholder='一34'><br>"
            "<button>新增課程</button></form>" % opts)


def syllabus_page(db, cid, msg=""):
    course = school.get_syllabus(db, cid)
    body = ["<h2>課程課綱：%s</h2>" % esc(cid), msg_html(msg)]
    if not course:
        body.append("<p class='muted'>此課程尚未上傳課綱。</p>")
    else:
        body.append(
            "<section><h3>%s %s</h3>"
            "<p><strong>課程簡介：</strong>%s</p>"
            "<p><strong>教學目標：</strong>%s</p>"
            "<p><strong>評量方式：</strong>%s</p>"
            "<p><strong>課程進度：</strong>%s</p>"
            "<p><strong>教材：</strong>%s</p>"
            "<p class='muted'>更新者：%s，更新時間：%s</p></section>"
            % (esc(cid), esc(course.get("course_name", "")),
               esc(course["description"]), esc(course["objectives"]),
               esc(course["grading"]), esc(course["schedule"]),
               esc(course["materials"]), esc(course["updated_by"]),
               esc(course["updated_at"])))
    return "".join(body)


def profile_page(db, user, msg="", ok=False):
    p = school.get_profile(db, user["id"])
    role_label = {"student": "學生", "teacher": "教師", "admin": "管理員"}.get(
        user["role"], user["role"])
    class_part = ""
    if p.get("class_name") or p.get("department"):
        class_part = "<p>班級：%s ／ 系所：%s ／ 入學年：%s</p>" % (
            esc(p["class_name"] or "-"), esc(p["department"] or "-"),
            esc(p["enrollment_year"] or "-"))
    return ("<h2>個人資料 (%s %s)</h2>" % (esc(role_label), esc(user["name"])) +
            msg_html(msg, ok) +
            "<section><p>帳號：%s ／ 姓名：%s</p>%s"
            "<form method='post' action='/action'>"
            "<input type='hidden' name='op' value='update_profile'>"
            "Email：<input name='email' value='%s' size='30'><br>"
            "電話：<input name='phone' value='%s' size='20'><br>"
            "地址：<input name='address' value='%s' size='50'><br>"
            "<button>更新個人資料</button></form></section>"
            % (esc(user["id"]), esc(user["name"]), class_part,
               esc(p["email"]), esc(p["phone"]), esc(p["address"])))


def student_page(db, user, msg="", ok=False):
    d = school.student_dashboard(db, user["id"])
    sid = user["id"]
    ev_courses = {e["course_id"] for e in d["evaluations"]}
    enrolled_ids = {c["id"] for c in d["schedule"]}

    sched_rows = "".join(
        "<tr><td><code>%s</code></td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
        "<td><a href='/syllabus?course=%s'>看課綱</a></td></tr>"
        % (esc(c["id"]), esc(c["name"]), esc(c["teacher"]),
           esc(c["time_slot"]), esc(c["credits"]), urllib.parse.quote(c["id"]))
        for c in d["schedule"])
    eval_forms = []
    for c in d["schedule"]:
        if c["id"] in ev_courses:
            ev = [e for e in d["evaluations"] if e["course_id"] == c["id"]][0]
            eval_forms.append(
                "<p>%s：已填評量 %s 分「%s」</p>" % (
                    esc(c["id"]), int(ev["rating"]), esc(ev["comment"])))
        else:
            eval_forms.append(
                "<form method='post' action='/action' style='margin:4px 0'>"
                + hidden("submit_evaluation", course_id=c["id"]) +
                "%s 期末教學評量：<select name='rating'>"
                "<option value='5'>5 非常滿意</option><option value='4'>4 滿意</option>"
                "<option value='3'>3 普通</option><option value='2'>2 不滿意</option>"
                "<option value='1'>1 非常不滿意</option></select> "
                "<input name='comment' placeholder='回饋意見（可留空）' size='32'>"
                "<button>送出評量</button></form>" % esc(c["id"]))
    add_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["course_id"]), esc(r["course_name"]), esc(r["status"]),
            esc(r["review_note"]))
        for r in d["add_requests"])
    grade_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(g["id"]), esc(g["name"]), esc(g["credits"]),
            "-" if g["score"] is None else esc(g["score"]),
            "-" if g["score"] is None else esc(school.score_to_point(g["score"])))
        for g in d["grades"])
    rank = d["rank"]
    grad = d["graduation"]
    att_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(a["date"]), esc(a["course_name"]), esc(a["status"]),
            esc(a["note"]), esc(a["recorded_by"]))
        for a in d["attendance"])
    leave_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
        % (esc(r["date"]), esc(r["course_name"]), esc(r["reason"]),
           esc(r["status"]), esc(r["review_note"]), esc(r["reviewed_by"]))
        for r in d["leave_requests"])
    life_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["date"]), "獎勵" if r["kind"] == "reward" else "懲處",
            esc(r["title"]), esc(r["points"]), esc(r["detail"]))
        for r in d["life_records"])
    dorm_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["semester"]), esc(r["building"]), esc(r["status"]),
            esc(r["review_note"]))
        for r in d["dorm_applications"])
    park_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["vehicle_type"]), esc(r["plate"]), esc(r["status"]),
            esc(r["review_note"]))
        for r in d["parking_applications"])
    bill_rows = []
    for b in d["bills"]:
        act = ""
        if b["status"] == "unpaid":
            act = ("<form method='post' action='/action'>" +
                   hidden("pay_bill", bill_id=b["id"]) +
                   "<button>繳費</button></form>")
        bill_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
            "<td>%s</td></tr>" % (
                esc(b["semester"]), esc(b["item"]), esc(b["amount"]),
                esc(b["due_date"]), esc(b["status"]), esc(b["paid_at"]), act))
    loan_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["semester"]), esc(r["amount"]), esc(r["status"]),
            esc(r["created_at"]), esc(r["review_note"]))
        for r in d["loans"])
    sch_rows = []
    for s in d["scholarships"]:
        status = s["application_status"] or "未申請"
        sch_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(s["id"]), esc(s["name"]), esc(s["amount"]),
               esc(s["deadline"]), esc(status), esc(s["requirement"])))
    mat_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(m["course_id"]), esc(m["course_name"]), esc(m["title"]),
            esc(m["kind"]), esc(m["content"]))
        for m in d["materials"])
    assignment_rows = []
    for a in d["assignments"]:
        submitted = a["submission_id"] is not None
        status = ("已繳交" if submitted else "未繳交")
        if a["score"] is not None:
            status = "已批改 %s 分" % a["score"]
        form = ("<form method='post' action='/action' style='margin:4px 0'>" +
                hidden("submit_assignment", assignment_id=a["assignment_id"]) +
                "<textarea name='content' rows='2' placeholder='輸入作業內容'>%s</textarea>"
                "<button>%s</button></form>" % (
                    esc(a["submission_content"] or ""),
                    "重新繳交" if submitted else "繳交作業"))
        assignment_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
            "<td>%s</td></tr>" % (
                esc(a["course_id"]), esc(a["title"]), esc(a["due_date"]),
                esc(status), esc(a["feedback"]), form))
    ann_rows = "".join(
        "<li><strong>%s</strong>（%s，%s）<br>%s</li>" % (
            esc(a["title"]), esc(a["author"]), esc(a["created_at"]),
            esc(a["content"]))
        for a in d["announcements"])
    sr_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["request_type"]), esc(r["detail"]), esc(r["status"]),
            esc(r["reply"]), esc(r["created_at"]))
        for r in d["service_requests"])

    body = f"""
<h2>學習中心 — {esc(user['name'])}（{esc(sid)}）</h2>
{msg_html(msg, ok)}
<div class="grid">
  <div><strong>GPA</strong><br>{esc(d['gpa'] if d['gpa'] is not None else '—')}</div>
  <div><strong>加權平均</strong><br>{esc(d['avg'] if d['avg'] is not None else '—')}</div>
  <div><strong>班排名</strong><br>{esc(str(rank['rank']) + ' / ' + str(rank['total']) if rank['rank'] else '—')}</div>
  <div><strong>畢業學分</strong><br>{esc(grad['passed'])} / {esc(grad['required'])}（剩 {esc(grad['remaining'])}）</div>
</div>

<section id="courses">
<h3>一、課務與選課</h3>
<p>本學期選課：{len(d['schedule'])} 門，{d['credits']} / {d['max_credits']} 學分。</p>
<table><tr><th>課號</th><th>課名</th><th>老師</th><th>時間</th><th>學分</th><th>課綱</th></tr>
{sched_rows or '<tr><td colspan="6">尚未選課</td></tr>'}</table>
<h4>加選與加簽申請</h4>
<p><a href="/courses">前往課程目錄加選／退選</a></p>
<form method="post" action="/action">
{hidden('request_add')}
課程 <select name="course_id">{course_options(db)}</select>
理由 <input name="reason" size="40" placeholder="例如：專題需要、衝堂請老師加簽">
<button>送出加簽申請</button></form>
<table><tr><th>課號</th><th>課名</th><th>狀態</th><th>審核備註</th></tr>
{add_rows or '<tr><td colspan="4">尚無加簽申請</td></tr>'}</table>
<h4>期末教學評量</h4>
{''.join(eval_forms) or '<p class="muted">尚未選課，無可評量課程。</p>'}
</section>

<section id="academics">
<h3>二、成績與學籍</h3>
<table><tr><th>課號</th><th>課名</th><th>學分</th><th>分數</th><th>等第</th></tr>
{grade_rows or '<tr><td colspan="5">尚無成績紀錄</td></tr>'}</table>
<p>已通過學分：{esc(grad['passed'])}／{esc(grad['required'])}（{esc(grad['rate'])}%）；修課中 {esc(grad['in_progress'])} 學分，未及格 {esc(grad['failed'])} 學分。</p>
<h4>學籍與證件申請</h4>
<form method="post" action="/action">
{hidden('service_request')}
項目 <select name="request_type">
<option>在學證明</option><option>成績單</option><option>轉系</option>
<option>輔系</option><option>休學</option><option>復學</option>
<option>退學</option><option>其他</option></select>
<textarea name="detail" rows="2" placeholder="申請說明"></textarea>
<button>送出申請</button></form>
<table><tr><th>項目</th><th>說明</th><th>狀態</th><th>回覆</th><th>時間</th></tr>
{sr_rows or '<tr><td colspan="5">尚無行政申請</td></tr>'}</table>
</section>

<section id="life">
<h3>三、出缺席與生活</h3>
<p>出缺席統計：出席 {esc(d['attendance_summary']['present'])}、遲到 {esc(d['attendance_summary']['late'])}、缺席 {esc(d['attendance_summary']['absent'])}、請假 {esc(d['attendance_summary']['leave'])}；到課率 {esc(d['attendance_summary']['present_rate'] if d['attendance_summary']['present_rate'] is not None else '—')}%</p>
<table><tr><th>日期</th><th>課程</th><th>狀態</th><th>備註</th><th>登記老師</th></tr>
{att_rows or '<tr><td colspan="5">尚無出缺席紀錄</td></tr>'}</table>
<h4>請假申請</h4>
<form method="post" action="/action">
{hidden('apply_leave')}
課程 <select name="course_id">{''.join("<option value='%s'>%s %s</option>" % (esc(c['id']), esc(c['id']), esc(c['name'])) for c in d['schedule']) or '<option value="">（尚未選課）</option>'}</select>
日期 <input type="date" name="date"> 原因 <input name="reason" size="36">
<button>送出請假</button></form>
<table><tr><th>日期</th><th>課程</th><th>原因</th><th>狀態</th><th>備註</th><th>審核者</th></tr>
{leave_rows or '<tr><td colspan="6">尚無請假申請</td></tr>'}</table>
<h4>獎懲與生活紀錄</h4>
<table><tr><th>日期</th><th>類型</th><th>標題</th><th>加減分</th><th>說明</th></tr>
{life_rows or '<tr><td colspan="5">尚無生活紀錄</td></tr>'}</table>
<div class="grid">
<div><h4>住宿申請</h4>
<form method="post" action="/action">{hidden('apply_dorm')}
學期 <input name="semester" placeholder="114-2" size="8">
棟別 <input name="building" placeholder="男生宿舍 A 棟" size="14">
理由 <input name="reason" size="20"><button>申請住宿</button></form>
<table><tr><th>學期</th><th>棟別</th><th>狀態</th><th>備註</th></tr>
{dorm_rows or '<tr><td colspan="4">尚無申請</td></tr>'}</table></div>
<div><h4>停車證申請</h4>
<form method="post" action="/action">{hidden('apply_parking')}
車種 <select name="vehicle_type"><option>機車</option><option>汽車</option><option>腳踏車</option></select>
車牌 <input name="plate" size="12"><button>申請停車證</button></form>
<table><tr><th>車種</th><th>車牌</th><th>狀態</th><th>備註</th></tr>
{park_rows or '<tr><td colspan="4">尚無申請</td></tr>'}</table></div>
</div>
</section>

<section id="finance">
<h3>四、財務與補助</h3>
<table><tr><th>學期</th><th>項目</th><th>金額</th><th>期限</th><th>狀態</th><th>繳費時間</th><th>操作</th></tr>
{''.join(bill_rows) or '<tr><td colspan="7">尚無繳費單</td></tr>'}</table>
<div class="grid">
<div><h4>助學貸款</h4>
<form method="post" action="/action">{hidden('apply_loan')}
學期 <input name="semester" placeholder="114-2" size="8">
金額 <input name="amount" type="number" min="1" value="30000" size="8">
<input type="hidden" name="note" value=""><button>申請助學貸款</button></form>
<table><tr><th>學期</th><th>金額</th><th>狀態</th><th>申請時間</th><th>備註</th></tr>
{loan_rows or '<tr><td colspan="5">尚無貸款申請</td></tr>'}</table></div>
<div><h4>獎助學金</h4>
<form method="post" action="/action">{hidden('apply_scholarship')}
獎助學金 <select name="scholarship_id">{''.join("<option value='%s'>%s %s</option>" % (esc(s['id']), esc(s['id']), esc(s['name'])) for s in d['scholarships'])}</select>
<input name="statement" size="30" placeholder="申請自述"><button>申請</button></form>
<table><tr><th>代號</th><th>名稱</th><th>金額</th><th>截止</th><th>申請狀態</th><th>條件</th></tr>
{''.join(sch_rows) or '<tr><td colspan="6">尚無獎助學金</td></tr>'}</table></div>
</div>
</section>

<section id="lms">
<h3>五、數位學習 LMS</h3>
<h4>教材與公告</h4>
<table><tr><th>課號</th><th>課程</th><th>標題</th><th>類型</th><th>內容</th></tr>
{mat_rows or '<tr><td colspan="5">尚無教材</td></tr>'}</table>
<h4>作業</h4>
<table><tr><th>課號</th><th>作業</th><th>截止</th><th>狀態</th><th>批改回饋</th><th>繳交</th></tr>
{''.join(assignment_rows) or '<tr><td colspan="6">尚無作業</td></tr>'}</table>
</section>

<section id="admin">
<h3>六、一般行政與公告</h3>
<h4>公告</h4><ul>{ann_rows or '<li>目前沒有公告</li>'}</ul>
<p><a href="/profile">前往個人資料維護</a></p>
</section>
"""
    return body


def teacher_page(db, user, msg="", ok=False):
    d = school.teacher_dashboard(db, user["id"])
    courses = d["courses"]
    course_ids = {c["id"] for c in courses}
    course_opts = "".join(
        "<option value='%s'>%s %s</option>" % (esc(c["id"]), esc(c["id"]), esc(c["name"]))
        for c in courses)
    course_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s/%s</td>"
        "<td><a href='/gradebook?course=%s'>點名登分</a></td></tr>" % (
            esc(c["id"]), esc(c["dept"]), esc(c["name"]), esc(c["time_slot"]),
            esc(c["enrolled"]), esc(c["capacity"]), urllib.parse.quote(c["id"]))
        for c in courses)
    stat_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
        % (esc(s["course_id"]), esc(s["course_name"]), esc(s["roster_count"]),
           esc(s["graded_count"]), esc(s["avg_score"] if s["avg_score"] is not None else "—"),
           esc(s["pass_count"]), esc(s["evaluation_count"]),
           esc(s["evaluation_avg"] if s["evaluation_avg"] is not None else "—"))
        for s in d["course_stats"])
    syl_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(s["course_id"]), esc(s["description"]), esc(s["grading"]),
            esc(s["updated_by"]), esc(s["updated_at"]))
        for s in d["syllabi"])
    ev_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(e["course_id"]), esc(e["course_name"]), esc(e["student_name"]),
            esc(e["rating"]), esc(e["comment"]))
        for e in d["evaluations"])
    add_rows = []
    for r in d["add_requests"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_add", req_id=r["id"]) +
                "<input name='note' placeholder='審核備註' size='10'>"
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        add_rows.append(
            "<tr><td>%s</td><td>%s %s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(r["student_id"]), esc(r["student_name"]), esc(r["course_id"]),
               esc(r["reason"]), esc(r["status"]), esc(r["review_note"]), form))
    leave_rows = []
    for r in d["leave_requests"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_leave", leave_id=r["id"]) +
                "<input name='note' placeholder='備註' size='8'>"
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        leave_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(r["date"]), esc(r["student_id"]), esc(r["student_name"]),
               esc(r["reason"]), esc(r["status"]), form))
    att_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(a["date"]), esc(a["course_id"]), esc(a["student_id"]),
            esc(a["student_name"] or ""), esc(a["status"]), esc(a["note"]))
        for a in d["attendance_records"])
    sch_rows = []
    for r in d["scholarship_apps"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_scholarship", app_id=r["id"]) +
                "<input name='note' placeholder='備註' size='8'>"
                "<button name='approve' value='1'>推薦核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        sch_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(r["student_id"]), esc(r["student_name"]),
               esc(r["scholarship_name"]), esc(r["amount"]),
               esc(r["status"]), form))
    mat_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(m["course_id"]), esc(m["title"]), esc(m["kind"]),
            esc(m["content"]), esc(m["created_at"]))
        for m in d["materials"])
    assign_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(a["id"]), esc(a["course_id"]), esc(a["title"]),
            esc(a["due_date"]), esc(a["submission_count"]))
        for a in d["assignments"])
    sub_rows = []
    for s in d["submissions"]:
        sub_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s %s</td><td>%s</td><td>%s</td><td>"
            "<form method='post' action='/action' style='display:inline'>%s"
            "<input name='score' type='number' min='0' max='100' value='%s' size='5'>"
            "<input name='feedback' placeholder='回饋' size='14' value='%s'>"
            "<button>批改</button></form></td></tr>" % (
                esc(s["assignment_title"]), esc(s["course_name"]),
                esc(s["student_id"]), esc(s["student_name"]),
                esc(s["content"]), "已批改 %s 分" % s["score"] if s["score"] is not None else "未批改",
                hidden("grade_submission", submission_id=s["id"]),
                esc(s["score"] if s["score"] is not None else ""),
                esc(s["feedback"])))
    ann_rows = "".join(
        "<li><strong>%s</strong>（%s，%s）<br>%s</li>" % (
            esc(a["title"]), esc(a["author"]), esc(a["created_at"]),
            esc(a["content"]))
        for a in d["announcements"][:10])
    loan_rows = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
            esc(r["student_id"]), esc(r["student_name"]), esc(r["amount"]),
            esc(r["status"]))
        for r in d["loans"])

    body = f"""
<h2>教師中心 — {esc(user['name'])}（{esc(user['id'])}）</h2>
{msg_html(msg, ok)}
<p class="muted">此介面只顯示老師端功能；學生帳號登入看不到這裡，老師也不能進入學生的學習中心。</p>

<section id="courses">
<h3>一、課務與選課</h3>
<table><tr><th>課號</th><th>系所</th><th>課名</th><th>時間</th><th>選課人數</th><th>登分</th></tr>
{course_rows or '<tr><td colspan="6">目前無任教課程</td></tr>'}</table>
<h4>上傳／更新課綱</h4>
<form method="post" action="/action">
{hidden('upload_syllabus')}
課程 <select name="course_id">{course_opts or '<option value="">（無課程）</option>'}</select><br>
課程簡介 <textarea name="description" rows="2"></textarea>
教學目標 <textarea name="objectives" rows="2"></textarea>
評量方式 <input name="grading" size="40">
課程進度 <textarea name="schedule" rows="2"></textarea>
教材 <input name="materials" size="48">
<button>儲存課綱</button></form>
<table><tr><th>課號</th><th>簡介</th><th>評量</th><th>更新者</th><th>更新時間</th></tr>
{syl_rows or '<tr><td colspan="5">尚未上傳課綱</td></tr>'}</table>
<h4>加簽審核</h4>
<table><tr><th>學生</th><th>課程</th><th>理由</th><th>狀態</th><th>審核備註</th><th>動作</th></tr>
{''.join(add_rows) or '<tr><td colspan="6">尚無加簽申請</td></tr>'}</table>
<h4>教學評量回饋</h4>
<table><tr><th>課號</th><th>課程</th><th>學生</th><th>評分</th><th>回饋</th></tr>
{ev_rows or '<tr><td colspan="5">尚無評量回饋</td></tr>'}</table>
</section>

<section id="grades">
<h3>二、成績與學籍</h3>
<table><tr><th>課號</th><th>課程</th><th>選課</th><th>已登分</th><th>平均</th><th>及格</th><th>評量數</th><th>評量平均</th></tr>
{stat_rows or '<tr><td colspan="8">尚無課程統計</td></tr>'}</table>
<p><a href="/teaching">前往我的開課與點名登分</a></p>
</section>

<section id="life">
<h3>三、出缺席與生活</h3>
<h4>登記出缺席</h4>
<form method="post" action="/action">
{hidden('record_attendance')}
課程 <select name="course_id">{course_opts or '<option value="">（無課程）</option>'}</select>
學生 <select name="student_id">{student_options()}</select>
日期 <input type="date" name="date">
狀態 <select name="status"><option value="present">出席</option>
<option value="absent">缺席</option><option value="late">遲到</option>
<option value="leave">請假</option></select>
備註 <input name="note" size="18"><button>登記</button></form>
<table><tr><th>日期</th><th>課程</th><th>學生</th><th>姓名</th><th>狀態</th><th>備註</th></tr>
{att_rows or '<tr><td colspan="6">尚無出缺席資料</td></tr>'}</table>
<h4>請假審核</h4>
<table><tr><th>日期</th><th>學生</th><th>姓名</th><th>原因</th><th>狀態</th><th>動作</th></tr>
{''.join(leave_rows) or '<tr><td colspan="6">尚無請假申請</td></tr>'}</table>
<h4>登錄生活紀錄</h4>
<form method="post" action="/action">
{hidden('add_life')}
學生 <select name="student_id">{student_options()}</select>
類型 <select name="kind"><option value="reward">獎勵</option><option value="penalty">懲處</option></select>
標題 <input name="title" size="20">說明 <input name="detail" size="26">
加減分 <input name="points" type="number" value="1" min="-100" max="100" size="4">
日期 <input type="date" name="date"><button>新增</button></form>
</section>

<section id="finance">
<h3>四、財務與補助</h3>
<h4>獎助學金推薦審核</h4>
<table><tr><th>學生</th><th>姓名</th><th>獎助學金</th><th>金額</th><th>狀態</th><th>審核</th></tr>
{''.join(sch_rows) or '<tr><td colspan="6">尚無獎助學金申請</td></tr>'}</table>
<h4>學生助學貸款申請（參考）</h4>
<table><tr><th>學生</th><th>姓名</th><th>金額</th><th>狀態</th></tr>
{loan_rows or '<tr><td colspan="4">尚無貸款申請</td></tr>'}</table>
</section>

<section id="lms">
<h3>五、數位學習 LMS</h3>
<h4>上傳教材</h4>
<form method="post" action="/action">
{hidden('add_material')}
課程 <select name="course_id">{course_opts or '<option value="">（無課程）</option>'}</select>
標題 <input name="title" size="24">類型 <input name="kind" value="講義" size="8">
內容 <input name="content" size="42"><button>新增教材</button></form>
<table><tr><th>課號</th><th>標題</th><th>類型</th><th>內容</th><th>建立時間</th></tr>
{mat_rows or '<tr><td colspan="5">尚無教材</td></tr>'}</table>
<h4>建立作業</h4>
<form method="post" action="/action">
{hidden('create_assignment')}
課程 <select name="course_id">{course_opts or '<option value="">（無課程）</option>'}</select>
標題 <input name="title" size="22">截止 <input name="due_date" placeholder="2027-01-05" size="10">
說明 <input name="description" size="36"><button>建立作業</button></form>
<table><tr><th>編號</th><th>課號</th><th>標題</th><th>截止</th><th>繳交數</th></tr>
{assign_rows or '<tr><td colspan="5">尚無作業</td></tr>'}</table>
<h4>作業批改</h4>
<table><tr><th>作業</th><th>課程</th><th>學生</th><th>內容</th><th>狀態</th><th>批改</th></tr>
{''.join(sub_rows) or '<tr><td colspan="6">尚無作業繳交</td></tr>'}</table>
</section>

<section id="admin">
<h3>六、一般行政與公告</h3>
<h4>發布公告</h4>
<form method="post" action="/action">
{hidden('post_announcement')}
標題 <input name="title" size="24">對象 <select name="audience"><option value="all">全體</option>
<option value="student">學生</option><option value="teacher">教師</option></select>
<textarea name="content" rows="2"></textarea><button>發布公告</button></form>
<ul>{ann_rows or '<li>目前沒有公告</li>'}</ul>
<p><a href="/profile">前往個人資料維護</a></p>
</section>
"""
    return body


def admin_requests_page(db, user, msg="", ok=False):
    d = school.admin_dashboard(db, user["id"])
    sr_rows = []
    for r in d["service_requests"]:
        form = (
            "<form method='post' action='/action' style='display:inline'>" +
            hidden("review_service", req_id=r["id"]) +
            "<input name='reply' size='18' placeholder='回覆內容' value='%s'>"
            "<select name='status'><option value='completed'>完成</option>"
            "<option value='in_progress'>處理中</option>"
            "<option value='rejected'>駁回</option></select>"
            "<button>回覆</button></form>" % esc(r["reply"]))
        sr_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(r["user_id"]), esc(r["user_name"]), esc(r["request_type"]),
               esc(r["detail"]), esc(r["status"]), form))
    sch_rows = []
    for r in d["scholarship_apps"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_scholarship", app_id=r["id"]) +
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        sch_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
            % (esc(r["student_id"]), esc(r["scholarship_name"]),
               esc(r["amount"]), esc(r["status"]), esc(form), esc(r["review_note"])))
    dorm_rows = []
    for r in d["dorm_applications"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_dorm", app_id=r["id"]) +
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        dorm_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
                esc(r["student_id"]), esc(r["semester"]), esc(r["building"]),
                esc(r["status"]), form))
    park_rows = []
    for r in d["parking_applications"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_parking", app_id=r["id"]) +
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        park_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
                esc(r["student_id"]), esc(r["vehicle_type"]), esc(r["plate"]),
                esc(r["status"]), form))
    loan_rows = []
    for r in d["loans"]:
        form = ""
        if r["status"] == "pending":
            form = (
                "<form method='post' action='/action' style='display:inline'>" +
                hidden("review_loan", app_id=r["id"]) +
                "<button name='approve' value='1'>核准</button>"
                "<button name='approve' value='0'>駁回</button></form>")
        loan_rows.append(
            "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>" % (
                esc(r["student_id"]), esc(r["semester"]), esc(r["amount"]),
                esc(r["status"]), form))
    return f"""
<h2>申請審核 (管理員)</h2>
{msg_html(msg, ok)}
<section><h3>一般行政申請</h3>
<table><tr><th>帳號</th><th>姓名</th><th>項目</th><th>說明</th><th>狀態</th><th>處理</th></tr>
{''.join(sr_rows) or '<tr><td colspan="6">尚無申請</td></tr>'}</table></section>
<section><h3>獎助學金申請</h3>
<table><tr><th>學生</th><th>獎助學金</th><th>金額</th><th>狀態</th><th>動作</th><th>備註</th></tr>
{''.join(sch_rows) or '<tr><td colspan="6">尚無申請</td></tr>'}</table></section>
<section><h3>住宿、停車與貸款申請</h3>
<div class="grid"><div><h4>住宿</h4><table><tr><th>學生</th><th>學期</th><th>棟別</th><th>狀態</th><th>動作</th></tr>
{''.join(dorm_rows) or '<tr><td colspan="5">尚無申請</td></tr>'}</table></div>
<div><h4>停車證</h4><table><tr><th>學生</th><th>車種</th><th>車牌</th><th>狀態</th><th>動作</th></tr>
{''.join(park_rows) or '<tr><td colspan="5">尚無申請</td></tr>'}</table></div>
<div><h4>助學貸款</h4><table><tr><th>學生</th><th>學期</th><th>金額</th><th>狀態</th><th>動作</th></tr>
{''.join(loan_rows) or '<tr><td colspan="5">尚無申請</td></tr>'}</table></div></div></section>
"""


def handle_action(db, user, fields):
    get = lambda key: fields.get(key, [""])[0]
    op = get("op")
    uid = user["id"]
    if op == "update_profile":
        return school.update_profile(db, uid, get("email"), get("phone"), get("address"))
    if op == "upload_syllabus":
        return school.upload_syllabus(db, uid, get("course_id"), get("description"),
                                      get("objectives"), get("grading"),
                                      get("schedule"), get("materials"))
    if op == "submit_evaluation":
        return school.submit_evaluation(db, uid, get("course_id"), get("rating"),
                                        get("comment"))
    if op == "request_add":
        return school.request_add_course(db, uid, get("course_id"), get("reason"))
    if op == "review_add":
        return school.review_add_request(db, uid, get("req_id"), get("approve"),
                                         get("note"))
    if op == "record_attendance":
        return school.record_attendance(db, uid, get("course_id"), get("student_id"),
                                        get("date"), get("status"), get("note"))
    if op == "apply_leave":
        return school.apply_leave(db, uid, get("course_id"), get("date"), get("reason"))
    if op == "review_leave":
        return school.review_leave(db, uid, get("leave_id"), get("approve"), get("note"))
    if op == "add_life":
        return school.add_life_record(db, uid, get("student_id"), get("kind"),
                                      get("title"), get("detail"), get("points") or 0,
                                      get("date"))
    if op == "apply_dorm":
        return school.apply_dorm(db, uid, get("semester"), get("building"), get("reason"))
    if op == "apply_parking":
        return school.apply_parking(db, uid, get("vehicle_type"), get("plate"))
    if op == "pay_bill":
        return school.pay_bill(db, uid, get("bill_id"))
    if op == "apply_loan":
        return school.apply_loan(db, uid, get("semester"), get("amount"), get("note"))
    if op == "apply_scholarship":
        return school.apply_scholarship(db, uid, get("scholarship_id"), get("statement"))
    if op == "review_scholarship":
        return school.review_scholarship(db, uid, get("app_id"), get("approve"), get("note"))
    if op == "add_material":
        return school.add_material(db, uid, get("course_id"), get("title"), get("kind"),
                                   get("content"))
    if op == "create_assignment":
        return school.create_assignment(db, uid, get("course_id"), get("title"),
                                        get("description"), get("due_date"))
    if op == "submit_assignment":
        return school.submit_assignment(db, uid, get("assignment_id"), get("content"))
    if op == "grade_submission":
        return school.grade_submission(db, uid, get("submission_id"), get("score"),
                                       get("feedback"))
    if op == "post_announcement":
        return school.add_announcement(db, uid, get("title"), get("content"),
                                       get("audience") or "all")
    if op == "service_request":
        return school.submit_service_request(db, uid, get("request_type"), get("detail"))
    if op == "review_service":
        return school.reply_service_request(db, uid, get("req_id"), get("reply"),
                                            get("status") or "completed")
    if op == "review_dorm":
        return school.review_dorm(db, uid, get("app_id"), get("approve"), get("note"))
    if op == "review_parking":
        return school.review_parking(db, uid, get("app_id"), get("approve"), get("note"))
    if op == "review_loan":
        return school.review_loan(db, uid, get("app_id"), get("approve"), get("note"))
    return False, "不支援的操作"


class Handler(BaseHTTPRequestHandler):
    server_version = "NQU-School/1.3"

    def log_message(self, *a):
        pass  # 保持 test.sh 輸出乾淨

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        path, qs = url.path, urllib.parse.parse_qs(url.query)
        sid = current_sid(self)
        if path == "/api/courses":
            data = json.dumps(school.list_courses(DB_PATH,
                              qs.get("q", [""])[0], qs.get("dept", [""])[0]),
                              ensure_ascii=False)
            raw = data.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if path == "/api/schedule":
            who = qs.get("sid", [sid])[0]
            data = json.dumps(school.get_schedule(DB_PATH, who),
                              ensure_ascii=False)
            raw = data.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if path == "/":
            user = school.get_user(DB_PATH, sid) if sid else None
            home = HOME_BY_ROLE.get(user["role"], "/courses") if user else "/login"
            self.send_response(302)
            self.send_header("Location", home)
            self.end_headers()
            return
        if path == "/login":
            send_html(self, login_page())
            return
        if path == "/logout":
            self.send_response(302)
            self.send_header("Location", "/login")
            self.send_header("Set-Cookie", "sid=; Path=/; Max-Age=0")
            self.end_headers()
            return
        if not sid:
            self.send_response(302)
            self.send_header("Location", "/login")
            self.end_headers()
            return
        user = school.get_user(DB_PATH, sid)
        if not user:
            self.send_response(302)
            self.send_header("Location", "/login")
            self.end_headers()
            return
        role = user["role"]
        deny = lambda: send_html(self, "<h2>權限不足</h2>"
                                 "<p>此頁僅限特定角色</p>", 403, role=role)
        if path == "/courses":
            send_html(self, courses_page(DB_PATH, sid,
                      qs.get("msg", [""])[0], qs.get("q", [""])[0],
                      qs.get("dept", [""])[0],
                      can_select=(role == "student")), role=role)
            return
        if path == "/schedule" and role == "student":
            send_html(self, schedule_page(DB_PATH, sid,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/grades" and role == "student":
            send_html(self, grades_page(DB_PATH, sid), role=role)
            return
        if path == "/teaching" and role == "teacher":
            send_html(self, teaching_page(DB_PATH, user,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/gradebook" and role == "teacher":
            course = qs.get("course", [""])[0]
            mine = [c["id"] for c in school.teacher_courses(
                DB_PATH, user["name"])]
            if course not in mine:
                deny()
                return
            send_html(self, gradebook_page(DB_PATH, course,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/addcourse" and role == "admin":
            send_html(self, addcourse_page(DB_PATH,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/syllabus":
            course = qs.get("course", [""])[0]
            send_html(self, syllabus_page(DB_PATH, course,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/student" and role == "student":
            send_html(self, student_page(DB_PATH, user,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/teacher" and role == "teacher":
            send_html(self, teacher_page(DB_PATH, user,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/profile":
            send_html(self, profile_page(DB_PATH, user,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path == "/requests" and role == "admin":
            send_html(self, admin_requests_page(DB_PATH, user,
                      qs.get("msg", [""])[0]), role=role)
            return
        if path in ("/schedule", "/grades"):
            deny()
            return
        if path in ("/teaching", "/gradebook", "/teacher"):
            deny()
            return
        if path == "/addcourse" or path == "/requests":
            deny()
            return
        if path == "/student":
            deny()
            return
        if path == "/api/grades":
            who = qs.get("sid", [sid])[0]
            avg, gpa, n = school.calc_gpa(DB_PATH, who)
            data = json.dumps({"grades": school.get_grades(DB_PATH, who),
                               "avg": avg, "gpa": gpa, "n": n},
                              ensure_ascii=False)
            raw = data.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        url = urllib.parse.urlsplit(self.path)
        path = url.path
        length = int(self.headers.get("Content-Length", 0))
        fields = urllib.parse.parse_qs(
            self.rfile.read(length).decode("utf-8", "ignore"))
        get = lambda k: fields.get(k, [""])[0]
        if path == "/login":
            user = school.verify_user(DB_PATH, get("uid"), get("password"))
            if user:
                self.send_response(302)
                self.send_header(
                    "Location", HOME_BY_ROLE.get(user["role"], "/courses"))
                self.send_header("Set-Cookie",
                                 "sid=%s; Path=/" % user["id"])
                self.end_headers()
            else:
                send_html(self, login_page("帳號或密碼錯誤"))
            return
        sid = current_sid(self)
        if not sid:
            self.send_response(302)
            self.send_header("Location", "/login")
            self.end_headers()
            return
        user = school.get_user(DB_PATH, sid)
        if not user:
            self.send_response(302)
            self.send_header("Location", "/login")
            self.end_headers()
            return
        role = user["role"]
        if path == "/select" and role == "student":
            ok, msg = school.select_course(DB_PATH, sid, get("course_id"))
            dest = "/courses?msg=" + urllib.parse.quote(msg)
            self.send_response(302)
            self.send_header("Location", dest)
            self.end_headers()
            return
        if path == "/drop" and role == "student":
            ok, msg = school.drop_course(DB_PATH, sid, get("course_id"))
            dest = "/schedule?msg=" + urllib.parse.quote(msg)
            self.send_response(302)
            self.send_header("Location", dest)
            self.end_headers()
            return
        if path == "/setscore" and role == "teacher":
            course = get("course_id")
            mine = [c["id"] for c in school.teacher_courses(
                DB_PATH, user["name"])]
            if course in mine:
                ok, msg = school.set_score(DB_PATH, course,
                                           get("student_id"), get("score"))
            else:
                ok, msg = False, "只能替自己的課程登分"
            dest = ("/gradebook?course=" + urllib.parse.quote(course)
                    + "&msg=" + urllib.parse.quote(msg))
            self.send_response(302)
            self.send_header("Location", dest)
            self.end_headers()
            return
        if path == "/addcourse" and role == "admin":
            ok, msg = school.add_course(DB_PATH, get("course_id"),
                                        get("dept"), get("name"),
                                        get("teacher"), get("credits"),
                                        get("capacity"), get("time_slot"))
            dest = "/addcourse?msg=" + urllib.parse.quote(msg)
            self.send_response(302)
            self.send_header("Location", dest)
            self.end_headers()
            return
        if path == "/action":
            ok, msg = handle_action(DB_PATH, user, fields)
            if role == "admin":
                dest_path = "/requests"
            elif role == "teacher":
                dest_path = "/teacher"
            else:
                dest_path = "/student"
            dest = dest_path + "?msg=" + urllib.parse.quote(("成功：" if ok else "失敗：") + msg)
            self.send_response(302)
            self.send_header("Location", dest)
            self.end_headers()
            return
        send_html(self, "<h2>權限不足</h2><p>此操作僅限特定角色</p>",
                  403, role=role)


def build_parser():
    p = argparse.ArgumentParser(description="金大校務系統 v1.3 (stdlib only)")
    p.add_argument("--serve", nargs="?", const=8080, type=int, metavar="PORT",
                   help="啟動網頁 (預設只聽 127.0.0.1, 對外用 --host 0.0.0.0)")
    p.add_argument("--port", type=int, default=None, help="同 --serve 的埠號")
    p.add_argument("--host", default="127.0.0.1",
                   help="綁定位址: 127.0.0.1=只自己能開, 0.0.0.0=同 Wi-Fi 可開")
    p.add_argument("--initdb", action="store_true", help="重建 school.db")
    p.add_argument("--demo-out", metavar="FILE", help="產生靜態展示頁")
    p.add_argument("--version", action="store_true")
    return p


def make_demo(out_path):
    report = ""
    rp = os.path.join(BASE_DIR, "test-report.txt")
    if os.path.exists(rp):
        with open(rp, encoding="utf-8", errors="ignore") as f:
            report = f.read()
    rows = "".join("<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
                   "<td>%s</td><td>%s</td><td>%s</td></tr>" % c
                   for c in school.SEED_COURSES)
    users = "".join("<tr><td>%s</td><td>%s</td><td>%s</td></tr>" % (
        html.escape(u[0]), html.escape(u[1]),
        {"student": "學生", "teacher": "老師", "admin": "管理員"}.get(u[3], u[3]))
        for u in school.SEED_USERS)
    body = """<h1>金大校務系統 v1.3 (app3 學生+老師+管理員期末擴充)</h1>
<p>純 Python 標準函式庫 + sqlite3, 不需 pip install。展示帳號: s001/1234、t001/1234、t003/1234。</p>
<h2>啟動</h2><pre>python app.py --initdb
python app.py --serve 8080
# 開 http://127.0.0.1:8080/ </pre>
<h2>展示帳號</h2><table><tr><th>帳號</th><th>姓名(假名)</th><th>角色</th></tr>%s</table>
<h2>學生端功能</h2><ul>
<li>課務與選課：課程查詢/加退選/擋修、我的課表、下載課綱、加簽申請、期末教學評量</li>
<li>成績與學籍：成績/GPA/班排名、畢業學分檢核、學籍與證件申請</li>
<li>出缺席與生活：出缺席查詢、請假申請、獎懲紀錄、住宿與停車證申請</li>
<li>財務與補助：學雜費繳費、助學貸款、獎助學金申請與進度</li>
<li>數位學習：教材瀏覽、作業繳交與批改回饋</li>
<li>一般行政：公告、個人資料維護、行政申請與回覆</li></ul>
<h2>老師端功能</h2><ul>
<li>課務與選課：授課課表、修課名單、加簽審核、上傳課綱、查看教學評量回饋</li>
<li>成績與學籍：點名登分/改分、課程成績統計與及格統計</li>
<li>出缺席與生活：登記出缺席、請假審核、登錄學生生活紀錄</li>
<li>財務與補助：獎助學金推薦審核、檢視學生助學貸款申請</li>
<li>數位學習：上傳教材、建立作業、批改作業繳交</li>
<li>一般行政：發布公告、個人資料維護</li></ul>
<h2>管理員功能</h2><ul><li>開課管理 (新增課程)</li>
<li>申請審核：一般行政、獎助學金、住宿、停車證、助學貸款</li></ul>
<h2>預設課程</h2><table>
<tr><th>課號</th><th>科系</th><th>課名</th><th>老師</th><th>學分</th><th>上限</th><th>時間</th></tr>%s</table>
<h2>檢測報告 (test-report.txt)</h2><pre>%s</pre>""" % (
        users, rows, html.escape(report))
    page = ("<!doctype html><html lang='zh-Hant'><head><meta charset='utf-8'>"
            "<title>金大校務系統 v1.3 展示</title></head><body>%s</body></html>"
            % body)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(page)
    print("已產生 %s" % out_path)


def main(argv=None):
    args = build_parser().parse_args(argv)
    if args.version:
        print("nqu-school-app3 %s (python stdlib only)" % VERSION)
        return 0
    if args.initdb:
        school.seed_db(DB_PATH)
        print("已重建 %s" % DB_PATH)
        return 0
    if args.demo_out:
        make_demo(args.demo_out)
        return 0
    port = args.serve if args.serve else args.port
    if port:
        if not os.path.exists(DB_PATH) or not school.get_user(DB_PATH, "t003"):
            school.seed_db(DB_PATH)
        else:
            school.init_db(DB_PATH)
        host = args.host
        srv = HTTPServer((host, int(port)), Handler)
        print("serving http://%s:%d/ (Ctrl-C 停止)" % (host, int(port)))
        if host == "0.0.0.0":
            import socket
            try:
                lan = socket.gethostbyname(socket.gethostname())
            except Exception:
                lan = "你的區網IP"
            print("同 Wi-Fi 的人開 http://%s:%d/ (需同網路+防火牆放行)"
                  % (lan, int(port)))
            print("注意: 127.0.0.1 只代表你自己這台, 別人打不開是正常的; "
                  "要給全網際網路的人開需部署上雲 (見 README)。")
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
        return 0
    build_parser().print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
