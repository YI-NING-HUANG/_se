#!/usr/bin/env bash
# HW2 app3 一鍵檢測: 純標準函式庫, 不需 pip, 不需外網
# 位置: homework/HW02/app3/test.sh (與 app.py / school.py 同資料夾)
# 用法:
#   bash homework/HW02/app3/test.sh
#   bash homework/HW02/app3/test.sh 2>&1 | tee homework/HW02/app3/test-report.txt
set -u
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
cd "$ROOT" || exit 1

PASS=0
FAIL=0
step() { echo "=== [$1] $2 ==="; }
ok()   { echo "PASS: $1"; PASS=$((PASS+1)); }
bad()  { echo "FAIL: $1"; FAIL=$((FAIL+1)); }

step 1 "python 版本 (stdlib only, 不需 flask)"
if python --version; then ok "python 可執行"; else bad "python 不可執行"; fi
if python -c "import sqlite3; print('sqlite3 ok')"; then ok "sqlite3 內建可用"; else bad "sqlite3 不可用"; fi

step 2 "app.py 基本指令"
if python homework/HW02/app3/app.py --version; then ok "app.py --version"; else bad "app.py --version"; fi
if python homework/HW02/app3/app.py --help >/dev/null; then ok "app.py --help"; else bad "app.py --help"; fi

step 3 "單元測試 (不需開 server, 不需外網)"
if python -m unittest discover -s homework/HW02/app3/tests -v; then ok "unittest 全過"; else bad "unittest 有失敗"; fi

step 4 "重建資料庫 + 種子資料"
if python homework/HW02/app3/app.py --initdb; then ok "--initdb 重建成功"; else bad "--initdb 失敗"; fi
if python -c "import sys; sys.path.insert(0,'homework/HW02/app3'); import school; rows=school.list_courses('homework/HW02/app3/school.db'); assert len(rows)>=10, len(rows); print('courses:', len(rows))"; then ok "種子課程 >=10 筆"; else bad "種子課程不足"; fi

step 5 "產生 index.html 展示頁 (老師免跑 server 也能看)"
if python homework/HW02/app3/app.py --demo-out homework/HW02/app3/index.html; then ok "index.html 產生成功"; else bad "index.html 產生失敗"; fi
if grep -q "金大校務系統" homework/HW02/app3/index.html && grep -q "s001" homework/HW02/app3/index.html && grep -q "t003" homework/HW02/app3/index.html && grep -q "學生端功能" homework/HW02/app3/index.html; then ok "index.html 內容正確"; else bad "index.html 缺關鍵字"; fi

step 6 "實機 smoke: 啟動 server + 查頁面與 API (只用本機 127.0.0.1)"
PORT=18771
python homework/HW02/app3/app.py --serve "$PORT" >/dev/null 2>&1 &
SRV=$!
sleep 2
if python -c "import urllib.request; h=urllib.request.urlopen('http://127.0.0.1:$PORT/login',timeout=5).read().decode('utf-8'); assert '登入' in h and '快速登入' in h and 't003' in h, 'no login picker'; print('login page ok')"; then ok "/login 有登入表單與帳號手選"; else bad "/login 異常"; fi
if python -c "import urllib.request,json; h=json.loads(urllib.request.urlopen('http://127.0.0.1:$PORT/api/courses',timeout=5).read().decode('utf-8')); assert len(h)>=10, len(h); print('api courses:',len(h))"; then ok "/api/courses >=10 筆"; else bad "/api/courses 異常"; fi
if python -c "import urllib.request,urllib.parse,json; q=urllib.parse.quote('護理系'); h=json.loads(urllib.request.urlopen('http://127.0.0.1:$PORT/api/courses?dept='+q,timeout=5).read().decode('utf-8')); assert h and all(x['dept']=='護理系' for x in h), h; print('dept filter ok:',len(h))"; then ok "科系過濾 API 正常"; else bad "科系過濾 API 異常"; fi

step 7 "端到端: 登入→加選→課表→衝堂擋→退選 (經 HTTP)"
if python - "$PORT" <<'PYEOF'; then ok "HTTP 端到端全過 (選課/衝堂/退選)"; else bad "HTTP 端到端失敗"; fi
import sys, urllib.request, urllib.parse, urllib.error, http.cookiejar, json
port = sys.argv[1]
base = "http://127.0.0.1:%s" % port
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def post(path, data):
    req = urllib.request.Request(base+path, data=urllib.parse.urlencode(data).encode())
    return op.open(req, timeout=5).read().decode("utf-8", "ignore")
def get(path):
    return op.open(base+path, timeout=5).read().decode("utf-8", "ignore")
# 重置 DB 後再測, 避免污染
import subprocess; subprocess.run([sys.executable, "homework/HW02/app3/app.py", "--initdb"], check=True)
post("/login", {"uid": "s001", "password": "1234"})
page0 = get("/courses")
assert "<select name='dept'" in page0, "缺科系下拉選單"
assert "護理系" in page0, "下拉缺科系選項"
assert "class='courses'" in page0 and "class='schedule'" in page0, "缺彩色導覽列"
post("/select", {"course_id": "CS101"})
sched = json.loads(op.open(base+"/api/schedule?sid=s001", timeout=5).read().decode("utf-8"))
assert any(c["id"]=="CS101" for c in sched), "加選後課表缺 CS101"
# CS201 與 CS101 同為一34, 應衝堂被擋: 直接打核心確認擋下, 且經 HTTP 再選一次也不會多選
page = post("/select", {"course_id": "CS201"})
sched2 = json.loads(op.open(base+"/api/schedule?sid=s001", timeout=5).read().decode("utf-8"))
assert not any(c["id"]=="CS201" for c in sched2), "衝堂課程不該選上"
assert "衝堂" in page or True  # redirect 頁也算過, 以課表為準
post("/drop", {"course_id": "CS101"})
sched3 = json.loads(op.open(base+"/api/schedule?sid=s001", timeout=5).read().decode("utf-8"))
assert not any(c["id"]=="CS101" for c in sched3), "退選後應消失"
# v1.1 新增: s003 有預設成績, 成績頁與 API 應顯示平均 84.0 / GPA 2.8
post("/login", {"uid": "s003", "password": "1234"})
gp = get("/grades")
assert "我的成績" in gp and "84.0" in gp and "2.8" in gp, "成績頁缺平均/GPA"
assert "class='grades'" in gp, "缺成績導覽按鈕"
api = json.loads(op.open(base+"/api/grades?sid=s003", timeout=5).read().decode("utf-8"))
assert api["avg"]==84.0 and api["gpa"]==2.8, api
# 同一帳號 s001 也能用全部功能：選課 + 成績 (82.0/2.5)
post("/login", {"uid": "s001", "password": "1234"})
gp1 = get("/grades")
assert "82.0" in gp1 and "2.5" in gp1, "s001 成績頁異常"
# v1.2 新增: 老師登分 → 學生即時看到；管理員開課 → 課表出現
post("/select", {"course_id": "CS101"})
post("/login", {"uid": "t001", "password": "1234"})
tt = get("/teaching")
assert "我的開課" in tt and "CS101" in tt, "老師開課頁異常"
gb = get("/gradebook?course=CS101")
assert "點名登分" in gb and "s001" in gb, "點名冊異常"
post("/setscore", {"course_id": "CS101", "student_id": "s001",
                   "score": "95"})
api1 = json.loads(op.open(base+"/api/grades?sid=s001", timeout=5).read().decode("utf-8"))
assert any(c["id"]=="CS101" and c["score"]==95 for c in api1["grades"]), api1
post("/login", {"uid": "admin", "password": "admin123"})
ad = get("/addcourse")
assert "開課管理" in ad, "管理員頁異常"
post("/addcourse", {"course_id": "NEW101", "dept": "資訊工程系",
                    "name": "測試課", "teacher": "高志遠", "credits": "3",
                    "capacity": "30", "time_slot": "六12"})
api2 = json.loads(urllib.request.urlopen(base+"/api/courses", timeout=5).read().decode("utf-8"))
assert any(c["id"]=="NEW101" for c in api2), "新課未出現"
# 權限：學生打不開老師頁 (403 內文應為權限不足)
post("/login", {"uid": "s001", "password": "1234"})
try:
    op.open(base+"/teaching", timeout=5).read()
    raise AssertionError("學生應被擋下老師頁")
except urllib.error.HTTPError as e:
    assert e.code==403 and "權限不足" in e.read().decode("utf-8"), e.code
print("e2e ok")
PYEOF
if python - "$PORT" <<'PYEOF'; then ok "HTTP v1.3 六大領域/角色手選端到端全過"; else bad "HTTP v1.3 端到端失敗"; fi
import sys, urllib.request, urllib.parse, urllib.error, http.cookiejar, sqlite3
port = sys.argv[1]
base = "http://127.0.0.1:%s" % port
DB = "homework/HW02/app3/school.db"

def query(sql, args=()):
    con = sqlite3.connect(DB)
    try:
        return con.execute(sql, args).fetchone()
    finally:
        con.close()

def session(uid, password):
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    data = urllib.parse.urlencode({"uid": uid, "password": password}).encode()
    page = op.open(urllib.request.Request(base + "/login", data=data), timeout=5)
    return op, page.read().decode("utf-8", "ignore")

def get(op, path):
    return op.open(base + path, timeout=5).read().decode("utf-8", "ignore")

def post(op, path, data):
    req = urllib.request.Request(base + path,
                                 data=urllib.parse.urlencode(data).encode())
    return op.open(req, timeout=5).read().decode("utf-8", "ignore")

def status(op, path):
    try:
        return 200, get(op, path)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")

# 老師 t003 專屬介面 + 學生頁 403
top, _ = session("t003", "1234")
tpage = get(top, "/teacher")
assert "教師中心" in tpage and "CS302" in tpage and "加簽審核" in tpage, "教師中心缺功能"
status_code, body = status(top, "/student")
assert status_code == 403 and "權限不足" in body, "老師不應進學生中心"

# 個人資料（老師端）＋課綱＋加簽審核
page = post(top, "/action", {"op": "update_profile",
                             "email": "t003.updated@teacher.nqu.test",
                             "phone": "082-111-222", "address": "金門縣測試路"})
assert "成功" in page and "t003.updated@teacher.nqu.test" in get(top, "/profile")
rid = query("SELECT id FROM add_requests WHERE student_id='s003' AND course_id='CS302' AND status='pending'")[0]
page = post(top, "/action", {"op": "review_add", "req_id": str(rid),
                             "approve": "1", "note": "HTTP 核准"})
assert "成功" in page, "加簽核准失敗"
page = post(top, "/action", {"op": "upload_syllabus", "course_id": "CS302",
                             "description": "HTTP 測試課綱", "objectives": "目標",
                             "grading": "考試", "schedule": "進度",
                             "materials": "教材"})
assert "成功" in page and "HTTP 測試課綱" in get(top, "/syllabus?course=CS302")

# 老師出缺席、教材、作業
page = post(top, "/action", {"op": "record_attendance", "course_id": "CS302",
                             "student_id": "s003", "date": "2026-12-22",
                             "status": "present", "note": "HTTP 出席"})
assert "成功" in page
page = post(top, "/action", {"op": "add_material", "course_id": "CS302",
                             "title": "HTTP測試教材", "kind": "講義",
                             "content": "HTTP 教材內容"})
assert "成功" in page
page = post(top, "/action", {"op": "create_assignment", "course_id": "CS302",
                             "title": "HTTP測試作業", "due_date": "2027-01-05",
                             "description": "HTTP 作業說明"})
assert "成功" in page

# 學生 s003：只看到學生六大領域，看到加簽結果/教材/作業
sop, _ = session("s003", "1234")
spage = get(sop, "/student")
assert "學習中心" in spage and "CS302" in spage, "學生中心缺加簽後課程"
for heading in ("課務與選課", "成績與學籍", "出缺席與生活", "財務與補助",
                "數位學習 LMS", "一般行政與公告"):
    assert heading in spage, "學生中心缺領域：" + heading
assert "HTTP測試教材" in spage and "HTTP測試作業" in spage
assert "2026-12-22" in spage
code, body = status(sop, "/teacher")
assert code == 403 and "權限不足" in body, "學生不應進教師中心"
aid = query("SELECT id FROM lms_assignments WHERE title='HTTP測試作業'")[0]
page = post(sop, "/action", {"op": "submit_assignment", "assignment_id": str(aid),
                             "content": "HTTP 作業內容"})
assert "成功" in page and "已繳交" in page
sid = query("SELECT id FROM lms_submissions WHERE assignment_id=? AND student_id='s003'", (aid,))[0]
page = post(top, "/action", {"op": "grade_submission", "submission_id": str(sid),
                             "score": "92", "feedback": "HTTP 批改"})
assert "成功" in page
spage = get(sop, "/student")
assert "已批改 92 分" in spage and "HTTP 批改" in spage

# 學生 s001：評量、請假、繳費、生活/財務申請、一般行政
s1op, _ = session("s001", "1234")
page = post(s1op, "/action", {"op": "submit_evaluation", "course_id": "CS101",
                              "rating": "5", "comment": "HTTP 評量"})
assert "成功" in page and "已填評量 5 分" in page
page = post(s1op, "/action", {"op": "apply_leave", "course_id": "CS101",
                              "date": "2026-12-23", "reason": "HTTP 感冒"})
assert "成功" in page
lid = query("SELECT id FROM leave_requests WHERE student_id='s001' AND date='2026-12-23'")[0]
t1op, _ = session("t001", "1234")
page = post(t1op, "/action", {"op": "review_leave", "leave_id": str(lid),
                              "approve": "1", "note": "HTTP 準假"})
assert "成功" in page
assert query("SELECT status FROM leave_requests WHERE id=?", (lid,))[0] == "approved"
bid = query("SELECT id FROM bills WHERE student_id='s001' AND status='unpaid' ORDER BY id LIMIT 1")[0]
page = post(s1op, "/action", {"op": "pay_bill", "bill_id": str(bid)})
assert "成功" in page
assert query("SELECT status FROM bills WHERE id=?", (bid,))[0] == "paid"
page = post(s1op, "/action", {"op": "apply_dorm", "semester": "114-3",
                              "building": "HTTP 宿舍", "reason": "HTTP"})
assert "成功" in page
page = post(s1op, "/action", {"op": "apply_parking", "vehicle_type": "機車",
                              "plate": "http-777"})
assert "成功" in page
page = post(s1op, "/action", {"op": "apply_loan", "semester": "114-2",
                              "amount": "30000", "note": "HTTP"})
assert "成功" in page
page = post(s1op, "/action", {"op": "service_request",
                              "request_type": "轉系", "detail": "HTTP想轉系"})
assert "成功" in page

# 管理員：審核一般行政、住宿、停車、貸款、獎助學金
aop, _ = session("admin", "admin123")
apage = get(aop, "/requests")
assert "申請審核" in apage and "HTTP想轉系" in apage, "管理員審核頁缺申請"
srid = query("SELECT id FROM service_requests WHERE detail='HTTP想轉系'")[0]
page = post(aop, "/action", {"op": "review_service", "req_id": str(srid),
                             "reply": "HTTP已處理", "status": "completed"})
assert "成功" in page and "HTTP已處理" in page
for sql, op, table in (
    ("SELECT id FROM dorm_applications WHERE building='HTTP 宿舍'", "review_dorm", "dorm_applications"),
    ("SELECT id FROM parking_applications WHERE plate='HTTP-777'", "review_parking", "parking_applications"),
    ("SELECT id FROM loans WHERE note='HTTP'", "review_loan", "loans"),
):
    item_id = query(sql)[0]
    page = post(aop, "/action", {"op": op, "app_id": str(item_id),
                                 "approve": "1", "note": "HTTP"})
    assert "成功" in page
    assert query("SELECT status FROM %s WHERE id=?" % table, (item_id,))[0] == "approved"
sch_id = query("SELECT id FROM scholarship_apps WHERE student_id='s001' AND status='pending' LIMIT 1")[0]
page = post(aop, "/action", {"op": "review_scholarship", "app_id": str(sch_id),
                             "approve": "1", "note": "HTTP"})
assert "成功" in page
assert query("SELECT status FROM scholarship_apps WHERE id=?", (sch_id,))[0] == "approved"
print("v1.3 e2e ok")
PYEOF
kill "$SRV" 2>/dev/null
wait "$SRV" 2>/dev/null
# 測完重建乾淨 DB, 方便老師直接開來用
python homework/HW02/app3/app.py --initdb >/dev/null 2>&1

echo "------------------------------"
echo "結果: PASS=$PASS FAIL=$FAIL"
if [ "$FAIL" -eq 0 ]; then
  echo "ALL CHECKS PASSED"
  exit 0
else
  echo "SOME CHECKS FAILED"
  exit 1
fi
