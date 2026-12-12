#!/usr/bin/env python3
"""
輔大新生全攻略 - 人機協同 AI Agent 自動對時腳本
=================================================

用途
----
由 GitHub Actions 每日排程或手動 workflow_dispatch 觸發，
抓取輔大官方網頁 → 交給 Gemini 擷取最新時程 → 覆寫 data/schedule.json。
前端會讀取這份 JSON 自動更新甘特圖與代辦清單。

為何是「人機協同、低算力」？
--------------------------
每天只執行一次，或由維護者手動觸發，不做頻繁背景輪詢。

安裝
----
    pip install requests google-generativeai

執行
----
    export GEMINI_API_KEY="你的_Gemini_API_金鑰"
    python scripts/ai_agent.py

金鑰申請：https://aistudio.google.com/app/apikey
"""

import json
import hashlib
import html
import os
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import requests
import google.generativeai as genai

# --- 設定 ---------------------------------------------------------------
SCHEDULE_PATH = Path(__file__).resolve().parent.parent / "data" / "schedule.json"
MODEL_NAME = "gemini-2.5-flash"

SOURCES = [
    {"name": "輔大新生專區", "url": "https://fjcuadm.fju.edu.tw/speed.php?id=2"},
    {"name": "學校行事曆", "url": "http://www.secretariat.fju.edu.tw/article.jsp?articleID=8"},
    {"name": "選課公告", "url": "https://course.fju.edu.tw/newsDetail.jsp?newsID=196&newsClassID=13"},
]

HEADERS = {"User-Agent": "Mozilla/5.0 (FJU-Freshman-Agent)"}


# --- 工具函式 -----------------------------------------------------------
def html_to_text(markup: str) -> str:
    """移除非內容區塊並保留表格／段落換行，方便模型辨識日期與事項。"""
    markup = re.sub(r"<script[\s\S]*?</script>", " ", markup, flags=re.I)
    markup = re.sub(r"<style[\s\S]*?</style>", " ", markup, flags=re.I)
    markup = re.sub(
        r"</?(?:br|p|div|li|tr|td|th|h[1-6])\b[^>]*>",
        "\n",
        markup,
        flags=re.I,
    )
    text = re.sub(r"<[^>]+>", " ", markup)
    text = html.unescape(text)
    lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)[:12000]


def crawl() -> str:
    docs = []
    successful_sources = 0
    for src in SOURCES:
        try:
            resp = requests.get(src["url"], headers=HEADERS, timeout=20)
            resp.raise_for_status()
            resp.encoding = resp.apparent_encoding or "utf-8"
            docs.append(f"# 來源：{src['name']} ({src['url']})\n{html_to_text(resp.text)}")
            successful_sources += 1
            print(f"[agent] 已抓取 {src['name']}", file=sys.stderr)
        except Exception as exc:  # noqa: BLE001
            print(f"[agent] 抓取失敗 {src['url']}: {exc}", file=sys.stderr)
            docs.append(f"# 來源：{src['name']}（抓取失敗）")
    if not successful_sources:
        raise RuntimeError("所有官方來源都無法取得，取消更新以保留現有資料")
    return "\n\n---\n\n".join(docs)


def load_current() -> dict:
    with open(SCHEDULE_PATH, "r", encoding="utf-8") as fh:
        return json.load(fh)


def build_prompt(current: dict, documents: str) -> str:
    today_str = date.today().isoformat()

    return f"""你是一位輔仁大學的學務分析專家兼智慧時程管理助理。
今天是：{today_str}。

請根據官方網頁內容更新新生時程表（gantt）與代辦事項（todos）。

【重要規則】
- 只收錄官方文字明確支持的日期與事項，不要根據往年日期推算或補造日期。
- 只保留今天（{today_str}）仍未結束的時程；已結束的項目不要輸出。
- 只有找到明確日期才新增或更新時程；找不到新日期時沿用現有且尚未過期的資料。
- 同一事件沿用現有資料中的 id；新事件使用穩定、簡短的英文 kebab-case id。
- 日期必須是有效的 `YYYY-MM-DD`，且結束日不可早於開始日。
- 待辦事項只保留官方內容或現有資料有根據的項目，不要添加通用猜測。

請「只」回傳符合下列結構的 JSON（不要加註解或 markdown code fence）：
{{
  "gantt": [
    {{"id": "stable-event-id", "label": "時程名稱", "start": "YYYY-MM-DD", "end": "YYYY-MM-DD"}}
  ],
  "todos": [{{"text": "一句有來源根據的新生必做事項"}}],
  "summary": "一到兩句話的更新重點摘要"
}}

現有資料（可沿用仍有效的項目，不可將過期項目當成新資料）：
{json.dumps({"gantt": current["gantt"], "todos": current["todos"]}, ensure_ascii=False, indent=2)}

官方網頁內容（標示抓取失敗的來源不可作為證據）：
{documents}
"""

def call_gemini(prompt: str) -> dict:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print("[agent] 錯誤：未設定 GEMINI_API_KEY 環境變數", file=sys.stderr)
        sys.exit(1)

    genai.configure(api_key=api_key)
    model = genai.GenerativeModel(MODEL_NAME)
    resp = model.generate_content(
        prompt,
        generation_config={"response_mime_type": "application/json"},
    )
    return json.loads(resp.text)


def merge_and_save(current: dict, extracted: dict) -> dict:
    if not isinstance(extracted, dict):
        raise ValueError("AI 回傳格式錯誤：預期為 JSON 物件")

    raw_gantt = extracted.get("gantt")
    raw_todos = extracted.get("todos")
    if not isinstance(raw_gantt, list) or not isinstance(raw_todos, list):
        raise ValueError("AI 回傳格式錯誤：gantt 與 todos 必須是陣列")

    today = date.today()
    gantt = []
    seen_ids = set()
    for task in raw_gantt:
        if not isinstance(task, dict):
            raise ValueError("AI 回傳格式錯誤：時程項目必須是物件")
        raw_start = task.get("start")
        raw_end = task.get("end")
        date_pattern = r"\d{4}-\d{2}-\d{2}"
        if (
            not isinstance(raw_start, str)
            or not re.fullmatch(date_pattern, raw_start)
            or not isinstance(raw_end, str)
            or not re.fullmatch(date_pattern, raw_end)
        ):
            raise ValueError("AI 回傳的時程日期不是有效的 YYYY-MM-DD")
        try:
            start = date.fromisoformat(raw_start)
            end = date.fromisoformat(raw_end)
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError("AI 回傳的時程日期不是有效的 YYYY-MM-DD") from exc
        if end < start:
            raise ValueError(f"AI 回傳的時程結束日早於開始日：{task.get('label', '')}")
        if end < today:
            continue
        task_id = task.get("id")
        label = task.get("label")
        if not isinstance(task_id, str) or not task_id.strip() or not isinstance(label, str) or not label.strip():
            raise ValueError("AI 回傳格式錯誤：每項時程都必須有 id 與名稱")
        task_id = task_id.strip()
        if task_id in seen_ids:
            raise ValueError(f"AI 回傳了重複的時程 id：{task_id}")
        seen_ids.add(task_id)
        gantt.append(
            {
                "id": task_id,
                "label": label.strip(),
                "start": start.isoformat(),
                "end": end.isoformat(),
            }
        )

    if not gantt and any(
        date.fromisoformat(task["end"]) >= today
        for task in current.get("gantt", [])
        if isinstance(task, dict) and isinstance(task.get("end"), str)
    ):
        raise ValueError("AI 未擷取到任何有效時程，取消更新以保留現有資料")

    todos = []
    for item in raw_todos:
        if not isinstance(item, dict) or not isinstance(item.get("text"), str) or not item["text"].strip():
            raise ValueError("AI 回傳格式錯誤：每項待辦都必須有文字")
        text = item["text"].strip()
        item_id = hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]
        todos.append({"id": f"ai-{item_id}", "text": text})

    gantt.sort(key=lambda task: (task["start"], task["end"], task["id"]))
    if not todos:
        todos = current.get("todos", [])

    content_changed = gantt != current.get("gantt", []) or todos != current.get("todos", [])
    updated_at = (
        datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        if content_changed
        else current.get("updatedAt")
    )
    updated = {
        "updatedAt": updated_at or datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "updatedBy": "ai-agent" if content_changed else current.get("updatedBy", "seed"),
        "gantt": gantt,
        "todos": todos,
    }
    with open(SCHEDULE_PATH, "w", encoding="utf-8") as fh:
        json.dump(updated, fh, ensure_ascii=False, indent=2)
    return updated


def main() -> None:
    print("[agent] 開始人機協同對時…", file=sys.stderr)
    current = load_current()
    documents = crawl()
    prompt = build_prompt(current, documents)
    extracted = call_gemini(prompt)
    updated = merge_and_save(current, extracted)
    print("[agent] 對時完成，摘要：", extracted.get("summary", "(無)"), file=sys.stderr)
    print(json.dumps(updated, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
