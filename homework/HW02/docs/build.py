#!/usr/bin/env python3
"""HW2 docs 展示頁產生器 (純標準函式庫).

以 app3 v1.3 的種子資料與測試報告產生靜態展示頁,
雙擊 file:// 能看, 推上 GitHub Pages 用連結也能看.
與 app1/app2/app3 版本資料夾完全區隔, 不參與版本門檻.

用法:
  python homework/HW02/docs/build.py
"""
import html
import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
APP3_DIR = os.path.join(BASE_DIR, "..", "app3")
sys.path.insert(0, APP3_DIR)
import school  # noqa: E402

PAGES_URL = "https://yi-ning-huang.github.io/_se/homework/HW02/docs/"
VERSION = "1.3.0"

CSS = ("body{font-family:sans-serif;max-width:960px;margin:24px auto;"
       "padding:0 16px;line-height:1.7}table{border-collapse:collapse;width:100%}"
       "td,th{border:1px solid #ccc;padding:6px 8px;font-size:14px;vertical-align:top}"
       "th{background:#f2f2f2}pre{background:#f6f6f6;padding:12px;overflow:auto}"
       "nav a{margin-right:12px}code{background:#f2f2f2;padding:1px 4px}")


def page(title, body):
    return ("<!doctype html><html lang='zh-Hant'><head><meta charset='utf-8'>"
            "<meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>%s</title><style>%s</style></head>"
            "<body><nav><a href='index.html'>展示首頁</a>"
            "<a href='school.html'>school.py 原始碼</a>"
            "<a href='app.html'>app.py 原始碼</a></nav><hr>%s</body></html>"
            % (html.escape(title), CSS, body))


def source_page(path, title):
    with open(path, encoding="utf-8") as f:
        src = f.read()
    body = "<h1>%s (%d 行)</h1><pre>%s</pre>" % (
        html.escape(title), len(src.splitlines()), html.escape(src))
    return page(title, body)


def main():
    report_path = os.path.join(APP3_DIR, "test-report.txt")
    report = ""
    if os.path.exists(report_path):
        with open(report_path, encoding="utf-8", errors="ignore") as f:
            report = f.read()
    role_label = {"student": "學生", "teacher": "老師", "admin": "管理員"}
    users = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td></tr>"
        % (html.escape(u[0]), html.escape(u[1]), html.escape(role_label.get(u[3], u[3])),
           html.escape(u[2]))
        for u in school.SEED_USERS)
    courses = "".join(
        "<tr><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td><td>%s</td>"
        "<td>%s</td></tr>"
        % tuple(html.escape(str(x)) for x in c) for c in school.SEED_COURSES)
    body = """<h1>金大校務系統 v{version} 展示頁（學生 + 老師 + 管理員）</h1>
<p>純 Python 標準函式庫 + sqlite3，不需 pip install。
本專案所有人名皆為<b>虛構假名</b>，與現實人物無關。
課程橫跨多系所（資工/電機/企管/觀光/食品/護理/社工/通識/體育/語文），
取材自綜合型大學常見開課，非單一系所。</p>
<h2>怎麼看</h2>
<ul><li><b>本機雙擊</b>：直接用瀏覽器開這個 <code>index.html</code>（免網路免 server）。</li>
<li><b>用連結</b>：推上 GitHub 後開 <a href="{pages}">{pages}</a>。</li>
<li><b>實際操作</b>（登入/選課/六大領域需跑 server）：
<pre>python homework/HW02/app3/app.py --initdb
python homework/HW02/app3/app.py --serve 8080
# 開 http://127.0.0.1:8080/ （同 Wi-Fi 加 --host 0.0.0.0）</pre></li></ul>
<h2>v1.3 角色與帳號（登入頁可快速手選）</h2>
<p>學生、老師與管理員登入後看到不同導覽與頁面；學生只能進學習中心、老師只能進教師中心，跨角色頁面回 403 權限不足。</p>
<table><tr><th>帳號</th><th>姓名(假名)</th><th>角色</th><th>密碼</th></tr>{users}</table>
<h2>六大領域功能</h2>
<table><tr><th>領域</th><th>學生端</th><th>老師端</th></tr>
<tr><td>一、課務與選課</td><td>課程查詢、加退選、課表、看課綱、加簽申請、期末教學評量</td><td>授課列表、修課名單、加簽審核、上傳課綱、查看評量回饋</td></tr>
<tr><td>二、成績與學籍</td><td>成績、GPA、班排名、畢業學分檢核、學籍與證件申請</td><td>點名登分/改分、課程成績統計、及格統計</td></tr>
<tr><td>三、出缺席與生活</td><td>出缺席查詢、請假申請、獎懲紀錄、住宿與停車證申請</td><td>登記出缺席、請假審核、登錄學生獎懲紀錄</td></tr>
<tr><td>四、財務與補助</td><td>繳費單與繳費、助學貸款、獎助學金申請與進度</td><td>獎助學金推薦審核、檢視學生助學貸款申請</td></tr>
<tr><td>五、數位學習 LMS</td><td>瀏覽教材、繳交作業、查看批改回饋</td><td>上傳教材、建立作業、批改作業</td></tr>
<tr><td>六、一般行政</td><td>公告、行政申請與回覆、個人資料維護</td><td>發布公告、個人資料維護</td></tr></table>
<p>管理員：開課管理、申請審核（一般行政、獎助學金、住宿、停車證、助學貸款）。</p>
<h2>預設課程 ({n} 門)</h2>
<p>v1.3 展示種子資料：t001 高志遠任教 CS101/CS201/CS203（Web 程式設計，四56），s002 已選 CS203；
s001/s002/s003 所選課程皆有課綱與 LMS 教材／作業，另有 s002 待審助學貸款、s003 的 CS201 加簽申請與
s002 的 BA201／CS203 請假申請可展示審核流程。</p>
<table><tr><th>課號</th><th>科系</th><th>課名</th><th>老師(假名)</th><th>學分</th><th>上限</th><th>時間</th></tr>{courses}</table>
<h2>版本對照</h2>
<table><tr><th>版</th><th>資料夾</th><th>內容</th></tr>
<tr><td>v1.0</td><td>app1/</td><td>選課核心：登入、查詢、加退選、擋修、課表</td></tr>
<tr><td>v1.1</td><td>app2/</td><td>app1 + 成績查詢/平均/GPA</td></tr>
<tr><td>v1.2</td><td>app3/（中間版）</td><td>app2 + 老師登分 + 管理員開課、角色導覽</td></tr>
<tr><td>v1.3 期末擴充</td><td>app3/（目前）</td><td>老師 t003、登入手選帳號、師生介面分流、六大領域功能、24 單元測試 + 14 檢查</td></tr>
<tr><td>展示</td><td>docs/（本頁）</td><td>靜態展示，不參與版本門檻</td></tr></table>
<h2>檢測報告 (app3/test-report.txt)</h2><pre>{report}</pre>
<h2>原始碼瀏覽</h2>
<ul><li><a href='school.html'>school.py</a>（核心邏輯與資料表操作）</li>
<li><a href='app.html'>app.py</a>（角色路由、頁面、/action 與展示產生器）</li></ul>""".format(
        version=VERSION, pages=PAGES_URL, users=users, courses=courses,
        n=len(school.SEED_COURSES), report=html.escape(report))
    with open(os.path.join(BASE_DIR, "index.html"), "w",
              encoding="utf-8") as f:
        f.write(page("金大校務系統 v%s 展示" % VERSION, body))
    with open(os.path.join(BASE_DIR, "school.html"), "w",
              encoding="utf-8") as f:
        f.write(source_page(os.path.join(APP3_DIR, "school.py"), "school.py"))
    with open(os.path.join(BASE_DIR, "app.html"), "w",
              encoding="utf-8") as f:
        f.write(source_page(os.path.join(APP3_DIR, "app.py"), "app.py"))
    print("docs 已產生: index.html + school.html + app.html")


if __name__ == "__main__":
    main()
