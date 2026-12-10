#!/usr/bin/env node
/**
 * 详情页导航条挂载冒烟测试（tools/test-petnav.js）
 * 用最小 DOM 桩 + fetch 桩执行 site/assets/app.js 的 mountPetNav 链路：
 *   fetch assets/nav.json → 渲染 .petnav（搜索框 / 上一只 / 下一只 / 编号选择）→ 事件绑定
 * 校验：噼啪鸟（NO.272）页的上一只/下一只指向 nav.json 排序中的相邻线，下拉含全部编号项。
 * 用法：node tools/test-petnav.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'site');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

const nav = JSON.parse(fs.readFileSync(path.join(OUT, 'assets', 'nav.json'), 'utf8'));
const appJs = fs.readFileSync(path.join(OUT, 'assets', 'app.js'), 'utf8');

function runPetPage(relPath, search) {
  const html = fs.readFileSync(path.join(OUT, relPath), 'utf8');
  const json = html.match(/window\.__PAGE__=([\s\S]*?);<\/script>/)[1]
    .replace(/\\u003c/g, '<').replace(/\\u2028/g, '\u2028').replace(/\\u2029/g, '\u2029');
  const page = JSON.parse(json);
  const store = { main: '', navHtml: '' };
  const mainEl = {
    set innerHTML(v) { store.main = v; }, get innerHTML() { return store.main; },
    insertAdjacentHTML(pos, v) { if (pos === 'beforeend') store.main += v; },
    insertBefore(el) { store.navHtml = el.outerHTML; },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  global.window = { __PAGE__: page, fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(nav) }) };
  global.location = { search: search || '', href: '', pathname: '/site/' + relPath.replace(/index\.html$/, '') };
  global.document = {
    getElementById(id) {
      if (id === 'main') return mainEl;
      return { value: '', oninput: null, onkeydown: null, onchange: null, innerHTML: '', className: '' };
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    createElement() {
      const el = { className: '', _html: '' };
      Object.defineProperty(el, 'innerHTML', { set(v) { el._html = v; }, get() { return el._html; } });
      Object.defineProperty(el, 'outerHTML', {
        get() { return '<div class="' + el.className + '">' + el._html + '</div>'; }
      });
      return el;
    }
  };
  global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(nav) });
  delete require.cache[path.join(OUT, 'assets', 'app.js')];
  eval(appJs);
  return store;
}

/* 1. 噼啪鸟（NO.272）页：导航条渲染 + 相邻线链接 */
const idx = nav.lines.findIndex(l => l.no === 'NO.272');
ok(idx >= 0, 'nav.json 中找到 NO.272 噼啪鸟');
const prev = nav.lines[(idx - 1 + nav.lines.length) % nav.lines.length];
const next = nav.lines[(idx + 1) % nav.lines.length];
const st = runPetPage(path.join('pets', 'pipaniao', 'index.html'), '');
setTimeout(() => {
  ok(st.navHtml.includes('class="petnav"'), '噼啪鸟页渲染出 .petnav 导航条');
  ok(st.navHtml.includes('pets/' + prev.key + '/'), '上一只指向编号相邻线 ' + prev.name + '（' + prev.no + '）');
  ok(st.navHtml.includes('pets/' + next.key + '/'), '下一只指向编号相邻线 ' + next.name + '（' + next.no + '）');
  ok(st.navHtml.includes('NO.272') && st.navHtml.includes((idx + 1) + '/' + nav.lines.length),
    '位置指示含编号与进度（NO.272 · ' + (idx + 1) + '/' + nav.lines.length + '）');
  const optCount = (st.navHtml.match(/<option /g) || []).length;
  const stageCount = nav.lines.reduce((n, l) => n + l.stages.length, 0);
  ok(optCount === stageCount + 1, '编号下拉含全部 ' + stageCount + ' 个阶段项 + 占位（实际 ' + optCount + '）');
  ok(st.navHtml.includes('id="pnq"') && st.navHtml.includes('id="pnsug"') && st.navHtml.includes('id="pnNo"'),
    '搜索框 / 建议层 / 编号下拉三组件齐备');

  /* 2. PVP 场景保持：?scene=pvp 时上一只/下一只链接带 scene=pvp */
  const st2 = runPetPage(path.join('pets', 'pipaniao', 'index.html'), '?scene=pvp');
  setTimeout(() => {
    ok(st2.navHtml.includes('pets/' + prev.key + '/?scene=pvp') && st2.navHtml.includes('pets/' + next.key + '/?scene=pvp'),
      'PVP 场景下相邻跳转保留 scene=pvp 参数');

    /* 3. 首领页：同样挂载（不选中任何阶段项） */
    const ld = nav.lines.find(l => l.leaders.length);
    const st3 = runPetPage(path.join('leaders', ld.leaders[0].key, 'index.html'), '');
    setTimeout(() => {
      ok(st3.navHtml.includes('class="petnav"'), '首领页（' + ld.leaders[0].name + '）同样挂载导航条');
      ok(!st3.navHtml.includes(' selected'), '首领页编号下拉无选中项（属首领形态）');
      console.log(`PASS ${pass} / FAIL ${fail}`);
      process.exit(fail ? 1 : 0);
    }, 30);
  }, 30);
}, 30);
