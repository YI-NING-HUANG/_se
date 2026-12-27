# HW2 app3：金大校務系統 v1.3（學生 + 老師 + 管理員）

> 純 Python 標準函式庫 + sqlite3，不需 `pip install`。
> 由 `app2` 凍結複製而來，保留學生/老師/管理員既有功能（回歸測試涵蓋），
> v1.3 再加入學生端與老師端的六大領域功能。
> 本機雙擊即看：`index.html`；要操作：`python app.py --serve 8080` 開 http://127.0.0.1:8080/

## v1.3 新增（相對 v1.2）
- 新增老師帳號 `t003`（許明哲，密碼 `1234`，任教 `CS302` 資料庫系統）。
- 登入頁提供「展示帳號快速登入」，可手選學生／老師／管理員帳號；登入後依角色顯示不同導覽與頁面。
- 學生端 `/student`「學習中心」與老師端 `/teacher`「教師中心」分流；跨角色頁面／操作回 `403 權限不足`。
- 六大領域（學生端 + 老師端）：

| 領域 | 學生端 | 老師端 |
|---|---|---|
| 一、課務與選課 | 課程查詢、加退選、課表、看課綱、加簽申請、期末教學評量 | 授課列表、修課名單、加簽審核、上傳課綱、查看評量回饋 |
| 二、成績與學籍 | 成績、GPA、班排名、畢業學分檢核、在學證明／成績單／轉系等申請 | 點名登分／改分、課程成績統計、及格人數統計 |
| 三、出缺席與生活 | 出缺席查詢、請假申請、獎懲紀錄、住宿與停車證申請 | 登記出缺席、請假審核、登錄學生獎懲紀錄 |
| 四、財務與補助 | 繳費單與繳費、助學貸款申請、獎助學金申請與進度 | 獎助學金推薦審核、檢視學生助學貸款申請 |
| 五、數位學習 LMS | 瀏覽教材、繳交／重新繳交作業、看批改回饋 | 上傳教材、建立作業、批改作業 |
| 六、一般行政 | 公告、行政申請與回覆、個人資料維護 | 發布公告、個人資料維護 |

## 展示帳號（皆為虛構假名）
- 學生：`s001` 金小奕、`s002` 門小寧、`s003` 沙小安（密碼 `1234`）
- 老師：`t001` 高志遠（CS101/CS201/CS203）、`t002` 韓美玲（BA201）、`t003` 許明哲（CS302）（密碼 `1234`）
- 管理員：`admin` 系統管理員（密碼 `admin123`）

## 展示用種子資料（v1.3 擴充）
- 共 16 門課程；`t001` 任教 `CS101`、`CS201`、`CS203`（Web 程式設計，四56），其中 `s002` 已選 `CS203`（尚未登分），教師端有學生名單可示範登分。
- 課綱：`CS101`、`CS201`、`CS203`、`CS302`、`BA201`、`GE101`、`PE101`、`EN101` 皆有；學生課表可展開所選課程的課綱。
- LMS：`s001`（GE101/EN101）、`s002`（BA201/PE101/CS203）、`s003`（GE101/PE101/EN101）皆有教材與作業；另有 `s001`/`s003` 的 GE101 作業與 `s002` 的 CS203 作業可展示批改、回饋與待批改狀態。
- 申請資料：`s001` 有待審住宿、停車、獎助學金與在學證明；`s002` 有待審 BA201/CS203 請假與助學貸款，並有 CS203 教材與作業；`s003` 有 CS302 與 CS201 兩筆待審加簽（分別由 `t003`、`t001` 審核）。
- 測試鎖定資料維持不變：CS101 上限 2、CS101/CS201 同為一34衝堂；`s001` 平均 82.0/GPA 2.5、`s002` 平均 86.25/GPA 3.25、`s003` 平均 84.0/GPA 2.8；既有 24 個單元測試仍全部通過。

## 快速開始
```bash
python homework/HW02/app3/app.py --initdb
python homework/HW02/app3/app.py --serve 8080
# 開 http://127.0.0.1:8080/ ；可手選 t003/1234 看教師中心，或 s001/1234 看學習中心
```

## 檢測（凍結前必過，含 app1/app2/app3 舊功能回歸）
```bash
bash homework/HW02/app3/test.sh 2>&1 | tee homework/HW02/app3/test-report.txt
# 或統一入口（會另存 test-report3.txt）
bash homework/HW02/test/test3.sh
```
目前結果：24 個單元測試全過、14 項檢查 `PASS=14 FAIL=0`、`ALL CHECKS PASSED`。

## 結構
```
app3/
  app.py        # 網頁層 http.server（角色路由、登入快速選擇、六大領域頁面、/action）
  school.py     # 核心邏輯 sqlite3（可單測；既有 15 個函式 + v1.3 新功能）
  schema.sql    # v1.3 schema：原 3 張表 + 個人資料/課綱/評量/加簽/出缺席/請假/
                #   生活/住宿/停車/繳費/貸款/獎助學金/LMS/公告/行政申請共 19 張新表
  tests/        # 24 個單元測試（temp db，不需開 server）
  test.sh / test-report.txt / index.html
```

## 頁面與 API 摘要
- 既有路由保留：`/login`、`/courses`、`/schedule`、`/grades`、`/teaching`、`/gradebook`、`/addcourse`、`/select`、`/drop`、`/setscore`。
- 新增頁面：`/student`、`/teacher`、`/profile`、`/syllabus?course=...`、`/requests`（管理員審核）。
- 新增統一動作端點 `POST /action`（以 `op` 分派）：`update_profile`、`upload_syllabus`、`submit_evaluation`、`request_add`、`review_add`、`record_attendance`、`apply_leave`、`review_leave`、`add_life`、`apply_dorm`、`apply_parking`、`pay_bill`、`apply_loan`、`apply_scholarship`、`review_scholarship`、`add_material`、`create_assignment`、`submit_assignment`、`grade_submission`、`post_announcement`、`service_request`、`review_service`、`review_dorm`、`review_parking`、`review_loan`。
- 既有 API 保留：`GET /api/courses`、`GET /api/schedule`、`GET /api/grades`。
