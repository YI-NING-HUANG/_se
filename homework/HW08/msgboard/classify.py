"群組訊息分流與行動卡抽取規則。"

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Any, Optional

STICKER_RE = re.compile(
    r"[\(\[（【][^）\]】()]{0,12}(?:貼圖|表情|圖示|sticker)[^）\]】()]{0,4}[\)\]）】]",
    re.IGNORECASE,
)
EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF\U00002600-\U000027BF\uFE0F\u200D\u20E3]+"
)
SPACE_RE = re.compile(r"\s+")
PUNCT_ONLY_RE = re.compile(r"[\s，。！？!?,.~～…、：:;；\-－_]+")
PHONE_MOBILE_RE = re.compile(r"(?<!\d)09\d{2}[-\s]?\d{3}[-\s]?\d{3}(?!\d)")
PHONE_LANDLINE_RE = re.compile(r"(?<!\d)0\d{1,2}[-\s]?\d{3,4}[-\s]?\d{3,4}(?!\d)")
EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}")
LINE_RE = re.compile(
    r"(?<![A-Za-z])(?:LINE)(?:\s*ID)?\s*[:：]?\s*(?:@?[A-Za-z0-9._-]{4,})",
    re.IGNORECASE,
)
TW_ID_RE = re.compile(r"(?<![A-Za-z0-9])[A-Z][12]\d{8}(?![A-Za-z0-9])")

REACTION_WORDS = {
    "收到", "收到謝謝", "好", "好的", "好喔", "好哦", "謝謝", "謝謝大家",
    "謝謝您", "感謝", "辛苦了", "辛苦大家", "哈哈", "哈哈哈", "哈哈哈哈",
    "嗯", "嗯嗯", "ok", "okay", "了解", "知道了", "沒問題", "可以",
    "對", "是的", "讚", "很棒", "太棒了", "+1", "666", "早安", "午安",
    "晚安", "大家早", "大家早安", "早",
}
ACK_PREFIX_RE = re.compile(
    r"^(?:收到|好的|好喔|好哦|ok|okay|了解|知道了|沒問題|謝謝|感謝|辛苦了)"
    r"(?:[\s，,。.!！~～]|$)",
    re.IGNORECASE,
)
CHAT_HINT_RE = re.compile(r"(哈哈|笑死|太好笑|貼圖|辛苦了|謝謝大家|早安|午安|晚安|真棒|太扯)")

URGENT_EXPLICIT_RE = re.compile(
    r"(緊急|急件|火警|停電|停水|漏水|電梯故障|意外|受傷|急救|缺貨|停課|停班)"
)
URGENT_CHANGE_RE = re.compile(
    r"(取消|改到|改為|改成|改至|更改|延期|延後|改期|更換|停課|停班|"
    r"(?:時間|地點|集合|會議|活動|數量|日期|班次|截止).{0,8}(?:改|提前|取消|延後))"
)
TASK_RE = re.compile(
    r"(請|麻煩|拜託|記得|要|需|需要|繳|交|帶|準備|回報|確認|排班|值班|交接|"
    r"領取|簽名|填寫|上傳|繳交|通知|聯絡|回電|統計|整理|訂|領|轉交|交給|"
    r"處理|完成|檢查|清點|盤點|補件|送達)"
)
SCHEDULE_RE = re.compile(r"(開會|集合|上課|會議|面試|看診|報到|出發|上線|線上會議)")

KNOWN_PEOPLE = (
    "副組長", "王姐", "組長", "主任", "美玲", "阿明", "小林", "班長",
    "經理", "廠商", "值班同仁", "護理師", "清潔人員", "櫃檯",
)
AUDIENCE_WORDS = ("大家", "各位", "所有人", "全體", "同仁", "團隊")
EXCLUDED_PEOPLE = {
    "大家", "各位", "所有人", "全體", "同仁", "我們", "你們", "他們", "一下",
    "記得", "今天", "明天", "下午", "上午", "晚上", "早上", "早點", "盡快",
    "立刻", "馬上", "一起", "所有", "相關", "負責", "確認", "準備",
}
GREETING_RE = re.compile(
    r"^(?:各位|大家|大家好|早安|午安|晚安|各位早安|大家早安|各位午安|大家午安|哈囉|嗨)+[\s，,！!。.:：~～]*"
)

DATE_WORD_RE = re.compile(
    r"(今天|今晚|明天|明早|明晚|後天)"
    r"(?:\s*(上午|下午|中午|晚上|早上)?\s*(\d{1,2})(?:[:：點时時](\d{1,2})?)?)?"
)
MONTH_DAY_RE = re.compile(
    r"(?:(\d{1,2})月(\d{1,2})日|(\d{1,2})/(\d{1,2}))"
    r"(?:\s*(上午|下午|中午|晚上|早上)?\s*(\d{1,2})(?:[:：點时時](\d{1,2})?)?)?"
)
WEEKDAY_RE = re.compile(
    r"(?:週|周|星期)([一二三四五六日天])"
    r"(?:\s*(上午|下午|中午|晚上|早上)?\s*(\d{1,2})(?:[:：點时時](\d{1,2})?)?)?"
)
CLOCK_RE = re.compile(
    r"(上午|下午|中午|晚上|早上)?\s*(\d{1,2})(?:[:：點时時](\d{1,2})?)?"
    r"(?=\s*(?:前|以前|之前|截止|完成|回報|回覆|交|到|開會|集合|上課|開始))"
)
DOTTED_TIME_RE = re.compile(
    r"(上午|下午|中午|晚上|早上)?\s*(\d{1,2})(?:[:：](\d{1,2})|點(\d{1,2})?分?)"
)
SUFFIX_RE = re.compile(r"^(以前|之前|前)")
PERIOD_RE = re.compile(r"(上午|下午|中午|晚上|早上)")
CHANGE_TIME_RE = re.compile(
    r"(?:改到|改為|改成|改至|延期到|延後到|提前到|提前至|改期到|更換為)"
    r"\s*(?P<time>(?:(?P<period>上午|下午|中午|晚上|早上)\s*)?"
    r"(?P<hour>\d{1,2})(?:[:：點时時](?P<minute>\d{1,2})?))"
    r"(?P<suffix>以前|之前|前)?"
)


def _ensure_aware(moment: Optional[datetime]) -> datetime:
    if moment is None:
        return datetime.now().astimezone()
    if moment.tzinfo is None:
        return moment.astimezone()
    return moment


def clean_body(body: str) -> str:
    text = STICKER_RE.sub(" ", body or "")
    text = EMOJI_RE.sub(" ", text)
    text = text.replace("\u3000", " ")
    return SPACE_RE.sub(" ", text).strip()


def redact_sensitive(text: str) -> str:
    result = PHONE_MOBILE_RE.sub("[電話已隱藏]", text or "")
    result = PHONE_LANDLINE_RE.sub("[電話已隱藏]", result)
    result = EMAIL_RE.sub("[信箱已隱藏]", result)
    result = LINE_RE.sub("[LINE ID 已隱藏]", result)
    result = TW_ID_RE.sub("[證號已隱藏]", result)
    return result


def is_reaction_only(plain: str) -> bool:
    core = PUNCT_ONLY_RE.sub("", plain).lower()
    if not core:
        return True
    return core in REACTION_WORDS or (core.startswith("哈哈") and len(core) <= 12)


def _strip_suffix(snippet: str, rest: str) -> str:
    suffix_match = SUFFIX_RE.match(rest)
    if suffix_match and not snippet.endswith(("前", "以前", "之前")):
        return snippet + suffix_match.group(1)
    return snippet


def _apply_period(day: datetime, period: Optional[str], hour: Optional[int], minute: Optional[int]) -> datetime:
    if hour is None:
        return day.replace(hour=23, minute=59, second=0, microsecond=0)
    resolved = hour
    if period in ("下午", "晚上") and resolved < 12:
        resolved += 12
    elif period == "中午" and resolved < 11:
        resolved += 12
    elif period in ("上午", "早上") and resolved == 12:
        resolved = 0
    return day.replace(hour=resolved % 24, minute=minute or 0, second=0, microsecond=0)


def _parse_hour_minute(hour_text: str, minute_text: Optional[str]) -> tuple[int, int]:
    return int(hour_text), int(minute_text) if minute_text else 0


def _infer_period(text: str, position: int, explicit: Optional[str]) -> Optional[str]:
    if explicit:
        return explicit
    prefix = text[max(0, position - 12):position]
    matches = list(PERIOD_RE.finditer(prefix))
    return matches[-1].group(1) if matches else None


def _clock_search(plain: str, start: int = 0) -> Optional[dict[str, Any]]:
    candidates = []
    for pattern in (CLOCK_RE, DOTTED_TIME_RE):
        found = pattern.search(plain, start)
        if found:
            candidates.append(found)
    if not candidates:
        return None
    match = min(candidates, key=lambda item: (item.start(), -(item.end() - item.start())))
    period = match.group(1)
    hour_text = match.group(2)
    minute_text = match.group(3)
    if minute_text is None and match.lastindex and match.lastindex >= 4:
        minute_text = match.group(4)
    if hour_text is None:
        return None
    inferred = _infer_period(plain, match.start(), period)
    snippet = _strip_suffix(match.group(0).strip(), plain[match.end():])
    label = snippet if period else f"{inferred or ''}{snippet}"
    hour, minute = _parse_hour_minute(hour_text, minute_text)
    return {
        "label": SPACE_RE.sub(" ", label).strip(),
        "period": inferred,
        "hour": hour,
        "minute": minute,
        "end": match.end(),
    }


def extract_deadline(plain: str, sent_at: Optional[datetime] = None) -> dict[str, Any]:
    sent = _ensure_aware(sent_at)
    day = sent.replace(hour=0, minute=0, second=0, microsecond=0)

    change_match = CHANGE_TIME_RE.search(plain)
    if change_match:
        period = _infer_period(plain, change_match.start("time"), change_match.group("period"))
        hour = int(change_match.group("hour"))
        minute = int(change_match.group("minute") or 0)
        time_snippet = SPACE_RE.sub(" ", change_match.group("time").strip())
        if not change_match.group("period") and period:
            time_snippet = f"{period}{time_snippet}"
        suffix = change_match.group("suffix") or ""
        return {
            "label": f"{time_snippet}{suffix}",
            "due_at": _apply_period(day, period, hour, minute),
        }

    for pattern in (DATE_WORD_RE, MONTH_DAY_RE, WEEKDAY_RE):
        match = pattern.search(plain)
        if not match:
            continue
        rest = plain[match.end():]
        label = SPACE_RE.sub(" ", _strip_suffix(match.group(0), rest).strip())

        if pattern is DATE_WORD_RE:
            word = match.group(1)
            offset = {"今天": 0, "今晚": 0, "明天": 1, "明早": 1, "明晚": 1, "後天": 2}[word]
            target_day = day + timedelta(days=offset)
            period = match.group(2)
            if word == "今晚" and period is None:
                period = "晚上"
            if word == "明早" and period is None:
                period = "早上"
            if word == "明晚" and period is None:
                period = "晚上"
            hour = int(match.group(3)) if match.group(3) else None
            minute = int(match.group(4)) if match.group(4) else 0
            if hour is None:
                clock = _clock_search(plain, match.end())
                if clock:
                    combined = f"{label} {clock['label']}".strip()
                    return {
                        "label": combined,
                        "due_at": _apply_period(
                            target_day, clock["period"], clock["hour"], clock["minute"]
                        ),
                    }
            due = _apply_period(target_day, period, hour, minute)
            return {"label": label, "due_at": due}
        if pattern is MONTH_DAY_RE:
            month = int(match.group(1) or match.group(3))
            date_num = int(match.group(2) or match.group(4))
            period = match.group(5)
            hour = int(match.group(6)) if match.group(6) else None
            minute = int(match.group(7)) if match.group(7) else 0
            try:
                target_day = day.replace(month=month, day=date_num)
            except ValueError:
                return {"label": label, "due_at": None}
            if hour is None:
                clock = _clock_search(plain, match.end())
                if clock:
                    combined = f"{label} {clock['label']}".strip()
                    return {
                        "label": combined,
                        "due_at": _apply_period(
                            target_day, clock["period"], clock["hour"], clock["minute"]
                        ),
                    }
            due = _apply_period(target_day, period, hour, minute)
            if due < sent - timedelta(days=180):
                try:
                    due = due.replace(year=due.year + 1)
                except ValueError:
                    pass
            return {"label": label, "due_at": due}
        if pattern is WEEKDAY_RE:
            mapping = {"一": 0, "二": 1, "三": 2, "四": 3, "五": 4, "六": 5, "日": 6, "天": 6}
            target_weekday = mapping[match.group(1)]
            days_ahead = (target_weekday - sent.weekday()) % 7
            target_day = day + timedelta(days=days_ahead)
            period = match.group(2)
            hour = int(match.group(3)) if match.group(3) else None
            minute = int(match.group(4)) if match.group(4) else 0
            if hour is None:
                clock = _clock_search(plain, match.end())
                if clock:
                    combined = f"{label} {clock['label']}".strip()
                    return {
                        "label": combined,
                        "due_at": _apply_period(
                            target_day, clock["period"], clock["hour"], clock["minute"]
                        ),
                    }
            due = _apply_period(target_day, period, hour, minute)
            return {"label": label, "due_at": due}

    clock = _clock_search(plain, 0)
    if clock:
        due = _apply_period(day, clock["period"], clock["hour"], clock["minute"])
        return {"label": clock["label"], "due_at": due}

    return {"label": "", "due_at": None}


def extract_person(plain: str, sender: Optional[str] = None) -> str:
    mention = re.search(r"@([\w\u4e00-\u9fff]{2,12})", plain)
    if mention:
        return mention.group(1)
    if re.search(r"(跟我說|跟我講|找我|回我|私我|告訴我)", plain):
        return sender or "我"
    audience_match = re.search(
        r"(?:請|麻煩|通知|告訴|拜託)\s*(大家|各位|所有人|全體|同仁|團隊)", plain
    )
    if audience_match:
        return "全體同仁"
    for word in AUDIENCE_WORDS:
        if word in plain and re.search(r"(請|麻煩|通知|告訴|給)", plain):
            return "全體同仁"
    known_names = "|".join(re.escape(name) for name in sorted(KNOWN_PEOPLE, key=len, reverse=True))
    direct_known = re.search(
        rf"(?:請|麻煩|拜託|通知|聯絡|告訴|交給|給|找|向|回報給?|回電給?)\s*({known_names})",
        plain,
    )
    if direct_known:
        return direct_known.group(1)
    target_match = re.search(
        r"(?:通知|聯絡|告訴|交給|給|找|向|回報給?|回電給?)\s*"
        r"([\u4e00-\u9fff]{2,4})",
        plain,
    )
    if target_match and target_match.group(1) not in EXCLUDED_PEOPLE:
        return target_match.group(1)
    polite_match = re.search(r"(?:請|麻煩)\s*([\u4e00-\u9fff]{2,4})", plain)
    if polite_match:
        candidate = polite_match.group(1)
        if candidate not in EXCLUDED_PEOPLE and (
            candidate.startswith(("小", "阿"))
            or candidate.endswith(("姐", "哥", "長", "任"))
        ):
            return candidate
    for name in sorted(KNOWN_PEOPLE, key=len, reverse=True):
        if name in plain:
            return name
    return "團隊"


def compact_action(plain: str, max_len: int = 56) -> str:
    text = GREETING_RE.sub("", plain).strip(" ，,。.!！")
    text = redact_sensitive(text)
    text = SPACE_RE.sub(" ", text).strip()
    if len(text) <= max_len:
        return text
    return text[: max_len - 1].rstrip("，,、；; ") + "…"


def _chat_result(plain: str) -> dict[str, Any]:
    return {
        "category": "chat",
        "urgency": "low",
        "action": "",
        "who": "",
        "deadline": "",
        "due_at": None,
        "reason": "",
        "is_change": False,
        "redacted": redact_sensitive(plain) != plain,
    }


def _match_reason(plain: str) -> tuple[bool, str, bool]:
    explicit = URGENT_EXPLICIT_RE.search(plain)
    if explicit:
        return True, explicit.group(1), False
    change = URGENT_CHANGE_RE.search(plain)
    if change:
        return True, "取消或異動", True
    return False, "", False


def classify_message(
    body: str,
    sent_at: Optional[datetime] = None,
    sender: Optional[str] = None,
) -> dict[str, Any]:
    sent = _ensure_aware(sent_at)
    plain = clean_body(body)
    if not plain or is_reaction_only(plain):
        return _chat_result(plain)

    deadline = extract_deadline(plain, sent)
    urgent, reason, is_change = _match_reason(plain)
    task_keyword = bool(TASK_RE.search(plain)) or bool(
        deadline["label"] and SCHEDULE_RE.search(plain)
    )

    if not urgent and ACK_PREFIX_RE.match(plain) and not task_keyword:
        return _chat_result(plain)

    if urgent:
        category, urgency = "urgent", "high"
    elif task_keyword:
        category, urgency = "task", "normal"
    else:
        return _chat_result(plain)

    action = compact_action(plain)
    who = extract_person(plain, sender)
    redacted = redact_sensitive(plain) != plain
    due_at = deadline["due_at"].isoformat(timespec="seconds") if deadline["due_at"] else None
    return {
        "category": category,
        "urgency": urgency,
        "action": action,
        "who": who,
        "deadline": deadline["label"],
        "due_at": due_at,
        "reason": reason or ("任務交代" if category == "task" else ""),
        "is_change": bool(is_change or urgent),
        "redacted": redacted,
    }
