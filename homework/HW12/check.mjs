import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const errors = [];
const warnings = [];
const stats = { pages: 0, links: 0, anchors: 0, search: 0 };

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function decodeEntities(value = '') {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&#x27;', "'");
}

function collectIds(html) {
  const ids = new Set();
  for (const match of html.matchAll(/\sid="([^"]+)"/g)) ids.add(decodeEntities(match[1]));
  return ids;
}

function collectRefs(html) {
  const refs = [];
  for (const match of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    refs.push(decodeEntities(match[1]));
  }
  return refs;
}

function resolveTarget(fromFile, ref) {
  const base = pathToFileURL(path.join(ROOT, fromFile));
  const url = new URL(ref, base);
  if (url.protocol !== 'file:') return null;
  return fileURLToPath(url);
}

if (!process.argv.includes('--no-build')) {
  const build = spawnSync(process.execPath, ['build.mjs'], { cwd: ROOT, encoding: 'utf8' });
  if (build.status !== 0) {
    console.error(build.stdout || '');
    console.error(build.stderr || '');
    fail('build.mjs failed');
  } else if (build.stdout) {
    process.stdout.write(build.stdout);
  }
}

const required = [
  'index.html',
  'assets/styles.css',
  'assets/app.js',
  'assets/book-data.js',
  'assets/favicon.svg',
  'assets/site.webmanifest',
  'ch/01.html',
  'ch/30.html',
  'appendix/a.html',
  'appendix/b.html',
  'appendix/c.html',
];
for (const file of required) {
  if (!fs.existsSync(path.join(ROOT, file))) fail(`Missing required output: ${file}`);
}

const chapterFiles = Array.from({ length: 30 }, (_, index) => `ch/${String(index + 1).padStart(2, '0')}.html`);
const appendixFiles = ['appendix/a.html', 'appendix/b.html', 'appendix/c.html'];
const pageFiles = ['index.html', ...chapterFiles, ...appendixFiles].filter((file) =>
  fs.existsSync(path.join(ROOT, file)),
);

const idCache = new Map();
for (const file of pageFiles) {
  const html = read(path.join(ROOT, file));
  const ids = collectIds(html);
  const duplicates = [...ids].filter((id) => {
    const count = (html.match(new RegExp(`\\sid="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g')) || []).length;
    return count > 1;
  });
  if (duplicates.length > 0) fail(`${file}: duplicate id(s): ${duplicates.slice(0, 5).join(', ')}`);
  idCache.set(file, ids);
  stats.pages += 1;

  if (!/<html[^>]+lang="zh-Hant-TW"/.test(html)) fail(`${file}: missing lang="zh-Hant-TW"`);
  if (!/<meta name="viewport"/.test(html)) fail(`${file}: missing viewport meta`);
  if (!/<main id="main"/.test(html)) fail(`${file}: missing main landmark`);
  const h1Count = (html.match(/<h1[\s>]/g) || []).length;
  if (h1Count !== 1) fail(`${file}: expected exactly one h1, found ${h1Count}`);
  if (!/<title>[^<]+<\/title>/.test(html)) fail(`${file}: missing title`);

  for (const img of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt="[^"]*"/.test(img[0])) warn(`${file}: img without alt attribute`);
  }
  if (/\[object Object\]|>undefined<|>NaN</.test(html)) fail(`${file}: suspicious rendered value`);

  for (const ref of collectRefs(html)) {
    if (!ref || ref.startsWith('#') || /^(https?:|mailto:|tel:|javascript:|data:|blob:)/i.test(ref)) continue;
    stats.links += 1;
    const [rawPath, rawHash] = ref.split('#');
    const cleanPath = rawPath.split('?')[0];
    if (!cleanPath) {
      if (rawHash) {
        stats.anchors += 1;
        if (!ids.has(decodeURIComponent(rawHash))) fail(`${file}: missing local anchor #${rawHash}`);
      }
      continue;
    }
    const target = resolveTarget(file, cleanPath);
    if (!target) continue;
    const relative = path.relative(ROOT, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      fail(`${file}: link escapes site root: ${ref}`);
      continue;
    }
    if (!fs.existsSync(target)) {
      fail(`${file}: broken link ${ref} -> ${relative}`);
      continue;
    }
    if (rawHash) {
      stats.anchors += 1;
      const targetIds = idCache.get(relative) || collectIds(read(target));
      if (!targetIds.has(decodeURIComponent(rawHash))) {
        fail(`${file}: broken anchor ${ref} -> ${relative}#${rawHash}`);
      }
    }
  }
}

for (const file of chapterFiles) {
  if (!fs.existsSync(path.join(ROOT, file))) continue;
  const html = read(path.join(ROOT, file));
  const tabs = new Set([...html.matchAll(/data-tab-panel="([^"]+)"/g)].map((match) => match[1]));
  for (const tab of ['concept', 'code', 'industry']) {
    if (!tabs.has(tab)) fail(`${file}: missing tab panel "${tab}"`);
  }
  if (tabs.size !== 3) fail(`${file}: expected 3 tab panels, found ${tabs.size}`);
  if (!/class="decision-card" id="decision" data-layer="decision"/.test(html)) fail(`${file}: missing decision trade-off card`);
  if (!html.includes('什麼規模該用') || !html.includes('什麼情況千萬別用') || !html.includes('替換成本多高')) fail(`${file}: decision card missing scale / anti-pattern / switch-cost columns`);
  if (!html.includes('三類讀者思考題') || !html.includes('跨領域新手') || !html.includes('工業／製造轉型人員')) fail(`${file}: decision card missing three-reader reflection questions`);
  if (!/data-mark-read/.test(html)) fail(`${file}: missing read tracking control`);
}

for (const file of appendixFiles) {
  if (!fs.existsSync(path.join(ROOT, file))) continue;
  const html = read(path.join(ROOT, file));
  if (!/class="chapter-body"/.test(html)) fail(`${file}: missing chapter body`);
}

const dataFile = path.join(ROOT, 'assets/book-data.js');
if (fs.existsSync(dataFile)) {
  const source = read(dataFile);
  const match = source.match(/^window\.BOOK_DATA = (.*);\s*$/s);
  if (!match) {
    fail('assets/book-data.js: cannot extract BOOK_DATA');
  } else {
    try {
      const sandbox = { window: {} };
      vm.runInNewContext(source, sandbox, { timeout: 2000 });
      const data = sandbox.window.BOOK_DATA;
      if (!data || !Array.isArray(data.chapters)) fail('assets/book-data.js: invalid structure');
      else {
        stats.search = data.search.length;
        if (data.chapters.length !== 30) fail(`book-data: expected 30 chapters, found ${data.chapters.length}`);
        const tabIds = (data.tabs || []).map((tab) => tab.id).join(',');
        if (tabIds !== 'concept,code,industry') fail(`book-data: expected 3 reader-layer tabs, found ${tabIds}`);
        const roleIds = (data.roles || []).map((role) => role.id).join(',');
        if (roleIds !== 'all,newbie,engineer,industry') fail(`book-data: unexpected roles: ${roleIds}`);
        if (!data.decisionLayer || data.decisionLayer.id !== 'decision') fail('book-data: missing shared decision layer metadata');
        if (data.appendices.length !== 3) fail(`book-data: expected 3 appendices, found ${data.appendices.length}`);
        if (data.parts.length !== 7) fail(`book-data: expected 7 parts, found ${data.parts.length}`);
        if (data.search.length < 120) warn(`book-data: search index seems small (${data.search.length})`);
        const chapterIds = new Set(data.chapters.map((chapter) => chapter.id));
        for (const [role, sequence] of Object.entries(data.paths || {})) {
          for (const id of sequence || []) {
            if (!chapterIds.has(String(id).padStart(2, '0'))) {
              fail(`book-data: role path "${role}" references missing chapter ${id}`);
            }
          }
        }
        for (const part of data.parts) {
          for (const chapter of part.chapters) {
            if (!chapter.title || !chapter.summary || !chapter.url) fail(`book-data: incomplete chapter in part ${part.id}`);
            if (!Array.isArray(chapter.roles) || chapter.roles.length === 0) fail(`book-data: chapter ${chapter.id} has no roles`);
          }
        }
        for (const item of data.search) {
          if (!item.url || !item.chapterTitle || !item.heading) fail('book-data: incomplete search entry');
        }
      }
    } catch (error) {
      fail(`assets/book-data.js: ${error.message}`);
    }
  }
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (errors.length > 0) {
  console.error(`\n${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    `Check passed: ${stats.pages} pages, ${stats.links} internal links, ${stats.anchors} anchors, ${stats.search} search entries.`,
  );
  if (warnings.length > 0) console.log(`${warnings.length} warning(s).`);
}
