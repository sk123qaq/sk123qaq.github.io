// 把本地跑着的几套新版页面导出成可以离线点开的静态样例。
//
//   SESSION_ID=<真实会话ID> node book-corpus/tools/export_pages.js
//
// 需要本地服务在跑（只绑 127.0.0.1）：
//   8773 统一入口   8771 正文伴读工作台   8765 检索/流式问答   8770 操作台 v2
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
const OPS = 'http://127.0.0.1:8770';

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
add(OPS + '/', 'ops.html');
add(OPS, 'ops.html');

const DEAD_CSS = `
#dead-toast{position:fixed;left:50%;bottom:48px;transform:translate(-50%,12px);z-index:9999;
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

  function applyReadingTheme(choice) {
    var root = document.documentElement;
    var isNight = choice === 'night';
    var isCold = choice === 'cold';
    if (choice === 'night') {
      var curNight = root.getAttribute('data-theme') === 'night';
      isNight = !curNight;
      isCold = root.classList.contains('cold');
    }
    if (!isNight) {
      root.classList.toggle('cold', isCold);
    }
    if (document.body) document.body.classList.toggle('night', isNight);
    var active = isNight ? 'night' : (isCold ? 'cold' : 'warm');
    root.setAttribute('data-theme', active);
    document.querySelectorAll('[data-theme-choice]').forEach(function(b){
      b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-choice') === active));
    });
  }

  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('[data-dead]');
    if (a) {
      e.preventDefault();
      showToast('静态样例 · ' + (a.getAttribute('data-dead') || '这一页') + '没有导出');
      return;
    }

    // 操作台左侧导航拦截（仅导出总览视图）
    var opsNav = e.target.closest && e.target.closest('#nav a');
    if (opsNav) {
      e.preventDefault();
      if (opsNav.getAttribute('href') !== '#overview') {
        showToast('静态样例 · 仅导出操作台总览视图');
      }
      return;
    }

    var btn = e.target.closest && e.target.closest('button');
    if (!btn) return;

    // 伴读页三色纸张主题切换（暖纸 / 冷纸 / 夜读）
    if (btn.hasAttribute('data-theme-choice')) {
      applyReadingTheme(btn.getAttribute('data-theme-choice'));
      return;
    }

    // 检索页 / 操作台页 纸昼 / 墨夜切换
    if (btn.id === 'theme-toggle') {
      var doc = document.documentElement;
      if (doc.hasAttribute('data-theme') && doc.getAttribute('data-theme') === 'night') {
        doc.setAttribute('data-theme', 'light');
        var m1 = document.querySelector('meta[name="color-scheme"]');
        if (m1) m1.setAttribute('content', 'light');
      } else if (document.getElementById('nav')) {
        doc.setAttribute('data-theme', 'night');
        var m2 = document.querySelector('meta[name="color-scheme"]');
        if (m2) m2.setAttribute('content', 'dark');
      } else {
        var meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) {
          var isDark = meta.content === 'dark';
          meta.content = isDark ? 'light' : 'dark';
        }
      }
      return;
    }

    // 伴读页：左栏书脊展开/收起
    if (btn.id === 'btn-spine') {
      var grid = document.getElementById('wb-grid');
      if (grid) {
        var hide = grid.classList.toggle('hide-spine');
        btn.setAttribute('aria-pressed', String(!hide));
      }
      return;
    }

    // 伴读页：书脊 tab 切换（知识地图 / 核心术语 / 全书目录）
    if (btn.id === 'btn-map' || btn.id === 'btn-terms' || btn.id === 'btn-toc') {
      var bMap = document.getElementById('btn-map');
      var bTerms = document.getElementById('btn-terms');
      var bToc = document.getElementById('btn-toc');
      var mapBox = document.getElementById('map-drawer');
      var tocBox = document.getElementById('toc-drawer');
      var tab = btn.id === 'btn-toc' ? 'toc' : (btn.id === 'btn-terms' ? 'terms' : 'map');
      if (bMap) bMap.setAttribute('aria-pressed', String(tab === 'map'));
      if (bTerms) bTerms.setAttribute('aria-pressed', String(tab === 'terms'));
      if (bToc) bToc.setAttribute('aria-pressed', String(tab === 'toc'));
      if (tab === 'toc') {
        if (mapBox) mapBox.hidden = true;
        if (tocBox) tocBox.hidden = false;
      } else {
        if (tocBox) tocBox.hidden = true;
        if (mapBox) {
          mapBox.hidden = false;
          var mapPane = document.getElementById('static-map-pane');
          var termPane = document.getElementById('static-terms-pane');
          if (mapPane && termPane) {
            mapPane.hidden = tab !== 'map';
            termPane.hidden = tab !== 'terms';
          }
        }
      }
      return;
    }

    // 伴读页：旁批显隐
    if (btn.id === 'btn-toggle-pins') {
      var on = btn.getAttribute('aria-pressed') === 'true';
      btn.setAttribute('aria-pressed', String(!on));
      document.body.classList.toggle('hide-pins', on);
      return;
    }

    // 伴读页：右侧伴读抽屉展开/收起
    if (btn.id === 'btn-drawer' || btn.id === 'btn-drawer-top' || btn.id === 'btn-drawer-close' || btn.id === 'btn-drawer-reopen') {
      var dr = document.getElementById('assist-drawer');
      var grid2 = document.getElementById('wb-grid');
      if (dr && grid2) {
        var open = (btn.id === 'btn-drawer-close') ? false : (btn.id === 'btn-drawer-reopen' ? true : dr.hidden);
        dr.hidden = !open;
        grid2.classList.toggle('has-drawer', open);
        var b1 = document.getElementById('btn-drawer');
        var b2 = document.getElementById('btn-drawer-top');
        var b3 = document.getElementById('btn-drawer-reopen');
        if (b1) b1.setAttribute('aria-pressed', String(open));
        if (b2) b2.setAttribute('aria-pressed', String(open));
        if (b3) b3.hidden = open;
      }
      return;
    }

    // 伴读页：切换已缓存的蓝图预览
    if (btn.hasAttribute('data-run-blueprint')) {
      var bpName = btn.getAttribute('data-run-blueprint');
      var cachedPane = document.querySelector('#static-blueprints [data-static-bp="' + bpName + '"]');
      var diag = document.getElementById('drawer-diagram');
      var empty = document.getElementById('drawer-empty');
      if (cachedPane && diag) {
        diag.innerHTML = cachedPane.innerHTML;
        if (empty) empty.hidden = true;
        document.querySelectorAll('#wb-profile-strip .marg-tool-btn').forEach(function(b){
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        return;
      }
      showToast('静态样例 · 该蓝图未预缓存，在线生成需本地运行服务');
      return;
    }

    // 伴读页：节点回跳正文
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

    // 问书页：展开/收起 5 阶段条、折叠单行、左右栏 tab、原文抽屉开关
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
    if (btn.id === 'tab-current' || btn.id === 'tab-history') {
      var isHist = btn.id === 'tab-history';
      var tc = document.getElementById('tab-current');
      var th = document.getElementById('tab-history');
      var pc = document.getElementById('panel-current');
      var ph = document.getElementById('panel-history');
      if (tc) { tc.classList.toggle('is-on', !isHist); tc.setAttribute('aria-selected', String(!isHist)); }
      if (th) { th.classList.toggle('is-on', isHist); th.setAttribute('aria-selected', String(isHist)); }
      if (pc) { if (isHist) pc.setAttribute('hidden', 'until-found'); else pc.removeAttribute('hidden'); }
      if (ph) { if (!isHist) ph.setAttribute('hidden', 'until-found'); else ph.removeAttribute('hidden'); }
      return;
    }
    if (btn.id === 'drawer-toggle') {
      var dr2 = document.getElementById('drawer');
      if (dr2) dr2.classList.toggle('is-collapsed');
      return;
    }

    if (btn.matches('#send, #btn-gen-map, #btn-gen-map-force, .blk-trigger, .pin-del, #new-session, .drawer-send-btn, [data-run-ext], #btn-pin, [data-reanswer], [data-bp-zoom], [data-bp-zoom-inline]')) {
      e.preventDefault();
      showToast('静态样例 · 在线模型调用需本地运行服务');
      return;
    }
    if (btn.hasAttribute('data-act')) {
      e.preventDefault();
      showToast('静态样例 · 运维写操作需本地运行操作台');
    }
  }, true);
})();
`;

function rewriteLinks(html, base, cssMap) {
  for (const [pattern, targetCss] of cssMap) {
    html = html.replace(pattern, '$1="' + targetCss + '"');
  }
  html = html.replace(
    /(href|src)="(?:https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)?\/(assets\/[^"]+|session\.css)"/g,
    (whole, attr, p) => attr + '="assets/' + p.replace(/^assets\//, '') + '"',
  );
  for (const origin of [READING, HOME, DEMO, OPS]) {
    html = html.split('href="' + origin + '"').join('href="' + origin + '/"');
  }
  return html.replace(/href="([^"]+)"/g, (whole, href) => {
    if (/^(#|mailto:|javascript:)/.test(href)) return whole;
    if (href.endsWith('.html') || href.startsWith('assets/')) return whole;
    let url;
    try {
      url = new URL(href, base);
    } catch (err) {
      return whole;
    }
    const bare = url.origin + url.pathname;
    const hit = ROUTES.get(bare);
    if (hit) return 'href="' + hit + '"';
    if (url.origin === READING || url.origin === HOME || url.origin === DEMO || url.origin === OPS) {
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
    const map = {
      '/go/search': 'answer.html',
      '/go/reading': 'shelf.html',
      '/go/ops': 'ops.html',
    };
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (map[href]) {
        a.setAttribute('href', map[href]);
        a.removeAttribute('target');
      } else if (href === '/go/daily') {
        a.setAttribute('href', '#');
        a.setAttribute('data-dead', '「往期日课」');
        a.removeAttribute('target');
      }
    });
    const readDesc = document.querySelector('a.row[data-key="2"] .desc');
    if (readDesc) readDesc.textContent = '100% 完整正文直出，按需展开知识地图与 7×19 结构蓝图。';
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
    const badTitle = /BDSM|Erotic|Femdom|Sklavin|Crimson Kings|Fck|Domineering|超害羞|高H|1V1/i;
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

async function prepChapter03(p) {
  // 预加载目录，再采集术语与两张缓存蓝图供静态页离线切换
  await p.click('#btn-toc').catch(() => {});
  await p.waitForSelector('#toc-drawer .toc-item', { timeout: 10000 }).catch(() => {});

  await p.click('#btn-terms').catch(() => {});
  await p.waitForTimeout(250);
  const termsHtml = await p.evaluate(() => {
    const box = document.getElementById('map-drawer');
    return box ? box.innerHTML : '';
  });

  await p.click('#btn-map').catch(() => {});
  await p.waitForTimeout(300);

  // 渲染并抓取预缓存的 relation_graph 与 tension_curve（后采集 tension_curve 使默认右栏带内联 SVG 曲线）
  const blueprints = {};
  for (const bp of ['relation_graph', 'tension_curve']) {
    const sel = '#wb-profile-strip [data-run-blueprint="' + bp + '"]';
    if (await p.locator(sel).count()) {
      await p.click(sel);
      await p.waitForSelector('#drawer-diagram .bp-card, #drawer-diagram svg, #drawer-diagram > div', { timeout: 10000 }).catch(() => {});
      await p.waitForTimeout(300);
      blueprints[bp] = await p.evaluate(() => {
        const d = document.getElementById('drawer-diagram');
        return d ? d.innerHTML : '';
      });
    }
  }

  // 把术语与缓存蓝图挂载到隐藏节点供离线切换
  await p.evaluate(({ termsHtml, blueprints }) => {
    const mapBox = document.getElementById('map-drawer');
    if (mapBox && termsHtml) {
      const mapHtml = mapBox.innerHTML;
      mapBox.innerHTML =
        '<div id="static-map-pane">' + mapHtml + '</div>' +
        '<div id="static-terms-pane" hidden>' + termsHtml + '</div>';
    }
    const holder = document.createElement('div');
    holder.id = 'static-blueprints';
    holder.hidden = true;
    for (const [k, html] of Object.entries(blueprints)) {
      const div = document.createElement('div');
      div.setAttribute('data-static-bp', k);
      div.innerHTML = html;
      holder.appendChild(div);
    }
    document.body.appendChild(holder);
  }, { termsHtml, blueprints });
}

async function prepOps(p) {
  await p.waitForSelector('.hero-card', { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => {
    // 清理页面文本中可能出现的用户本地绝对路径
    document.querySelectorAll('[title]').forEach((el) => {
      const t = el.getAttribute('title') || '';
      if (t.includes('/home/')) el.setAttribute('title', t.replace(/\/home\/[^/\s]+/g, '~'));
    });
  });
}

async function save(page, url, out, opts) {
  const o = Object.assign({ settle: 600, prep: null, cssMap: [] }, opts);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(o.settle);
  if (o.prep) await o.prep(page);
  let html = await page.content();
  html = stripScripts(html);
  html = rewriteLinks(html, url, o.cssMap);
  html = scrubTraces(html);
  html = injectDeadLink(html);
  html = html.replace(/(href|src)="\/assets\/([^"]+)"/g, '$1="assets/$2"');
  fs.writeFileSync(path.join(OUT, out), html);
  const size = (fs.statSync(path.join(OUT, out)).size / 1024).toFixed(0);
  console.log('  ' + out.padEnd(28) + size + ' KB');
}

async function grabAssets() {
  fs.mkdirSync(ASSETS, { recursive: true });
  // 移除旧版 style.css（拆分为 home.css 与 ops.css）
  const oldStyle = path.join(ASSETS, 'style.css');
  if (fs.existsSync(oldStyle)) fs.unlinkSync(oldStyle);

  let n = 0;
  for (const name of ['tokens.css', 'app.css', 'pages.css', 'theme.css', 'workbench.css']) {
    const res = await fetch(READING + '/assets/' + name).catch(() => null);
    if (!res || !res.ok) continue;
    fs.writeFileSync(path.join(ASSETS, name), Buffer.from(await res.arrayBuffer()));
    n++;
  }
  for (const [url, name] of [
    [HOME + '/style.css', 'home.css'],
    [DEMO + '/session.css', 'session.css'],
    [OPS + '/style.css', 'ops.css'],
  ]) {
    const res = await fetch(url).catch(() => null);
    if (!res || !res.ok) continue;
    fs.writeFileSync(path.join(ASSETS, name), Buffer.from(await res.arrayBuffer()));
    n++;
  }
  console.log('  assets: ' + n + ' files');
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) {
    if (/^(reader-|chapter-B0001|book-B0001)/.test(f)) {
      fs.unlinkSync(path.join(OUT, f));
    }
  }
  console.log('导出新版静态页面 →', OUT);
  await grabAssets();

  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });

  await save(page, HOME + '/', 'home.html', {
    settle: 400,
    prep: prepHome,
    cssMap: [[/(href)="(?:https?:\/\/[^"]+)?\/style\.css(?:\?[^"]*)?"/g, 'assets/home.css']],
  });
  await save(page, READING + '/', 'shelf.html', { settle: 1200, prep: cleanShelfDom });
  await save(page, READING + '/catalog', 'catalog.html', { settle: 1000, prep: cleanShelfDom });
  await save(page, READING + '/book/' + BOOK, 'book-' + BOOK + '.html', { settle: 900 });

  for (const nn of CHAPTERS) {
    await save(page, READING + '/chapter/' + BOOK + '/' + nn, 'chapter-' + BOOK + '-' + nn + '.html', {
      settle: 700,
      prep: nn === '03' ? prepChapter03 : null,
    });
  }

  let sid = process.env.SESSION_ID || '';
  if (!sid) {
    const marksPath = path.join(__dirname, '.build', 'marks.json');
    if (fs.existsSync(marksPath)) {
      try {
        sid = JSON.parse(fs.readFileSync(marksPath, 'utf8')).ask.sessionId || '';
      } catch {}
    }
  }
  if (!sid) throw new Error('请设置 SESSION_ID 或先运行 record_demo.js 生成 marks.json');

  await save(page, DEMO + '/?session=' + encodeURIComponent(sid), 'answer.html', {
    settle: 1400,
    prep: async (p) => {
      await p.waitForSelector('.answer, .cite, [data-cite]', { timeout: 15000 }).catch(() => {});
      await p.evaluate(() => window.scrollTo(0, 0));
    },
  });

  await save(page, OPS + '/#overview', 'ops.html', {
    settle: 1200,
    prep: prepOps,
    cssMap: [[/(href)="(?:https?:\/\/[^"]+)?\/style\.css(?:\?[^"]*)?"/g, 'assets/ops.css']],
  });

  await browser.close();
  console.log('完成。SESSION_ID=' + sid);
})();
