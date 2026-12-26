import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js';

const ROOT = process.cwd();
const CONTENT = path.join(ROOT, 'content');
const CHAPTER_DIR = path.join(CONTENT, 'chapters');
const APPENDIX_DIR = path.join(CONTENT, 'appendices');
const SRC = path.join(ROOT, 'src');
const OUT_CHAPTER = path.join(ROOT, 'ch');
const OUT_APPENDIX = path.join(ROOT, 'appendix');
const OUT_ASSETS = path.join(ROOT, 'assets');

const BOOK = {
  title: '介面與現場',
  subtitle: '以人為本的全端系統工程',
  english: 'Interfaces & Field',
  description:
    '從需求、介面到工業現場，一本可以操作、可以查詢、也可以共讀的網頁書。7 篇 30 章，以四層分流與三類讀者路線，把介面設計、全端開發與 OT/IT 現場連成一條可操作的學習路徑。',
  edition: '2026 互動版',
  author: '現代軟體工程課程',
};

const PARTS = [
  {
    id: 1,
    label: '第一篇',
    title: '全端系統思維與以人為本的需求工程',
    short: '系統思維與需求',
    goal: '先看清人、系統與現場，再決定要做什麼。',
    description:
      '從四維架構、質化需求研究到技術選型，建立團隊共同的問題語言。設計不是專案尾聲的美化，而是定義問題的第一道工法。',
    chapters: [1, 2, 3],
    accent: '#0f766e',
  },
  {
    id: 2,
    label: '第二篇',
    title: '前端開發核心與現代工具鏈',
    short: '前端工具鏈',
    goal: '把設計落成可維護、可交付的程式。',
    description:
      '型別、框架、建置、狀態、表單、樣式與設計系統。這一篇處理的是「設計如何不消失於實作」：從 Design Token 到元件狀態，每一層都要有交接點。',
    chapters: [4, 5, 6, 7, 8],
    accent: '#2563eb',
  },
  {
    id: 3,
    label: '第三篇',
    title: '使用者與人因',
    short: '使用者與人因',
    goal: '讓介面好理解、好操作，也經得起現場考驗。',
    description:
      '從資訊架構、視覺可讀性、人機互動與防呆，到無障礙、原型測試、遙測與 AI 審批流。四章把「好用」拆成可驗證的設計決策，每一章都附工程師可直接使用的檢核法。',
    chapters: [9, 10, 11, 12],
    accent: '#7c3aed',
  },
  {
    id: 4,
    label: '第四篇',
    title: '後端架構設計與現代服務工具鏈',
    short: '後端架構',
    goal: '用可靠的資料與 API，支撐前端體驗。',
    description:
      '從執行環境、API 契約、資料模型、非同步處理到身分驗證。後端不只是功能提供者，它也決定了介面能多即時、多安全、多容易被理解。',
    chapters: [13, 14, 15, 16, 17],
    accent: '#b45309',
  },
  {
    id: 5,
    label: '第五篇',
    title: '軟體工程實務、DevOps 與平台工程',
    short: '工程實務與維運',
    goal: '把「能跑」變成「能持續交付、能被信任」。',
    description:
      '測試、CI/CD、IaC、內部開發者平台與可觀測性。好的工程系統會把品質變成預設值，讓團隊有餘裕照顧使用者經驗，而不是永遠在救火。',
    chapters: [18, 19, 20, 21],
    accent: '#15803d',
  },
  {
    id: 6,
    label: '第六篇',
    title: '工業現場：OT/IT 融合與系統整合',
    short: 'OT/IT 與工業系統',
    goal: '走進現場，讓 Web 技術承受真實世界的雜訊。',
    description:
      'IIoT、邊緣運算、Web HMI/SCADA、數位孿生與企業系統整合。這一篇把 UI/UX 從辦公室帶到低光源戰情室、強光平板與戴手套的觸控現場。',
    chapters: [22, 23, 24, 25, 26],
    accent: '#c2410c',
  },
  {
    id: 7,
    label: '第七篇',
    title: '高可靠度系統、端到端專題與未來演進',
    short: '高可靠度與實戰',
    goal: '在限制中做取捨，並把所學串成一條可交付的路。',
    description:
      '安全關鍵、離線韌性、OT/IT 資安，加上兩個完整專題與 AI 輔助開發工作流。最後回到一個問題：我們到底在為誰、在什麼現場設計系統？',
    chapters: [27, 28, 29, 30],
    accent: '#be123c',
  },
];

const APPENDICES = [
  {
    id: 'a',
    label: '附錄 A',
    title: '前後端、UI/UX 與工程工具選型對照表',
    description: '把常見工具放回決策脈絡：適用情境、代價與替代方案。',
    minutes: 10,
  },
  {
    id: 'b',
    label: '附錄 B',
    title: '工業通訊協定、圖控標準與 UI 設計規範速查',
    description: 'MQTT、OPC UA、Modbus、ISA-101 與間距／字級／對比度速查。',
    minutes: 8,
  },
  {
    id: 'c',
    label: '附錄 C',
    title: '系統上線前全維度檢核清單',
    description: '需求、前端、後端、DevOps、UI/UX 與現場走查，一頁完成。',
    minutes: 10,
  },
];

const ROLES = [
  {
    id: 'all',
    label: '全部閱讀',
    short: '全部',
    description: '不設限，沿著七篇的順序讀完整本書。',
    color: '#475569',
  },
  {
    id: 'newbie',
    label: '跨領域新手',
    short: '新手',
    description: '先建立全局地圖，再選一條能動手的路。',
    color: '#0891b2',
  },
  {
    id: 'engineer',
    label: '軟體工程師',
    short: '工程',
    description: '補上設計思維，讓技術決策更貼近使用現場。',
    color: '#2563eb',
  },
  {
    id: 'industry',
    label: '工業／製造轉型人員',
    short: '工業／製造',
    description: '把 Web 與介面設計帶進 OT 現場，對接現代開發與監控。',
    color: '#c2410c',
  },
];

const TABS = [
  { id: 'concept', label: '概念直覺', hint: '為什麼', icon: 'eye' },
  { id: 'code', label: '架構與實作', hint: '怎麼做', icon: 'code' },
  { id: 'industry', label: '工程場域轉譯', hint: '現場對照', icon: 'factory' },
];

const ROLE_MAP = Object.fromEntries(ROLES.map((role) => [role.id, role]));
const TAB_MAP = Object.fromEntries(TABS.map((tab) => [tab.id, tab]));
const DECISION_LAYER = { id: 'decision', label: '決策權衡卡', hint: '三類讀者共用', icon: 'sliders' };
const LAYER_MAP = { ...TAB_MAP, decision: DECISION_LAYER };

const PATHS = {
  newbie: [1, 2, 4, 8, 9, 10, 14, 16, 28],
  engineer: [1, 3, 5, 8, 10, 14, 15, 19, 27, 29],
  industry: [1, 2, 3, 7, 8, 10, 14, 22, 24, 25, 27, 29],
};

const ICONS = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5z"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/><path d="M6 18h12"/>',
  zen: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  type: '<path d="M4 7V5h16v2M12 5v14M9 19h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  map: '<path d="M9 18l-6 3V6l6-3 6 3 6-3v15l-6 3-6-3z"/><path d="M9 3v15M15 6v15"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M18 13l-6 6-6-6"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  print: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  tag: '<path d="M20 13l-7 7-9-9V4h7l9 9z"/><circle cx="7.5" cy="7.5" r="1"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  code: '<path d="M8 9l-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/>',
  factory: '<path d="M3 21V9l6 4V9l6 4V4h6v17H3z"/><path d="M7 17h2M13 17h2M19 17h1"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h3a6 6 0 0 0 0-12h-3z"/><circle cx="7.5" cy="10" r="1"/><circle cx="9" cy="6.5" r="1"/><circle cx="13" cy="6" r="1"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 17h8"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 19h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  play: '<path d="M8 5l11 7-11 7V5z"/>',
  alert: '<path d="M12 3L2 21h20L12 3z"/><path d="M12 9v5M12 18h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.8.7-1.5 1.5-1.5 2.5h-4c0-1-.7-1.8-1.5-2.5z"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v11h14V10"/><path d="M9 21v-6h6v6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4v-.2a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3v-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3h4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18" fill="currentColor" stroke="none"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h7M15 18h5"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="13" cy="18" r="2"/>',
  cornerDown: '<path d="M9 10l-5 5 5 5"/><path d="M4 15h11a5 5 0 0 0 5-5V4"/>',
  external: '<path d="M14 3h7v7M10 14L21 3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
};

const CALLOUTS = {
  note: { label: '補充', icon: 'info' },
  tip: { label: '實務提示', icon: 'bulb' },
  warning: { label: '注意', icon: 'alert' },
  exercise: { label: '本章練習', icon: 'check' },
  compare: { label: '對照', icon: 'contrast' },
  decision: { label: '決策權衡卡', icon: 'sliders' },
};

function icon(name, cls = '') {
  const body = ICONS[name] || ICONS.info;
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttr(value = '') {
  return escapeHtml(value);
}

function slugify(value) {
  const base = String(value)
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[`*_~#>]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'section';
}

function uniqueSlug(set, base) {
  let slug = base;
  let i = 2;
  while (set.has(slug)) {
    slug = `${base}-${i++}`;
  }
  set.add(slug);
  return slug;
}

function stripHtml(value) {
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMinutes(minutes) {
  return `${minutes} 分鐘`;
}

function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} 分鐘`;
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} 小時`;
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: false,
  breaks: false,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return `<pre class="hljs"><code class="language-${escapeAttr(lang)}">${hljs.highlight(str, {
          language: lang,
          ignoreIllegals: true,
        }).value}</code></pre>`;
      } catch {
        // Fall through to escaped output.
      }
    }
    return `<pre class="hljs"><code>${escapeHtml(str)}</code></pre>`;
  },
});

md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const level = Number(token.tag.slice(1));
  const inline = tokens[idx + 1];
  const rawText = inline ? inline.content : '';
  const text = stripHtml(rawText).replace(/[`*_~]/g, '').trim();
  if (level < 2 || level > 3) {
    return self.renderToken(tokens, idx, options);
  }
  const id = uniqueSlug(env.slugs, slugify(text));
  token.attrSet('id', id);
  env.headings.push({ level, text, id, tab: env.tab || 'reference' });
  return `<h${level} id="${escapeAttr(id)}" class="heading"><a class="heading-link" href="#${escapeAttr(id)}">`;
};

md.renderer.rules.heading_close = (tokens, idx) => {
  const level = Number(tokens[idx].tag.slice(1));
  return level >= 2 && level <= 3 ? `</a></h${level}>` : `</h${level}>`;
};

md.renderer.rules.table_open = () => '<div class="table-wrap"><table>';
md.renderer.rules.table_close = () => '</table></div>';

md.renderer.rules.list_item_open = (tokens, idx, options, env, self) => {
  const inline = tokens[idx + 2];
  const match = inline?.type === 'inline' ? /^\[([ xX])\]\s+/.exec(inline.content) : null;
  if (!match) return self.renderToken(tokens, idx, options);
  const checked = match[1].toLowerCase() === 'x';
  const first = inline.children?.[0];
  if (first?.type === 'text') first.content = first.content.replace(/^\[[ xX]\]\s+/, '');
  inline.content = inline.content.replace(/^\[[ xX]\]\s+/, '');
  return `<li class="checklist-item${checked ? ' is-checked' : ''}"><span class="checklist-box" aria-hidden="true"></span>`;
};

const defaultLinkOpen = md.renderer.rules.link_open;
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet('href') || '';
  if (/^https?:\/\//i.test(href)) {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
    tokens[idx].attrSet('class', 'external-link');
  }
  return defaultLinkOpen
    ? defaultLinkOpen(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options);
};

function findFenceClose(lines, start, marker) {
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.match(/^\s*(```+|~~~+)/);
    if (match && match[1][0] === marker[0] && match[1].length >= marker.length) {
      return i;
    }
  }
  return lines.length - 1;
}

function findBlockClose(lines, start) {
  let fence = null;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!fence) {
        fence = fenceMatch[1];
      } else if (fenceMatch[1][0] === fence[0]) {
        fence = null;
      }
      continue;
    }
    if (!fence && /^:::\s*$/.test(line.trim())) {
      return i;
    }
  }
  return lines.length;
}

function renderCallout(type, title, innerHtml, env) {
  if (type === 'decision') {
    const count = (env.decisionCount || 0) + 1;
    env.decisionCount = count;
    const id = count === 1 ? 'decision' : `decision-${count}`;
    env.hasDecision = true;
    return `<aside class="decision-card" id="${id}" data-layer="decision" aria-labelledby="${id}-title">
      <div class="decision-head">
        <div class="decision-layer-row">
          <span class="decision-layer-tag">${icon('layers')} 第 4 層 · 三類讀者共用</span>
          <span class="decision-kicker">${icon('sliders')} ${CALLOUTS.decision.label}</span>
        </div>
        <h3 id="${id}-title">${escapeHtml(title || CALLOUTS.decision.label)}</h3>
        <p class="decision-desc">章末共用表：什麼規模該用、什麼情況千萬別用、替換成本多高，並附三類讀者的思考題。</p>
      </div>
      <div class="decision-body">${innerHtml}</div>
    </aside>`;
  }
  const meta = CALLOUTS[type] || CALLOUTS.note;
  return `<aside class="callout callout-${escapeAttr(type)}">
    <div class="callout-head">${icon(meta.icon)}<span>${escapeHtml(title || meta.label)}</span></div>
    <div class="callout-body">${innerHtml}</div>
  </aside>`;
}

function renderMarkdownSegment(source, env) {
  const lines = source.split(/\r?\n/);
  let output = '';
  let buffer = [];
  let fence = null;

  const flush = () => {
    if (buffer.length === 0) return;
    const text = buffer.join('\n');
    if (text.trim()) output += md.render(text, env);
    buffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);

    if (fenceMatch) {
      if (!fence) {
        fence = fenceMatch[1];
      } else if (fenceMatch[1][0] === fence[0]) {
        fence = null;
      }
      buffer.push(line);
      continue;
    }

    if (!fence) {
      const open = line.match(/^:::(note|tip|warning|exercise|compare|decision)\s*(.*)$/);
      if (open) {
        flush();
        const type = open[1];
        const title = open[2].trim();
        const end = findBlockClose(lines, i);
        const inner = lines.slice(i + 1, end).join('\n');
        const previousTab = env.tab;
        if (type === 'decision') env.tab = 'decision';
        const innerHtml = md.render(inner, env);
        env.tab = previousTab;
        output += renderCallout(type, title, innerHtml, env);
        i = end;
        continue;
      }
    }

    buffer.push(line);
  }

  flush();
  return output;
}

function parseTabs(lines, env) {
  const tabs = [];
  let current = null;
  let fence = null;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0]) fence = null;
      if (current) current.lines.push(line);
      continue;
    }

    if (!fence) {
      const open = line.match(/^::tab\s+([a-z-]+)\s*$/);
      if (open) {
        if (current) throw new Error(`Nested tab without closing: ${open[1]}`);
        current = { id: open[1], lines: [] };
        continue;
      }
      if (/^::\/tab\s*$/.test(line)) {
        if (!current) throw new Error('Unexpected ::/tab');
        tabs.push(current);
        current = null;
        continue;
      }
    }

    if (current) current.lines.push(line);
  }

  if (current) throw new Error(`Unclosed tab: ${current.id}`);
  return tabs;
}

function renderTabs(tabList, env) {
  const available = tabList.filter((tab) => TAB_MAP[tab.id]);
  if (available.length === 0) return '';

  env.tabsSeen = available.map((tab) => tab.id);
  const chapterId = env.chapterId;
  const first = available[0].id;

  const buttons = available
    .map((tab) => {
      const meta = TAB_MAP[tab.id];
      const active = tab.id === first;
      return `<button class="tab-button${active ? ' is-active' : ''}" type="button" role="tab"
        id="tab-${chapterId}-${tab.id}" aria-controls="panel-${chapterId}-${tab.id}"
        aria-selected="${active ? 'true' : 'false'}" tabindex="${active ? '0' : '-1'}"
        data-tab="${tab.id}">
        ${icon(meta.icon)}
        <span class="tab-label">${meta.label}</span>
        <span class="tab-hint">${meta.hint}</span>
      </button>`;
    })
    .join('');

  const panels = available
    .map((tab) => {
      const meta = TAB_MAP[tab.id];
      env.tab = tab.id;
      const html = renderMarkdownSegment(tab.lines.join('\n'), env);
      const active = tab.id === first;
      return `<section class="tab-panel${active ? ' is-active' : ''}" role="tabpanel"
        id="panel-${chapterId}-${tab.id}" aria-labelledby="tab-${chapterId}-${tab.id}"
        data-tab-panel="${tab.id}" data-label="${meta.label}"${active ? '' : ' hidden'}>
        ${html}
      </section>`;
    })
    .join('');

  env.tab = 'concept';
  return `<div class="tabs" data-tabs data-chapter="${chapterId}" data-active-tab="${first}">
    <div class="tabbar">
      <div class="tabbar-inner" role="tablist" aria-label="前三層閱讀：概念直覺、架構與實作、工程場域轉譯">
        ${buttons}
      </div>
      <p class="tab-note">${icon('layers')} 前三層是頁籤，第 4 層決策權衡卡固定在章末、由三類讀者共用。<a class="tab-decision-link" href="#decision" data-layer-jump="decision">跳至決策卡 ${icon('arrowDown')}</a> 系統會記住你的頁籤偏好。</p>
    </div>
    <div class="tab-panels">
      ${panels}
    </div>
  </div>`;
}

function renderChapterBody(source, env) {
  const lines = source.split(/\r?\n/);
  let output = '';
  let buffer = [];
  let fence = null;

  const flush = () => {
    if (buffer.length === 0) return;
    const text = buffer.join('\n');
    if (text.trim()) output += renderMarkdownSegment(text, env);
    buffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);

    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0]) fence = null;
      buffer.push(line);
      continue;
    }

    if (!fence && /^::tabs\s*$/.test(line.trim())) {
      flush();
      let end = i + 1;
      let innerFence = null;
      for (; end < lines.length; end += 1) {
        const candidate = lines[end];
        const fm = candidate.match(/^\s*(```+|~~~+)/);
        if (fm) {
          if (!innerFence) innerFence = fm[1];
          else if (fm[1][0] === innerFence[0]) innerFence = null;
          continue;
        }
        if (!innerFence && /^::\/tabs\s*$/.test(candidate.trim())) break;
      }
      if (end >= lines.length) throw new Error('Unclosed ::tabs block');
      const tabLines = lines.slice(i + 1, end);
      const tabList = parseTabs(tabLines, env);
      output += renderTabs(tabList, env);
      i = end;
      continue;
    }

    buffer.push(line);
  }

  flush();
  return output;
}

function readChapter(fileName) {
  const id = path.basename(fileName, '.md');
  const raw = fs.readFileSync(path.join(CHAPTER_DIR, fileName), 'utf8');
  const parsed = matter(raw);
  const data = parsed.data || {};
  const num = Number(id);

  if (!Number.isInteger(num) || num < 1 || num > 30) {
    throw new Error(`Invalid chapter filename: ${fileName}`);
  }
  if (!data.title || !data.subtitle || !data.summary) {
    throw new Error(`Chapter ${id} is missing title, subtitle, or summary`);
  }
  if (!Array.isArray(data.outcomes) || data.outcomes.length === 0) {
    throw new Error(`Chapter ${id} is missing outcomes`);
  }
  if (!Array.isArray(data.roles) || data.roles.length === 0) {
    throw new Error(`Chapter ${id} is missing roles`);
  }
  if (!PARTS.some((part) => part.id === Number(data.part))) {
    throw new Error(`Chapter ${id} has invalid part: ${data.part}`);
  }

  const env = {
    chapterId: id,
    slugs: new Set(),
    headings: [],
    tab: 'concept',
    hasDecision: false,
    decisionCount: 0,
    tabsSeen: [],
  };
  const bodyHtml = renderChapterBody(parsed.content, env);
  const requiredTabs = TABS.map((tab) => tab.id);
  const missing = requiredTabs.filter((tab) => !env.tabsSeen.includes(tab));
  if (missing.length > 0) {
    throw new Error(`Chapter ${id} is missing tabs: ${missing.join(', ')}`);
  }
  const extraTabs = env.tabsSeen.filter((tab) => !requiredTabs.includes(tab));
  if (extraTabs.length > 0) {
    throw new Error(`Chapter ${id} has unexpected tabs: ${extraTabs.join(', ')}`);
  }
  if (!env.hasDecision || env.decisionCount !== 1) {
    throw new Error(`Chapter ${id} must have exactly one 章末決策權衡卡`);
  }

  const invalidRoles = (data.roles || []).filter((role) => role !== 'all' && !ROLE_MAP[role]);
  if (invalidRoles.length > 0) {
    throw new Error(`Chapter ${id} has unknown roles: ${invalidRoles.join(', ')}`);
  }
  const roles = data.roles.filter((role) => ROLE_MAP[role] && role !== 'all');
  if (roles.length === 0) {
    throw new Error(`Chapter ${id} has no valid roles`);
  }

  return {
    id,
    num,
    numLabel: `第 ${num} 章`,
    title: String(data.title),
    subtitle: String(data.subtitle),
    summary: String(data.summary),
    minutes: Number(data.minutes) || 12,
    part: Number(data.part),
    roles,
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    outcomes: data.outcomes.map(String),
    bodyHtml,
    headings: env.headings,
    hasDecision: env.hasDecision,
    tabs: env.tabsSeen,
    kind: 'chapter',
    url: `ch/${id}.html`,
    href: `${id}.html`,
    toc: env.headings,
  };
}

function readAppendix(fileName) {
  const id = path.basename(fileName, '.md');
  const raw = fs.readFileSync(path.join(APPENDIX_DIR, fileName), 'utf8');
  const parsed = matter(raw);
  const data = parsed.data || {};
  const meta = APPENDICES.find((appendix) => appendix.id === id);
  if (!meta) throw new Error(`Unknown appendix: ${fileName}`);
  if (!data.title || !data.summary) {
    throw new Error(`Appendix ${id} is missing title or summary`);
  }

  const env = {
    chapterId: `appendix-${id}`,
    slugs: new Set(),
    headings: [],
    tab: 'reference',
    hasDecision: false,
    decisionCount: 0,
    tabsSeen: [],
  };
  const bodyHtml = renderChapterBody(parsed.content, env);

  return {
    id,
    num: id.toUpperCase(),
    numLabel: meta.label,
    title: String(data.title),
    subtitle: String(data.subtitle || meta.description),
    summary: String(data.summary),
    minutes: Number(data.minutes) || meta.minutes,
    part: null,
    roles: ['newbie', 'engineer', 'industry'],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    outcomes: Array.isArray(data.outcomes) ? data.outcomes.map(String) : [],
    bodyHtml,
    headings: env.headings,
    hasDecision: env.hasDecision,
    tabs: [],
    kind: 'appendix',
    url: `appendix/${id}.html`,
    href: `${id}.html`,
    toc: env.headings,
    label: meta.label,
    description: meta.description,
  };
}

function loadContent() {
  if (!fs.existsSync(CHAPTER_DIR)) throw new Error('Missing content/chapters');
  if (!fs.existsSync(APPENDIX_DIR)) throw new Error('Missing content/appendices');

  const chapterFiles = fs
    .readdirSync(CHAPTER_DIR)
    .filter((file) => /^\d{2}\.md$/.test(file))
    .sort();

  const chapters = chapterFiles.map(readChapter);
  if (chapters.length !== 30) {
    throw new Error(`Expected 30 chapters, found ${chapters.length}`);
  }

  for (const part of PARTS) {
    for (const chapterNum of part.chapters) {
      const chapter = chapters.find((item) => item.num === chapterNum);
      if (!chapter) throw new Error(`Missing chapter ${chapterNum}`);
      if (chapter.part !== part.id) {
        throw new Error(
          `Chapter ${chapterNum} is in part ${chapter.part}, expected part ${part.id}`,
        );
      }
    }
  }

  const appendixFiles = fs
    .readdirSync(APPENDIX_DIR)
    .filter((file) => /^[a-z]\.md$/.test(file))
    .sort();

  const appendices = appendixFiles.map(readAppendix);
  if (appendices.length !== 3) {
    throw new Error(`Expected 3 appendices, found ${appendices.length}`);
  }

  const partMap = new Map(PARTS.map((part) => [part.id, { ...part, chapterItems: [] }]));
  for (const chapter of chapters) {
    partMap.get(chapter.part).chapterItems.push(chapter);
  }
  for (const part of partMap.values()) {
    part.chapterItems.sort((a, b) => a.num - b.num);
    part.minutes = part.chapterItems.reduce((sum, chapter) => sum + chapter.minutes, 0);
    part.count = part.chapterItems.length;
  }

  const parts = [...partMap.values()];
  const totalMinutes = chapters.reduce((sum, chapter) => sum + chapter.minutes, 0);
  const pages = [...chapters, ...appendices];
  for (let i = 0; i < pages.length; i += 1) {
    pages[i].prev = i > 0 ? pages[i - 1] : null;
    pages[i].next = i < pages.length - 1 ? pages[i + 1] : null;
  }

  return { chapters, appendices, parts, pages, totalMinutes };
}

function pageLink(target, context) {
  if (!target) return '';
  if (context.kind === 'home') {
    return target.url;
  }
  if (context.kind === 'chapter') {
    if (target.kind === 'chapter') return target.href;
    return `../${target.url}`;
  }
  if (context.kind === 'appendix') {
    if (target.kind === 'chapter') return `../${target.url}`;
    return target.href;
  }
  return target.url;
}

function assetPath(asset, context) {
  return context.kind === 'home' ? `assets/${asset}` : `../assets/${asset}`;
}

function homePath(context) {
  return context.kind === 'home' ? 'index.html' : '../index.html';
}

function renderRoleChips(roles) {
  return roles
    .map((roleId) => {
      const role = ROLE_MAP[roleId];
      if (!role) return '';
      return `<span class="role-chip role-${escapeAttr(roleId)}"><span class="role-dot"></span>${escapeHtml(role.label)}</span>`;
    })
    .join('');
}

function renderTagChips(tags) {
  return tags.map((tag) => `<span class="tag-chip">#${escapeHtml(tag)}</span>`).join('');
}

function renderOutcomes(outcomes) {
  if (!outcomes.length) return '';
  return `<div class="outcomes">
    <p class="outcomes-label">${icon('check')} 讀完本章，你應該能</p>
    <ul>${outcomes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
  </div>`;
}

function renderSidebar(context, data) {
  const currentId = context.page ? context.page.id : null;
  const currentKind = context.page ? context.page.kind : null;

  const partSections = data.parts
    .map((part) => {
      const isCurrentPart = context.page && context.page.part === part.id;
      const chapterLinks = part.chapterItems
        .map((chapter) => {
          const isCurrent = currentKind === 'chapter' && currentId === chapter.id;
          return `<li><a class="nav-chapter${isCurrent ? ' is-current' : ''}" href="${pageLink(chapter, context)}"
            data-chapter="${chapter.id}" data-roles="${chapter.roles.join(' ')}"
            ${isCurrent ? 'aria-current="page"' : ''}>
            <span class="read-dot" aria-hidden="true"></span>
            <span class="nav-num">${String(chapter.num).padStart(2, '0')}</span>
            <span class="nav-label">${escapeHtml(chapter.title)}</span>
          </a></li>`;
        })
        .join('');
      return `<details class="nav-part"${isCurrentPart ? ' open' : ''} data-nav-part="${part.id}">
        <summary>
          <span class="nav-part-index">${String(part.id).padStart(2, '0')}</span>
          <span class="nav-part-title">${escapeHtml(part.short)}</span>
          <span class="nav-count">${part.count}</span>
          ${icon('chevron', 'nav-chevron')}
        </summary>
        <ol class="nav-chapters">${chapterLinks}</ol>
      </details>`;
    })
    .join('');

  const appendixLinks = data.appendices
    .map((appendix) => {
      const isCurrent = currentKind === 'appendix' && currentId === appendix.id;
      return `<li><a class="nav-chapter${isCurrent ? ' is-current' : ''}" href="${pageLink(appendix, context)}"
        data-appendix="${appendix.id}" ${isCurrent ? 'aria-current="page"' : ''}>
        <span class="read-dot" aria-hidden="true"></span>
        <span class="nav-num">${appendix.num}</span>
        <span class="nav-label">${escapeHtml(appendix.title)}</span>
      </a></li>`;
    })
    .join('');

  return `<aside class="sidebar" id="sidebar" aria-label="全書目錄">
    <div class="sidebar-head">
      <a class="sidebar-brand" href="${homePath(context)}">
        <span class="brand-mark brand-mark-small">${brandMark()}</span>
        <span><strong>${BOOK.title}</strong><small>${BOOK.subtitle}</small></span>
      </a>
      <button class="icon-button sidebar-close" type="button" data-close-sidebar aria-label="收合目錄">${icon('close')}</button>
    </div>
    <a class="sidebar-role" href="${homePath(context)}#library" data-sidebar-role>角色：全部閱讀</a>
    <nav class="book-nav">
      ${partSections}
      <details class="nav-part nav-appendix" data-nav-appendix${currentKind === 'appendix' ? ' open' : ''}>
        <summary>
          <span class="nav-part-index">A–C</span>
          <span class="nav-part-title">附錄</span>
          <span class="nav-count">3</span>
          ${icon('chevron', 'nav-chevron')}
        </summary>
        <ol class="nav-chapters">${appendixLinks}</ol>
      </details>
    </nav>
    <div class="sidebar-progress">
      <div class="sidebar-progress-top">
        <span>${icon('book')} 閱讀進度</span>
        <strong data-progress-label>0%</strong>
      </div>
      <div class="progress-track"><span class="progress-bar" data-progress-bar></span></div>
      <p class="sidebar-progress-note" data-progress-count>已讀 0 / 30 章</p>
      <p class="sidebar-shortcuts">${icon('keyboard')} <span><kbd>←</kbd><kbd>→</kbd> 翻章 · <kbd>Ctrl</kbd><kbd>K</kbd> 搜尋</span></p>
    </div>
  </aside>
  <div class="sidebar-scrim" data-close-sidebar></div>`;
}

function brandMark() {
  return `<svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect x="4" y="5" width="13" height="30" rx="3" fill="currentColor" opacity=".9"/>
    <rect x="21" y="5" width="15" height="13" rx="3" fill="currentColor" opacity=".45"/>
    <rect x="21" y="22" width="15" height="13" rx="3" fill="currentColor" opacity=".7"/>
  </svg>`;
}

function renderTopbar(context, data) {
  const isHome = context.kind === 'home';
  const page = context.page;
  const progressPill = !isHome
    ? `<span class="topbar-progress" data-topbar-progress>0%</span>`
    : '';

  const breadcrumb = isHome
    ? `<nav class="topbar-nav" aria-label="首頁導覽">
        <a href="#library">目錄</a>
        <a href="#paths">學習路徑</a>
        <a href="#appendices">附錄</a>
      </nav>`
    : `<div class="breadcrumb" aria-label="麵包屑">
        <a href="${homePath(context)}">目錄</a>
        <span aria-hidden="true">/</span>
        <span>${page.kind === 'chapter' ? `第 ${page.part} 篇` : '附錄'}</span>
        <span aria-hidden="true">/</span>
        <span class="breadcrumb-current">${escapeHtml(page.numLabel)}</span>
      </div>`;

  return `<header class="topbar" data-topbar>
    ${isHome ? '' : `<button class="icon-button menu-button" type="button" data-open-sidebar aria-label="打開目錄" aria-expanded="false">${icon('menu')}</button>`}
    <a class="brand" href="${homePath(context)}">
      <span class="brand-mark">${brandMark()}</span>
      <span class="brand-text"><strong>${BOOK.title}</strong><small>${BOOK.subtitle}</small></span>
    </a>
    ${breadcrumb}
    ${isHome ? `<nav class="topbar-nav" aria-label="首頁導覽">
      <a href="index.html" class="is-current">首頁</a>
      <a href="#preface">前言</a>
      <a href="#routes">閱讀路線</a>
      <a href="#library">全書目錄</a>
      <a href="#appendices">附錄</a>
    </nav>` : ''}
    <div class="topbar-spacer"></div>
    ${progressPill}
    <div class="topbar-actions">
      ${isHome ? `<a class="topbar-start" href="ch/01.html">開始閱讀 ${icon('arrowRight')}</a>` : ''}
      <button class="icon-button" type="button" data-open-search aria-label="搜尋全書（Ctrl K）" data-tooltip="搜尋 Ctrl K">${icon('search')}</button>
      ${isHome ? '' : `<button class="icon-button" type="button" data-font-button aria-label="調整字級" data-tooltip="字級">${icon('type')}</button>`}
      <button class="icon-button" type="button" data-theme-button aria-label="切換主題" data-tooltip="主題">${icon('sun')}</button>
      ${isHome ? '' : `<button class="icon-button zen-button" type="button" data-zen-button aria-label="專注閱讀模式" aria-pressed="false" data-tooltip="專注">${icon('zen')}</button>`}
      <button class="reader-button" type="button" data-reader-button aria-label="讀者與閱讀進度" aria-expanded="false">
        <span class="reader-avatar" data-reader-avatar>訪</span>
      </button>
    </div>
  </header>
  ${isHome ? '' : `<div class="reading-progress" aria-hidden="true"><span data-reading-progress></span></div>`}
  <div class="font-popover popover" data-font-popover hidden>
    <p class="popover-title">字級與行距</p>
    <button type="button" data-font-option="standard"><span>標準</span><small>17px · 1.75</small></button>
    <button type="button" data-font-option="comfortable"><span>舒適</span><small>18px · 1.85</small></button>
    <button type="button" data-font-option="large"><span>大字</span><small>20px · 1.9</small></button>
  </div>
  <div class="popover reader-popover" data-reader-popover hidden>
    <div class="popover-head">
      <p class="popover-title">閱讀者</p>
      <button class="icon-button" type="button" data-close-reader aria-label="關閉讀者選單">${icon('close')}</button>
    </div>
    <div class="reader-list" data-reader-list></div>
    <form class="reader-add" data-reader-add>
      <label class="sr-only" for="new-reader-name">新增讀者名稱</label>
      <input id="new-reader-name" name="name" type="text" maxlength="20" placeholder="新增讀者名稱" autocomplete="off">
      <button type="submit" aria-label="新增讀者">${icon('plus')}</button>
    </form>
    <div class="reader-actions">
      <button type="button" data-export-progress>${icon('download')} 匯出進度</button>
      <button type="button" data-import-progress>${icon('upload')} 匯入進度</button>
      <input type="file" accept="application/json" data-import-file hidden>
    </div>
    <p class="popover-note">進度只存在此瀏覽器。切換讀者就能分開記錄；也可以匯出 JSON 帶到另一台裝置。</p>
  </div>`;
}

function renderToc(context, page) {
  if (!page) return '';
  const isAppendix = page.kind === 'appendix';
  const groups = isAppendix
    ? [{ id: 'reference', label: '附錄內容', items: page.headings }]
    : TABS.map((tab) => ({
        ...tab,
        items: page.headings.filter((heading) => heading.tab === tab.id),
      })).filter((group) => group.items.length > 0);

  const hasTabs = page.tabs && page.tabs.length > 0;
  const defaultTab = hasTabs ? page.tabs[0] : 'reference';

  let nav = '';
  if (groups.length > 0) {
    nav = groups
      .map(
        (group) => `<div class="toc-group" data-toc-group="${group.id}"${hasTabs && group.id !== defaultTab ? ' hidden' : ''}>
          <p class="toc-group-label">${group.label}</p>
          ${group.items
            .map(
              (heading) => `<a class="toc-link toc-level-${heading.level}" href="#${escapeAttr(heading.id)}"
                data-toc-tab="${group.id}" data-toc-link="${escapeAttr(heading.id)}">${escapeHtml(heading.text)}</a>`,
            )
            .join('')}
        </div>`,
      )
      .join('');
  } else {
    nav = `<p class="toc-empty">本章以段落閱讀為主。</p>`;
  }

  const decision = page.hasDecision
    ? `<a class="toc-decision" href="#decision">${icon('sliders')} 跳至決策權衡卡</a>`
    : '';

  const prev = page.prev
    ? `<a class="toc-page-link" href="${pageLink(page.prev, context)}" data-prev-link>${icon('arrowLeft')}<span><small>上一章</small>${escapeHtml(page.prev.title)}</span></a>`
    : '';
  const next = page.next
    ? `<a class="toc-page-link" href="${pageLink(page.next, context)}" data-next-link><span><small>下一章</small>${escapeHtml(page.next.title)}</span>${icon('arrowRight')}</a>`
    : '';

  return `<aside class="toc-rail" aria-label="本章導覽">
    <div class="toc-inner">
      <div class="toc-head">
        <span>${icon('list')} 本章導覽</span>
        <span class="toc-current" data-toc-current>${hasTabs ? TAB_MAP[defaultTab].label : '附錄'}</span>
      </div>
      <nav class="toc-nav">${nav}</nav>
      ${decision}
      <div class="toc-pages">${prev}${next}</div>
      <p class="toc-shortcuts">${icon('keyboard')} <kbd>←</kbd> <kbd>→</kbd> 翻章<br><kbd>Ctrl</kbd> <kbd>K</kbd> 搜尋全書</p>
    </div>
  </aside>`;
}

function renderChapterHeader(context, page) {
  const part = page.part ? PARTS.find((item) => item.id === page.part) : null;
  const isAppendix = page.kind === 'appendix';
  const outcomes = renderOutcomes(page.outcomes || []);
  const layerRail = isAppendix
    ? ''
    : `<div class="layer-rail" aria-label="本章四層分流">
        <span class="layer-rail-label">${icon('layers')} 四層分流</span>
        <div class="layer-rail-items">
          ${TABS.map(
            (tab, index) => `<a class="layer-chip layer-chip-${tab.id}${index === 0 ? ' is-active' : ''}" href="?tab=${tab.id}" data-layer-jump="${tab.id}">
              <span class="layer-chip-num">${String(index + 1).padStart(2, '0')}</span>
              <span class="layer-chip-text"><strong>${tab.label}</strong><small>${tab.id === 'concept' ? '跨領域新手' : tab.id === 'code' ? '軟體工程師' : '工業／製造轉型'}</small></span>
            </a>`,
          ).join('')}
          <a class="layer-chip layer-chip-decision" href="#decision" data-layer-jump="decision">
            <span class="layer-chip-num">04</span>
            <span class="layer-chip-text"><strong>${DECISION_LAYER.label}</strong><small>三類讀者共用</small></span>
          </a>
        </div>
      </div>`;

  return `<header class="chapter-head">
    <div class="chapter-kicker">
      <span class="part-pill part-${isAppendix ? 'appendix' : page.part}">${isAppendix ? '附錄' : part.label}</span>
      <span class="chapter-kicker-text">${escapeHtml(page.numLabel)}</span>
      ${isAppendix ? '' : `<span class="chapter-kicker-text">${escapeHtml(part.short)}</span>`}
    </div>
    <h1 class="chapter-title">${escapeHtml(page.title)}</h1>
    <p class="chapter-subtitle">${escapeHtml(page.subtitle)}</p>
    <p class="chapter-summary">${escapeHtml(page.summary)}</p>
    <div class="chapter-meta">
      <span class="meta-item">${icon('clock')} 約 ${page.minutes} 分鐘</span>
      <span class="meta-item">${icon('tag')} ${page.tags.length} 個關鍵詞</span>
      <span class="meta-roles">${renderRoleChips(page.roles)}</span>
    </div>
    ${layerRail}
    ${outcomes}
    <div class="chapter-tags">${renderTagChips(page.tags)}</div>
  </header>`;
}

function renderChapterFooter(context, page) {
  const prevCard = page.prev
    ? `<a class="pager-card pager-prev" href="${pageLink(page.prev, context)}">
        ${icon('arrowLeft')}
        <span><small>上一章</small><strong>${escapeHtml(page.prev.title)}</strong></span>
      </a>`
    : `<span class="pager-card pager-empty"></span>`;
  const nextCard = page.next
    ? `<a class="pager-card pager-next" href="${pageLink(page.next, context)}">
        <span><small>下一章</small><strong>${escapeHtml(page.next.title)}</strong></span>
        ${icon('arrowRight')}
      </a>`
    : `<span class="pager-card pager-empty"></span>`;

  return `<footer class="chapter-footer">
    <div class="read-panel">
      <div>
        <p class="read-panel-title">讀完了嗎？</p>
        <p class="read-panel-note" data-read-status>本章尚未標記</p>
      </div>
      <button class="btn btn-primary" type="button" data-mark-read aria-pressed="false">
        ${icon('check')} <span data-mark-read-label>標記本章已讀</span>
      </button>
    </div>
    <div class="chapter-tools">
      <button class="btn btn-quiet" type="button" data-share>${icon('share')} 分享本章</button>
      <button class="btn btn-quiet" type="button" data-print>${icon('print')} 列印 / PDF</button>
      <a class="btn btn-quiet" href="${homePath(context)}#library">${icon('grid')} 回到目錄</a>
    </div>
    <nav class="chapter-pager" aria-label="章節翻頁">${prevCard}${nextCard}</nav>
  </footer>`;
}

function renderSearchDialog(context) {
  return `<div class="search-layer" data-search-layer hidden>
    <div class="search-backdrop" data-close-search></div>
    <div class="search-dialog" role="dialog" aria-modal="true" aria-labelledby="search-title">
      <div class="search-head">
        ${icon('search')}
        <label class="sr-only" id="search-title" for="global-search">搜尋全書</label>
        <input id="global-search" type="search" placeholder="搜尋工具、概念或現場問題…" autocomplete="off" spellcheck="false" data-search-input>
        <kbd>Esc</kbd>
      </div>
      <div class="search-body">
        <div class="search-hints" data-search-hints>
          <p class="search-section-title">熱門搜尋</p>
          <div class="search-chips">
            ${['Figma', 'MQTT', '防呆', '色盲對比', 'Design Tokens', 'HMI', 'A/B 測試', 'WCAG']
              .map((term) => `<button type="button" class="search-chip" data-search-chip="${escapeAttr(term)}">${escapeHtml(term)}</button>`)
              .join('')}
          </div>
          <p class="search-section-title">快速前往</p>
          <div class="search-quick">
            <a href="${context.kind === 'home' ? 'ch/01.html' : '../ch/01.html'}">第 1 章 · 四維架構</a>
            <a href="${context.kind === 'home' ? 'ch/09.html' : '../ch/09.html'}">第 9 章 · 產品思維與資訊架構</a>
            <a href="${context.kind === 'home' ? 'ch/14.html' : '../ch/14.html'}">第 14 章 · API 與即時通訊</a>
            <a href="${context.kind === 'home' ? 'ch/24.html' : '../ch/24.html'}">第 24 章 · Web HMI</a>
            <a href="${context.kind === 'home' ? 'ch/28.html' : '../ch/28.html'}">第 28 章 · SaaS 專題</a>
          </div>
        </div>
        <div class="search-results" data-search-results aria-live="polite"></div>
      </div>
      <div class="search-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> 選擇 · <kbd>Enter</kbd> 開啟 · <kbd>Esc</kbd> 關閉</span>
        <span>30 章 · 3 附錄 · 全文檢索</span>
      </div>
    </div>
  </div>`;
}

function renderToast() {
  return `<div class="toast" role="status" aria-live="polite" data-toast></div>`;
}

function renderFooter(context, data) {
  return `<footer class="site-footer">
    <div class="footer-main">
      <div class="footer-brand">
        <span class="brand-mark brand-mark-small">${brandMark()}</span>
        <div><strong>${BOOK.title}</strong><p>${BOOK.subtitle}</p></div>
      </div>
      <p class="footer-note">這本書本身就是一個範例：內容是工程，載體是前端，閱讀體驗是 UI/UX。</p>
      <div class="footer-links">
        <a href="${homePath(context)}#library">全書目錄</a>
        <a href="${homePath(context)}#paths">學習路徑</a>
        <a href="${homePath(context)}#appendices">附錄</a>
      </div>
    </div>
    <div class="footer-bottom">
      <span>${BOOK.edition} · ${BOOK.author}</span>
      <span>閱讀進度儲存在你的瀏覽器；可切換讀者或匯出 JSON。</span>
    </div>
  </footer>`;
}

function renderShell(context, data, content) {
  const page = context.page;
  const isHome = context.kind === 'home';
  const title = isHome
    ? `${BOOK.title}｜${BOOK.subtitle}`
    : `${page.title}｜${page.numLabel}｜${BOOK.title}`;
  const description = isHome ? BOOK.description : page.summary;
  const bodyAttrs = isHome
    ? 'class="home-page" data-page="home"'
    : `class="${page.kind}-page" data-page="${page.kind}" data-page-id="${escapeAttr(page.id)}" data-page-title="${escapeAttr(page.title)}"`;
  const shellClass = isHome ? 'site-shell home-shell' : 'site-shell reading-shell';

  return `<!doctype html>
<html lang="zh-Hant-TW" data-theme="light" data-font="standard">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>
    try {
      var saved = JSON.parse(localStorage.getItem('if-book:settings') || '{}');
      var themes = ['light', 'dark', 'industrial'];
      var fonts = ['standard', 'comfortable', 'large'];
      var theme = themes.indexOf(saved.theme) >= 0 ? saved.theme : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      var font = fonts.indexOf(saved.font) >= 0 ? saved.font : 'standard';
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.font = font;
    } catch (error) {}
  </script>
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeAttr(description)}">
  <meta name="author" content="${escapeAttr(BOOK.author)}">
  <meta name="theme-color" content="#f7f4ee">
  <meta property="og:title" content="${escapeAttr(title)}">
  <meta property="og:description" content="${escapeAttr(description)}">
  <meta property="og:type" content="${isHome ? 'website' : 'article'}">
  <meta property="og:locale" content="zh_TW">
  <link rel="icon" href="${assetPath('favicon.svg', context)}" type="image/svg+xml">
  <link rel="manifest" href="${assetPath('site.webmanifest', context)}">
  <link rel="stylesheet" href="${assetPath('styles.css', context)}">
</head>
<body ${bodyAttrs}>
  <a class="skip-link" href="#main">跳至正文</a>
  ${renderTopbar(context, data)}
  ${isHome ? '' : `<div class="reading-layout">
    ${renderSidebar(context, data)}
    <main id="main" class="reader" tabindex="-1">
      <article class="chapter" data-article data-page-id="${escapeAttr(page.id)}" data-page-kind="${page.kind}">
        ${renderChapterHeader(context, page)}
        <div class="chapter-body">${page.bodyHtml}</div>
        ${renderChapterFooter(context, page)}
      </article>
    </main>
    ${renderToc(context, page)}
  </div>`}
  ${isHome ? `<main id="main" class="home-main" tabindex="-1">${content}</main>` : ''}
  ${renderFooter(context, data)}
  ${renderSearchDialog(context)}
  ${renderToast()}
  <script src="${assetPath('book-data.js', context)}"></script>
  <script src="${assetPath('app.js', context)}"></script>
  <noscript><style>.tab-panel[hidden]{display:block!important}.tabbar{display:none}.toc-group[hidden]{display:block!important}</style></noscript>
</body>
</html>`;
}

function renderHome(data) {
  const totalMinutes = data.totalMinutes;
  const totalMinutesWithAppendix = data.appendices.reduce((sum, item) => sum + item.minutes, 0) + totalMinutes;
  const roleStats = {};
  for (const role of ROLES.filter((item) => item.id !== 'all')) {
    const items = data.chapters.filter((chapter) => chapter.roles.includes(role.id));
    roleStats[role.id] = {
      count: items.length,
      minutes: items.reduce((sum, chapter) => sum + chapter.minutes, 0),
    };
  }

  const roleButtons = ROLES.map(
    (role) => `<button class="role-button role-${role.id}${role.id === 'all' ? ' is-active' : ''}" type="button"
      data-role="${role.id}" aria-pressed="${role.id === 'all' ? 'true' : 'false'}">
      <span class="role-dot"></span>${escapeHtml(role.label)}
    </button>`,
  ).join('');

  const pathCards = ROLES.filter((role) => role.id !== 'all')
    .map((role) => {
      const sequence = PATHS[role.id];
      const stats = roleStats[role.id];
      return `<button class="path-card role-${role.id}" type="button" data-path-role="${role.id}">
        <span class="path-top"><span class="path-icon">${icon(role.id === 'industry' ? 'factory' : role.id === 'engineer' ? 'code' : 'spark')}</span><span class="path-kicker">${escapeHtml(role.label)}</span><span class="path-arrow">${icon('arrowRight')}</span></span>
        <strong>${escapeHtml(role.description)}</strong>
        <span class="path-sequence">${sequence.map((num) => `<span>${num}</span>`).join('<i>→</i>')}</span>
        <span class="path-meta">${stats.count} 章必讀 · 約 ${formatDuration(stats.minutes)}</span>
      </button>`;
    })
    .join('');

  const partCards = data.parts
    .map((part) => {
      const chapterItems = part.chapterItems
        .map(
          (chapter) => `<li><a class="chapter-row" href="${chapter.url}" data-chapter="${chapter.id}" data-roles="${chapter.roles.join(' ')}">
            <span class="chapter-row-num">${String(chapter.num).padStart(2, '0')}</span>
            <span class="chapter-row-main">
              <span class="chapter-row-title">${escapeHtml(chapter.title)}</span>
              <span class="chapter-row-summary">${escapeHtml(chapter.summary)}</span>
            </span>
            <span class="chapter-row-meta">
              <span class="read-dot" aria-hidden="true"></span>
              <span class="chapter-row-time">${chapter.minutes} 分</span>
              <span class="role-badge" data-role-badge hidden>必讀</span>
            </span>
          </a></li>`,
        )
        .join('');
      return `<article class="part-card part-${part.id}" id="part-${part.id}" data-part-card="${part.id}">
        <button class="part-toggle" type="button" aria-expanded="false" aria-controls="part-panel-${part.id}" data-part-toggle="${part.id}">
          <span class="part-index">${String(part.id).padStart(2, '0')}</span>
          <span class="part-main">
            <span class="part-label">${part.label} · ${part.count} 章</span>
            <span class="part-title">${escapeHtml(part.title)}</span>
            <span class="part-goal">${escapeHtml(part.goal)}</span>
          </span>
          <span class="part-side">
            <span class="part-time">${icon('clock')} ${formatDuration(part.minutes)}</span>
            <span class="part-priority" data-part-priority="${part.id}"></span>
            ${icon('chevron', 'part-chevron')}
          </span>
        </button>
        <div class="part-progress"><span data-part-bar="${part.id}"></span></div>
        <div class="part-panel" id="part-panel-${part.id}" hidden>
          <p class="part-description">${escapeHtml(part.description)}</p>
          <ol class="chapter-rows">${chapterItems}</ol>
          <div class="part-panel-foot">
            <a class="text-link" href="${part.chapterItems[0].url}">從第 ${part.chapterItems[0].num} 章開始 ${icon('arrowRight')}</a>
            <span class="part-panel-hint" data-part-hint="${part.id}"></span>
          </div>
        </div>
      </article>`;
    })
    .join('');

  const mapLayers = data.parts
    .map(
      (part) => `<button class="map-layer map-part-${part.id}" type="button" data-map-part="${part.id}" aria-pressed="false">
        <span class="map-layer-index">${String(part.id).padStart(2, '0')}</span>
        <span class="map-layer-main">
          <span class="map-layer-label">${escapeHtml(part.label)}</span>
          <strong>${escapeHtml(part.short)}</strong>
          <small>${escapeHtml(part.goal)}</small>
        </span>
        <span class="map-layer-count">${part.count} 章 ${icon('arrowRight')}</span>
      </button>`,
    )
    .join('');

  const appendixCards = data.appendices
    .map(
      (appendix) => `<a class="appendix-card" href="${appendix.url}" data-appendix="${appendix.id}">
        <span class="appendix-label">${appendix.label}</span>
        <strong>${escapeHtml(appendix.title)}</strong>
        <span>${escapeHtml(appendix.description)}</span>
        <span class="appendix-meta"><span class="read-dot" aria-hidden="true"></span>${appendix.minutes} 分鐘 ${icon('arrowRight')}</span>
      </a>`,
    )
    .join('');

  const layerCards = [
    { num: '01', title: '概念直覺', audience: '跨領域新手', icon: 'eye', text: '用系統角色與真實場景說明「為什麼需要這項工具、沒有它會發生什麼災難」。' },
    { num: '02', title: '架構與實作', audience: '軟體工程師', icon: 'code', text: '直接進入底層原理、工具選型差異、最小可執行範例與常見反模式。' },
    { num: '03', title: '工程場域轉譯', audience: '工業／製造轉型', icon: 'factory', text: '把軟體觀念對映到產線、設備、工單與帳料，讓抽象概念落回現場。' },
    { num: '04', title: '決策權衡卡', audience: '三類讀者共用', icon: 'sliders', text: '每章結尾用一張表說明什麼規模該用、什麼情況千萬別用、替換成本多高。' },
  ]
    .map(
      (layer) => `<article class="layer-card layer-${layer.num}">
        <span class="layer-icon">${icon(layer.icon)}</span>
        <span class="layer-num">${layer.num}</span>
        <h3>${layer.title}</h3>
        <p class="layer-audience">${layer.audience}</p>
        <p>${layer.text}</p>
      </article>`,
    )
    .join('');

  const routeRows = [
    ['第一篇 · 系統思維與需求', '第 1–3 章', '必讀：建立前後端、需求規格與四維架構的全貌。', '速覽：重點看第 1 章 IT/OT 邊界與第 3 章 ADR 決策。', '必讀：把現場痛點寫成可驗收的需求規格。'],
    ['第二篇 · 前端工具鏈', '第 4–8 章', '精讀：跟做語言、框架、表單與設計系統。', '選讀：聚焦混合渲染、Monorepo 與設計系統。', '速覽：第 7–8 章表單防呆與多終端適配。'],
    ['第三篇 · 使用者與人因', '第 9–12 章', '必讀：建立產品思維、資訊架構與視覺可讀性。', '精讀：補齊認知負荷、防呆、原型測試與 AI 審批流。', '必讀：把工廠防呆轉譯成介面規則與無障礙規範。'],
    ['第四篇 · 後端與資料庫', '第 13–17 章', '精讀：掌握 API 契約、資料庫與基本資安。', '精讀：API 設計、即時通訊選型、多模態儲存與非同步。', '精讀：第 14、15 章 API 串接、時序資料與現場權限。'],
    ['第五篇 · 工程實務與維運', '第 18–21 章', '概念理解：先懂測試、容器與 CI/CD 邏輯。', '精讀：聚焦測試策略、GitOps、IaC、IDP 與 SRE 指標。', '選讀：第 19、21 章自動化交付與監控告警。'],
    ['第六篇 · OT/IT 與工業系統', '第 22–26 章', '視野拓展：了解軟體如何走出螢幕控制實體。', '精讀：工業協定、邊緣運算、Web HMI、數位孿生與系統整合。', '精讀：把 PLC／MES／ERP 經驗升級為現代 Web 架構。'],
    ['第七篇 · 高可靠度與實戰', '第 27–30 章', '跟著做專題一（第 28 章），再用第 30 章 AI 輔助複習。', '雙專題全做，重點看第 27 章失效安全與 OT 資安。', '優先做專題二（第 29 章），建立跨裝置監控作品集。'],
  ]
    .map(
      ([part, range, routeA, routeB, routeC]) => `<tr>
        <th scope="row"><span>${part}</span><small>${range}</small></th>
        <td data-label="路線 A"><strong>跨領域新手</strong>${routeA}</td>
        <td data-label="路線 B"><strong>軟體工程師</strong>${routeB}</td>
        <td data-label="路線 C"><strong>工業／製造轉型人員</strong>${routeC}</td>
      </tr>`,
    )
    .join('');

  const wikiRail = `<aside class="wiki-rail" aria-label="篇次索引">
    <p class="wiki-rail-title">書架</p>
    <nav class="wiki-rail-nav">
      ${data.parts
        .map(
          (part) => `<a href="#part-${part.id}" data-rail-part="${part.id}">
            <span class="wiki-rail-index">${String(part.id).padStart(2, '0')}</span>
            <span class="wiki-rail-main">${escapeHtml(part.short)}<small>${part.count} 章</small></span>
          </a>`,
        )
        .join('')}
    </nav>
    <p class="wiki-rail-title">附錄</p>
    <nav class="wiki-rail-nav">
      ${data.appendices
        .map(
          (appendix) => `<a href="${appendix.url}">
            <span class="wiki-rail-index">${appendix.id.toUpperCase()}</span>
            <span class="wiki-rail-main">${escapeHtml(appendix.title)}</span>
          </a>`,
        )
        .join('')}
    </nav>
  </aside>`;

  const content = `<section class="hero">
    <div class="hero-copy">
      <p class="eyebrow"><span class="eyebrow-line"></span> 以人為本的全端工程網頁書</p>
      <h1>${BOOK.title}</h1>
      <p class="hero-subtitle">${BOOK.subtitle}</p>
      <p class="hero-lead">${BOOK.description}</p>
      <div class="hero-actions">
        <a class="btn btn-primary btn-large" href="ch/01.html" data-continue-link>
          <span data-continue-label>從第 1 章開始</span> ${icon('arrowRight')}
        </a>
        <button class="btn btn-ghost btn-large" type="button" data-view-jump="map">${icon('map')} 看架構地圖</button>
      </div>
      <dl class="hero-stats">
        <div><dt>7</dt><dd>篇</dd></div>
        <div><dt>${data.chapters.length}</dt><dd>章</dd></div>
        <div><dt>3</dt><dd>附錄</dd></div>
        <div><dt>${Math.round(totalMinutesWithAppendix / 60)}</dt><dd>小時</dd></div>
      </dl>
      <p class="hero-footnote">${icon('layers')} 每章 12–25 分鐘 · 四層分流 · 章末決策卡 · 三類讀者路線</p>
    </div>
    <div class="hero-visual" aria-hidden="true">
      <div class="hero-orbit orbit-a"></div>
      <div class="hero-orbit orbit-b"></div>
      <div class="hero-stack">
        <div class="stack-layer stack-user"><span>使用者</span><small>需求 · 心智模型</small></div>
        <div class="stack-layer stack-experience"><span>體驗設計</span><small>IA · 視覺 · 人因</small></div>
        <div class="stack-layer stack-front"><span>前端</span><small>元件 · 狀態 · 設計系統</small></div>
        <div class="stack-layer stack-back"><span>後端</span><small>API · 資料 · 安全</small></div>
        <div class="stack-layer stack-ops"><span>維運</span><small>測試 · 交付 · 可觀測</small></div>
        <div class="stack-layer stack-field"><span>現場</span><small>工業物聯網 · 人機介面 · 數位孿生</small></div>
      </div>
      <p class="hero-visual-note">設計不是最後一層，<br>而是每一層的介面。</p>
      <div class="hero-badge badge-a">需求</div>
      <div class="hero-badge badge-b">交付</div>
      <div class="hero-badge badge-c">現場</div>
    </div>
  </section>

  <section class="preface-section" id="preface">
    <div class="section-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-line"></span> 前言</p>
        <h2>三種讀者，四層讀法</h2>
      </div>
      <p class="section-lead">這本書不要求每個人從第一頁讀到最後一頁。先選一條路線，再在每一章用四層模組決定要精讀、速覽或跳過。</p>
    </div>
    <div class="layer-grid">${layerCards}</div>
    <div class="routes-block" id="routes">
      <div class="section-head compact">
        <div>
          <p class="eyebrow"><span class="eyebrow-line"></span> 閱讀路線圖</p>
          <h3>同一本書，三條不必相同的路</h3>
        </div>
        <p class="section-lead">路線只是預設。你仍然可以隨時跳讀；首頁的角色濾鏡會標出各路線的必讀章節。</p>
      </div>
      <div class="route-table-wrap">
        <table class="route-table">
          <thead>
            <tr>
              <th scope="col">篇次</th>
              <th scope="col">路線 A：跨領域新手</th>
              <th scope="col">路線 B：軟體工程師</th>
              <th scope="col">路線 C：工業／製造轉型人員</th>
            </tr>
          </thead>
          <tbody>${routeRows}</tbody>
        </table>
      </div>
      <p class="route-note">${icon('layers')} 每一章都依「概念直覺 → 架構與實作 → 工程場域轉譯 → 決策權衡卡」編排；章末決策卡由三類讀者共用。</p>
    </div>
  </section>

  <section class="paths-section" id="paths">
    <div class="section-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-line"></span> 閱讀路線</p>
        <h2>先選角色，再沿路線圖前進</h2>
      </div>
      <p class="section-lead">三張角色卡是入口；上方三條主路線是預設順序，兩者可以混搭。角色濾鏡只標記「必讀」，不會鎖住其他章節。</p>
    </div>
    <div class="path-grid">${pathCards}</div>
  </section>

  <section class="library-section" id="library">
    <div class="section-head library-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-line"></span> 全書目錄</p>
        <h2>選一條路徑，或直接翻開</h2>
      </div>
      <p class="section-lead">7 篇旅程卡片、1 張架構地圖、1 個全域指令列，支援電腦版與手機版閱讀。</p>
    </div>
    <div class="library-layout">
      ${wikiRail}
      <div class="library-main">
    <div class="library-controls" data-library-controls>
      <div class="role-filter" role="group" aria-label="角色濾鏡">${roleButtons}</div>
      <div class="view-switch" role="group" aria-label="瀏覽模式">
        <button type="button" class="view-button is-active" data-view="cards" aria-pressed="true">${icon('grid')} 旅程卡片</button>
        <button type="button" class="view-button" data-view="map" aria-pressed="false">${icon('map')} 架構地圖</button>
        <button type="button" class="view-button" data-view="search" aria-pressed="false">${icon('command')} 全局速查 <kbd>⌘K</kbd></button>
      </div>
    </div>
    <p class="role-summary" data-role-summary>全部閱讀：${data.chapters.length} 章 · 約 ${formatDuration(totalMinutes)}。選一個角色，系統會標出必讀章節。</p>

    <div class="view-panel" data-view-panel="cards">
      <div class="part-grid">${partCards}</div>
    </div>

    <div class="view-panel" data-view-panel="map" hidden>
      <div class="map-layout">
        <div class="map-canvas" role="group" aria-label="全書架構地圖">
          <div class="map-axis" aria-hidden="true"><span>人</span><span>系統</span><span>現場</span></div>
          <div class="map-stack">${mapLayers}</div>
          <a class="map-capstone" href="ch/27.html">
            <span class="map-capstone-kicker">跨層整合</span>
            <strong>第 27–30 章：失效安全、兩個專題與 AI 輔助工作流</strong>
            <span>${icon('spark')} 失效安全與 OT 資安 · SaaS 專題 · 數位孿生 · AI 輔助</span>
          </a>
        </div>
        <aside class="map-preview" data-map-preview aria-live="polite"></aside>
      </div>
    </div>
      </div>
    </div>
  </section>

  <section class="appendices-section" id="appendices">
    <div class="section-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-line"></span> 快速查閱</p>
        <h2>附錄：留給需要快速查閱的時候</h2>
      </div>
      <p class="section-lead">三份可以直接帶進會議、走查或上線前檢查的清單。</p>
    </div>
    <div class="appendix-grid">${appendixCards}</div>
  </section>

  <section class="how-section">
    <div class="section-head">
      <div>
        <p class="eyebrow"><span class="eyebrow-line"></span> 這本書怎麼運作</p>
        <h2>網站本身就是這本書的活教材</h2>
      </div>
      <p class="section-lead">三欄閱讀、角色濾鏡、四層分流、指令列搜尋與讀者進度，都是書中方法的實際演練。</p>
    </div>
    <div class="feature-grid">
      <article class="feature-card"><span class="feature-icon">${icon('user')}</span><h3>角色濾鏡</h3><p>選「軟體工程師」或「工業／製造轉型人員」，必讀章節會亮起，其餘章節降噪但不消失。</p></article>
      <article class="feature-card"><span class="feature-icon">${icon('layers')}</span><h3>四層分流</h3><p>前三層用頁籤切換概念直覺、架構與實作、工程場域轉譯；第 4 層「決策權衡卡」固定在章末，三類讀者共用。</p></article>
      <article class="feature-card"><span class="feature-icon">${icon('command')}</span><h3>指令列搜尋</h3><p>按 <kbd>Ctrl</kbd>／<kbd>⌘</kbd> + <kbd>K</kbd>，輸入 Figma、MQTT、防呆或色盲對比，直接跳到段落。</p></article>
      <article class="feature-card"><span class="feature-icon">${icon('book')}</span><h3>多讀者進度</h3><p>同一台裝置可建立多個讀者，各自記錄已讀章節；也能匯出 JSON 到另一台裝置。</p></article>
    </div>
  </section>

  <section class="closing-section">
    <div class="closing-card">
      <p class="eyebrow">從這裡開始</p>
      <h2>先讀第 1 章，或直接跳進你最在意的現場。</h2>
      <p>如果你正在做一個真實的專案，建議先讀第 2 章的需求研究與第 9 章的資訊架構；如果你要交付工業系統，第 24 與 29 章會是更快的入口。</p>
      <div class="closing-actions">
        <a class="btn btn-primary btn-large" href="ch/01.html">翻開第 1 章 ${icon('arrowRight')}</a>
        <button class="btn btn-ghost btn-large" type="button" data-open-search>${icon('search')} 搜尋全書</button>
      </div>
    </div>
  </section>`;

  return renderShell({ kind: 'home', page: null }, data, content);
}

function extractSections(page) {
  const html = page.bodyHtml;
  const headings = page.headings;
  const matches = [...html.matchAll(/<h([23]) id="([^"]+)"[^>]*>/g)];
  const entries = [];

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const start = match.index + match[0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : html.length;
    const text = stripHtml(html.slice(start, end)).slice(0, 460);
    const heading = headings.find((item) => item.id === match[2]);
    if (!heading) continue;
    const tab = heading.tab || 'reference';
    const tabLabel = LAYER_MAP[tab] ? LAYER_MAP[tab].label : page.kind === 'appendix' ? '附錄' : '概念直覺';
    const query = page.kind === 'chapter' && TAB_MAP[tab] && tab !== 'concept' ? `?tab=${tab}` : '';
    entries.push({
      chapterId: page.id,
      kind: page.kind,
      numLabel: page.numLabel,
      partLabel: page.kind === 'chapter' ? PARTS.find((part) => part.id === page.part).label : '附錄',
      chapterTitle: page.title,
      heading: heading.text,
      id: heading.id,
      tab,
      tabLabel,
      text,
      tags: page.tags,
      url: `${page.url}${query}#${heading.id}`,
    });
  }

  const firstIndex = matches.length > 0 ? matches[0].index : html.length;
  const preamble = stripHtml(html.slice(0, firstIndex)).slice(0, 420);
  const summaryText = [page.summary, page.subtitle, preamble].filter(Boolean).join(' ').slice(0, 520);
  if (summaryText) {
    entries.unshift({
      chapterId: page.id,
      kind: page.kind,
      numLabel: page.numLabel,
      partLabel: page.kind === 'chapter' ? PARTS.find((part) => part.id === page.part).label : '附錄',
      chapterTitle: page.title,
      heading: page.subtitle,
      id: '',
      tab: page.kind === 'chapter' ? 'concept' : 'reference',
      tabLabel: page.kind === 'chapter' ? '章節摘要' : '附錄摘要',
      text: summaryText,
      tags: page.tags,
      url: page.url,
    });
  }

  return entries;
}

function buildBookData(data) {
  const partItems = data.parts.map((part) => ({
    id: part.id,
    label: part.label,
    title: part.title,
    short: part.short,
    goal: part.goal,
    description: part.description,
    accent: part.accent,
    count: part.count,
    minutes: part.minutes,
    chapters: part.chapterItems.map((chapter) => ({
      id: chapter.id,
      num: chapter.num,
      title: chapter.title,
      summary: chapter.summary,
      minutes: chapter.minutes,
      roles: chapter.roles,
      url: chapter.url,
    })),
  }));

  const search = [];
  for (const page of data.pages) {
    search.push(...extractSections(page));
  }

  return {
    title: BOOK.title,
    subtitle: BOOK.subtitle,
    totalMinutes: data.totalMinutes,
    roles: ROLES,
    tabs: TABS,
    decisionLayer: DECISION_LAYER,
    paths: PATHS,
    parts: partItems,
    chapters: data.chapters.map((chapter) => ({
      id: chapter.id,
      num: chapter.num,
      numLabel: chapter.numLabel,
      title: chapter.title,
      subtitle: chapter.subtitle,
      summary: chapter.summary,
      minutes: chapter.minutes,
      part: chapter.part,
      roles: chapter.roles,
      tags: chapter.tags,
      url: chapter.url,
    })),
    appendices: data.appendices.map((appendix) => ({
      id: appendix.id,
      num: appendix.num,
      numLabel: appendix.numLabel,
      title: appendix.title,
      summary: appendix.summary,
      minutes: appendix.minutes,
      url: appendix.url,
      tags: appendix.tags,
    })),
    pages: data.pages.map((page) => ({
      id: page.id,
      kind: page.kind,
      num: page.num,
      numLabel: page.numLabel,
      title: page.title,
      url: page.url,
      minutes: page.minutes,
    })),
    search,
  };
}

function writeAssets(data) {
  fs.rmSync(OUT_ASSETS, { recursive: true, force: true });
  fs.mkdirSync(OUT_ASSETS, { recursive: true });

  for (const file of ['styles.css', 'app.js', 'favicon.svg', 'site.webmanifest']) {
    const source = path.join(SRC, file);
    if (!fs.existsSync(source)) throw new Error(`Missing src/${file}`);
    fs.copyFileSync(source, path.join(OUT_ASSETS, file));
  }

  const bookData = buildBookData(data);
  const serialized = JSON.stringify(bookData).replaceAll('<', '\\u003c');
  fs.writeFileSync(
    path.join(OUT_ASSETS, 'book-data.js'),
    `window.BOOK_DATA = ${serialized};\n`,
    'utf8',
  );
  return bookData;
}

function writePages(data) {
  fs.rmSync(OUT_CHAPTER, { recursive: true, force: true });
  fs.rmSync(OUT_APPENDIX, { recursive: true, force: true });
  fs.mkdirSync(OUT_CHAPTER, { recursive: true });
  fs.mkdirSync(OUT_APPENDIX, { recursive: true });

  for (const chapter of data.chapters) {
    const context = { kind: 'chapter', page: chapter };
    const html = renderShell(context, data, '');
    fs.writeFileSync(path.join(OUT_CHAPTER, `${chapter.id}.html`), html, 'utf8');
  }

  for (const appendix of data.appendices) {
    const context = { kind: 'appendix', page: appendix };
    const html = renderShell(context, data, '');
    fs.writeFileSync(path.join(OUT_APPENDIX, `${appendix.id}.html`), html, 'utf8');
  }

  fs.writeFileSync(path.join(ROOT, 'index.html'), renderHome(data), 'utf8');
}

function build() {
  const started = Date.now();
  const data = loadContent();
  writeAssets(data);
  writePages(data);

  const totalMinutes = data.totalMinutes + data.appendices.reduce((sum, item) => sum + item.minutes, 0);
  console.log(
    `Built ${data.chapters.length} chapters, ${data.appendices.length} appendices, ${data.parts.length} parts in ${Date.now() - started}ms.`,
  );
  console.log(`Estimated reading time: ${formatDuration(totalMinutes)}.`);
}

try {
  build();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}

if (process.argv.includes('--watch')) {
  let timer = null;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        build();
        console.log('Rebuilt.');
      } catch (error) {
        console.error(error);
      }
    }, 140);
  };
  for (const directory of [CONTENT, SRC]) {
    fs.watch(directory, { recursive: true }, rebuild);
  }
  console.log('Watching content/ and src/ for changes...');
}
