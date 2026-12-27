# HW2 docs：靜態展示頁（獨立於版本資料夾）

> 用連結看：https://yi-ning-huang.github.io/_se/homework/HW02/docs/
> 本機看：雙擊 `index.html`（免網路、免 server）。
> 實際操作（登入/選課/六大領域）請跑 `app3` 的 server。

## 重建
```bash
python homework/HW02/docs/build.py
# 或先更新 app3 測試報告
bash homework/HW02/app3/test.sh 2>&1 | tee homework/HW02/app3/test-report.txt
python homework/HW02/docs/build.py
```
會從 `../app3`（v1.3）的種子帳號/課程 + `app3/test-report.txt` 重新產生
`index.html` + `school.html` + `app.html`。

本資料夾不參與 `app1/app2/app3` 的 `test.sh` 版本門檻。
