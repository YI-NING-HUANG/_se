---
title: 前後端、UI/UX 與工程工具選型對照表
subtitle: 把工具放回決策脈絡，而不是比誰的星號多
summary: 選型不是找最強的工具，而是找最適合目前團隊、風險與維護能力的組合。這份對照表用「適用情境、代價、替代方案」三個角度整理常見選擇。
minutes: 10
tags: [工具選型, 前端, 後端, UIUX, DevOps, 決策]
outcomes:
  - 依團隊規模、風險與維護能力選擇工具
  - 辨識每個選型背後的隱形成本
  - 在 ADR 中記錄選擇、替代方案與退出條件
---

## A.1 如何使用這份表

先寫下三個限制：**團隊熟悉度、交付期限、維運能力**。任何工具只要在這三項中有一項明顯不合格，就不應該因為「業界很紅」而導入。

> 選型的目標不是零風險，而是把風險放在團隊看得見、養得起的地方。

## A.2 前端框架與渲染架構

| 方案 | 適用情境 | 主要收益 | 主要代價 | 替代方案 |
|---|---|---|---|---|
| React + Next.js | 需要 SEO、SSR、全端路由與 React 生態 | 生態完整、招聘容易、可整合 AI/3D | 框架抽象多、快取與 hydration 需理解 | Remix、Astro、SvelteKit |
| Vue + Nuxt | 團隊熟悉 Vue、需要 SSR | 學習曲線平緩、DX 好 | 生態較小、跨團隊共用較少 | Next.js、SvelteKit |
| Astro | 內容網站、少量互動 | 預設零 JS、載入極快 | 複雜應用需額外架構 | Nextra、VitePress |
| SvelteKit | 重視效能與簡潔 | 執行期小、語法直覺 | 人才與生態較少 | Nuxt、Next.js |
| Vite SPA | 內部工具、後台 | 啟動快、架構自由 | 無 SSR/SEO，需自行處理路由 | Next.js、Remix |

**預設建議**：內容與行銷頁用 Astro；產品與後台用 Next.js 或 Nuxt；不要為了一個 landing page 導入完整 SSR 框架。

## A.3 樣式與設計系統

| 方案 | 適用情境 | 主要收益 | 主要代價 | 替代方案 |
|---|---|---|---|---|
| CSS Modules | 中小型團隊、漸進採用 | 原生、無額外執行期 | 跨元件主題較弱 | Tailwind、vanilla-extract |
| Tailwind CSS | 快速迭代、設計 token 明確 | 一致性高、產出快 | 類名長、需規範 | Panda CSS、CSS Modules |
| CSS-in-JS | 元件高度動態 | 樣式與狀態綁定 | 執行期成本、SSR 複雜 | Tailwind、vanilla-extract |
| Design Tokens + CSS 變數 | 多主題、跨平台 | 設計與程式共用語言 | 需要治理與命名規範 | 各框架內建主題 |
| 無頭元件庫 | 需要無障礙與行為一致 | 行為與樣式分離 | 仍需自行設計視覺 | Radix、Headless UI、Ark UI |

**預設建議**：Design Token 用 CSS 變數；元件樣式用 Tailwind 或 CSS Modules；行為複雜的元件優先採用無頭元件庫。

## A.4 後端語言與框架

| 方案 | 適用情境 | 主要收益 | 主要代價 | 替代方案 |
|---|---|---|---|---|
| Node.js + Fastify/Nest | 與前端同語言、API 為主 | 生態大、開發快 | CPU 密集較弱 | Go、FastAPI |
| Python + FastAPI | 資料、AI、ML 服務 | 生態強、開發快 | 高併發需調校 | Node.js、Go |
| Go | 高併發、基礎設施服務 | 效能好、部署簡單 | 開發速度與生態較慢 | Rust、Node.js |
| Java/Kotlin + Spring | 大型企業、既有生態 | 成熟、工具完整 | 啟動與維護成本高 | .NET、Node.js |
| .NET | 企業整合、Windows 生態 | 效能與工具成熟 | 跨平台仍需注意 | Java、Node.js |

**預設建議**：CRUD 與 BFF 用 Node.js；AI/資料服務用 FastAPI；高吞吐基礎服務用 Go。不要為了 microservice 而 microservice。

## A.5 資料庫與儲存

| 方案 | 適用情境 | 主要收益 | 主要代價 | 替代方案 |
|---|---|---|---|---|
| PostgreSQL | 交易、關聯、多數預設 | 功能完整、生態成熟 | 時序與全文檢索需擴充 | MySQL、SQL Server |
| TimescaleDB | 時序資料、工業監控 | SQL 友善、壓縮與連續聚合 | 需維運與調校 | InfluxDB、QuestDB |
| Redis | 快取、佇列、即時狀態 | 低延遲、資料結構豐富 | 持久化與記憶體成本 | Memcached、Valkey |
| S3 相容物件儲存 | 圖片、模型、備份 | 便宜、可擴充 | 需處理權限與生命週期 | 本地 NAS、雲端儲存 |
| Elasticsearch/OpenSearch | 全文檢索、日誌 | 搜尋能力強 | 維運成本高 | PostgreSQL FTS、Meilisearch |

**預設建議**：先從 PostgreSQL 開始；有明確時序或搜尋需求再拆分，並定義資料擁有者與同步策略。

## A.6 UI/UX 與協作工具

| 工具 | 適用情境 | 主要收益 | 注意 |
|---|---|---|---|
| Figma | 介面設計、原型、交付 | 協作強、Variants 與 Auto Layout | 元件庫治理與權限需規劃 |
| FigJam | 工作坊、旅程地圖 | 快速共創 | 不要當成正式文件 |
| Storybook | 元件目錄與視覺測試 | 設計與工程共同語言 | 需持續維護 |
| Maze / Useberry | 遠端易用性測試 | 快速收集行為 | 樣本代表性有限 |
| Hotjar / PostHog | 行為分析、熱點圖 | 真實使用洞察 | 隱私與同意要處理 |
| axe DevTools | 無障礙檢查 | 快速找常見問題 | 不能取代人工測試 |

## A.7 DevOps 與可觀測性

| 方案 | 適用情境 | 主要收益 | 主要代價 | 替代方案 |
|---|---|---|---|---|
| GitHub Actions | 大多數團隊 | 生態大、整合容易 | 大型矩陣成本需控制 | GitLab CI、CircleCI |
| Docker + Kubernetes | 多服務、需標準化部署 | 可移植、生態完整 | 學習與維運成本高 | 受管容器、VM |
| Terraform/OpenTofu | 雲端與基礎設施 | 宣告式、可審查 | 狀態管理與漂移 | Pulumi、CloudFormation |
| OpenTelemetry | 跨服務追蹤與指標 | 標準化、可攜 | 導入與取樣需規劃 | 各雲原生方案 |
| Sentry | 前端與後端錯誤 | 快速定位、可追溯 | 成本隨事件量增加 | Rollbar、自建 |

## A.8 選型記錄模板

```md
# ADR-012：採用 PostgreSQL 作為主要交易資料庫

## 背景
需要多租戶、交易一致性與關聯查詢，團隊已有 PostgreSQL 維運經驗。

## 選項
- PostgreSQL
- MySQL
- DynamoDB

## 決定
採用 PostgreSQL，搭配 Row Level Security 做租戶隔離。

## 代價
需要處理連線池、備份與遷移；時序資料另評估 TimescaleDB。

## 退出條件
若寫入吞吐或地理分散需求超出單一區域能力，重新評估分散式資料庫。
```

> 好的 ADR 不是證明自己選對，而是讓未來的人知道當時交換了什麼。
