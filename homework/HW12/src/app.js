/* 介面與現場 — reading interactions */
(() => {
  'use strict';

  const SETTINGS_KEY = 'if-book:settings';
  const READERS_KEY = 'if-book:readers';
  const THEMES = ['light', 'dark', 'industrial'];
  const FONTS = ['standard', 'comfortable', 'large'];
  const THEME_LABELS = { light: '亮色紙張', dark: '暗色閱讀', industrial: '工業低眩光' };
  const FONT_LABELS = { standard: '標準', comfortable: '舒適', large: '大字' };
  const ROLE_LABELS = {
    all: '全部閱讀',
    newbie: '跨領域新手',
    engineer: '軟體工程師',
    industry: '工業／製造轉型人員',
  };
  const READER_COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#c2410c', '#15803d', '#be123c', '#0891b2', '#a16207'];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const data = window.BOOK_DATA || { chapters: [], appendices: [], pages: [], parts: [], roles: [], search: [], tabs: [] };
  const TAB_IDS = (data.tabs && data.tabs.length ? data.tabs : [{ id: 'concept' }, { id: 'code' }, { id: 'industry' }]).map((tab) => tab.id);
  const pageKind = document.body.dataset.page || 'home';
  const pageId = document.body.dataset.pageId || '';
  const isHome = pageKind === 'home';

  let settings = loadSettings();
  let readers = loadReaders();
  let toastTimer = null;
  let autoMarked = false;
  let searchReturnView = null;
  let searchViewActive = false;
  let currentSearchResults = [];
  let activeSearchIndex = -1;
  let lastSearchFocus = null;
  let scrollTicking = false;

  const ICON_PATHS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5z"/>',
    gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-6"/><path d="M6 18h12"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v14M18 13l-6 6-6-6"/>',
    corner: '<path d="M9 10l-5 5 5 5"/><path d="M4 15h11a5 5 0 0 0 5-5V4"/>',
  };

  function svgIcon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.search}</svg>`;
  }

  function escapeHtml(value = '') {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function escapeRegExp(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function formatDuration(minutes) {
    if (minutes < 60) return `${minutes} 分鐘`;
    return `${Math.round((minutes / 60) * 10) / 10} 小時`;
  }

  function readJSON(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value && typeof value === 'object' ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Storage can be unavailable in private modes. */
    }
  }

  function loadSettings() {
    const defaults = {
      theme: document.documentElement.dataset.theme || 'light',
      font: document.documentElement.dataset.font || 'standard',
      tab: 'concept',
      role: 'all',
      view: 'cards',
      recentSearches: [],
    };
    const saved = readJSON(SETTINGS_KEY, {});
    const merged = { ...defaults, ...saved };
    if (!THEMES.includes(merged.theme)) merged.theme = 'light';
    if (!FONTS.includes(merged.font)) merged.font = 'standard';
    if (!ROLE_LABELS[merged.role]) merged.role = 'all';
    if (!['cards', 'map', 'search'].includes(merged.view)) merged.view = 'cards';
    if (!TAB_IDS.includes(merged.tab)) merged.tab = 'concept';
    if (!Array.isArray(merged.recentSearches)) merged.recentSearches = [];
    return merged;
  }

  function saveSettings(patch = {}) {
    settings = { ...settings, ...patch };
    writeJSON(SETTINGS_KEY, settings);
  }

  function defaultReaders() {
    return {
      version: 1,
      active: 'guest',
      profiles: {
        guest: {
          id: 'guest',
          name: '訪客',
          color: '#0f766e',
          progress: {},
          last: null,
          createdAt: Date.now(),
        },
      },
    };
  }

  function loadReaders() {
    const saved = readJSON(READERS_KEY, null);
    if (!saved || typeof saved.profiles !== 'object' || !saved.profiles) return defaultReaders();
    const profiles = {};
    for (const [id, profile] of Object.entries(saved.profiles)) {
      if (!profile || typeof profile !== 'object') continue;
      profiles[id] = {
        id,
        name: String(profile.name || '讀者').slice(0, 20),
        color: typeof profile.color === 'string' ? profile.color : '#0f766e',
        progress: profile.progress && typeof profile.progress === 'object' ? profile.progress : {},
        last: typeof profile.last === 'string' ? profile.last : null,
        createdAt: Number(profile.createdAt) || Date.now(),
      };
    }
    if (Object.keys(profiles).length === 0) return defaultReaders();
    const active = profiles[saved.active] ? saved.active : Object.keys(profiles)[0];
    return { version: 1, active, profiles };
  }

  function saveReaders() {
    writeJSON(READERS_KEY, readers);
  }

  function activeProfile() {
    if (!readers.profiles[readers.active]) {
      readers.active = Object.keys(readers.profiles)[0] || 'guest';
    }
    return readers.profiles[readers.active];
  }

  function profileInitial(name) {
    const chars = Array.from(String(name || '訪').trim());
    return chars.length > 0 ? chars[0].toUpperCase() : '訪';
  }

  function profileReadCount(profile = activeProfile()) {
    return data.chapters.reduce((count, chapter) => count + (profile.progress[chapter.id] ? 1 : 0), 0);
  }

  function isRead(id) {
    return Boolean(activeProfile().progress[id]);
  }

  function toast(message) {
    const element = $('[data-toast]');
    if (!element) return;
    element.textContent = message;
    element.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => element.classList.remove('is-visible'), 2600);
  }

  function resolveBookUrl(url) {
    return isHome ? url : `../${url}`;
  }

  function findPage(id) {
    return data.pages.find((page) => page.id === id) || null;
  }

  function setRead(id, read) {
    if (!id) return;
    const profile = activeProfile();
    if (read) profile.progress[id] = true;
    else delete profile.progress[id];
    saveReaders();
    renderProgress();
  }

  function markLastVisited() {
    if (!pageId) return;
    const profile = activeProfile();
    if (profile.last !== pageId) {
      profile.last = pageId;
      saveReaders();
    }
  }

  function renderProgress() {
    const profile = activeProfile();
    const readCount = profileReadCount(profile);
    const total = data.chapters.length || 30;
    const percent = total > 0 ? Math.round((readCount / total) * 100) : 0;

    $$('[data-progress-label]').forEach((element) => { element.textContent = `${percent}%`; });
    $$('[data-progress-bar]').forEach((element) => { element.style.width = `${percent}%`; });
    $$('[data-progress-count]').forEach((element) => { element.textContent = `已讀 ${readCount} / ${total} 章`; });
    $$('[data-topbar-progress]').forEach((element) => { element.textContent = `${percent}%`; });

    $$('[data-chapter]').forEach((link) => {
      link.classList.toggle('is-read', Boolean(profile.progress[link.dataset.chapter]));
    });
    $$('[data-appendix]').forEach((link) => {
      link.classList.toggle('is-read', Boolean(profile.progress[link.dataset.appendix]));
    });

    for (const part of data.parts) {
      const partRead = part.chapters.filter((chapter) => profile.progress[chapter.id]).length;
      const partPercent = part.count > 0 ? Math.round((partRead / part.count) * 100) : 0;
      $$(`[data-part-bar="${part.id}"]`).forEach((bar) => { bar.style.width = `${partPercent}%`; });
    }

    if (isHome) {
      const continueLink = $('[data-continue-link]');
      const continueLabel = $('[data-continue-label]');
      const lastPage = profile.last ? findPage(profile.last) : null;
      if (continueLink && continueLabel) {
        if (lastPage) {
          continueLink.href = lastPage.url;
          continueLabel.textContent = `繼續：${lastPage.numLabel} · ${lastPage.title}`;
        } else {
          continueLink.href = 'ch/01.html';
          continueLabel.textContent = '從第 1 章開始';
        }
      }
    }

    if (pageId) {
      const read = Boolean(profile.progress[pageId]);
      const button = $('[data-mark-read]');
      const status = $('[data-read-status]');
      if (button) {
        button.classList.toggle('is-read', read);
        button.setAttribute('aria-pressed', String(read));
        const label = $('[data-mark-read-label]', button);
        if (label) label.textContent = read ? '已標記已讀' : '標記本章已讀';
      }
      if (status) status.textContent = read ? '已記錄在本機的閱讀進度中' : '本章尚未標記';
    }

    updateReaderAvatar();
  }

  function updateReaderAvatar() {
    const profile = activeProfile();
    $$('[data-reader-avatar]').forEach((element) => {
      element.textContent = profileInitial(profile.name);
      element.style.background = `color-mix(in srgb, ${profile.color} 18%, transparent)`;
      element.style.color = profile.color;
    });
  }

  function renderReaderList() {
    const list = $('[data-reader-list]');
    if (!list) return;
    const profile = activeProfile();
    list.innerHTML = Object.values(readers.profiles)
      .sort((a, b) => {
        if (a.id === readers.active) return -1;
        if (b.id === readers.active) return 1;
        return a.createdAt - b.createdAt;
      })
      .map((item) => {
        const readCount = profileReadCount(item);
        const active = item.id === readers.active;
        return `<div class="reader-row${active ? ' is-active' : ''}">
          <button class="reader-row-main" type="button" data-reader-switch="${escapeHtml(item.id)}" aria-pressed="${active}">
            <span class="reader-avatar" style="background:color-mix(in srgb, ${item.color} 18%, transparent);color:${item.color}">${escapeHtml(profileInitial(item.name))}</span>
            <span class="reader-row-info"><strong>${escapeHtml(item.name)}</strong><small>已讀 ${readCount} / ${data.chapters.length || 30} 章</small></span>
            ${active ? `<span class="reader-row-check">${svgIcon('check')}</span>` : ''}
          </button>
          ${item.id !== readers.active && item.id !== 'guest' ? `<button class="reader-row-delete" type="button" data-reader-delete="${escapeHtml(item.id)}" aria-label="刪除讀者 ${escapeHtml(item.name)}">${svgIcon('trash')}</button>` : ''}
        </div>`;
      })
      .join('');
    void profile;
  }

  function switchReader(id) {
    if (!readers.profiles[id]) return;
    readers.active = id;
    saveReaders();
    renderReaderList();
    renderProgress();
    toast(`已切換讀者：${readers.profiles[id].name}`);
  }

  function addReader(name) {
    const trimmed = String(name || '').trim().slice(0, 20);
    if (!trimmed) {
      toast('請輸入讀者名稱');
      return;
    }
    if (Object.keys(readers.profiles).length >= 8) {
      toast('最多建立 8 位讀者');
      return;
    }
    const id = `reader-${Date.now().toString(36)}`;
    readers.profiles[id] = {
      id,
      name: trimmed,
      color: READER_COLORS[Object.keys(readers.profiles).length % READER_COLORS.length],
      progress: {},
      last: null,
      createdAt: Date.now(),
    };
    readers.active = id;
    saveReaders();
    renderReaderList();
    renderProgress();
    toast(`已建立讀者：${trimmed}`);
  }

  function deleteReader(id) {
    if (id === readers.active || id === 'guest' || !readers.profiles[id]) return;
    if (!window.confirm(`刪除讀者「${readers.profiles[id].name}」的閱讀進度？`)) return;
    delete readers.profiles[id];
    saveReaders();
    renderReaderList();
    toast('已刪除讀者');
  }

  function exportProgress() {
    const payload = { exportedAt: new Date().toISOString(), book: data.title, readers };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    anchor.href = url;
    anchor.download = `interfaces-field-progress-${date}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast('已匯出閱讀進度 JSON');
  }

  async function importProgress(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = parsed.readers || parsed;
      if (!imported || typeof imported.profiles !== 'object') throw new Error('invalid');
      let added = 0;
      let merged = 0;
      for (const [id, profile] of Object.entries(imported.profiles)) {
        if (!profile || typeof profile !== 'object') continue;
        if (readers.profiles[id]) {
          const existing = readers.profiles[id];
          existing.progress = { ...existing.progress, ...(profile.progress || {}) };
          if (profile.last) existing.last = profile.last;
          merged += 1;
        } else {
          readers.profiles[id] = {
            id,
            name: String(profile.name || '讀者').slice(0, 20),
            color: typeof profile.color === 'string' ? profile.color : READER_COLORS[0],
            progress: profile.progress && typeof profile.progress === 'object' ? profile.progress : {},
            last: typeof profile.last === 'string' ? profile.last : null,
            createdAt: Number(profile.createdAt) || Date.now(),
          };
          added += 1;
        }
      }
      saveReaders();
      renderReaderList();
      renderProgress();
      toast(`匯入完成：新增 ${added} 位、合併 ${merged} 位讀者`);
    } catch {
      toast('匯入失敗：檔案格式不正確');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Settings: theme, font, role, view                                   */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme, options = {}) {
    if (!THEMES.includes(theme)) return;
    document.documentElement.dataset.theme = theme;
    if (options.persist !== false) saveSettings({ theme });
    const button = $('[data-theme-button]');
    if (button) {
      const icon = theme === 'light' ? 'sun' : theme === 'dark' ? 'moon' : 'gauge';
      button.innerHTML = svgIcon(icon);
      button.setAttribute('aria-label', `切換主題（目前：${THEME_LABELS[theme]}）`);
      button.setAttribute('data-tooltip', `主題：${THEME_LABELS[theme]}`);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'light' ? '#f5f1e8' : theme === 'dark' ? '#101619' : '#0b1012');
    }
    if (options.notify) toast(`主題：${THEME_LABELS[theme]}`);
  }

  function cycleTheme() {
    const current = THEMES.indexOf(document.documentElement.dataset.theme);
    const next = THEMES[(current + 1) % THEMES.length];
    applyTheme(next, { notify: true });
  }

  function applyFont(font, options = {}) {
    if (!FONTS.includes(font)) return;
    document.documentElement.dataset.font = font;
    if (options.persist !== false) saveSettings({ font });
    $$('[data-font-option]').forEach((button) => {
      button.classList.toggle('is-active', button.dataset.fontOption === font);
    });
    const button = $('[data-font-button]');
    if (button) {
      button.setAttribute('aria-label', `調整字級（目前：${FONT_LABELS[font]}）`);
      button.setAttribute('data-tooltip', `字級：${FONT_LABELS[font]}`);
    }
    if (options.notify) toast(`字級：${FONT_LABELS[font]}`);
  }

  function applyRoleFilter() {
    const role = settings.role;
    $$('[data-role]').forEach((button) => {
      const active = button.dataset.role === role;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $$('.path-card[data-path-role]').forEach((card) => {
      card.classList.toggle('is-active', card.dataset.pathRole === role);
    });

    $$('[data-chapter][data-roles]').forEach((link) => {
      const roles = (link.dataset.roles || '').split(/\s+/);
      const priority = role === 'all' || roles.includes(role);
      const dim = role !== 'all' && !priority;
      link.classList.toggle('is-priority', role !== 'all' && priority);
      link.classList.toggle('is-dim', dim);
      const badge = $('[data-role-badge]', link);
      if (badge) badge.hidden = !(role !== 'all' && priority);
    });

    $$('[data-part-card]').forEach((card) => {
      const part = data.parts.find((item) => String(item.id) === card.dataset.partCard);
      if (!part) return;
      const priorityCount = part.chapters.filter((chapter) => role === 'all' || chapter.roles.includes(role)).length;
      const priority = $(`[data-part-priority="${part.id}"]`);
      const hint = $(`[data-part-hint="${part.id}"]`);
      if (priority) priority.textContent = role === 'all' ? '' : `${priorityCount} 章必讀`;
      if (hint) {
        hint.textContent = role === 'all'
          ? '七篇可依序閱讀，也可跳讀。'
          : priorityCount > 0
            ? `此篇有 ${priorityCount} 章列入「${ROLE_LABELS[role]}」必讀。`
            : '此篇不是此路徑的必讀，但可能正好是你需要的背景。';
      }
      card.classList.toggle('is-muted', role !== 'all' && priorityCount === 0);
    });

    $$('[data-sidebar-role]').forEach((element) => {
      element.textContent = `角色：${ROLE_LABELS[role] || ROLE_LABELS.all}`;
    });

    const summary = $('[data-role-summary]');
    if (summary) {
      if (role === 'all') {
        const totalMinutes = data.parts.reduce((sum, part) => sum + part.minutes, 0);
        summary.innerHTML = `全部閱讀：${data.chapters.length} 章 · 約 ${formatDuration(totalMinutes)}。選一個角色，系統會標出必讀章節。`;
      } else {
        const chapters = data.chapters.filter((chapter) => chapter.roles.includes(role));
        const minutes = chapters.reduce((sum, chapter) => sum + chapter.minutes, 0);
        summary.innerHTML = `<strong>${ROLE_LABELS[role]}</strong>：${chapters.length} 章必讀 · 約 ${formatDuration(minutes)}。非必讀章節仍可自由閱讀。`;
      }
    }
  }

  function updateViewButtons(view) {
    $$('[data-view]').forEach((button) => {
      const active = button.dataset.view === view;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function applyView(view, options = {}) {
    if (view === 'search') {
      searchReturnView = settings.view === 'search' ? 'cards' : settings.view;
      searchViewActive = true;
      updateViewButtons('search');
      openSearch();
      return;
    }
    if (!['cards', 'map'].includes(view)) view = 'cards';
    saveSettings({ view });
    $$('[data-view-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.viewPanel !== view;
    });
    updateViewButtons(view);
    if (view === 'map') {
      const first = $('[data-map-part].is-active') || $('[data-map-part]');
      if (first) renderMapPreview(Number(first.dataset.mapPart));
    }
    if (options.scroll) {
      const library = $('#library');
      if (library) library.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Home: part cards, map, paths                                        */
  /* ------------------------------------------------------------------ */

  function setPartOpen(partId, open, options = {}) {
    const card = $(`[data-part-card="${partId}"]`);
    if (!card) return;
    const button = $('[data-part-toggle]', card);
    const panel = $(`#part-panel-${partId}`);
    if (!button || !panel) return;
    card.classList.toggle('is-open', open);
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (open && options.scroll) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function openInitialPart() {
    if (!isHome) return;
    const profile = activeProfile();
    const lastPage = profile.last ? findPage(profile.last) : null;
    const lastChapter = lastPage && lastPage.kind === 'chapter'
      ? data.chapters.find((chapter) => chapter.id === lastPage.id)
      : null;
    const partId = lastChapter ? lastChapter.part : 1;
    setPartOpen(partId, true);
  }

  function renderMapPreview(partId) {
    const preview = $('[data-map-preview]');
    if (!preview) return;
    const part = data.parts.find((item) => item.id === partId) || data.parts[0];
    if (!part) return;
    $$('[data-map-part]').forEach((layer) => {
      const active = Number(layer.dataset.mapPart) === part.id;
      layer.classList.toggle('is-active', active);
      layer.setAttribute('aria-pressed', String(active));
    });
    preview.style.setProperty('--map-color', `var(--part-${part.id})`);
    preview.innerHTML = `<p class="map-preview-label">${escapeHtml(part.label)} · ${part.count} 章 · ${formatDuration(part.minutes)}</p>
      <h3>${escapeHtml(part.title)}</h3>
      <p class="map-preview-goal">${escapeHtml(part.goal)}</p>
      <p class="map-preview-desc">${escapeHtml(part.description)}</p>
      <ol class="map-preview-list">
        ${part.chapters.map((chapter) => `<li><a href="${chapter.url}"><span>${String(chapter.num).padStart(2, '0')}</span><span>${escapeHtml(chapter.title)}</span></a></li>`).join('')}
      </ol>
      <div class="map-preview-actions">
        <button class="btn btn-quiet" type="button" data-map-open-part="${part.id}">在卡片中展開</button>
        <a class="btn btn-primary" href="${part.chapters[0].url}">從第 ${part.chapters[0].num} 章開始</a>
      </div>`;
  }

  function initHome() {
    openInitialPart();
    applyRoleFilter();
    applyView(settings.view === 'map' ? 'map' : 'cards');
    updateViewButtons(settings.view === 'map' ? 'map' : 'cards');

    $$('[data-role]').forEach((button) => {
      button.addEventListener('click', () => {
        saveSettings({ role: button.dataset.role });
        applyRoleFilter();
      });
    });

    $$('[data-path-role]').forEach((button) => {
      button.addEventListener('click', () => {
        saveSettings({ role: button.dataset.pathRole });
        applyRoleFilter();
        const library = $('#library');
        if (library) library.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    $$('[data-view]').forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.view;
        if (view === 'search') {
          applyView('search');
        } else {
          applyView(view);
        }
      });
    });

    $$('[data-view-jump]').forEach((button) => {
      button.addEventListener('click', () => applyView(button.dataset.viewJump, { scroll: true }));
    });

    $$('[data-part-toggle]').forEach((button) => {
      button.addEventListener('click', () => {
        const partId = button.dataset.partToggle;
        const card = button.closest('[data-part-card]');
        setPartOpen(partId, !card.classList.contains('is-open'));
      });
    });

    $$('[data-rail-part]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const partId = link.dataset.railPart;
        applyView('cards');
        setPartOpen(partId, true, { scroll: true });
      });
    });

    $$('[data-map-part]').forEach((layer) => {
      const activate = () => renderMapPreview(Number(layer.dataset.mapPart));
      layer.addEventListener('mouseenter', activate);
      layer.addEventListener('focus', activate);
      layer.addEventListener('click', activate);
    });

    const preview = $('[data-map-preview]');
    if (preview) {
      preview.addEventListener('click', (event) => {
        const button = event.target.closest('[data-map-open-part]');
        if (!button) return;
        const partId = button.dataset.mapOpenPart;
        applyView('cards');
        setPartOpen(partId, true, { scroll: true });
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Reading page: tabs, sidebar, TOC, progress                          */
  /* ------------------------------------------------------------------ */

  function tabElements() {
    return $$('[data-tabs] .tab-button');
  }

  function activateTab(tabId, options = {}) {
    const tabs = $('[data-tabs]');
    if (!tabs) return;
    const buttons = $$('.tab-button', tabs);
    const target = buttons.find((button) => button.dataset.tab === tabId) || buttons[0];
    if (!target) return;
    const activeTab = target.dataset.tab;
    tabs.dataset.activeTab = activeTab;
    buttons.forEach((button) => {
      const active = button === target;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $$('.tab-panel', tabs).forEach((panel) => {
      const active = panel.dataset.tabPanel === activeTab;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    $$('[data-layer-jump]').forEach((trigger) => {
      if (trigger.dataset.layerJump === 'decision') return;
      const active = trigger.dataset.layerJump === activeTab;
      trigger.classList.toggle('is-active', active);
      if (trigger.classList.contains('layer-chip')) trigger.setAttribute('aria-current', active ? 'true' : 'false');
    });

    $$('[data-toc-group]').forEach((group) => {
      group.hidden = group.dataset.tocGroup !== activeTab;
    });
    const current = $('[data-toc-current]');
    if (current) {
      const label = $(`.tab-button[data-tab="${activeTab}"] .tab-label`);
      current.textContent = label ? label.textContent : '本章導覽';
    }

    if (options.persist) saveSettings({ tab: activeTab });
    if (options.updateUrl !== false) updateTabUrl(activeTab);
    if (options.focus) target.focus();
    if (options.scrollToHash) {
      const hash = decodeURIComponent(location.hash.slice(1));
      const element = hash ? document.getElementById(hash) : null;
      if (element && element.closest('[data-tab-panel]')?.dataset.tabPanel === activeTab) {
        requestAnimationFrame(() => element.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      }
    }
    if (options.scrollTop) {
      const top = tabs.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top, behavior: 'smooth' });
    }
    requestAnimationFrame(updateScrollSpy);
  }

  function updateTabUrl(tabId) {
    if (!window.history || !window.history.replaceState) return;
    const url = new URL(location.href);
    if (tabId && tabId !== 'concept') url.searchParams.set('tab', tabId);
    else url.searchParams.delete('tab');
    const activePanel = $(`.tab-panel[data-tab-panel="${tabId}"]`);
    if (url.hash) {
      const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (target && activePanel && !activePanel.contains(target)) url.hash = '';
    }
    history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function initialTab() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('tab');
    if (requested && TAB_IDS.includes(requested)) return requested;
    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash) {
      const target = document.getElementById(hash);
      const panel = target?.closest('[data-tab-panel]');
      if (panel) return panel.dataset.tabPanel;
    }
    if (TAB_IDS.includes(settings.tab)) return settings.tab;
    return 'concept';
  }

  function initTabs() {
    const tabs = $('[data-tabs]');
    if (!tabs) return;
    const buttons = $$('.tab-button', tabs);
    const start = initialTab();
    activateTab(start, { persist: false, updateUrl: false });

    buttons.forEach((button, index) => {
      button.addEventListener('click', () => {
        activateTab(button.dataset.tab, { persist: true, updateUrl: true });
      });
      button.addEventListener('keydown', (event) => {
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % buttons.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + buttons.length) % buttons.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = buttons.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        const next = buttons[nextIndex];
        activateTab(next.dataset.tab, { persist: true, updateUrl: true, focus: true });
      });
    });

    $$('[data-toc-link]').forEach((link) => {
      link.addEventListener('click', (event) => {
        const tab = link.dataset.tocTab;
        const id = link.dataset.tocLink;
        const target = document.getElementById(id);
        if (!target) return;
        const panel = target.closest('[data-tab-panel]');
        if (panel && panel.dataset.tabPanel !== tabs.dataset.activeTab) {
          event.preventDefault();
          activateTab(panel.dataset.tabPanel, { persist: false, updateUrl: false });
          const url = new URL(location.href);
          if (panel.dataset.tabPanel !== 'concept') url.searchParams.set('tab', panel.dataset.tabPanel);
          else url.searchParams.delete('tab');
          url.hash = id;
          history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
          requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
      });
    });

    $$('[data-layer-jump]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        const target = trigger.dataset.layerJump;
        if (target === 'decision') {
          const decision = document.getElementById('decision');
          if (!decision) return;
          event.preventDefault();
          decision.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (window.history && window.history.replaceState) {
            const url = new URL(location.href);
            url.hash = 'decision';
            history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
          }
          return;
        }
        if (!TAB_IDS.includes(target)) return;
        event.preventDefault();
        activateTab(target, { persist: true, updateUrl: true, scrollTop: true });
      });
    });
  }

  function initSidebar() {
    const sidebar = $('#sidebar');
    if (!sidebar) return;
    const open = () => {
      document.body.classList.add('sidebar-open');
      const button = $('[data-open-sidebar]');
      if (button) button.setAttribute('aria-expanded', 'true');
      const firstLink = $('.nav-chapter', sidebar);
      if (firstLink) firstLink.focus({ preventScroll: true });
    };
    const close = () => {
      document.body.classList.remove('sidebar-open');
      const button = $('[data-open-sidebar]');
      if (button) button.setAttribute('aria-expanded', 'false');
    };
    $$('[data-open-sidebar]').forEach((button) => button.addEventListener('click', open));
    $$('[data-close-sidebar]').forEach((button) => button.addEventListener('click', close));
    $$('.nav-chapter', sidebar).forEach((link) => link.addEventListener('click', close));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('sidebar-open')) close();
    });
  }

  function visibleHeadings() {
    return $$('[data-toc-link]')
      .map((link) => {
        const element = document.getElementById(link.dataset.tocLink);
        if (!element) return null;
        if (element.closest('[data-tab-panel]')?.hidden) return null;
        return { link, element };
      })
      .filter(Boolean);
  }

  function updateScrollSpy() {
    if (isHome) return;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    const progressBar = $('[data-reading-progress]');
    if (progressBar) progressBar.style.width = `${ratio * 100}%`;
    const topbarProgress = $('[data-topbar-progress]');
    if (topbarProgress) topbarProgress.textContent = `${Math.round(ratio * 100)}%`;

    if (ratio >= 0.92 && pageId && !autoMarked) {
      autoMarked = true;
      if (!isRead(pageId)) {
        setRead(pageId, true);
        toast(`已自動標記${pageKind === 'appendix' ? '附錄' : '本章'}為已讀`);
      }
    }

    const headings = visibleHeadings();
    if (headings.length === 0) return;
    const threshold = 150;
    let active = headings[0];
    for (const item of headings) {
      if (item.element.getBoundingClientRect().top <= threshold) active = item;
      else break;
    }
    if (ratio > 0.985) active = headings[headings.length - 1];
    headings.forEach(({ link }) => link.classList.toggle('is-active', link === active.link));
  }

  function scheduleScrollUpdate() {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      scrollTicking = false;
      updateScrollSpy();
    });
  }

  function initReading() {
    markLastVisited();
    renderProgress();
    applyRoleFilter();
    initTabs();
    initSidebar();

    const markButton = $('[data-mark-read]');
    if (markButton) {
      markButton.addEventListener('click', () => {
        autoMarked = true;
        const next = !isRead(pageId);
        setRead(pageId, next);
        toast(next ? '已標記本章已讀' : '已取消本章的已讀標記');
      });
    }

    const shareButton = $('[data-share]');
    if (shareButton) {
      shareButton.addEventListener('click', async () => {
        const url = new URL(location.href);
        const activeTab = $('[data-tabs]')?.dataset.activeTab;
        if (activeTab && activeTab !== 'concept') url.searchParams.set('tab', activeTab);
        try {
          await navigator.clipboard.writeText(url.href);
          toast('已複製本章連結');
        } catch {
          window.prompt('複製本章連結：', url.href);
        }
      });
    }

    const printButton = $('[data-print]');
    if (printButton) printButton.addEventListener('click', () => window.print());

    if (isRead(pageId)) autoMarked = true;

    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
    window.addEventListener('resize', scheduleScrollUpdate);
    updateScrollSpy();
  }

  /* ------------------------------------------------------------------ */
  /* Search                                                              */
  /* ------------------------------------------------------------------ */

  function searchTerms(query) {
    return String(query || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
  }

  function searchBook(query) {
    const terms = searchTerms(query);
    if (terms.length === 0) return [];
    return data.search
      .map((item) => {
        const tags = (item.tags || []).join(' ');
        const haystack = `${item.chapterTitle} ${item.heading} ${item.text} ${tags} ${item.partLabel} ${item.tabLabel}`.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (!haystack.includes(term)) return null;
          if (item.heading.toLowerCase().includes(term)) score += 12;
          if (item.chapterTitle.toLowerCase().includes(term)) score += 7;
          if (tags.toLowerCase().includes(term)) score += 5;
          if (item.tabLabel.toLowerCase().includes(term)) score += 2;
          score += Math.min(6, haystack.split(term).length - 1);
        }
        return { ...item, score };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.chapterId.localeCompare(b.chapterId))
      .slice(0, 18);
  }

  function highlight(text, terms) {
    if (!terms.length) return escapeHtml(text);
    const ordered = [...terms].sort((a, b) => b.length - a.length);
    const pattern = new RegExp(`(${ordered.map(escapeRegExp).join('|')})`, 'gi');
    return String(text)
      .split(pattern)
      .map((part, index) => (index % 2 === 1 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
      .join('');
  }

  function snippetFor(text, terms) {
    const source = String(text || '').replace(/\s+/g, ' ').trim();
    if (!source) return '';
    const lower = source.toLowerCase();
    let index = -1;
    for (const term of terms) {
      const found = lower.indexOf(term);
      if (found >= 0 && (index < 0 || found < index)) index = found;
    }
    if (index < 0) index = 0;
    const start = Math.max(0, index - 42);
    const end = Math.min(source.length, start + 190);
    return `${start > 0 ? '…' : ''}${source.slice(start, end)}${end < source.length ? '…' : ''}`;
  }

  function renderSearchHints() {
    const hints = $('[data-search-hints]');
    const results = $('[data-search-results]');
    if (!hints || !results) return;
    results.innerHTML = '';
    results.hidden = true;
    hints.hidden = false;
    const recent = settings.recentSearches.slice(0, 6);
    const recentHtml = recent.length
      ? `<p class="search-section-title">最近搜尋</p><div class="search-chips">${recent
          .map((term) => `<button type="button" class="search-chip" data-search-chip="${escapeHtml(term)}">${escapeHtml(term)}</button>`)
          .join('')}</div>`
      : '';
    hints.innerHTML = `${recentHtml}
      <p class="search-section-title">熱門搜尋</p>
      <div class="search-chips">
        ${['Figma', 'MQTT', '防呆', '對比度', 'Design Tokens', 'SSE', 'WebSocket', 'HMI', 'A/B 測試', 'WCAG']
          .map((term) => `<button type="button" class="search-chip" data-search-chip="${escapeHtml(term)}">${escapeHtml(term)}</button>`)
          .join('')}
      </div>
      <p class="search-section-title">快速前往</p>
      <div class="search-quick">
        <a href="${resolveBookUrl('ch/01.html')}">第 1 章 · 四維架構</a>
        <a href="${resolveBookUrl('ch/09.html')}">第 9 章 · 產品思維與資訊架構</a>
        <a href="${resolveBookUrl('ch/14.html')}">第 14 章 · API 與即時通訊</a>
        <a href="${resolveBookUrl('ch/24.html')}">第 24 章 · Web HMI</a>
        <a href="${resolveBookUrl('ch/28.html')}">第 28 章 · SaaS 專題</a>
      </div>`;
  }

  function renderSearchResults(query) {
    const hints = $('[data-search-hints]');
    const results = $('[data-search-results]');
    if (!hints || !results) return;
    const terms = searchTerms(query);
    if (terms.length === 0) {
      renderSearchHints();
      return;
    }
    currentSearchResults = searchBook(query);
    activeSearchIndex = currentSearchResults.length ? 0 : -1;
    hints.hidden = true;
    results.hidden = false;

    if (currentSearchResults.length === 0) {
      results.innerHTML = `<div class="search-empty"><div><strong>沒有找到「${escapeHtml(query)}」</strong>試試工具名稱、設計概念，或更短的關鍵詞。</div></div>`;
      return;
    }

    results.innerHTML = currentSearchResults
      .map((item, index) => {
        const snippet = highlight(snippetFor(item.text, terms), terms);
        return `<a class="search-result${index === activeSearchIndex ? ' is-active' : ''}" href="${escapeHtml(resolveBookUrl(item.url))}" data-result-index="${index}">
          <span class="sr-chapter">${escapeHtml(item.numLabel)} · ${escapeHtml(item.partLabel)}</span>
          <span class="sr-tab">${escapeHtml(item.tabLabel)}</span>
          <span class="sr-title">${highlight(item.heading || item.chapterTitle, terms)}</span>
          <span class="sr-snippet">${snippet}</span>
        </a>`;
      })
      .join('');
  }

  function updateSearchSelection(nextIndex) {
    if (currentSearchResults.length === 0) return;
    activeSearchIndex = (nextIndex + currentSearchResults.length) % currentSearchResults.length;
    $$('.search-result').forEach((result, index) => {
      result.classList.toggle('is-active', index === activeSearchIndex);
    });
    const active = $(`.search-result[data-result-index="${activeSearchIndex}"]`);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function pushRecentSearch(query) {
    const trimmed = String(query || '').trim();
    if (trimmed.length < 1) return;
    const recent = [trimmed, ...settings.recentSearches.filter((item) => item !== trimmed)].slice(0, 6);
    saveSettings({ recentSearches: recent });
  }

  function openSearch(prefill = '') {
    const layer = $('[data-search-layer]');
    const input = $('[data-search-input]');
    if (!layer || !input) return;
    closePopovers();
    lastSearchFocus = document.activeElement;
    layer.hidden = false;
    document.body.classList.add('search-open');
    input.value = prefill;
    renderSearchHints();
    requestAnimationFrame(() => {
      input.focus();
      if (prefill) {
        renderSearchResults(prefill);
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
  }

  function closeSearch() {
    const layer = $('[data-search-layer]');
    if (!layer || layer.hidden) return;
    layer.hidden = true;
    document.body.classList.remove('search-open');
    currentSearchResults = [];
    activeSearchIndex = -1;
    if (lastSearchFocus && typeof lastSearchFocus.focus === 'function') lastSearchFocus.focus();
    if (searchViewActive) {
      searchViewActive = false;
      applyView(searchReturnView || settings.view);
    }
  }

  function initSearch() {
    const layer = $('[data-search-layer]');
    const input = $('[data-search-input]');
    if (!layer || !input) return;

    $$('[data-open-search]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.view === 'search') applyView('search');
        else openSearch();
      });
    });
    $$('[data-close-search]').forEach((button) => button.addEventListener('click', closeSearch));

    let debounce = null;
    input.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => renderSearchResults(input.value), 70);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        updateSearchSelection(activeSearchIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        updateSearchSelection(activeSearchIndex - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const active = $('.search-result.is-active');
        if (active) {
          pushRecentSearch(input.value);
          location.href = active.getAttribute('href');
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeSearch();
      }
    });

    layer.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-search-chip]');
      if (chip) {
        input.value = chip.dataset.searchChip;
        renderSearchResults(input.value);
        input.focus();
        return;
      }
      const result = event.target.closest('.search-result');
      if (result) pushRecentSearch(input.value);
    });

    document.addEventListener('keydown', (event) => {
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openSearch();
        return;
      }
      if (event.key === '/' && !isTypingTarget(event.target) && !modifier && layer.hidden) {
        event.preventDefault();
        openSearch();
        return;
      }
      if (event.key === 'Escape' && !layer.hidden) {
        event.preventDefault();
        closeSearch();
        return;
      }
      if (event.key === 'Tab' && !layer.hidden) {
        const focusable = $$('button, [href], input, [tabindex]:not([tabindex="-1"])', layer).filter(
          (element) => !element.hidden && element.offsetParent !== null,
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Popovers, reader, global shortcuts                                  */
  /* ------------------------------------------------------------------ */

  function closePopovers(except = null) {
    $$('.popover').forEach((popover) => {
      if (popover !== except) popover.hidden = true;
    });
    const readerButton = $('[data-reader-button]');
    if (readerButton && except !== $('[data-reader-popover]')) readerButton.setAttribute('aria-expanded', 'false');
  }

  function initPopovers() {
    const fontButton = $('[data-font-button]');
    const fontPopover = $('[data-font-popover]');
    if (fontButton && fontPopover) {
      fontButton.addEventListener('click', () => {
        const willOpen = fontPopover.hidden;
        closePopovers(fontPopover);
        fontPopover.hidden = !willOpen;
      });
      $$('[data-font-option]').forEach((button) => {
        button.addEventListener('click', () => {
          applyFont(button.dataset.fontOption, { notify: true });
          fontPopover.hidden = true;
        });
      });
    }

    const readerButton = $('[data-reader-button]');
    const readerPopover = $('[data-reader-popover]');
    if (readerButton && readerPopover) {
      readerButton.addEventListener('click', () => {
        const willOpen = readerPopover.hidden;
        closePopovers(readerPopover);
        readerPopover.hidden = !willOpen;
        readerButton.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) renderReaderList();
      });
      $('[data-close-reader]')?.addEventListener('click', () => {
        readerPopover.hidden = true;
        readerButton.setAttribute('aria-expanded', 'false');
      });
    }

    const readerList = $('[data-reader-list]');
    if (readerList) {
      readerList.addEventListener('click', (event) => {
        const switchButton = event.target.closest('[data-reader-switch]');
        if (switchButton) {
          switchReader(switchButton.dataset.readerSwitch);
          return;
        }
        const deleteButton = event.target.closest('[data-reader-delete]');
        if (deleteButton) deleteReader(deleteButton.dataset.readerDelete);
      });
    }

    const addForm = $('[data-reader-add]');
    if (addForm) {
      addForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const input = $('input', addForm);
        addReader(input.value);
        input.value = '';
      });
    }

    $('[data-export-progress]')?.addEventListener('click', exportProgress);
    const importButton = $('[data-import-progress]');
    const importFile = $('[data-import-file]');
    if (importButton && importFile) {
      importButton.addEventListener('click', () => importFile.click());
      importFile.addEventListener('change', () => {
        importProgress(importFile.files[0]);
        importFile.value = '';
      });
    }

    document.addEventListener('click', (event) => {
      if (event.target.closest('.popover')) return;
      if (event.target.closest('[data-font-button], [data-reader-button]')) return;
      closePopovers();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        closePopovers();
      }
    });
  }

  function initThemeAndFont() {
    applyTheme(document.documentElement.dataset.theme || settings.theme, { persist: false });
    applyFont(document.documentElement.dataset.font || settings.font, { persist: false });
    $$('[data-theme-button]').forEach((button) => {
      button.addEventListener('click', () => {
        closePopovers();
        cycleTheme();
      });
    });
    const fontButton = $('[data-font-button]');
    if (fontButton) {
      const current = document.documentElement.dataset.font || settings.font;
      fontButton.setAttribute('data-tooltip', `字級：${FONT_LABELS[current]}`);
    }
  }

  function initZen() {
    const button = $('[data-zen-button]');
    if (!button) return;
    button.addEventListener('click', () => {
      const next = !document.body.classList.contains('is-zen');
      document.body.classList.toggle('is-zen', next);
      button.setAttribute('aria-pressed', String(next));
      document.body.classList.remove('sidebar-open');
      toast(next ? '已進入專注閱讀模式（再按一次退出）' : '已退出專注模式');
      requestAnimationFrame(updateScrollSpy);
    });
  }

  function initKeyboardNavigation() {
    if (isHome) return;
    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (!$('[data-search-layer]')?.hidden) return;
      if (event.key === 'ArrowLeft') {
        const link = $('.pager-prev[href], [data-prev-link]');
        if (link) {
          event.preventDefault();
          location.href = link.getAttribute('href');
        }
      } else if (event.key === 'ArrowRight') {
        const link = $('.pager-next[href], [data-next-link]');
        if (link) {
          event.preventDefault();
          location.href = link.getAttribute('href');
        }
      }
    });
  }

  function isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function initDemos() {
    $$('[data-demo]').forEach((root) => {
      const name = root.dataset.demo;
      if (name === 'tokens') initTokenDemo(root);
      else if (name === 'contrast') initContrastDemo(root);
      else if (name === 'form') initFormDemo(root);
      else if (name === 'focus') initFocusDemo(root);
      else if (name === 'hmi') initHmiDemo(root);
      else if (name === 'twin') initTwinDemo(root);
    });
  }

  function initTokenDemo(root) {
    const preview = $('[data-token-preview]', root);
    const code = $('[data-token-code]', root);
    const color = $('[data-token-color]', root);
    const radius = $('[data-token-radius]', root);
    const space = $('[data-token-space]', root);
    const colorOutput = $('[data-token-color-value]', root);
    const radiusOutput = $('[data-token-radius-value]', root);
    const spaceOutput = $('[data-token-space-value]', root);
    if (!preview || !color || !radius || !space) return;

    const apply = () => {
      const colorValue = color.value;
      const radiusValue = `${radius.value}px`;
      const spaceValue = `${space.value}px`;
      preview.style.setProperty('--token-color', colorValue);
      preview.style.setProperty('--token-radius', radiusValue);
      preview.style.setProperty('--token-space', spaceValue);
      if (colorOutput) colorOutput.textContent = colorValue;
      if (radiusOutput) radiusOutput.textContent = radiusValue;
      if (spaceOutput) spaceOutput.textContent = spaceValue;
      if (code) {
        code.textContent = `--color-action-primary: ${colorValue};\n--radius-control: ${radiusValue};\n--space-inline-md: ${spaceValue};`;
      }
    };

    [color, radius, space].forEach((input) => input.addEventListener('input', apply));
    const reset = $('[data-token-reset]', root);
    if (reset) {
      reset.addEventListener('click', () => {
        color.value = '#0f766e';
        radius.value = '14';
        space.value = '16';
        apply();
      });
    }
    apply();
  }

  function hexToRgb(hex) {
    const normalized = String(hex).replace('#', '');
    const value = normalized.length === 3
      ? normalized.split('').map((part) => part + part).join('')
      : normalized;
    const number = Number.parseInt(value, 16);
    return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
  }

  function relativeLuminance(rgb) {
    const channels = [rgb.r, rgb.g, rgb.b].map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function contrastRatio(foreground, background) {
    const first = relativeLuminance(hexToRgb(foreground));
    const second = relativeLuminance(hexToRgb(background));
    const lighter = Math.max(first, second);
    const darker = Math.min(first, second);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function initContrastDemo(root) {
    const fg = $('[data-contrast-fg]', root);
    const bg = $('[data-contrast-bg]', root);
    const preview = $('[data-contrast-preview]', root);
    const meter = $('[data-contrast-meter]', root);
    const ratioOutput = $('[data-contrast-ratio]', root);
    const statusOutput = $('[data-contrast-status]', root);
    const fgOutput = $('[data-contrast-fg-value]', root);
    const bgOutput = $('[data-contrast-bg-value]', root);
    if (!fg || !bg || !preview || !ratioOutput || !statusOutput) return;

    const apply = () => {
      const ratio = contrastRatio(fg.value, bg.value);
      const pass = ratio >= 4.5;
      preview.style.setProperty('--contrast-fg', fg.value);
      preview.style.setProperty('--contrast-bg', bg.value);
      ratioOutput.textContent = `${ratio.toFixed(1)}:1`;
      statusOutput.textContent = pass ? '通過 AA' : '未通過 AA';
      if (meter) {
        meter.classList.toggle('is-pass', pass);
        meter.classList.toggle('is-fail', !pass);
      }
      if (fgOutput) fgOutput.textContent = fg.value;
      if (bgOutput) bgOutput.textContent = bg.value;
    };

    [fg, bg].forEach((input) => input.addEventListener('input', apply));
    const presets = {
      low: ['#8a8a8a', '#d8d8d8'],
      pass: ['#1c1917', '#f7f6f2'],
      high: ['#ffffff', '#000000'],
    };
    $$('[data-contrast-preset]', root).forEach((button) => {
      button.addEventListener('click', () => {
        const preset = presets[button.dataset.contrastPreset];
        if (!preset) return;
        fg.value = preset[0];
        bg.value = preset[1];
        apply();
      });
    });
    apply();
  }

  function initFormDemo(root) {
    const form = $('[data-form-demo]', root);
    if (!form) return;
    const pressure = $('[name="pressure"]', form);
    const device = $('[name="device"]', form);
    const error = $('[data-form-error]', form);
    const feedback = $('[data-form-feedback]', form);
    const field = pressure?.closest('.demo-field');

    const setError = (message) => {
      if (error) {
        error.textContent = message;
        error.hidden = !message;
      }
      pressure?.setAttribute('aria-invalid', message ? 'true' : 'false');
      field?.classList.toggle('has-error', Boolean(message));
    };

    const validate = () => {
      if (!pressure) return false;
      const raw = pressure.value.trim();
      if (!raw) {
        setError('請輸入管線壓力，範圍 1.0–8.0 bar。');
        return false;
      }
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        setError('請輸入有效的數字。');
        return false;
      }
      if (value < 1 || value > 8) {
        setError('壓力必須介於 1.0–8.0 bar，請調整後再送出。');
        return false;
      }
      setError('');
      return true;
    };

    pressure?.addEventListener('blur', validate);
    pressure?.addEventListener('input', () => {
      if (pressure.getAttribute('aria-invalid') === 'true') validate();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!validate()) {
        pressure?.focus();
        return;
      }
      if (feedback) {
        feedback.textContent = `已建立本機草稿：${device?.value || ''} · ${Number(pressure.value).toFixed(1)} bar。離線時會先存在本機。`;
      }
    });
    form.addEventListener('reset', () => {
      window.setTimeout(() => {
        setError('');
        if (feedback) feedback.textContent = '';
      }, 0);
    });
  }

  function initFocusDemo(root) {
    const stage = $('[data-focus-stage]', root);
    const start = $('[data-focus-start]', root);
    const toggle = $('[data-focus-toggle]', root);
    const hint = $('[data-focus-hint]', root);
    if (!stage) return;
    const targets = $$('[data-focus-target]', root).filter((target) => !target.disabled);
    const focusFirst = () => window.setTimeout(() => targets[0]?.focus(), 50);
    const updateHint = (text) => {
      if (hint) hint.textContent = text;
    };

    start?.addEventListener('click', () => {
      stage.classList.remove('no-focus');
      stage.classList.add('show-focus');
      focusFirst();
      updateHint('焦點已移到第一個控制項；按 Tab 前進，Shift+Tab 後退。');
    });
    toggle?.addEventListener('click', () => {
      const noFocus = !stage.classList.contains('no-focus');
      stage.classList.toggle('no-focus', noFocus);
      stage.classList.toggle('show-focus', !noFocus);
      focusFirst();
      updateHint(noFocus
        ? '已模擬無焦點樣式：焦點仍在移動，但使用者看不到位置。'
        : '焦點環已恢復；按 Tab 檢查順序與可見性。');
    });
    stage.addEventListener('focusin', (event) => {
      const target = event.target.closest('[data-focus-target]');
      if (target) updateHint(`目前焦點：${target.textContent.trim()}`);
    });
  }

  function initHmiDemo(root) {
    const screen = $('[data-hmi-screen]', root);
    const caption = $('[data-hmi-caption]', root);
    const buttons = $$('[data-hmi-mode]', root);
    if (!screen) return;

    const setMode = (mode) => {
      const rainbow = mode === 'rainbow';
      screen.classList.toggle('hmi-rainbow', rainbow);
      buttons.forEach((button) => {
        const active = button.dataset.hmiMode === mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      if (caption) {
        caption.textContent = rainbow
          ? '彩虹配色讓每個區域都獨一無二，但異常與正常失去共同的視覺語言。'
          : '高效能 HMI 只用少數顏色承載狀態，異常能在第一眼被辨識。';
      }
    };

    buttons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.hmiMode)));
    setMode('hpmi');
  }

  function initTwinDemo(root) {
    const units = $$('[data-twin-unit]', root);
    const hotspots = $$('[data-twin-target]', root);
    const panel = $('[data-twin-panel]', root);
    const hud = $('[data-twin-hud-state]', root);
    const grid = $('[data-twin-grid]', root);
    if (!panel) return;
    const views = {
      pump: { title: 'PUMP-03 · 冷卻泵', desc: '振動 4.8 mm/s，軸承溫度 72°C，仍在警戒範圍內。', value: '4.8', unit: 'mm/s' },
      tank: { title: 'TANK-01 · 緩衝槽', desc: '液位 82%，壓力 8.6 bar，已超過上限，建議立即降載。', value: '8.6', unit: 'bar' },
      line: { title: 'LINE-3 · 三號管線', desc: '流量 42 m³/h，閥門開度 68%，下游無阻塞。', value: '42', unit: 'm³/h' },
    };
    const defaultPanel = panel.innerHTML;
    let current = null;
    let history = [];

    const render = (id) => {
      const view = views[id];
      if (!view) return;
      units.forEach((unit) => unit.classList.toggle('is-active', unit.dataset.twinUnit === id));
      hotspots.forEach((spot) => {
        const active = spot.dataset.twinTarget === id;
        spot.classList.toggle('is-active', active);
        spot.setAttribute('aria-pressed', String(active));
      });
      panel.innerHTML = `<h4>${view.title}</h4><p>${view.desc}</p><div class="twin-reading"><strong>${view.value}</strong>${view.unit}</div>`;
      if (hud) hud.textContent = `聚焦 ${view.title.split(' · ')[0]}`;
    };

    const select = (id, remember = true) => {
      if (!views[id]) return;
      if (remember && current && current !== id) history.push(current);
      current = id;
      render(id);
    };

    const home = () => {
      current = null;
      history = [];
      units.forEach((unit) => unit.classList.remove('is-active'));
      hotspots.forEach((spot) => {
        spot.classList.remove('is-active');
        spot.setAttribute('aria-pressed', 'false');
      });
      panel.innerHTML = defaultPanel;
      if (hud) hud.textContent = '全廠視角';
      if (grid) grid.style.transform = '';
    };

    hotspots.forEach((spot) => spot.addEventListener('click', () => select(spot.dataset.twinTarget)));
    $('[data-twin-home]', root)?.addEventListener('click', home);
    $('[data-twin-previous]', root)?.addEventListener('click', () => {
      const previous = history.pop();
      if (previous) {
        current = previous;
        render(previous);
      } else {
        home();
      }
    });
    const orbit = $('[data-twin-orbit]', root);
    orbit?.addEventListener('click', () => {
      if (!grid) return;
      const rotated = grid.style.transform.includes('rotateZ(28deg)');
      grid.style.transform = rotated ? '' : 'perspective(520px) rotateX(62deg) rotateZ(28deg)';
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  function boot() {
    initThemeAndFont();
    initSearch();
    initPopovers();
    initZen();
    renderProgress();
    updateReaderAvatar();
    applyRoleFilter();
    initDemos();

    if (isHome) {
      initHome();
    } else {
      initReading();
      initKeyboardNavigation();
    }

    // Keep the reader menu honest if a profile was added in another tab.
    window.addEventListener('storage', (event) => {
      if (event.key === READERS_KEY) {
        readers = loadReaders();
        renderReaderList();
        renderProgress();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
