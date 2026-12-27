"""HW2 app3: 校務系統 v1.3 (學生 + 老師 + 管理員期末擴充).

被 app.py (網頁) 與 tests/test_school.py (單元測試) 共用,
不含任何 HTTP 程式碼, 方便測試.
"""
import os
import re
import sqlite3
from datetime import datetime

MAX_CREDITS = 25
GRADUATION_CREDITS = 128
SCHEMA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "schema.sql")

SEED_USERS = [
    # 以下皆為虛構人物, 與現實無關 (展示用假帳號)
    # 學生密碼皆 1234；老師 t001/t002/t003 密碼 1234；管理員 admin123
    ("s001", "金小奕", "1234", "student"),
    ("s002", "門小寧", "1234", "student"),
    ("s003", "沙小安", "1234", "student"),
    ("t001", "高志遠", "1234", "teacher"),  # 任教 CS101/CS201/CS203
    ("t002", "韓美玲", "1234", "teacher"),  # 任教 BA201
    ("t003", "許明哲", "1234", "teacher"),  # 任教 CS302 (期末新增老師端帳號)
    ("admin", "系統管理員", "admin123", "admin"),
]

SEED_COURSES = [
    # id, dept, name, teacher(虛構), credits, capacity, time_slot(星期+節次)
    # 注意: CS101/CS201 刻意同為一34(衝堂測試用), CS101 上限 2 人(額滿測試用),
    # 改種子時請保留這幾個關鍵欄位, 否則 tests/ 會失敗.
    ("CS101", "資訊工程系", "程式設計(一)", "高志遠", 3, 2, "一34"),
    ("CS102", "資訊工程系", "計算機概論", "林曉峰", 3, 30, "二12"),
    ("CS201", "資訊工程系", "資料結構", "高志遠", 3, 30, "一34"),  # 與 CS101 衝堂
    ("CS202", "資訊工程系", "離散數學", "趙文琪", 3, 30, "三34"),
    ("CS203", "資訊工程系", "Web 程式設計", "高志遠", 3, 30, "四56"),
    ("CS301", "資訊工程系", "作業系統", "蔡佩君", 3, 30, "五34"),
    ("CS302", "資訊工程系", "資料庫系統", "許明哲", 3, 30, "二34"),
    ("EE201", "電機工程系", "電路學", "謝宗翰", 3, 35, "一12"),
    ("BA201", "企業管理系", "企業管理概論", "韓美玲", 3, 40, "二56"),
    ("TM301", "觀光管理系", "觀光行銷學", "羅國華", 3, 40, "三56"),
    ("FS201", "食品科學系", "食品化學", "潘淑芬", 3, 35, "四56"),
    ("NR201", "護理系", "基本護理學", "蔣心怡", 3, 30, "五12"),
    ("HS101", "社會工作系", "社會工作概論", "馮建國", 2, 45, "四12"),
    ("GE101", "通識中心", "金門學概論", "鄭雅婷", 2, 50, "三12"),
    ("PE101", "體育室", "體育(一)", "黃俊傑", 1, 40, "四34"),
    ("EN101", "語文中心", "英文(一)", "劉怡君", 2, 40, "五56"),
]

ATTENDANCE_STATUSES = ("present", "absent", "late", "leave")
LIFE_KINDS = ("reward", "penalty")
REQUEST_STATUSES = ("pending", "in_progress", "completed", "rejected")


def now_iso():
    return datetime.now().isoformat(timespec="seconds")


def today_str():
    return datetime.now().strftime("%Y-%m-%d")


def _is_true(value):
    return value is True or str(value).strip().lower() in (
        "1", "true", "yes", "on", "approve", "approved", "核准",
    )


def connect(db_path):
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    return con


def init_db(db_path):
    with open(SCHEMA_PATH, encoding="utf-8") as f:
        schema = f.read()
    con = connect(db_path)
    try:
        con.executescript(schema)
        con.commit()
    finally:
        con.close()


def seed_db(db_path):
    """重建並灌假資料, 供 app.py --initdb 與測試使用."""
    if os.path.exists(db_path):
        os.remove(db_path)
    init_db(db_path)
    con = connect(db_path)
    try:
        con.executemany(
            "INSERT INTO users(id,name,password,role) VALUES(?,?,?,?)", SEED_USERS
        )
        con.executemany(
            "INSERT INTO courses(id,dept,name,teacher,credits,capacity,time_slot)"
            " VALUES(?,?,?,?,?,?,?)",
            SEED_COURSES,
        )
        # 展示用已登分紀錄：三個帳號都有，登入任一個都能用成績功能.
        # 注意：避開一34 (CS101/CS201 衝堂測試用) 與 CS102/CS202 (學分測試用)，
        # 否則 tests/ 的選課測試會被擋下.
        con.executemany(
            "INSERT INTO enrollments(student_id,course_id,score)"
            " VALUES(?,?,?)",
            [("s001", "GE101", 88),
             ("s001", "EN101", 76),
             ("s002", "BA201", 85),
             ("s002", "PE101", 90),
             ("s002", "CS203", None),
             ("s003", "GE101", 88),
             ("s003", "PE101", 92),
             ("s003", "EN101", 76)],
        )
        con.executemany(
            "INSERT INTO user_profiles(user_id,email,phone,address,class_name,"
            "department,enrollment_year,updated_at) VALUES(?,?,?,?,?,?,?,?)",
            [
                ("s001", "s001@student.nqu.test", "0912-000-001",
                 "金門縣金寧鄉大學路1號", "資工一甲", "資訊工程系", 115, now_iso()),
                ("s002", "s002@student.nqu.test", "0912-000-002",
                 "金門縣金寧鄉大學路1號", "企管一甲", "企業管理系", 115, now_iso()),
                ("s003", "s003@student.nqu.test", "0912-000-003",
                 "金門縣金寧鄉大學路1號", "資工一甲", "資訊工程系", 115, now_iso()),
                ("t001", "t001@teacher.nqu.test", "082-000-101",
                 "金門縣金寧鄉大學路1號", "", "資訊工程系", None, now_iso()),
                ("t002", "t002@teacher.nqu.test", "082-000-102",
                 "金門縣金寧鄉大學路1號", "", "企業管理系", None, now_iso()),
                ("t003", "t003@teacher.nqu.test", "082-000-103",
                 "金門縣金寧鄉大學路1號", "", "資訊工程系", None, now_iso()),
                ("admin", "admin@nqu.test", "082-000-100",
                 "金門縣金寧鄉大學路1號", "", "教務處", None, now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO syllabi(course_id,description,objectives,grading,"
            "schedule,materials,updated_by,updated_at)"
            " VALUES(?,?,?,?,?,?,?,?)",
            [
                ("CS101", "以 Python 建立程式設計基礎，從變數、控制結構到函式與檔案處理。",
                 "能讀寫基礎程式、拆解問題並通過線上與紙筆測驗。",
                 "作業 30%、期中 30%、期末 40%",
                 "第1-16週：Python 基礎、流程控制、函式、檔案、例外處理、專題。",
                 "Python 官方教學、課程講義、每週範例程式。", "高志遠", now_iso()),
                ("CS302", "關聯式資料庫設計、SQL 查詢、正規化與交易基礎。",
                 "能設計小型資料庫並撰寫正確的 SQL 查詢。",
                 "作業 35%、專題 30%、期末 35%",
                 "第1-16週：ER 模型、SQL、正規化、索引、交易與備份。",
                 "SQLite 文件、範例資料庫、課堂投影片。", "許明哲", now_iso()),
                ("BA201", "介紹企業管理的基本概念與個案分析。",
                 "能運用管理職能分析日常企業個案。",
                 "個案 40%、期中 30%、期末 30%",
                 "第1-16週：管理理論、規劃、組織、領導、控制。",
                 "個案講義、課堂活動單。", "韓美玲", now_iso()),
                ("CS201", "介紹線性資料結構、樹與圖形及其時間複雜度分析。",
                 "能以 Python 實作常見資料結構並分析操作效能。",
                 "程式作業 40%、期中 30%、期末 30%",
                 "第1-16週：陣列、鏈結串列、堆疊、佇列、樹、圖形與複雜度。",
                 "課程講義、鏈結串列範例程式、Big-O 對照表。", "高志遠", now_iso()),
                ("CS203", "從 HTML、CSS、JavaScript 到 Flask 建立小型動態網站。",
                 "能完成具前端互動與後端資料存取的小型 Web 專案。",
                 "個人首頁 25%、作業 35%、期末專題 40%",
                 "第1-16週：HTML/CSS、JavaScript、表單、Flask 路由、資料庫與部署。",
                 "MDN 文件、範例程式碼、每週練習檔案。", "高志遠", now_iso()),
                ("GE101", "認識金門的地理、歷史、聚落、飲食與社會變遷。",
                 "能從在地觀點觀察並說明金門的文化特色與永續議題。",
                 "課堂參與 30%、觀察報告 40%、期末測驗 30%",
                 "第1-16週：地理環境、歷史發展、聚落建築、僑鄉文化、永續發展。",
                 "課程閱讀選輯、聚落觀察指引。", "鄭雅婷", now_iso()),
                ("PE101", "建立基本體適能知識並學習常見球類與運動安全。",
                 "能完成體適能檢測並規劃個人運動習慣。",
                 "出席與參與 60%、體適能檢測 20%、課堂報告 20%",
                 "第1-16週：體適能、田徑、球類活動、運動傷害預防與健康管理。",
                 "體育館器材使用說明、體適能紀錄表。", "黃俊傑", now_iso()),
                ("EN101", "培養日常英文聽、說、讀、寫基礎與課堂溝通能力。",
                 "能完成簡單自我介紹、日常對話及短篇閱讀理解。",
                 "作業 30%、口說 20%、期中 25%、期末 25%",
                 "第1-16週：發音、基本句型、自我介紹、校園生活、短文閱讀。",
                 "課程講義、基礎文法複習表、口說練習音檔。", "劉怡君", now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO evaluations(student_id,course_id,rating,comment,"
            "submitted_at) VALUES(?,?,?,?,?)",
            [
                ("s002", "CS101", 5, "範例清楚，作業量適中。", now_iso()),
                ("s002", "CS203", 5, "Web 範例循序漸進，對期末專題有幫助。", now_iso()),
                ("s003", "CS302", 4, "SQL 範例實用，希望多一點索引實作。", now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO attendance(student_id,course_id,date,status,note,recorded_by)"
            " VALUES(?,?,?,?,?,?)",
            [
                ("s001", "GE101", "2026-12-01", "present", "", "鄭雅婷"),
                ("s001", "GE101", "2026-12-08", "present", "", "鄭雅婷"),
                ("s002", "BA201", "2026-12-02", "present", "", "韓美玲"),
                ("s002", "BA201", "2026-12-09", "late", "遲到 5 分鐘", "韓美玲"),
                ("s002", "CS203", "2026-12-03", "present", "", "高志遠"),
                ("s003", "GE101", "2026-12-01", "present", "", "鄭雅婷"),
            ],
        )
        con.executemany(
            "INSERT INTO leave_requests(student_id,course_id,date,reason,status,"
            "reviewed_by,review_note,created_at,reviewed_at) VALUES(?,?,?,?,?,?,?,?,?)",
            [
                ("s002", "BA201", "2026-12-16", "感冒就醫", "pending", "", "",
                 now_iso(), ""),
                ("s002", "CS203", "2026-12-17", "參加校外專題說明會", "pending", "", "",
                 now_iso(), ""),
                ("s001", "GE101", "2026-12-15", "返鄉參加家庭活動", "approved",
                 "鄭雅婷", "準假", now_iso(), now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO life_records(student_id,kind,title,detail,points,date,"
            "recorded_by) VALUES(?,?,?,?,?,?,?)",
            [
                ("s001", "reward", "校內程式競賽佳作", "代表班級參加程式設計競賽獲佳作。",
                 2, "2026-11-20", "系統管理員"),
                ("s002", "reward", "擔任班級幹部", "協助班級事務運作。",
                 1, "2026-11-15", "系統管理員"),
                ("s003", "penalty", "逾期歸還圖書", "提醒後已歸還。",
                 -1, "2026-10-30", "系統管理員"),
            ],
        )
        con.executemany(
            "INSERT INTO dorm_applications(student_id,semester,building,reason,status,"
            "created_at,reviewed_by,review_note) VALUES(?,?,?,?,?,?,?,?)",
            [
                ("s001", "114-2", "男生宿舍 A 棟", "新學期住宿申請", "pending",
                 now_iso(), "", ""),
                ("s002", "114-1", "女生宿舍 B 棟", "既有床位", "approved",
                 now_iso(), "系統管理員", "已配床"),
            ],
        )
        con.executemany(
            "INSERT INTO parking_applications(student_id,vehicle_type,plate,status,"
            "created_at,reviewed_by,review_note) VALUES(?,?,?,?,?,?,?)",
            [
                ("s001", "機車", "123-ABC", "pending", now_iso(), "", ""),
                ("s003", "汽車", "ABC-1234", "approved", now_iso(), "系統管理員", "已核發"),
            ],
        )
        con.executemany(
            "INSERT INTO bills(student_id,semester,item,amount,due_date,status,"
            "paid_at) VALUES(?,?,?,?,?,?,?)",
            [
                ("s001", "114-2", "學雜費", 28500, "2027-01-05", "unpaid", ""),
                ("s001", "114-1", "平安保險費", 500, "2026-09-20", "paid", "2026-09-12"),
                ("s002", "114-2", "學雜費", 28500, "2027-01-05", "paid", "2026-12-20"),
                ("s002", "114-2", "住宿費", 12000, "2027-01-08", "unpaid", ""),
                ("s003", "114-2", "學雜費", 28500, "2027-01-05", "unpaid", ""),
            ],
        )
        con.execute(
            "INSERT INTO loans(student_id,semester,amount,status,note,created_at)"
            " VALUES(?,?,?,?,?,?)",
            ("s002", "114-2", 30000, "pending", "課業與生活支出", now_iso()),
        )
        con.executemany(
            "INSERT INTO scholarships(id,name,amount,deadline,description,requirement)"
            " VALUES(?,?,?,?,?,?)",
            [
                ("SCH-1141", "清寒獎助學金", 20000, "2027-01-15",
                 "提供經濟不利學生生活與學習協助。", "附相關證明文件與自述。"),
                ("SCH-1142", "學業優良獎學金", 10000, "2027-01-10",
                 "鼓勵學業表現優良學生。", "前一學期成績達 80 分以上。"),
                ("SCH-1143", "服務學習獎學金", 5000, "2027-01-20",
                 "鼓勵積極參與校內外服務學習。", "服務時數 20 小時以上。"),
            ],
        )
        con.executemany(
            "INSERT INTO scholarship_apps(student_id,scholarship_id,statement,status,"
            "reviewed_by,review_note,created_at,reviewed_at) VALUES(?,?,?,?,?,?,?,?)",
            [
                ("s001", "SCH-1141", "家庭近期有醫療支出，希望減輕負擔。", "pending",
                 "", "", now_iso(), ""),
                ("s002", "SCH-1142", "上學期成績平均 88 分，請老師協助推薦。", "pending",
                 "", "", now_iso(), ""),
            ],
        )
        con.executemany(
            "INSERT INTO lms_materials(course_id,title,kind,content,uploaded_by,"
            "created_at) VALUES(?,?,?,?,?,?)",
            [
                ("CS101", "Python 環境安裝與第一支程式", "講義",
                 "安裝 Python 3.11，完成 hello.py 並執行。", "高志遠", now_iso()),
                ("CS101", "第一週課程公告", "公告",
                 "請先加入課程討論區，記得帶筆電。", "高志遠", now_iso()),
                ("CS302", "SQLite 範例資料庫", "檔案",
                 "課堂示範用 school.sqlite，包含學生與選課資料表。", "許明哲", now_iso()),
                ("BA201", "企業個案分析模板", "講義",
                 "包含問題界定、分析架構與建議格式。", "韓美玲", now_iso()),
                ("CS201", "資料結構與複雜度整理", "講義",
                 "陣列、鏈結串列、堆疊、佇列與樹狀結構的 Big-O 對照。", "高志遠", now_iso()),
                ("CS203", "Web 程式設計環境與範例", "講義",
                 "HTML、CSS、JavaScript 與 Flask 的最小範例專案。", "高志遠", now_iso()),
                ("GE101", "金門學導讀與課程說明", "講義",
                 "從金門的地理、歷史與社會變遷建立課程脈絡。", "鄭雅婷", now_iso()),
                ("PE101", "體育館使用與體適能檢測說明", "公告",
                 "上課請穿著運動服裝，並於期末前完成體適能檢測。", "黃俊傑", now_iso()),
                ("EN101", "Basic English Grammar Review", "講義",
                 "Review present simple, past simple, and common classroom expressions.", "劉怡君", now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO lms_assignments(course_id,title,description,due_date,"
            "created_by,created_at) VALUES(?,?,?,?,?,?)",
            [
                ("CS101", "作業一：流程圖與基礎語法", "畫出一個生活中的決策流程，並完成十題基礎語法練習。",
                 "2027-01-05", "高志遠", now_iso()),
                ("CS302", "SQL 查詢練習", "依照題目完成 JOIN、GROUP BY 與子查詢。",
                 "2027-01-07", "許明哲", now_iso()),
                ("BA201", "個案分析報告", "選擇一家熟悉的企業，套用五項管理職能分析。",
                 "2027-01-09", "韓美玲", now_iso()),
                ("BA201", "課堂討論回應", "針對責任中心制個案寫下 200 字回應。",
                 "2026-12-12", "韓美玲", now_iso()),
                ("GE101", "金門聚落觀察小記", "選擇一處金門聚落，記錄建築特色與生活紋理（300 字）。",
                 "2027-01-12", "鄭雅婷", now_iso()),
                ("EN101", "英文自我介紹錄音", "錄製 1 分鐘英文自我介紹並繳交逐字稿。",
                 "2027-01-14", "劉怡君", now_iso()),
                ("CS201", "鏈結串列實作", "以 Python 實作單向鏈結串列的新增、刪除與反轉。",
                 "2027-01-11", "高志遠", now_iso()),
                ("CS203", "個人首頁設計", "使用 HTML、CSS 與 JavaScript 完成個人首頁。",
                 "2027-01-16", "高志遠", now_iso()),
                ("PE101", "體適能活動紀錄", "記錄兩週運動內容與自我檢測結果。",
                 "2027-01-08", "黃俊傑", now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO lms_submissions(assignment_id,student_id,content,submitted_at,"
            "score,feedback,graded_by) VALUES(?,?,?,?,?,?,?)",
            [
                (4, "s002", "我認為責任中心應依可控成本分攤，並定期檢視績效。",
                 "2026-12-10", 88, "分析有條理，可再補充具體數據。", "韓美玲"),
            ],
        )
        con.execute(
            "INSERT INTO lms_submissions(assignment_id,student_id,content,submitted_at,"
            "score,feedback,graded_by)"
            " SELECT id,?,?,?,?,?,? FROM lms_assignments WHERE course_id=? AND title=?",
            ("s001", "我觀察莒光樓周邊聚落，發現洋樓與閩南建築交錯，街巷尺度親近。",
             "2026-12-18", 90, "觀察具體，能補上訪談或照片會更完整。", "鄭雅婷",
             "GE101", "金門聚落觀察小記"),
        )
        con.execute(
            "INSERT INTO lms_submissions(assignment_id,student_id,content,submitted_at,"
            "score,feedback,graded_by)"
            " SELECT id,?,?,?,?,?,? FROM lms_assignments WHERE course_id=? AND title=?",
            ("s003", "我以山后民俗文化村為例，整理閩南建築燕尾脊與巷弄配置。",
             "2026-12-19", None, "", "", "GE101", "金門聚落觀察小記"),
        )
        con.execute(
            "INSERT INTO lms_submissions(assignment_id,student_id,content,submitted_at,"
            "score,feedback,graded_by)"
            " SELECT id,?,?,?,?,?,? FROM lms_assignments WHERE course_id=? AND title=?",
            ("s002", "已完成個人首頁草稿，包含自我介紹、課程表與聯絡表單。",
             "2026-12-22", None, "", "", "CS203", "個人首頁設計"),
        )
        con.executemany(
            "INSERT INTO announcements(title,content,audience,author,created_at)"
            " VALUES(?,?,?,?,?)",
            [
                ("114學年度第2學期選課時程", "初選即日起至 2027-01-03，加退選至 2027-01-15。",
                 "all", "系統管理員", now_iso()),
                ("期末教學評量開放中", "請學生於 2027-01-10 前完成各科教學評量。",
                 "student", "系統管理員", now_iso()),
                ("期末成績登錄提醒", "教師請於 2027-01-18 前完成成績登錄。",
                 "teacher", "系統管理員", now_iso()),
            ],
        )
        con.executemany(
            "INSERT INTO service_requests(user_id,role,request_type,detail,status,"
            "reply,handled_by,created_at,handled_at) VALUES(?,?,?,?,?,?,?,?,?)",
            [
                ("s001", "student", "在學證明", "申請2份在學證明。", "pending",
                 "", "", now_iso(), ""),
                ("s002", "student", "成績單", "申請中文成績單1份。", "completed",
                 "已可至教務處領取。", "系統管理員", now_iso(), now_iso()),
                ("t001", "teacher", "教室設備", "申請借用單槍投影機一次。", "pending",
                 "", "", now_iso(), ""),
            ],
        )
        con.executemany(
            "INSERT INTO add_requests(student_id,course_id,reason,status,"
            "reviewed_by,review_note,created_at,reviewed_at)"
            " VALUES(?,?,?,?,?,?,?,?)",
            [
                ("s003", "CS302", "這學期專題需要資料庫實作能力，希望能加簽此課。",
                 "pending", "", "", now_iso(), ""),
                ("s003", "CS201", "想補強資料結構基礎，請老師協助加簽。",
                 "pending", "", "", now_iso(), ""),
            ],
        )
        con.commit()
    finally:
        con.close()


def verify_user(db_path, uid, password):
    con = connect(db_path)
    try:
        row = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if row and row["password"] == password:
            return dict(row)
        return None
    finally:
        con.close()


def get_user(db_path, uid):
    con = connect(db_path)
    try:
        row = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        return dict(row) if row else None
    finally:
        con.close()


def list_courses(db_path, keyword="", dept=""):
    con = connect(db_path)
    try:
        conds, args = [], []
        if keyword:
            kw = "%" + keyword + "%"
            conds.append("(c.id LIKE ? OR c.name LIKE ? OR c.teacher LIKE ?)")
            args += [kw, kw, kw]
        if dept:
            conds.append("c.dept=?")
            args.append(dept)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT c.*, (SELECT COUNT(*) FROM enrollments e"
            " WHERE e.course_id=c.id) AS enrolled"
            " FROM courses c" + where + " ORDER BY c.id",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def list_depts(db_path):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT DISTINCT dept FROM courses ORDER BY dept").fetchall()
        return [r["dept"] for r in rows]
    finally:
        con.close()


def get_schedule(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT c.* FROM courses c JOIN enrollments e"
            " ON e.course_id=c.id WHERE e.student_id=? ORDER BY c.id",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def total_credits(db_path, student_id):
    return sum(c["credits"] for c in get_schedule(db_path, student_id))


def time_conflict(a, b):
    """time_slot 格式: 首字星期 + 節次, 如 '一34'. 同星期且節次交集即衝堂."""
    if not a or not b:
        return False
    if a[0] != b[0]:
        return False
    return bool(set(a[1:]) & set(b[1:]))


def select_course(db_path, student_id, course_id):
    """回傳 (ok, msg). 擋修順序: 存在/重複/額滿/衝堂/學分上限."""
    con = connect(db_path)
    try:
        course = con.execute(
            "SELECT * FROM courses WHERE id=?", (course_id,)
        ).fetchone()
        if not course:
            return False, "查無此課程"
        dup = con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone()
        if dup:
            return False, "已選過此課程"
        enrolled = con.execute(
            "SELECT COUNT(*) AS n FROM enrollments WHERE course_id=?",
            (course_id,),
        ).fetchone()["n"]
        if enrolled >= course["capacity"]:
            return False, "人數已滿"
        mine = con.execute(
            "SELECT c.time_slot, c.credits FROM courses c"
            " JOIN enrollments e ON e.course_id=c.id WHERE e.student_id=?",
            (student_id,),
        ).fetchall()
        for m in mine:
            if time_conflict(m["time_slot"], course["time_slot"]):
                return False, "衝堂: 與已選課程時間重疊"
        total = sum(m["credits"] for m in mine) + course["credits"]
        if total > MAX_CREDITS:
            return False, "超過學分上限(%d)" % MAX_CREDITS
        con.execute(
            "INSERT INTO enrollments(student_id,course_id) VALUES(?,?)",
            (student_id, course_id),
        )
        con.commit()
        return True, "選課成功"
    finally:
        con.close()


def drop_course(db_path, student_id, course_id):
    con = connect(db_path)
    try:
        cur = con.execute(
            "DELETE FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        )
        con.commit()
        if cur.rowcount:
            return True, "退選成功"
        return False, "原本就沒選此課程"
    finally:
        con.close()


def score_to_point(score):
    if score is None:
        return None
    if score >= 90:
        return 4.0
    if score >= 80:
        return 3.0
    if score >= 70:
        return 2.0
    if score >= 60:
        return 1.0
    return 0.0


def teacher_courses(db_path, teacher_name):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT c.*, (SELECT COUNT(*) FROM enrollments e"
            " WHERE e.course_id=c.id) AS enrolled"
            " FROM courses c WHERE c.teacher=? ORDER BY c.id",
            (teacher_name,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def course_roster(db_path, course_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT u.id AS student_id, u.name AS student_name, e.score"
            " FROM enrollments e JOIN users u ON u.id=e.student_id"
            " WHERE e.course_id=? ORDER BY u.id",
            (course_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def set_score(db_path, course_id, student_id, score):
    """老師登分/改分. 回傳 (ok, msg)."""
    try:
        score = int(score)
    except (TypeError, ValueError):
        return False, "分數須為 0~100 的整數"
    if not 0 <= score <= 100:
        return False, "分數須為 0~100 的整數"
    con = connect(db_path)
    try:
        hit = con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone()
        if not hit:
            return False, "該學生未選此課程"
        con.execute(
            "UPDATE enrollments SET score=? WHERE student_id=? AND course_id=?",
            (score, student_id, course_id),
        )
        con.commit()
        return True, "登分成功"
    finally:
        con.close()


def add_course(db_path, cid, dept, name, teacher, credits, capacity,
               time_slot):
    """管理員開課. 回傳 (ok, msg)."""
    if not all([cid, dept, name, teacher, time_slot]):
        return False, "課號/科系/課名/老師/時間不可空白"
    try:
        credits, capacity = int(credits), int(capacity)
    except (TypeError, ValueError):
        return False, "學分與上限須為正整數"
    if credits <= 0 or capacity <= 0:
        return False, "學分與上限須為正整數"
    con = connect(db_path)
    try:
        dup = con.execute("SELECT 1 FROM courses WHERE id=?",
                          (cid,)).fetchone()
        if dup:
            return False, "課號已存在"
        con.execute(
            "INSERT INTO courses(id,dept,name,teacher,credits,capacity,"
            "time_slot) VALUES(?,?,?,?,?,?,?)",
            (cid, dept, name, teacher, credits, capacity, time_slot),
        )
        con.commit()
        return True, "開課成功"
    finally:
        con.close()


def get_grades(db_path, student_id):
    """已選課程含分數 (score 為 None 表尚未登分)."""
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT c.id, c.dept, c.name, c.credits, e.score"
            " FROM courses c JOIN enrollments e ON e.course_id=c.id"
            " WHERE e.student_id=? ORDER BY c.id",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def calc_gpa(db_path, student_id):
    """回傳 (avg百分制, gpa, n_graded). 只計已登分課程, 依學分加權."""
    rows = [r for r in get_grades(db_path, student_id)
            if r["score"] is not None]
    if not rows:
        return None, None, 0
    tot_cr = sum(r["credits"] for r in rows)
    avg = sum(r["score"] * r["credits"] for r in rows) / tot_cr
    gpa = sum(score_to_point(r["score"]) * r["credits"] for r in rows) / tot_cr
    return round(avg, 2), round(gpa, 2), len(rows)


# ---------------------------------------------------------------------------
# 個人資料與學籍
# ---------------------------------------------------------------------------


def get_profile(db_path, uid):
    con = connect(db_path)
    try:
        row = con.execute(
            "SELECT u.id, u.name, u.role,"
            " COALESCE(p.email,'') AS email,"
            " COALESCE(p.phone,'') AS phone,"
            " COALESCE(p.address,'') AS address,"
            " COALESCE(p.class_name,'') AS class_name,"
            " COALESCE(p.department,'') AS department,"
            " p.enrollment_year AS enrollment_year,"
            " COALESCE(p.updated_at,'') AS updated_at"
            " FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id"
            " WHERE u.id=?",
            (uid,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        con.close()


def update_profile(db_path, uid, email="", phone="", address=""):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if not user:
            return False, "查無此帳號"
        cur = get_profile(db_path, uid)
        email = str(email if email is not None else cur["email"]).strip()
        phone = str(phone if phone is not None else cur["phone"]).strip()
        address = str(address if address is not None else cur["address"]).strip()
        if len(email) > 120 or (email and ("@" not in email or "." not in email)):
            return False, "電子郵件格式不正確"
        if len(phone) > 40 or len(address) > 200:
            return False, "電話或地址過長"
        con.execute(
            "INSERT INTO user_profiles(user_id,email,phone,address,class_name,"
            "department,enrollment_year,updated_at) VALUES(?,?,?,?,?,?,?,?)"
            " ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,"
            " phone=excluded.phone, address=excluded.address,"
            " updated_at=excluded.updated_at",
            (uid, email, phone, address, cur["class_name"], cur["department"],
             cur["enrollment_year"], now_iso()),
        )
        con.commit()
        return True, "個人資料已更新"
    finally:
        con.close()


def get_class_rank(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT id FROM users WHERE role='student' ORDER BY id").fetchall()
    finally:
        con.close()
    stats = []
    for r in rows:
        avg, gpa, n = calc_gpa(db_path, r["id"])
        if n:
            stats.append((r["id"], gpa, avg))
    stats.sort(key=lambda x: (-x[1], -x[2], x[0]))
    total = len(rows)
    for idx, (sid, gpa, avg) in enumerate(stats, 1):
        if sid == student_id:
            return {"rank": idx, "total": total, "gpa": gpa, "avg": avg}
    return {"rank": None, "total": total, "gpa": None, "avg": None}


def graduation_audit(db_path, student_id):
    rows = get_grades(db_path, student_id)
    passed = sum(r["credits"] for r in rows
                 if r["score"] is not None and r["score"] >= 60)
    in_progress = sum(r["credits"] for r in rows if r["score"] is None)
    failed = sum(r["credits"] for r in rows
                 if r["score"] is not None and r["score"] < 60)
    remaining = max(0, GRADUATION_CREDITS - passed)
    return {
        "required": GRADUATION_CREDITS,
        "passed": passed,
        "in_progress": in_progress,
        "failed": failed,
        "remaining": remaining,
        "rate": round(passed / GRADUATION_CREDITS * 100, 1),
    }


# ---------------------------------------------------------------------------
# 課綱與教學評量
# ---------------------------------------------------------------------------


def get_syllabus(db_path, course_id):
    con = connect(db_path)
    try:
        row = con.execute(
            "SELECT s.*, c.name AS course_name FROM syllabi s"
            " LEFT JOIN courses c ON c.id=s.course_id WHERE s.course_id=?",
            (course_id,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        con.close()


def upload_syllabus(db_path, teacher_id, course_id, description,
                    objectives="", grading="", schedule="", materials=""):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以上傳課綱"
        course = con.execute("SELECT * FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if course["teacher"] != user["name"]:
            return False, "只能上傳自己課程的課綱"
        description = str(description or "").strip()
        if not description:
            return False, "課程簡介不可空白"
        if len(description) > 2000:
            return False, "課程簡介過長"
        con.execute(
            "INSERT INTO syllabi(course_id,description,objectives,grading,"
            "schedule,materials,updated_by,updated_at) VALUES(?,?,?,?,?,?,?,?)"
            " ON CONFLICT(course_id) DO UPDATE SET description=excluded.description,"
            " objectives=excluded.objectives, grading=excluded.grading,"
            " schedule=excluded.schedule, materials=excluded.materials,"
            " updated_by=excluded.updated_by, updated_at=excluded.updated_at",
            (course_id, description, str(objectives or "").strip(),
             str(grading or "").strip(), str(schedule or "").strip(),
             str(materials or "").strip(), user["name"], now_iso()),
        )
        con.commit()
        return True, "課綱已儲存"
    finally:
        con.close()


def submit_evaluation(db_path, student_id, course_id, rating, comment=""):
    try:
        rating = int(rating)
    except (TypeError, ValueError):
        return False, "評分需為 1~5 的整數"
    if not 1 <= rating <= 5:
        return False, "評分需為 1~5 的整數"
    comment = str(comment or "").strip()
    if len(comment) > 1000:
        return False, "評語過長（最多 1000 字）"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以填寫教學評量"
        enrolled = con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone()
        if not enrolled:
            return False, "未修習此課程，無法填寫評量"
        con.execute(
            "INSERT INTO evaluations(student_id,course_id,rating,comment,"
            "submitted_at) VALUES(?,?,?,?,?)"
            " ON CONFLICT(student_id,course_id) DO UPDATE SET"
            " rating=excluded.rating, comment=excluded.comment,"
            " submitted_at=excluded.submitted_at",
            (student_id, course_id, rating, comment, now_iso()),
        )
        con.commit()
        return True, "教學評量已送出"
    finally:
        con.close()


def list_evaluations(db_path, course_id=None, student_id=None):
    con = connect(db_path)
    try:
        conds, args = [], []
        if course_id:
            conds.append("e.course_id=?")
            args.append(course_id)
        if student_id:
            conds.append("e.student_id=?")
            args.append(student_id)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT e.*, u.name AS student_name, c.name AS course_name,"
            " c.teacher FROM evaluations e"
            " LEFT JOIN users u ON u.id=e.student_id"
            " LEFT JOIN courses c ON c.id=e.course_id" + where +
            " ORDER BY e.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def evaluation_summary(db_path, course_id):
    rows = list_evaluations(db_path, course_id=course_id)
    if not rows:
        return {"count": 0, "avg": None}
    return {
        "count": len(rows),
        "avg": round(sum(r["rating"] for r in rows) / len(rows), 2),
    }


# ---------------------------------------------------------------------------
# 加簽申請
# ---------------------------------------------------------------------------


def request_add_course(db_path, student_id, course_id, reason=""):
    reason = str(reason or "").strip()
    if len(reason) > 500:
        return False, "加簽理由過長"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請加簽"
        course = con.execute("SELECT 1 FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone():
            return False, "已選過此課程"
        if con.execute(
            "SELECT 1 FROM add_requests WHERE student_id=? AND course_id=?"
            " AND status='pending'",
            (student_id, course_id),
        ).fetchone():
            return False, "已有待審核的加簽申請"
        con.execute(
            "INSERT INTO add_requests(student_id,course_id,reason,status,"
            "created_at) VALUES(?,?,?,'pending',?)",
            (student_id, course_id, reason, now_iso()),
        )
        con.commit()
        return True, "加簽申請已送出"
    finally:
        con.close()


def _enrollment_block(con, student_id, course_id):
    course = con.execute("SELECT * FROM courses WHERE id=?",
                         (course_id,)).fetchone()
    if not course:
        return "查無此課程"
    if con.execute(
        "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
        (student_id, course_id),
    ).fetchone():
        return "已選過此課程"
    mine = con.execute(
        "SELECT c.time_slot, c.credits FROM courses c"
        " JOIN enrollments e ON e.course_id=c.id WHERE e.student_id=?",
        (student_id,),
    ).fetchall()
    for m in mine:
        if time_conflict(m["time_slot"], course["time_slot"]):
            return "衝堂: 與已選課程時間重疊"
    total = sum(m["credits"] for m in mine) + course["credits"]
    if total > MAX_CREDITS:
        return "超過學分上限(%d)" % MAX_CREDITS
    return ""


def review_add_request(db_path, teacher_id, req_id, approve, note=""):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以審核加簽"
        try:
            rid = int(req_id)
        except (TypeError, ValueError):
            return False, "申請編號不正確"
        req = con.execute(
            "SELECT r.*, c.teacher FROM add_requests r"
            " JOIN courses c ON c.id=r.course_id WHERE r.id=?",
            (rid,),
        ).fetchone()
        if not req:
            return False, "查無此加簽申請"
        if req["teacher"] != user["name"]:
            return False, "只能審核自己課程的加簽"
        if req["status"] != "pending":
            return False, "此申請已處理"
        approved = _is_true(approve)
        if approved:
            block = _enrollment_block(con, req["student_id"], req["course_id"])
            if block:
                return False, block
            con.execute(
                "INSERT INTO enrollments(student_id,course_id) VALUES(?,?)",
                (req["student_id"], req["course_id"]),
            )
            new_status, msg = "approved", "已核准加簽"
        else:
            new_status, msg = "rejected", "已駁回加簽"
        con.execute(
            "UPDATE add_requests SET status=?, reviewed_by=?, review_note=?,"
            " reviewed_at=? WHERE id=?",
            (new_status, user["name"], str(note or "").strip(), now_iso(), rid),
        )
        con.commit()
        return True, msg
    finally:
        con.close()


def list_add_requests(db_path, teacher_id=None, student_id=None, status=None):
    con = connect(db_path)
    try:
        conds, args = [], []
        if teacher_id:
            t = con.execute("SELECT * FROM users WHERE id=?",
                            (teacher_id,)).fetchone()
            if not t or t["role"] != "teacher":
                return []
            conds.append("c.teacher=?")
            args.append(t["name"])
        if student_id:
            conds.append("r.student_id=?")
            args.append(student_id)
        if status:
            conds.append("r.status=?")
            args.append(status)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT r.*, u.name AS student_name, c.name AS course_name,"
            " c.teacher FROM add_requests r"
            " LEFT JOIN users u ON u.id=r.student_id"
            " JOIN courses c ON c.id=r.course_id" + where +
            " ORDER BY r.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


# ---------------------------------------------------------------------------
# 出缺席與生活
# ---------------------------------------------------------------------------


def _valid_date(value):
    return bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(value or "")))


def record_attendance(db_path, teacher_id, course_id, student_id, date,
                      status, note=""):
    if not _valid_date(date):
        return False, "日期格式需為 YYYY-MM-DD"
    if status not in ATTENDANCE_STATUSES:
        return False, "出缺席狀態不正確"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以登記出缺席"
        course = con.execute("SELECT * FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if course["teacher"] != user["name"]:
            return False, "只能登記自己課程的出缺席"
        enrolled = con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone()
        if not enrolled:
            return False, "該學生未選此課程"
        con.execute(
            "INSERT INTO attendance(student_id,course_id,date,status,note,"
            "recorded_by) VALUES(?,?,?,?,?,?)"
            " ON CONFLICT(student_id,course_id,date) DO UPDATE SET"
            " status=excluded.status, note=excluded.note,"
            " recorded_by=excluded.recorded_by",
            (student_id, course_id, date, status, str(note or "").strip(),
             user["name"]),
        )
        con.commit()
        return True, "出缺席已登記"
    finally:
        con.close()


def get_attendance(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT a.*, c.name AS course_name, c.teacher"
            " FROM attendance a LEFT JOIN courses c ON c.id=a.course_id"
            " WHERE a.student_id=? ORDER BY a.date DESC, a.id DESC",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def attendance_summary(db_path, student_id):
    rows = get_attendance(db_path, student_id)
    counts = {s: 0 for s in ATTENDANCE_STATUSES}
    for r in rows:
        if r["status"] in counts:
            counts[r["status"]] += 1
    total = len(rows)
    counts["total"] = total
    counts["present_rate"] = (
        round((counts["present"] + counts["late"]) / total * 100, 1)
        if total else None
    )
    return counts


def list_teacher_attendance(db_path, teacher_id):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return []
        rows = con.execute(
            "SELECT a.*, u.name AS student_name, c.name AS course_name"
            " FROM attendance a JOIN courses c ON c.id=a.course_id"
            " LEFT JOIN users u ON u.id=a.student_id"
            " WHERE c.teacher=? ORDER BY a.date DESC, a.id DESC",
            (user["name"],),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def apply_leave(db_path, student_id, course_id, date, reason):
    if not _valid_date(date):
        return False, "日期格式需為 YYYY-MM-DD"
    reason = str(reason or "").strip()
    if not reason:
        return False, "請假原因不可空白"
    if len(reason) > 500:
        return False, "請假原因過長"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請請假"
        if not con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, course_id),
        ).fetchone():
            return False, "未修習此課程，無法請假"
        if con.execute(
            "SELECT 1 FROM leave_requests WHERE student_id=? AND course_id=?"
            " AND date=? AND status='pending'",
            (student_id, course_id, date),
        ).fetchone():
            return False, "同一天已有待審核的請假申請"
        con.execute(
            "INSERT INTO leave_requests(student_id,course_id,date,reason,"
            "status,created_at) VALUES(?,?,?,?,'pending',?)",
            (student_id, course_id, date, reason, now_iso()),
        )
        con.commit()
        return True, "請假申請已送出"
    finally:
        con.close()


def review_leave(db_path, teacher_id, leave_id, approve, note=""):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以審核請假"
        try:
            lid = int(leave_id)
        except (TypeError, ValueError):
            return False, "請假編號不正確"
        req = con.execute(
            "SELECT l.*, c.teacher FROM leave_requests l"
            " JOIN courses c ON c.id=l.course_id WHERE l.id=?",
            (lid,),
        ).fetchone()
        if not req:
            return False, "查無此請假申請"
        if req["teacher"] != user["name"]:
            return False, "只能審核自己課程的請假"
        if req["status"] != "pending":
            return False, "此申請已處理"
        approved = _is_true(approve)
        status = "approved" if approved else "rejected"
        note = str(note or "").strip()
        con.execute(
            "UPDATE leave_requests SET status=?, reviewed_by=?, review_note=?,"
            " reviewed_at=? WHERE id=?",
            (status, user["name"], note, now_iso(), lid),
        )
        if approved:
            con.execute(
                "INSERT INTO attendance(student_id,course_id,date,status,note,"
                "recorded_by) VALUES(?,?,?,'leave',?,?)"
                " ON CONFLICT(student_id,course_id,date) DO UPDATE SET"
                " status='leave', note=excluded.note,"
                " recorded_by=excluded.recorded_by",
                (req["student_id"], req["course_id"], req["date"],
                 note or req["reason"], user["name"]),
            )
        con.commit()
        return True, "已核准請假" if approved else "已駁回請假"
    finally:
        con.close()


def list_leave_requests(db_path, teacher_id=None, student_id=None, status=None):
    con = connect(db_path)
    try:
        conds, args = [], []
        if teacher_id:
            t = con.execute("SELECT * FROM users WHERE id=?",
                            (teacher_id,)).fetchone()
            if not t or t["role"] != "teacher":
                return []
            conds.append("c.teacher=?")
            args.append(t["name"])
        if student_id:
            conds.append("l.student_id=?")
            args.append(student_id)
        if status:
            conds.append("l.status=?")
            args.append(status)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT l.*, u.name AS student_name, c.name AS course_name,"
            " c.teacher FROM leave_requests l"
            " LEFT JOIN users u ON u.id=l.student_id"
            " JOIN courses c ON c.id=l.course_id" + where +
            " ORDER BY l.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def add_life_record(db_path, recorder_id, student_id, kind, title, detail="",
                    points=0, date=""):
    if kind not in LIFE_KINDS:
        return False, "紀錄類型需為獎勵或懲處"
    title = str(title or "").strip()
    if not title:
        return False, "紀錄標題不可空白"
    try:
        points = int(points or 0)
    except (TypeError, ValueError):
        return False, "加減分需為整數"
    if not -100 <= points <= 100:
        return False, "加減分需在 -100~100 之間"
    date = str(date or "").strip() or today_str()
    if not _valid_date(date):
        return False, "日期格式需為 YYYY-MM-DD"
    con = connect(db_path)
    try:
        recorder = con.execute("SELECT * FROM users WHERE id=?",
                               (recorder_id,)).fetchone()
        if not recorder or recorder["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以登錄生活紀錄"
        student = con.execute("SELECT * FROM users WHERE id=?",
                              (student_id,)).fetchone()
        if not student or student["role"] != "student":
            return False, "查無此學生"
        con.execute(
            "INSERT INTO life_records(student_id,kind,title,detail,points,date,"
            "recorded_by) VALUES(?,?,?,?,?,?,?)",
            (student_id, kind, title, str(detail or "").strip(), points, date,
             recorder["name"]),
        )
        con.commit()
        return True, "生活紀錄已新增"
    finally:
        con.close()


def list_life_records(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT * FROM life_records WHERE student_id=?"
            " ORDER BY date DESC, id DESC",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def apply_dorm(db_path, student_id, semester, building, reason=""):
    semester = str(semester or "").strip()
    building = str(building or "").strip()
    if not semester or not building:
        return False, "學期與宿舍棟別不可空白"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請住宿"
        if con.execute(
            "SELECT 1 FROM dorm_applications WHERE student_id=? AND semester=?"
            " AND status='pending'",
            (student_id, semester),
        ).fetchone():
            return False, "此學期已有待審核的住宿申請"
        con.execute(
            "INSERT INTO dorm_applications(student_id,semester,building,reason,"
            "status,created_at) VALUES(?,?,?,?,'pending',?)",
            (student_id, semester, building, str(reason or "").strip(),
             now_iso()),
        )
        con.commit()
        return True, "住宿申請已送出"
    finally:
        con.close()


def list_dorm_applications(db_path, student_id=None):
    con = connect(db_path)
    try:
        where, args = "", []
        if student_id:
            where, args = " WHERE d.student_id=?", [student_id]
        rows = con.execute(
            "SELECT d.*, u.name AS student_name FROM dorm_applications d"
            " LEFT JOIN users u ON u.id=d.student_id" + where +
            " ORDER BY d.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def review_dorm(db_path, reviewer_id, app_id, approve, note=""):
    return _review_application(
        db_path, reviewer_id, app_id, approve, note,
        table="dorm_applications", key="id", status_col="status",
        reviewer_cols=("reviewed_by", "review_note"),
        ok_msg="已核准住宿申請", no_msg="已駁回住宿申請",
        label="住宿申請",
    )


def apply_parking(db_path, student_id, vehicle_type="機車", plate=""):
    vehicle_type = str(vehicle_type or "機車").strip()
    plate = str(plate or "").strip().upper()
    if not plate:
        return False, "車牌不可空白"
    if len(plate) > 20:
        return False, "車牌過長"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請停車證"
        if con.execute(
            "SELECT 1 FROM parking_applications WHERE student_id=? AND plate=?"
            " AND status='pending'",
            (student_id, plate),
        ).fetchone():
            return False, "同一車牌已有待審核申請"
        con.execute(
            "INSERT INTO parking_applications(student_id,vehicle_type,plate,"
            "status,created_at) VALUES(?,?,?,'pending',?)",
            (student_id, vehicle_type, plate, now_iso()),
        )
        con.commit()
        return True, "停車證申請已送出"
    finally:
        con.close()


def list_parking_applications(db_path, student_id=None):
    con = connect(db_path)
    try:
        where, args = "", []
        if student_id:
            where, args = " WHERE p.student_id=?", [student_id]
        rows = con.execute(
            "SELECT p.*, u.name AS student_name FROM parking_applications p"
            " LEFT JOIN users u ON u.id=p.student_id" + where +
            " ORDER BY p.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def review_parking(db_path, reviewer_id, app_id, approve, note=""):
    return _review_application(
        db_path, reviewer_id, app_id, approve, note,
        table="parking_applications", key="id", status_col="status",
        reviewer_cols=("reviewed_by", "review_note"),
        ok_msg="已核准停車證申請", no_msg="已駁回停車證申請",
        label="停車證申請",
    )


def _review_application(db_path, reviewer_id, app_id, approve, note,
                        *, table, key, status_col, reviewer_cols,
                        ok_msg, no_msg, label):
    con = connect(db_path)
    try:
        reviewer = con.execute("SELECT * FROM users WHERE id=?",
                               (reviewer_id,)).fetchone()
        if not reviewer or reviewer["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以審核" + label
        try:
            rid = int(app_id)
        except (TypeError, ValueError):
            return False, "申請編號不正確"
        row = con.execute(
            "SELECT * FROM %s WHERE %s=?" % (table, key), (rid,)
        ).fetchone()
        if not row:
            return False, "查無此" + label
        if row[status_col] != "pending":
            return False, "此申請已處理"
        approved = _is_true(approve)
        status = "approved" if approved else "rejected"
        con.execute(
            "UPDATE %s SET status=?, %s=?, %s=? WHERE %s=?" % (
                table, reviewer_cols[0], reviewer_cols[1], key),
            (status, reviewer["name"], str(note or "").strip(), rid),
        )
        con.commit()
        return True, ok_msg if approved else no_msg
    finally:
        con.close()


# ---------------------------------------------------------------------------
# 財務與補助
# ---------------------------------------------------------------------------


def list_scholarships(db_path):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT * FROM scholarships ORDER BY deadline, id").fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def list_bills(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT * FROM bills WHERE student_id=?"
            " ORDER BY CASE status WHEN 'unpaid' THEN 0 ELSE 1 END, due_date, id",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def pay_bill(db_path, student_id, bill_id):
    con = connect(db_path)
    try:
        try:
            bid = int(bill_id)
        except (TypeError, ValueError):
            return False, "繳費單編號不正確"
        row = con.execute(
            "SELECT * FROM bills WHERE id=? AND student_id=?",
            (bid, student_id),
        ).fetchone()
        if not row:
            return False, "查無此繳費單"
        if row["status"] == "paid":
            return False, "此繳費單已繳清"
        con.execute(
            "UPDATE bills SET status='paid', paid_at=? WHERE id=?",
            (now_iso(), bid),
        )
        con.commit()
        return True, "繳費完成"
    finally:
        con.close()


def apply_loan(db_path, student_id, semester, amount, note=""):
    semester = str(semester or "").strip()
    if not semester:
        return False, "學期不可空白"
    try:
        amount = int(amount)
    except (TypeError, ValueError):
        return False, "貸款金額需為正整數"
    if not 1 <= amount <= 2000000:
        return False, "貸款金額需在 1~2000000 元之間"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請助學貸款"
        con.execute(
            "INSERT INTO loans(student_id,semester,amount,status,note,"
            "created_at) VALUES(?,?,?,'pending',?,?)",
            (student_id, semester, amount, str(note or "").strip(), now_iso()),
        )
        con.commit()
        return True, "助學貸款申請已送出"
    finally:
        con.close()


def list_loans(db_path, student_id=None):
    con = connect(db_path)
    try:
        where, args = "", []
        if student_id:
            where, args = " WHERE l.student_id=?", [student_id]
        rows = con.execute(
            "SELECT l.*, u.name AS student_name FROM loans l"
            " LEFT JOIN users u ON u.id=l.student_id" + where +
            " ORDER BY l.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def review_loan(db_path, reviewer_id, loan_id, approve, note=""):
    return _review_application(
        db_path, reviewer_id, loan_id, approve, note,
        table="loans", key="id", status_col="status",
        reviewer_cols=("reviewed_by", "review_note"),
        ok_msg="已核准助學貸款", no_msg="已駁回助學貸款",
        label="助學貸款申請",
    )


def apply_scholarship(db_path, student_id, scholarship_id, statement=""):
    statement = str(statement or "").strip()
    if len(statement) > 1000:
        return False, "申請自述過長（最多 1000 字）"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以申請獎助學金"
        sch = con.execute("SELECT * FROM scholarships WHERE id=?",
                          (scholarship_id,)).fetchone()
        if not sch:
            return False, "查無此獎助學金"
        if sch["deadline"] and sch["deadline"] < today_str():
            return False, "此獎助學金已過申請期限"
        if con.execute(
            "SELECT 1 FROM scholarship_apps WHERE student_id=?"
            " AND scholarship_id=? AND status IN ('pending','approved')",
            (student_id, scholarship_id),
        ).fetchone():
            return False, "已申請過此獎助學金"
        con.execute(
            "INSERT INTO scholarship_apps(student_id,scholarship_id,statement,"
            "status,created_at) VALUES(?,?,?,'pending',?)",
            (student_id, scholarship_id, statement, now_iso()),
        )
        con.commit()
        return True, "獎助學金申請已送出"
    finally:
        con.close()


def list_scholarship_apps(db_path, reviewer_id=None, student_id=None):
    con = connect(db_path)
    try:
        if reviewer_id:
            reviewer = con.execute("SELECT * FROM users WHERE id=?",
                                   (reviewer_id,)).fetchone()
            if not reviewer or reviewer["role"] not in ("teacher", "admin"):
                return []
        conds, args = [], []
        if student_id:
            conds.append("a.student_id=?")
            args.append(student_id)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT a.*, u.name AS student_name, s.name AS scholarship_name,"
            " s.amount, s.deadline FROM scholarship_apps a"
            " LEFT JOIN users u ON u.id=a.student_id"
            " JOIN scholarships s ON s.id=a.scholarship_id" + where +
            " ORDER BY a.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def review_scholarship(db_path, reviewer_id, app_id, approve, note=""):
    con = connect(db_path)
    try:
        reviewer = con.execute("SELECT * FROM users WHERE id=?",
                               (reviewer_id,)).fetchone()
        if not reviewer or reviewer["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以審核獎助學金"
        try:
            aid = int(app_id)
        except (TypeError, ValueError):
            return False, "申請編號不正確"
        row = con.execute("SELECT * FROM scholarship_apps WHERE id=?",
                          (aid,)).fetchone()
        if not row:
            return False, "查無此獎助學金申請"
        if row["status"] != "pending":
            return False, "此申請已處理"
        approved = _is_true(approve)
        status = "approved" if approved else "rejected"
        con.execute(
            "UPDATE scholarship_apps SET status=?, reviewed_by=?, review_note=?,"
            " reviewed_at=? WHERE id=?",
            (status, reviewer["name"], str(note or "").strip(), now_iso(), aid),
        )
        con.commit()
        return True, "已核准獎助學金" if approved else "已駁回獎助學金"
    finally:
        con.close()


# ---------------------------------------------------------------------------
# 數位學習 LMS
# ---------------------------------------------------------------------------


def _owned_course(db_path, teacher_id, course_id):
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以執行此操作"
        course = con.execute("SELECT * FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if course["teacher"] != user["name"]:
            return False, "只能操作自己課程的內容"
        return dict(user), None
    finally:
        con.close()


def add_material(db_path, uploader_id, course_id, title, kind="文件",
                 content=""):
    title = str(title or "").strip()
    if not title:
        return False, "教材標題不可空白"
    if len(title) > 120:
        return False, "教材標題過長"
    kind = str(kind or "文件").strip()[:20] or "文件"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (uploader_id,)).fetchone()
        if not user or user["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以新增教材"
        course = con.execute("SELECT * FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if user["role"] == "teacher" and course["teacher"] != user["name"]:
            return False, "只能新增自己課程的教材"
        con.execute(
            "INSERT INTO lms_materials(course_id,title,kind,content,"
            "uploaded_by,created_at) VALUES(?,?,?,?,?,?)",
            (course_id, title, kind, str(content or "").strip(),
             user["name"], now_iso()),
        )
        con.commit()
        return True, "教材已上傳"
    finally:
        con.close()


def list_materials(db_path, course_id=None, course_ids=None):
    if course_ids is not None and not course_ids:
        return []
    con = connect(db_path)
    try:
        conds, args = [], []
        if course_id:
            conds.append("m.course_id=?")
            args.append(course_id)
        if course_ids is not None:
            marks = ",".join("?" for _ in course_ids)
            conds.append("m.course_id IN (%s)" % marks)
            args.extend(list(course_ids))
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT m.*, c.name AS course_name, c.teacher"
            " FROM lms_materials m LEFT JOIN courses c ON c.id=m.course_id" +
            where + " ORDER BY m.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def create_assignment(db_path, creator_id, course_id, title, description="",
                      due_date=""):
    title = str(title or "").strip()
    if not title:
        return False, "作業標題不可空白"
    if len(title) > 120:
        return False, "作業標題過長"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (creator_id,)).fetchone()
        if not user or user["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以建立作業"
        course = con.execute("SELECT * FROM courses WHERE id=?",
                             (course_id,)).fetchone()
        if not course:
            return False, "查無此課程"
        if user["role"] == "teacher" and course["teacher"] != user["name"]:
            return False, "只能為自己課程建立作業"
        con.execute(
            "INSERT INTO lms_assignments(course_id,title,description,due_date,"
            "created_by,created_at) VALUES(?,?,?,?,?,?)",
            (course_id, title, str(description or "").strip(),
             str(due_date or "").strip(), user["name"], now_iso()),
        )
        con.commit()
        return True, "作業已建立"
    finally:
        con.close()


def list_assignments(db_path, course_id=None, course_ids=None):
    if course_ids is not None and not course_ids:
        return []
    con = connect(db_path)
    try:
        conds, args = [], []
        if course_id:
            conds.append("a.course_id=?")
            args.append(course_id)
        if course_ids is not None:
            marks = ",".join("?" for _ in course_ids)
            conds.append("a.course_id IN (%s)" % marks)
            args.extend(list(course_ids))
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT a.*, c.name AS course_name, c.teacher,"
            " (SELECT COUNT(*) FROM lms_submissions s"
            " WHERE s.assignment_id=a.id) AS submission_count"
            " FROM lms_assignments a LEFT JOIN courses c ON c.id=a.course_id" +
            where + " ORDER BY a.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def submit_assignment(db_path, student_id, assignment_id, content):
    content = str(content or "").strip()
    if not content:
        return False, "作業內容不可空白"
    if len(content) > 5000:
        return False, "作業內容過長（最多 5000 字）"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (student_id,)).fetchone()
        if not user or user["role"] != "student":
            return False, "只有學生可以繳交作業"
        try:
            aid = int(assignment_id)
        except (TypeError, ValueError):
            return False, "作業編號不正確"
        assignment = con.execute(
            "SELECT * FROM lms_assignments WHERE id=?", (aid,)).fetchone()
        if not assignment:
            return False, "查無此作業"
        enrolled = con.execute(
            "SELECT 1 FROM enrollments WHERE student_id=? AND course_id=?",
            (student_id, assignment["course_id"]),
        ).fetchone()
        if not enrolled:
            return False, "未修習此課程，無法繳交作業"
        con.execute(
            "INSERT INTO lms_submissions(assignment_id,student_id,content,"
            "submitted_at,score,feedback,graded_by) VALUES(?,?,?,?,NULL,'','')"
            " ON CONFLICT(assignment_id,student_id) DO UPDATE SET"
            " content=excluded.content, submitted_at=excluded.submitted_at,"
            " score=NULL, feedback='', graded_by=''",
            (aid, student_id, content, now_iso()),
        )
        con.commit()
        return True, "作業已繳交"
    finally:
        con.close()


def list_submissions(db_path, teacher_id=None, assignment_id=None):
    con = connect(db_path)
    try:
        conds, args = [], []
        if teacher_id:
            t = con.execute("SELECT * FROM users WHERE id=?",
                            (teacher_id,)).fetchone()
            if not t or t["role"] != "teacher":
                return []
            conds.append("c.teacher=?")
            args.append(t["name"])
        if assignment_id:
            conds.append("s.assignment_id=?")
            args.append(assignment_id)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT s.*, u.name AS student_name, a.title AS assignment_title,"
            " a.course_id, c.name AS course_name, c.teacher"
            " FROM lms_submissions s"
            " JOIN lms_assignments a ON a.id=s.assignment_id"
            " LEFT JOIN courses c ON c.id=a.course_id"
            " LEFT JOIN users u ON u.id=s.student_id" + where +
            " ORDER BY s.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def grade_submission(db_path, teacher_id, submission_id, score, feedback=""):
    try:
        score = int(score)
    except (TypeError, ValueError):
        return False, "分數須為 0~100 的整數"
    if not 0 <= score <= 100:
        return False, "分數須為 0~100 的整數"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (teacher_id,)).fetchone()
        if not user or user["role"] != "teacher":
            return False, "只有教師可以批改作業"
        try:
            sid = int(submission_id)
        except (TypeError, ValueError):
            return False, "繳交編號不正確"
        row = con.execute(
            "SELECT s.*, a.course_id, c.teacher FROM lms_submissions s"
            " JOIN lms_assignments a ON a.id=s.assignment_id"
            " JOIN courses c ON c.id=a.course_id WHERE s.id=?",
            (sid,),
        ).fetchone()
        if not row:
            return False, "查無此作業繳交紀錄"
        if row["teacher"] != user["name"]:
            return False, "只能批改自己課程的作業"
        con.execute(
            "UPDATE lms_submissions SET score=?, feedback=?, graded_by=?"
            " WHERE id=?",
            (score, str(feedback or "").strip(), user["name"], sid),
        )
        con.commit()
        return True, "作業已批改"
    finally:
        con.close()


def student_assignments(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT a.id AS assignment_id, a.course_id, c.name AS course_name,"
            " a.title, a.description, a.due_date, a.created_by,"
            " s.id AS submission_id, s.content AS submission_content,"
            " s.submitted_at, s.score, s.feedback"
            " FROM lms_assignments a"
            " JOIN courses c ON c.id=a.course_id"
            " JOIN enrollments e ON e.course_id=c.id AND e.student_id=?"
            " LEFT JOIN lms_submissions s ON s.assignment_id=a.id"
            " AND s.student_id=?"
            " ORDER BY CASE WHEN s.id IS NULL THEN 0 ELSE 1 END, a.due_date, a.id",
            (student_id, student_id),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def student_materials(db_path, student_id):
    con = connect(db_path)
    try:
        rows = con.execute(
            "SELECT m.*, c.name AS course_name, c.teacher"
            " FROM lms_materials m JOIN courses c ON c.id=m.course_id"
            " JOIN enrollments e ON e.course_id=c.id AND e.student_id=?"
            " ORDER BY m.id DESC",
            (student_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


# ---------------------------------------------------------------------------
# 公告與一般行政
# ---------------------------------------------------------------------------


def add_announcement(db_path, author_id, title, content, audience="all"):
    title = str(title or "").strip()
    content = str(content or "").strip()
    if not title or not content:
        return False, "公告標題與內容不可空白"
    if len(title) > 120 or len(content) > 2000:
        return False, "公告過長"
    if audience not in ("all", "student", "teacher"):
        audience = "all"
    con = connect(db_path)
    try:
        author = con.execute("SELECT * FROM users WHERE id=?",
                             (author_id,)).fetchone()
        if not author or author["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以發布公告"
        con.execute(
            "INSERT INTO announcements(title,content,audience,author,created_at)"
            " VALUES(?,?,?,?,?)",
            (title, content, audience, author["name"], now_iso()),
        )
        con.commit()
        return True, "公告已發布"
    finally:
        con.close()


def list_announcements(db_path, role=None):
    con = connect(db_path)
    try:
        if role in ("student", "teacher"):
            rows = con.execute(
                "SELECT * FROM announcements WHERE audience IN ('all',?)"
                " ORDER BY id DESC", (role,)
            ).fetchall()
        else:
            rows = con.execute(
                "SELECT * FROM announcements ORDER BY id DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def submit_service_request(db_path, user_id, request_type, detail=""):
    request_type = str(request_type or "").strip()
    if not request_type:
        return False, "申請項目不可空白"
    if len(request_type) > 60:
        return False, "申請項目過長"
    if len(str(detail or "")) > 1000:
        return False, "申請說明過長"
    con = connect(db_path)
    try:
        user = con.execute("SELECT * FROM users WHERE id=?",
                           (user_id,)).fetchone()
        if not user:
            return False, "查無此帳號"
        con.execute(
            "INSERT INTO service_requests(user_id,role,request_type,detail,"
            "status,created_at) VALUES(?,?,?,?,'pending',?)",
            (user_id, user["role"], request_type,
             str(detail or "").strip(), now_iso()),
        )
        con.commit()
        return True, "申請已送出"
    finally:
        con.close()


def list_service_requests(db_path, user_id=None, status=None):
    con = connect(db_path)
    try:
        conds, args = [], []
        if user_id:
            conds.append("r.user_id=?")
            args.append(user_id)
        if status:
            conds.append("r.status=?")
            args.append(status)
        where = (" WHERE " + " AND ".join(conds)) if conds else ""
        rows = con.execute(
            "SELECT r.*, u.name AS user_name FROM service_requests r"
            " LEFT JOIN users u ON u.id=r.user_id" + where +
            " ORDER BY r.id DESC",
            args,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        con.close()


def reply_service_request(db_path, handler_id, req_id, reply="",
                          status="completed"):
    if status not in REQUEST_STATUSES:
        return False, "狀態不正確"
    con = connect(db_path)
    try:
        handler = con.execute("SELECT * FROM users WHERE id=?",
                              (handler_id,)).fetchone()
        if not handler or handler["role"] not in ("teacher", "admin"):
            return False, "只有教師或管理員可以回覆申請"
        try:
            rid = int(req_id)
        except (TypeError, ValueError):
            return False, "申請編號不正確"
        row = con.execute("SELECT * FROM service_requests WHERE id=?",
                          (rid,)).fetchone()
        if not row:
            return False, "查無此申請"
        con.execute(
            "UPDATE service_requests SET status=?, reply=?, handled_by=?,"
            " handled_at=? WHERE id=?",
            (status, str(reply or "").strip(), handler["name"], now_iso(), rid),
        )
        con.commit()
        return True, "申請已回覆"
    finally:
        con.close()


# ---------------------------------------------------------------------------
# 角色儀表板彙整
# ---------------------------------------------------------------------------


def _decorate_scholarships(db_path, student_id):
    scholarships = list_scholarships(db_path)
    apps = list_scholarship_apps(db_path, student_id=student_id)
    by_sch = {}
    for app in apps:
        by_sch.setdefault(app["scholarship_id"], app)
    for sch in scholarships:
        app = by_sch.get(sch["id"])
        sch["application_status"] = app["status"] if app else None
        sch["application_id"] = app["id"] if app else None
        sch["application_note"] = app["review_note"] if app else ""
    return scholarships


def student_dashboard(db_path, student_id):
    user = get_user(db_path, student_id)
    if not user or user["role"] != "student":
        return None
    schedule = get_schedule(db_path, student_id)
    grades = get_grades(db_path, student_id)
    avg, gpa, graded = calc_gpa(db_path, student_id)
    syllabi = [syl for syl in (
        get_syllabus(db_path, c["id"]) for c in schedule
    ) if syl]
    return {
        "user": {"id": user["id"], "name": user["name"]},
        "profile": get_profile(db_path, student_id),
        "schedule": schedule,
        "syllabi": syllabi,
        "credits": sum(c["credits"] for c in schedule),
        "max_credits": MAX_CREDITS,
        "grades": grades,
        "avg": avg,
        "gpa": gpa,
        "graded": graded,
        "rank": get_class_rank(db_path, student_id),
        "graduation": graduation_audit(db_path, student_id),
        "attendance": get_attendance(db_path, student_id),
        "attendance_summary": attendance_summary(db_path, student_id),
        "leave_requests": list_leave_requests(db_path, student_id=student_id),
        "life_records": list_life_records(db_path, student_id),
        "dorm_applications": list_dorm_applications(db_path, student_id),
        "parking_applications": list_parking_applications(db_path, student_id),
        "bills": list_bills(db_path, student_id),
        "loans": list_loans(db_path, student_id),
        "scholarships": _decorate_scholarships(db_path, student_id),
        "scholarship_apps": list_scholarship_apps(db_path, student_id=student_id),
        "materials": student_materials(db_path, student_id),
        "assignments": student_assignments(db_path, student_id),
        "evaluations": list_evaluations(db_path, student_id=student_id),
        "announcements": list_announcements(db_path, role="student"),
        "service_requests": list_service_requests(db_path, user_id=student_id),
        "add_requests": list_add_requests(db_path, student_id=student_id),
    }


def teacher_dashboard(db_path, teacher_id):
    user = get_user(db_path, teacher_id)
    if not user or user["role"] != "teacher":
        return None
    courses = teacher_courses(db_path, user["name"])
    course_ids = [c["id"] for c in courses]
    syllabi = []
    course_stats = []
    evaluations = []
    for c in courses:
        syl = get_syllabus(db_path, c["id"])
        if syl:
            syllabi.append(syl)
        roster = course_roster(db_path, c["id"])
        scored = [r["score"] for r in roster if r["score"] is not None]
        ev = list_evaluations(db_path, course_id=c["id"])
        evaluations.extend(ev)
        course_stats.append({
            "course_id": c["id"],
            "course_name": c["name"],
            "roster_count": len(roster),
            "graded_count": len(scored),
            "avg_score": round(sum(scored) / len(scored), 2) if scored else None,
            "max_score": max(scored) if scored else None,
            "min_score": min(scored) if scored else None,
            "pass_count": sum(1 for s in scored if s >= 60),
            "evaluation_count": len(ev),
            "evaluation_avg": (
                round(sum(e["rating"] for e in ev) / len(ev), 2) if ev else None
            ),
        })
    return {
        "user": {"id": user["id"], "name": user["name"]},
        "profile": get_profile(db_path, teacher_id),
        "courses": courses,
        "syllabi": syllabi,
        "course_stats": course_stats,
        "add_requests": list_add_requests(db_path, teacher_id=teacher_id),
        "leave_requests": list_leave_requests(db_path, teacher_id=teacher_id),
        "attendance_records": list_teacher_attendance(db_path, teacher_id),
        "evaluations": evaluations,
        "scholarship_apps": list_scholarship_apps(db_path, reviewer_id=teacher_id),
        "loans": list_loans(db_path),
        "materials": list_materials(db_path, course_ids=course_ids),
        "assignments": list_assignments(db_path, course_ids=course_ids),
        "submissions": list_submissions(db_path, teacher_id=teacher_id),
        "announcements": list_announcements(db_path),
        "service_requests": list_service_requests(db_path, user_id=teacher_id),
    }


def admin_dashboard(db_path, admin_id):
    user = get_user(db_path, admin_id)
    if not user or user["role"] != "admin":
        return None
    return {
        "user": {"id": user["id"], "name": user["name"]},
        "profile": get_profile(db_path, admin_id),
        "courses": list_courses(db_path),
        "service_requests": list_service_requests(db_path),
        "scholarship_apps": list_scholarship_apps(db_path, reviewer_id=admin_id),
        "dorm_applications": list_dorm_applications(db_path),
        "parking_applications": list_parking_applications(db_path),
        "loans": list_loans(db_path),
        "announcements": list_announcements(db_path),
    }
