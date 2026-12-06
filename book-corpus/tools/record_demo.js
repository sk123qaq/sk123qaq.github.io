// 录一遍新版 book-corpus 的真实操作：
//   8773 统一入口 → 8771 朱批书案伴读（知识地图/术语/7×19防重叠蓝图/划词流式解释）→ 8765 研究台（混合检索/5阶段明细/SSE流式问书/引文回查）→ 8770 操作台 v2（总览/移动互联）
//
//   node book-corpus/tools/record_demo.js
//   bash book-corpus/tools/make_video.sh
'use strict';

const fs = require('fs');
const path = require('path');
const PW = '/home/shike/open-design/node_modules/.pnpm/playwright@1.60.0/node_modules/playwright';
const CHROME = '/usr/bin/google-chrome';
const { chromium } = require(PW);

const BUILD = path.join(__dirname, '.build');
const CLIPS = path.join(BUILD, 'clips');
const SHOTS = path.join(__dirname, '..', 'shots');
const HOME = 'http://127.0.0.1:8773/';
const READING = 'http://127.0.0.1:8771';
const DEMO = 'http://127.0.0.1:8765/';
const OPS = 'http://127.0.0.1:8770/#overview';

const VIEW = { width: 1920, height: 1080 };

const CURSOR = () => {
  const boot = () => {
    if (!document.body) return setTimeout(boot, 12);
    if (document.getElementById('__cur')) return;
    const style = document.createElement('style');
    style.textContent = `
      #__cur{position:fixed;left:0;top:0;width:14px;height:14px;border-radius:50%;
        background:#A8442F;box-shadow:0 0 0 3px rgba(243,240,231,.92),0 3px 10px rgba(24,24,23,.35);
        z-index:2147483647;pointer-events:none;opacity:0;
        transform:translate(-50%,-50%);transition:transform .12s linear,opacity .18s linear}
      #__cur.on{opacity:1}
      #__rip{position:fixed;left:0;top:0;width:44px;height:44px;border-radius:50%;
        border:2px solid #A8442F;z-index:2147483646;pointer-events:none;opacity:0;
        transform:translate(-50%,-50%) scale(.15)}
      #__rip.go{animation:__rip .46s ease-out forwards}
      @keyframes __rip{0%{opacity:.85;transform:translate(-50%,-50%) scale(.15)}
        100%{opacity:0;transform:translate(-50%,-50%) scale(1.25)}}
    `;
    document.head.appendChild(style);
    const dot = document.createElement('div');
    dot.id = '__cur';
    document.body.appendChild(dot);
    const rip = document.createElement('div');
    rip.id = '__rip';
    document.body.appendChild(rip);
    const move = (x, y) => {
      dot.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      dot.classList.add('on');
    };
    window.addEventListener('mousemove', (e) => move(e.clientX, e.clientY), true);
    window.addEventListener('mousedown', (e) => {
      rip.style.left = e.clientX + 'px';
      rip.style.top = e.clientY + 'px';
      rip.classList.remove('go');
      void rip.offsetWidth;
      rip.classList.add('go');
    }, true);
  };
  boot();
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function spot(page, selector, nth = 0) {
  const loc = page.locator(selector).nth(nth);
  await loc.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' })).catch(() => {});
  await sleep(160);
  const box = await loc.boundingBox();
  if (!box) throw new Error('找不到可以点的位置：' + selector);
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

async function glide(page, x, y, steps = 24) {
  await page.mouse.move(x, y, { steps });
  await sleep(180);
}

async function hoverTo(page, selector, nth = 0) {
  const p = await spot(page, selector, nth);
  await glide(page, p.x, p.y);
  return p;
}

async function clickAt(page, selector, nth = 0, after = 320) {
  const p = await hoverTo(page, selector, nth);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await sleep(after);
  return p;
}

async function wheel(page, x, y, dy, times = 5, gap = 60) {
  await page.mouse.move(x, y, { steps: 6 });
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, dy);
    await sleep(gap);
  }
  await sleep(220);
}

async function still(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}

async function recorder(browser, name, fn) {
  const ctx = await browser.newContext({
    viewport: VIEW,
    deviceScaleFactor: 1,
    recordVideo: { dir: CLIPS, size: VIEW },
  });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  page.on('pageerror', () => {});
  const t0 = Date.now();
  const marks = { name, started: 0 };
  try {
    await fn(page, marks, t0);
  } catch (err) {
    await page.screenshot({ path: path.join(BUILD, 'fail-' + name + '.png') }).catch(() => {});
    await page.close().catch(() => {});
    await ctx.close().catch(() => {});
    throw err;
  }
  const video = page.video();
  await page.close();
  await ctx.close();
  const src = await video.path();
  const out = path.join(CLIPS, name + '.webm');
  fs.renameSync(src, out);
  marks.file = path.basename(out);
  marks.wall = (Date.now() - t0) / 1000;
  console.log('  录好 ' + name.padEnd(10) + marks.wall.toFixed(1) + 's');
  return marks;
}

(async () => {
  fs.mkdirSync(CLIPS, { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const f of fs.readdirSync(CLIPS)) fs.unlinkSync(path.join(CLIPS, f));
  for (const f of fs.readdirSync(SHOTS)) fs.unlinkSync(path.join(SHOTS, f));

  const browser = await chromium.launch({ executablePath: CHROME });
  const marks = {};
  const at = (m, key, t0) => {
    m[key] = (Date.now() - t0) / 1000;
  };

  // ---------------------------------------------------------------- 片头
  marks.title = await recorder(browser, 'card-title', async (page) => {
    await page.goto('file://' + path.join(__dirname, 'cards.html') + '?c=title');
    await page.waitForTimeout(260);
    await sleep(4000);
  });

  // ---------------------------------------------------------------- 统一入口 8773
  marks.home = await recorder(browser, 'home', async (page) => {
    await page.route(HOME, async (route) => {
      const resp = await route.fetch();
      let body = await resp.text();
      body = body.replace(
        /<article class="slip">[\s\S]*?<\/article>/,
        '<article class="slip"><div class="slip-head"><span>今日日课</span><span class="issue">第 012 期</span></div>' +
          '<p class="kicker">《阿Q正传》 · 第三章 续优胜记略</p>' +
          '<h2>打的既有名，被打的也就托庇有了名</h2>' +
          '<blockquote class="quote">「他付过地保二百文酒钱，愤愤的躺下了，后来想：“现在的世界太不成话，儿子打老子……”」</blockquote>' +
          '<p class="excerpt">每日一章由本地定时生成，点击可在伴读工作台直跳本章原文、展开知识地图与结构蓝图。</p>' +
          '<a class="read" href="/go/daily" target="_blank" rel="noopener">读这一期 <span aria-hidden="true">→</span></a>' +
          '<div class="slip-foot"><span>每日一章</span><span>本地私有</span></div></article>',
      );
      await route.fulfill({ response: resp, body });
    });
    await page.goto(HOME, { waitUntil: 'load' });
    await page.waitForTimeout(900);
    await hoverTo(page, '.row[data-key="1"]');
    await sleep(650);
    await hoverTo(page, '.row[data-key="2"]');
    await sleep(650);
    await hoverTo(page, '.row[data-key="3"]');
    await sleep(650);
    await hoverTo(page, '.admin');
    await sleep(650);
  });

  // ------------------------------------------ 书架 → 书页 → 朱批书案伴读工作台 8771
  marks.browse = await recorder(browser, 'browse', async (page, m, t0) => {
    await page.goto(READING + '/', { waitUntil: 'networkidle' });
    // 过滤非职场展示书目，确保录屏书墙仅展示经典文学/社科/科幻/历史等书目
    await page.evaluate(async () => {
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
      document.querySelectorAll('#cat-body tr').forEach((tr) => {
        const a = tr.querySelector('a[href*="/book/"]');
        const uid = a ? a.getAttribute('href').split('/').pop() : '';
        if (hiddenUids.has(uid) || badTitle.test(tr.innerText) || badSubj.test(tr.innerText)) tr.remove();
      });
      document.querySelectorAll('#filters button, #chips button').forEach((b) => {
        if (badSubj.test(b.innerText)) b.remove();
      });
    });
    await page.waitForTimeout(900);
    await still(page, '01-shelf');

    // 进入阿Q正传书页（B1957）
    await hoverTo(page, 'a.spine[href="/book/B1957"]');
    await sleep(550);
    await page.mouse.down();
    await sleep(70);
    await page.mouse.up();
    await page.waitForURL(/\/book\/B1957/, { timeout: 15000 });
    await page.waitForSelector('.ch-row', { timeout: 15000 });
    await page.waitForTimeout(900);

    // 打开第三章《续优胜记略》：100% 原文直出
    await hoverTo(page, '.ch-row[href="/chapter/B1957/03"]');
    await sleep(550);
    await page.mouse.down();
    await sleep(70);
    await page.mouse.up();
    await page.waitForURL(/\/chapter\/B1957\/03/, { timeout: 15000 });
    await page.waitForSelector('#btn-map', { timeout: 15000 });
    await page.waitForSelector('#wb-profile-strip', { timeout: 15000 });
    await page.waitForTimeout(800);

    // 确认展开左栏知识地图，并停顿展示新版朱批书案三分栏
    await clickAt(page, '#btn-map', 0, 600);
    await still(page, '02-workbench-map');
    await clickAt(page, '#btn-terms', 0, 700);
    await clickAt(page, '#btn-map', 0, 450);

    // 先点右栏「叙事张力曲线」展示内联 SVG 曲线
    await clickAt(page, '#wb-profile-strip [data-run-blueprint="tension_curve"]', 0, 750);
    await page.waitForSelector('#drawer-diagram svg, #drawer-diagram .bp-card', { timeout: 15000 });
    await sleep(650);

    // 再点「人物与阵营图谱」展示阵营卡片，并点「全览 ⤢」弹出宽屏 SVG 图谱
    await clickAt(page, '#wb-profile-strip [data-run-blueprint="relation_graph"]', 0, 700);
    await page.waitForSelector('#drawer-diagram [data-bp-zoom]', { timeout: 15000 });
    await clickAt(page, '#drawer-diagram [data-bp-zoom]', 0, 850);
    await page.waitForSelector('#zoom-modal svg', { timeout: 15000 });
    await sleep(950);
    await still(page, '03-workbench-blueprint');
    await clickAt(page, '#btn-zoom-close', 0, 450);

    // 点击地图节点跳转到 B03
    await clickAt(page, '#map-drawer [data-jump="B03"]', 0, 900);

    // 在 B03 点击段尾 ✦ 唤起随文工具条，并点击「讲人话举例」触发右侧伴读抽屉实时流式生成
    await clickAt(page, '[data-trigger="B03"]', 0, 650);
    at(m, 'explainAt', t0);
    await clickAt(page, '#selection-bar [data-action="explain"]', 0, 0);
    const tExp = Date.now();
    await page.waitForFunction(() => {
      const btn = document.getElementById('btn-pin');
      const ans = document.getElementById('drawer-answer');
      return btn && !btn.disabled && ans && ans.innerText.trim().length > 20;
    }, null, { timeout: 120000 });
    at(m, 'explainDoneAt', t0);
    m.explainWall = (Date.now() - tExp) / 1000;
    await sleep(1800);
  });

  // ---------------------------------------------------------------- 研究台 8765：混合检索 + 5 阶段链路 + SSE 流式问书 + 引文回查
  marks.ask = await recorder(browser, 'ask', async (page, m, t0) => {
    await page.goto(DEMO, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const newBtn = await page.$('#new-session');
    if (newBtn && await newBtn.isVisible()) {
      await clickAt(page, '#new-session', 0, 400);
    }
    const q = '《阿Q正传》里，阿Q在未庄的「精神胜利法」具体有哪几种表现？';
    await clickAt(page, '#q', 0, 260);
    await page.keyboard.type(q, { delay: 45 });
    await sleep(400);
    await clickAt(page, '#send', 0, 0);
    at(m, 'sendAt', t0);

    // 等真实检索 + SSE 回答完成 + 引文回查通过
    await page.waitForFunction(() => {
      return /检索\s*[0-9.]+\s*s\s*·\s*回答\s*[0-9.]+\s*s/.test(document.body.innerText);
    }, null, { timeout: 240000 });
    at(m, 'answerAt', t0);
    const meta = await page.evaluate(() => {
      const hit = document.body.innerText.match(/检索\s*([0-9.]+)\s*s\s*·\s*回答\s*([0-9.]+)\s*s/);
      const sid = new URL(location.href).searchParams.get('session') || '';
      return { search: hit ? hit[1] : '', answer: hit ? hit[2] : '', sessionId: sid };
    });
    m.searchSec = meta.search;
    m.answerSec = meta.answer;
    m.sessionId = meta.sessionId;

    await sleep(900);
    // 展开 5 阶段检索进度条展示混合检索/打分/书卡耗时的真实明细
    await clickAt(page, '.strip-bar', 0, 1200);
    await clickAt(page, '.strip-bar', 0, 500);
    // 点击首条引文并在右栏确认逐行高亮回查
    const firstCite = page.locator('[data-cite]').first();
    if (await firstCite.count()) {
      await clickAt(page, '[data-cite]', 0, 800);
    }
    await wheel(page, 900, 700, 160, 3, 60);
    await sleep(700);
    await still(page, '04-qa-citation');
    await sleep(1000);
  });

  // ---------------------------------------------------------------- 操作台 v2 8770：总览 + 移动互联
  marks.ops = await recorder(browser, 'ops', async (page) => {
    await page.goto(OPS, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero-card', { timeout: 15000 });
    await page.waitForTimeout(1000);
    await still(page, '05-ops-overview');
    await hoverTo(page, '.track-board');
    await sleep(800);
    await clickAt(page, '#nav a[href="#mobile"]', 0, 1200);
    // 过滤非职场展示书目并屏蔽真实局域网 Token / QR 明文预览
    await page.evaluate(() => {
      const badTitle = /BDSM|Erotic|Femdom|Sklavin|Crimson Kings|Fck|Domineering|超害羞|高H|1V1/i;
      const badSubj = /两性与情色|图册与写真|漫画与画集/;
      document.querySelectorAll('#view tr, #view li, #view .card-row').forEach((el) => {
        if (badTitle.test(el.innerText || '') || badSubj.test(el.innerText || '')) el.remove();
      });
      document.querySelectorAll('.code, pre').forEach((el) => {
        if (/token=|#t=/.test(el.textContent || '')) {
          el.textContent = el.textContent.replace(/(token=|#t=)[^\s&]+/g, '$1••••••••');
        }
      });
    });
    await sleep(1300);
  });

  // ---------------------------------------------------------------- 片尾
  marks.outro = await recorder(browser, 'card-outro', async (page) => {
    await page.goto('file://' + path.join(__dirname, 'cards.html') + '?c=outro');
    await page.waitForTimeout(260);
    await sleep(4000);
  });

  await browser.close();
  fs.writeFileSync(path.join(BUILD, 'marks.json'), JSON.stringify(marks, null, 2));
  console.log(JSON.stringify(marks, null, 2));
})();
