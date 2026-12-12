# 部署與交班指引

輔大新生全攻略：Next.js 前端 + JSON 資料 + 人機協同 AI Agent（Gemini）。

## 架構總覽

```
官方網站 ──▶ GitHub Actions（每日執行 Python AI Agent）──▶ data/schedule.json
                                                            │
                                                            ▼
使用者 ──▶ Next.js 前端 ◀── Vercel 自動部署 ◀── GitHub push
              │
              └── 自訂卡片／連結：只存於目前瀏覽器的 localStorage
```

- **官方時程與待辦**：由 `data/schedule.json` 驅動，只透過 AI Agent 更新。
- **自訂卡片與連結**：編輯模式下保存在目前瀏覽器，不會同步到其他使用者。
- **編輯模式**：無密碼；只編輯本機自訂卡片與連結，不會改寫官方時程。

---

## 部署到 Vercel

1. 將專案推上 GitHub，於 [vercel.com](https://vercel.com) 匯入。
2. 在 GitHub repository secrets 設定 `GEMINI_API_KEY`。
3. GitHub Actions 每天台灣時間 08:00 抓取官方資料；也可到 Actions 手動執行「AI Schedule Sync」。
4. Agent 有變更時會 commit `data/schedule.json`，Vercel 偵測 push 後重新部署。

若抓取來源全部失敗或 AI 回傳格式／日期不合法，workflow 會失敗並保留原資料，不會用錯誤結果覆蓋時程。

---

## 本機手動執行 Python Agent

```bash
pip install -r scripts/requirements.txt
export GEMINI_API_KEY="你的金鑰"
python scripts/ai_agent.py      # 會就地更新 data/schedule.json
```

---

## 每年交班檢查清單

1. 把 repo / Vercel 專案的管理權移交給新代理人。
2. 確認 `GEMINI_API_KEY` secret 有效，並手動執行一次 workflow 檢查新學年度時程。
3. 核對 AI 擷取結果與官方公告；若結果不正確，修正 `scripts/ai_agent.py` 的來源或提示規則。
