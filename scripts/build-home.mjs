#!/usr/bin/env node
// Builds the static pages from two trilingual sources:
//   scripts/home.src.html   index.html (English, x-default), zh/index.html (zh-CN), ja/index.html (ja)
//   scripts/guide.src.html  guide.html, zh/guide.html, ja/guide.html (header and footer from the homepage)
//
//   node scripts/build-home.mjs          regenerate the pages
//   node scripts/build-home.mjs --check  exit 1 if a committed page differs from a fresh build
//
// Visible copy lives in the source files. Page titles and descriptions live in PAGES and GUIDE below;
// the head tags and the JSON-LD (SoftwareApplication + FAQPage, built from the visible FAQ)
// are generated here so they always match the page.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://cloveric.github.io/tarobird-site/';
const KEYS = ['en', 'zh', 'ja'];
const PAGES = {
  en: {
    file: 'index.html', lang: 'en', path: '', root: './', shot: 'en-US', locale: 'en_US', sub: '',
    title: 'TaroBird: an open-source, self-hosted ADE',
    description: 'TaroBird is an open-source, self-hosted ADE (agentic development environment) that works like a chat app (IM). It supports Codex, Claude Code, DeepSeek and other terminal agents, with no learning curve. Your phone can pick up any task from your computer at any time. Free on macOS, Windows, iPhone, iPad and Android.',
  },
  zh: {
    file: 'zh/index.html', lang: 'zh-CN', path: 'zh/', root: '../', shot: 'zh-Hans', locale: 'zh_CN', sub: '#zh',
    title: 'TaroBird：开源、自托管的 ADE',
    description: 'TaroBird 是像聊天软件（IM）一样的开源、自托管 ADE（智能体开发环境），支持 Codex、Claude Code、DeepSeek 等终端智能体，零门槛上手。电脑上的任务，手机随时接得上。免费，支持 macOS、Windows、iPhone、iPad、Android。',
  },
  ja: {
    file: 'ja/index.html', lang: 'ja', path: 'ja/', root: '../', shot: 'ja-JP', locale: 'ja_JP', sub: '#ja',
    title: 'TaroBird：オープンソースのセルフホスト型 ADE',
    description: 'TaroBird は、チャットアプリ（IM）のようなオープンソース・セルフホスト型の ADE（エージェント開発環境）です。Codex、Claude Code、DeepSeek などのターミナルエージェントに対応し、すぐに使い始められます。コンピュータのタスクはスマホでいつでも引き継げます。macOS、Windows、iPhone、iPad、Android で無料。',
  },
};
const GUIDE = {
  en: {
    title: 'Connection guide: phones, computers and browsers | TaroBird',
    description: 'Connect a phone, another computer or a browser to TaroBird, step by step: same Wi-Fi, Tailscale, your own server, or a Linux server without a desktop. With fixes for common connection problems.',
  },
  zh: {
    title: '连接指引：手机、电脑和浏览器怎么连 | TaroBird',
    description: '一步步把手机、另一台电脑或浏览器连到 TaroBird：同一 Wi-Fi、Tailscale、自己的服务器，以及没有桌面的 Linux 服务器。附连不上时的排查办法。',
  },
  ja: {
    title: '接続ガイド：スマホ、パソコン、ブラウザのつなぎ方 | TaroBird',
    description: 'スマホ、別のパソコン、ブラウザを TaroBird につなぐ手順です。同じ Wi-Fi、Tailscale、自分のサーバー、デスクトップのない Linux サーバーに対応。つながらないときの確認方法も載せています。',
  },
};
for (const k of KEYS) {
  Object.assign(PAGES[k], { key: k, name: '' });
  GUIDE[k] = { ...PAGES[k], ...GUIDE[k], name: 'guide.html', file: PAGES[k].path + 'guide.html' };
}
// A changed stylesheet gets a new URL, so nobody sees new markup with a cached old one.
const hash = file => createHash('sha256').update(readFileSync(join(ROOT, file))).digest('hex').slice(0, 8);
const CSS = hash('home.css'), GUIDE_CSS = hash('guide.css');
const APP = {
  version: '1.15.3',
  cliVersion: '1.15.3',
  androidVersion: '1.15.3',
  repo: 'https://github.com/cloveric/tarobird',
  appStore: 'https://apps.apple.com/app/tarobird/id6828071641',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.tarobot.client',
  releases: 'https://github.com/cloveric/tarobird/releases/latest',
  license: 'https://www.gnu.org/licenses/agpl-3.0.html',
  os: 'macOS, Windows, iOS, iPadOS, Android, Linux (headless host)',
};

const attr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const text = s => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e]);

// Keep the <span class="k"> content (without the wrapper); drop the other languages' spans.
function pickSpans(html, k) {
  const open = /<span class="(en|zh|ja)">/g;
  let out = '', pos = 0, m;
  while ((m = open.exec(html))) {
    const tag = /<span\b[^>]*>|<\/span>/g;
    tag.lastIndex = open.lastIndex;
    let depth = 1, t;
    while (depth && (t = tag.exec(html))) depth += t[0] === '</span>' ? -1 : 1;
    if (depth) throw new Error(`Unclosed <span class="${m[1]}"> at offset ${m.index}`);
    out += html.slice(pos, m.index) + (m[1] === k ? pickSpans(html.slice(open.lastIndex, t.index), k) : '');
    pos = open.lastIndex = tag.lastIndex;
  }
  return out + html.slice(pos);
}

function head(p) {
  const url = SITE + p.path + p.name;
  return [
    `<title>${attr(p.title)}</title>`,
    `<meta name="description" content="${attr(p.description)}">`,
    `<link rel="canonical" href="${url}">`,
    ...KEYS.map(k => `<link rel="alternate" hreflang="${PAGES[k].lang}" href="${SITE + PAGES[k].path + p.name}">`),
    `<link rel="alternate" hreflang="x-default" href="${SITE + p.name}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="TaroBird">',
    `<meta property="og:title" content="${attr(p.title)}">`,
    `<meta property="og:description" content="${attr(p.description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}assets/og-${p.key}.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:locale" content="${p.locale}">`,
    ...KEYS.filter(k => k !== p.key).map(k => `<meta property="og:locale:alternate" content="${PAGES[k].locale}">`),
    '<meta name="twitter:card" content="summary_large_image">',
  ].join('\n');
}

function jsonld(p, html) {
  const faq = [...html.matchAll(/<div class="qa" id="[^"]+">\s*<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)]
    .map(([, q, a]) => ({ '@type': 'Question', name: text(q), acceptedAnswer: { '@type': 'Answer', text: text(a) } }));
  if (faq.length !== 4) throw new Error(`Expected 4 FAQ entries on ${p.file}, found ${faq.length}`);
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'TaroBird',
    description: p.description,
    url: SITE + p.path,
    inLanguage: p.lang,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: APP.os,
    softwareVersion: APP.version,
    license: APP.license,
    downloadUrl: APP.releases,
    image: SITE + 'assets/icon.png',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    sameAs: [APP.repo, APP.appStore, APP.googlePlay],
  };
  const page = { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: p.lang, mainEntity: faq };
  const block = o => `<script type="application/ld+json">\n${JSON.stringify(o, null, 1).replace(/</g, '\\u003c')}\n</script>`;
  return block(app) + '\n' + block(page);
}

function build(p, src, source) {
  const k = p.key;
  let html = src
    .replace(/<!--src-only-->[\s\S]*?<!--\/src-only-->\n?/g, '')
    .replace(/<!--only:(en|zh|ja)-->\n?([\s\S]*?)<!--\/only-->\n?/g, (_, only, body) => (only === k ? body : ''));
  html = pickSpans(html, k)
    .replaceAll('{{version}}', APP.version)
    .replaceAll('{{androidVersion}}', APP.androidVersion)
    .replaceAll('{{cliVersion}}', APP.cliVersion)
    .replace(/\{\{en:(.*?)\|zh:(.*?)\|ja:(.*?)\}\}/gs, (_, en, zh, ja) => ({ en, zh, ja })[k])
    .replace(/\{\{cur:(en|zh|ja)\}\}/g, (_, c) => (c === k ? ' aria-current="page"' : ''))
    .replace(/\{\{(root|lang|shot|sub)\}\}/g, (_, v) => p[v])
    .replace(/\{\{k\}\}/g, k)
    .replace('{{css}}', CSS)
    .replace('{{guidecss}}', GUIDE_CSS)
    .replace('{{head}}', head(p));
  if (html.includes('{{jsonld}}')) html = html.replace('{{jsonld}}', jsonld(p, html));
  html = html
    .replace('<!doctype html>\n', `<!doctype html>\n<!-- Generated from ${source} by scripts/build-home.mjs. Edit the source, then rebuild. -->\n`);
  const left = html.match(/\{\{|<span class="(?:en|zh|ja)">|<!--\/?(?:only|src-only)/);
  if (left) throw new Error(`Unresolved template text "${left[0]}" in ${p.file}`);
  return html;
}

// The guide shares the homepage's header and footer. Section links lead back to that
// language's homepage, and the language switch stays on the guide.
function guideSource(home) {
  const part = re => {
    const m = home.match(re);
    if (!m) throw new Error(`Homepage source has no ${re}`);
    return m[0].replace(/href="#/g, 'href="./#').replace('href="./guide.html"', '$& aria-current="page"')
      .replace(/href="(\{\{root\}\}(?:zh\/|ja\/)?)"/g, 'href="$1guide.html"');
  };
  return readFileSync(join(ROOT, 'scripts/guide.src.html'), 'utf8')
    .replace('{{header}}', () => part(/<header class="nav">[\s\S]*?<\/header>/))
    .replace('{{footer}}', () => part(/<footer>[\s\S]*?<\/footer>/));
}

// The Chinese display fonts are small subsets, one per page; see scripts/subset-fonts.py.
function checkDisplayFont(html, list) {
  const have = new Set(readFileSync(join(ROOT, 'assets/fonts', list), 'utf8'));
  const shown = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>|<p class="dl-group">([\s\S]*?)<\/p>|<div class="same"><h3>([\s\S]*?)<\/h3>/g)]
    .map(m => text(m[1] ?? m[2] ?? m[3])).join('');
  const missing = [...new Set(shown)].filter(c => c.codePointAt(0) > 0x2ff && !have.has(c));
  if (missing.length) throw new Error(`Display font lacks "${missing.join('')}". Run scripts/subset-fonts.py.`);
}

const home = readFileSync(join(ROOT, 'scripts/home.src.html'), 'utf8');
const SETS = [
  { pages: PAGES, source: 'scripts/home.src.html', src: home, font: 'tb-display-zh.txt' },
  { pages: GUIDE, source: 'scripts/guide.src.html', src: guideSource(home), font: 'tb-display-zh-guide.txt' },
];
const check = process.argv.includes('--check');
let stale = 0;
for (const { pages, source, src, font } of SETS) for (const k of KEYS) {
  const p = pages[k], out = join(ROOT, p.file), html = build(p, src, source);
  // --no-font writes the pages first, so subset-fonts.py can read a new heading from them.
  if (k === 'zh' && !process.argv.includes('--no-font')) checkDisplayFont(html, font);
  if (check) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== html) { console.error(`out of date: ${p.file}`); stale++; }
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, html);
    console.log(`wrote ${p.file}`);
  }
}
if (stale) process.exit(1);
if (check) console.log('pages are in sync with scripts/home.src.html and scripts/guide.src.html');
