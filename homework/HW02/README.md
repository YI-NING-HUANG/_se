# HW2：類似金門大學校務系統的專案程式

> Python 為主、純標準函式庫 + sqlite3，老師不需 `pip install` 即可跑。
> 版一（主要功能）放在 `app1/`，之後每加一版就加一個資料夾 `app2, app3...`。
> 靜態展示（免 server、可用連結看）獨立放在 `docs/`，不佔用版本編號。
>
> 線上展示頁：https://yi-ning-huang.github.io/_se/homework/HW02/docs/
> 本機雙擊即看：`docs/index.html`
>
> 個資聲明：本專案所有人名皆為虛構假名，與現實人物無關；
> 課程橫跨多系所，取材自綜合型大學常見開課。

## 版本門檻（你定的規則）
1. 每一版資料夾內都有自己的 `test.sh` + `test-report.txt`（同 HW1 性質）。
2. 該版 `bash test.sh` 出現 `ALL CHECKS PASSED` 才能凍結、複製開下一版。
3. 下一版 `test.sh` 必須含上一版的回歸測試（不能把選課核心改壞）。

執行方式（每版相同，統一入口在 `test/`）：
```bash
bash homework/HW02/test/test.sh    # v1.0 (app1)
bash homework/HW02/test/test2.sh   # v1.1 (app2)
bash homework/HW02/test/test3.sh   # v1.3 (app3)
bash homework/HW02/test/test-all.sh  # 一次全跑
```

## 版本對照
| 版 | 資料夾 | 測試入口 | 測試結果 | 內容 |
|----|--------|----------|----------|------|
| v1.0 主要功能 | `app1/` | `test/test.sh` | `test/test-report.txt` | 選課核心：登入、課程查詢/搜尋、加選/退選、擋修（額滿/衝堂/學分上限/重複）、我的課表 | PASS=13 FAIL=0，ALL CHECKS PASSED |
| v1.1 | `app2/` | `test/test2.sh` | `test/test-report2.txt` | = app1 + 我的成績（分數/等第/加權平均/GPA）+ `/api/grades`，含 app1 回歸 | PASS=13 FAIL=0，ALL CHECKS PASSED |
| v1.2 | `app3/`（中間版） | `test/test3.sh` | `test/test-report3.txt` | = app2 + 老師登分/改分 + 管理員開課，導覽按角色顯示，含回歸 |
| v1.3 期末擴充（目前） | `app3/` | `test/test3.sh` | `test/test-report3.txt` | 新增老師 `t003`、登入快速手選帳號、學生／老師介面分流；六大領域（課務選課、成績學籍、出缺席生活、財務補助、LMS、一般行政）師生功能；24 單元測試 + 14 檢查 PASS=14 FAIL=0 |
| 展示（非版本） | `docs/` | — | — | 靜態展示頁：雙擊或 Pages 連結可看；`python docs/build.py` 重建 |

> 測試分門別類收在 `test/`：`test.sh`=v1.0、`test2.sh`=v1.1、`test3.sh`=v1.2→v1.3 的 app3 最新版，
> `test-all.sh` 一次全跑，詳見 `test/README.md`。

## app3 v1.3 快速開始（老師用）
```bash
python homework/HW02/app3/app.py --initdb
python homework/HW02/app3/app.py --serve 8080
# 開 http://127.0.0.1:8080/ ，可手選 s001/1234（學生）或 t003/1234（老師）
# 免跑 server 也能看：雙擊 homework/HW02/app3/index.html 或 homework/HW02/docs/index.html
```

> v1.3 展示種子資料已擴充為 16 門課程：`t001` 任教 CS101/CS201/CS203（Web 程式設計），
> `s002` 已選 CS203；`s001`/`s002`/`s003` 皆有對應課程的課綱、LMS 教材與作業，
> 另有 `s002` 待審助學貸款與 `s003` CS201 加簽申請。完整帳號與資料說明見
> `homework/HW02/app3/README.md`。

## app1 快速開始（老師用）
```bash
python homework/HW02/app1/app.py --initdb
python homework/HW02/app1/app.py --serve 8080
# 開 http://127.0.0.1:8080/ ，帳號 s001 密碼 1234
# 免跑 server 也能看：雙擊 homework/HW02/app1/index.html
```
