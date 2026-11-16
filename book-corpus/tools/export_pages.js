// 把本地跑着的几套新版页面导出成可以离线点开的静态样例。
//
//   SESSION_ID=fac1e21a51a7 node book-corpus/tools/export_pages.js
//
// 需要本地服务在跑（只绑 127.0.0.1）：
//   8771 正文伴读工作台   8773 统一入口   8765 检索/流式问答
// 只导出公有领域的《阿Q正传》（B1957，鲁迅，9 章），其余书正文不进样例。
'use strict';

const fs = require('fs');
const path = require('path');
const PW = '/home/shike/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright';
const CHROME = '/usr/bin/google-chrome';
const { chromium } = require(PW);

const OUT = path.join(__dirname, '..', 'pages');
const ASSETS = path.join(OUT, 'assets');
const READING = 'http://127.0.0.1:8771';
const HOME = 'http://127.0.0.1:8773';
const DEMO = 'http://127.0.0.1:8765';

const BOOK = 'B1957';
const CHAPTERS = ['01', '02', '03', '04', '05', '06', '07', '08', '09'];

const ROUTES = new Map();
const add = (from, to) => ROUTES.set(from, to);

add(READING + '/', 'shelf.html');
add(READING + '/catalog', 'catalog.html');
add(READING + '/book/' + BOOK, 'book-' + BOOK + '.html');
for (const nn of CHAPTERS) {
  add(READING + '/chapter/' + BOOK + '/' + nn, 'chapter-' + BOOK + '-' + nn + '.html');
}
add(HOME + '/', 'home.html');
add(HOME, 'home.html');
add(DEMO + '/', 'answer.html');
add(DEMO, 'answer.html');

const DEAD_CSS = `
#dead-toast{position:fixed;left:50%;bottom:48px;transform:translate(-50%,12px);z-index:99;
  padding:10px 18px;border-radius:2px;background:#211e1a;color:#f3f0e7;font-size:13px;
  letter-spacing:.04em;opacity:0;transition:opacity .22s ease,transform .22s ease;pointer-events:none}
#dead-toast.on{opacity:1;transform:translate(-50%,0)}
`;

const DEAD_JS = `
(function(){
  var box = document.createElement('div');
  box.id = 'dead-toast';
  document.body.appendChild(box);
  var timer = 0;
  function showToast(msg) {
    box.textContent = msg;
    box.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(function(){ box.classList.remove('on'); }, 2200);
  }
  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('[data-dead]');
    if (a) {
      e.preventDefault();
      showToast('静态样例 · ' + (a.getAttribute('data-dead') || '这一页') + '没有导出');
      return;
    }
    var btn = e.target.closest && e.target.closest('button');
    if (!btn) return;
    // 伴读页离线交互：知识地图 / 术语 / 旁批 / 抽屉 / 节点跳转
    if (btn.id === 'btn-map' || btn.id === 'btn-terms') {
      var drawer = document.getElementById('map-drawer');
      if (drawer) {
        var on = btn.getAttribute('aria-pressed') === 'true';
        btn.setAttribute('aria-pressed', String(!on));
        var mapOn = document.getElementById('btn-map')?.getAttribute('aria-pressed') === 'true';
        var termOn = document.getElementById('btn-terms')?.getAttribute('aria-pressed') === 'true';
        drawer.hidden = !(mapOn || termOn);
        var secs = drawer.querySelector('.map-sections');
        var terms = drawer.querySelector('.term-pills');
        if (secs) secs.style.display = mapOn ? '' : 'none';
        if (terms) terms.style.display = termOn ? '' : 'none';
      }
      return;
    }
    if (btn.id === 'btn-toggle-pins') {
      var on = btn.getAttribute('aria-pressed') === 'true';
      btn.setAttribute('aria-pressed', String(!on));
      document.body.classList.toggle('hide-pins', on);
      return;
    }
    if (btn.id === 'btn-drawer' || btn.id === 'btn-drawer-close') {
      var dr = document.getElementById('assist-drawer');
      var grid = document.getElementById('wb-grid');
      if (dr && grid) {
        var open = btn.id === 'btn-drawer' ? dr.hidden : false;
        dr.hidden = !open;
        grid.classList.toggle('has-drawer', open);
        document.getElementById('btn-drawer')?.setAttribute('aria-pressed', String(open));
      }
      return;
    }
    if (btn.hasAttribute('data-jump')) {
      var bid = btn.getAttribute('data-jump');
      var el = bid && document.getElementById('blk-' + bid);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash');
        setTimeout(function(){ el.classList.remove('flash'); }, 1800);
      }
      return;
    }
    // 问书页离线交互：展开/收起 5 阶段条、折叠单行、原文抽屉开关
    if (btn.classList.contains('strip-bar')) {
      var st = document.getElementById('stages');
      if (st) {
        var isOpen = st.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', String(isOpen));
      }
      return;
    }
    if (btn.classList.contains('stage-row-head')) {
      var row = btn.closest('.stage-row');
      if (row) row.classList.toggle('is-open');
      return;
    }
    if (btn.id === 'drawer-toggle') {
      var dr = document.getElementById('drawer');
      if (dr) dr.classList.toggle('is-collapsed');
      return;
    }
    if (btn.matches('#send, #btn-gen-map, #btn-gen-map-force, .blk-trigger, .pin-del, #new-session, .think-opt, [data-reanswer]')) {
      e.preventDefault();
      showToast('静态样例 · 在线模型调用需本地运行服务');
    }
  }, true);
})();
`;

function rewriteLinks(html, base) {
  html = html.replace(
    /(href|src)="(?:https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)?\/(assets\/[^"]+|style\.css|session\.css)"/g,
    (whole, attr, p) => attr + '="assets/' + p.replace(/^assets\//, '') + '"',
  );
  for (const origin of [READING, HOME, DEMO]) {
    html = html.split('href="' + origin + '"').join('href="' + origin + '/"');
  }
  return html.replace(/href="([^"]+)"/g, (whole, href) => {
    if (/^(#|mailto:|javascript:)/.test(href)) return whole;
    if (href.endsWith('.html') || href.startsWith('assets/') || href.startsWith('#')) return whole;
    let url;
    try {
      url = new URL(href, base);
    } catch (err) {
      return whole;
    }
    const bare = url.origin + url.pathname;
    const hit = ROUTES.get(bare);
    if (hit) return 'href="' + hit + '"';
    if (url.origin === READING || url.origin === HOME || url.origin === DEMO) {
      const label = url.pathname === '/' ? '首页' : '「' + url.pathname + '」';
      return 'href="#" data-dead="' + label.replace(/"/g, '&quot;') + '"';
    }
    return whole;
  });
}

function stripScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

function injectDeadLink(html) {
  return html
    .replace('</head>', '<style>' + DEAD_CSS + '</style></head>')
    .replace('</body>', '<script>' + DEAD_JS + '</script></body>');
}

function scrubTraces(html) {
  return html.replace(/"(best_text|hit_text|snippet|text)"\s*:\s*"((?:[^"\\]|\\.)*)"/g, (whole, key, val) => {
    const plain = val.replace(/\\n/g, ' ').replace(/\\"/g, '"');
    if (plain.length <= 40) return whole;
    return '"' + key + '": "' + plain.slice(0, 36).replace(/"/g, '\\"') + '……（原文不导出）"';
  });
}

async function prepHome(p) {
  await p.evaluate(() => {
    const readDesc = document.querySelector('a.row[data-key="2"] .desc');
    if (readDesc) readDesc.textContent = '100% 完整正文直出，按需展开知识地图与划词伴读。';
    const slip = document.querySelector('aside .slip');
    if (slip) {
      slip.innerHTML =
        '<div class="slip-head"><span>今日日课</span><span class="issue">静态样例</span></div>' +
        '<p class="kicker">当期原文有版权</p><h2>这一栏没有导出</h2>' +
        '<p class="excerpt">日课每天换一本、引当期原文；静态样例只导出公有领域的《阿Q正传》，这一栏留空。</p>';
    }
    const note = document.querySelector('aside .aside-note');
    if (note) note.textContent = '日课在本地实例里每天更新。';
  });
}

async function cleanShelfDom(p) {
  await p.evaluate(async () => {
    const badTitle = /BDSM|Erotic|Femdom|Sklavin|Crimson Kings|Fck|超害羞|高H|1V1/i;
    const badSubj = /两性与情色|图册与写真|漫画与画集/;
    const res = await fetch('/api/shelf').then((r) => r.json()).catch(() => ({ books: [] }));
    const hiddenUids = new Set(
      (res.books || [])
        .filter((b) => badTitle.test(b.title || '') || (b.subjects || []).some((s) => badSubj.test(s)))
        .map((b) => b.uid)
    );
    document.querySelectorAll('#shelf a.spine').forEach((a) => {
      const uid = (a.getAttribute('href') || '').split('/').pop();
      if (hiddenUids.has(uid) || badTitle.test(a.getAttribute('aria-label') || '')) a.remove();
    });
    document.querySelectorAll('#cat-body tr, #results tr, .cat-card').forEach((el) => {
      const a = el.querySelector('a[href*="/book/"]');
      const uid = a ? a.getAttribute('href').split('/').pop() : '';
      if (hiddenUids.has(uid) || badTitle.test(el.innerText) || badSubj.test(el.innerText)) el.remove();
    });
    document.querySelectorAll('#filters button, #chips button').forEach((b) => {
      if (badSubj.test(b.innerText)) b.remove();
    });
  });
}

async function save(page, url, out, opts) {
  const o = Object.assign({ settle: 600, prep: null }, opts);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(o.settle);
  if (o.prep) await o.prep(page);
  let html = await page.content();
  html = stripScripts(html);
  html = rewriteLinks(html, url);
  html = scrubTraces(html);
  html = injectDeadLink(html);
  html = html.replace(/(href|src)="\/assets\/([^"]+)"/g, '$1="assets/$2"');
  fs.writeFileSync(path.join(OUT, out), html);
  const size = (fs.statSync(path.join(OUT, out)).size / 1024).toFixed(0);
  console.log('  ' + out.padEnd(28) + size + ' KB');
}

async function grabAssets() {
  fs.mkdirSync(ASSETS, { recursive: true });
  let n = 0;
  for (const name of ['tokens.css', 'app.css', 'pages.css', 'theme.css', 'workbench.css', 'home.css', 'style.css']) {
    const res = await fetch(READING + '/assets/' + name).catch(() => null);
    const res2 = res && res.ok ? res : await fetch(HOME + '/' + name).catch(() => null);
    const use = res && res.ok ? res : res2;
    if (!use || !use.ok) continue;
    fs.writeFileSync(path.join(ASSETS, name), Buffer.from(await use.arrayBuffer()));
    n++;
  }
  for (const [url, name] of [[DEMO + '/session.css', 'session.css']]) {
    const res = await fetch(url).catch(() => null);
    if (!res || !res.ok) continue;
    fs.writeFileSync(path.join(ASSETS, name), Buffer.from(await res.arrayBuffer()));
    n++;
  }
  console.log('  assets: ' + n + ' files');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  // 清理旧版残留静态页
  for (const f of fs.readdirSync(OUT)) {
    if (/^(reader-|chapter-B0001|book-B0001)/.test(f)) {
      fs.unlinkSync(path.join(OUT, f));
    }
  }
  console.log('导出新版静态页面 →', OUT);
  await grabAssets();

  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });

  await save(page, HOME + '/', 'home.html', { settle: 400, prep: prepHome });
  await save(page, READING + '/', 'shelf.html', { settle: 1200, prep: cleanShelfDom });
  await save(page, READING + '/catalog', 'catalog.html', { settle: 1000, prep: cleanShelfDom });
  await save(page, READING + '/book/' + BOOK, 'book-' + BOOK + '.html', { settle: 900 });

  for (const nn of CHAPTERS) {
    await save(page, READING + '/chapter/' + BOOK + '/' + nn, 'chapter-' + BOOK + '-' + nn + '.html', {
      settle: 700,
      prep: nn === '03' ? async (p) => {
        await p.click('#btn-map').catch(() => {});
        await p.click('#btn-terms').catch(() => {});
        await p.waitForTimeout(300);
      } : null,
    });
  }

  const sid = process.env.SESSION_ID || 'fac1e21a51a7';
  await save(page, DEMO + '/?session=' + encodeURIComponent(sid), 'answer.html', {
    settle: 1400,
    prep: async (p) => {
      await p.waitForSelector('.answer-body, .answer, .cite', { timeout: 15000 }).catch(() => {});
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  });

  await browser.close();
  console.log('完成。');
})();
