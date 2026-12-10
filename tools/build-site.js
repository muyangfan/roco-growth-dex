#!/usr/bin/env node
/**
 * 精灵成长图鉴 · 静态站点构建脚本
 *
 * 用法：node tools/build-site.js
 * 输入：data/site/site.json + data/site/lines/*.json（每条进化线一个文件）
 * 输出：site/
 *   index.html                    图鉴首页（hero + 搜索 + 编号列表，按官方图鉴编号排序）
 *   pets/<lineKey>/index.html     每条进化线的成长分析页（场景/配队用 URL 参数）
 *   leaders/<leaderKey>/index.html 每个首领化形态的成长分析页
 *   assets/style.css, assets/app.js 共享样式与渲染脚本（源在 web/site-template/）
 *
 * 添加新精灵：在 data/site/lines/ 放一个新 JSON（结构参照现有文件）→ 重跑本脚本。
 * 校验：node tools/build-site.js --check  检查数据结构与产物链接完整性。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE_DATA = path.join(ROOT, 'data', 'site');
const LINES_DIR = path.join(SITE_DATA, 'lines');
const TPL = path.join(ROOT, 'web', 'site-template');
const OUT = path.join(ROOT, 'site');

const site = JSON.parse(fs.readFileSync(path.join(SITE_DATA, 'site.json'), 'utf8'));
const lineFiles = fs.readdirSync(LINES_DIR).filter(f => f.endsWith('.json')).sort();
const lines = lineFiles.map(f => JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8')));
/* 伙伴能力与个体差异：全局机制口径 + 逐线一手数据（战斗结论之外的维度） */
const utilityPath = path.join(SITE_DATA, 'utility.json');
const utility = JSON.parse(fs.readFileSync(utilityPath, 'utf8'));
/* 30 性格表：nature → 增减方向（data/spirits.json 一手），用于校验所有配置的映射正确性 */
const spiritsData = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'spirits.json'), 'utf8'));
const NATURE_ARR = Array.isArray(spiritsData.natures) ? spiritsData.natures : Object.values(spiritsData.natures);
const NATURE_MAP = {};
NATURE_ARR.forEach(x => { NATURE_MAP[x.name] = { plus: x.plus, minus: x.minus }; });
const STATS6 = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
/* 按官方图鉴编号排序（取每条线第一阶编号；无编号排末尾） */
const noNum = l => { const v = parseInt(String((l.chain[0] || {}).no || '').replace(/\D/g, ''), 10); return isNaN(v) ? 9999 : v; };
lines.sort((a, b) => noNum(a) - noNum(b));
const lineMap = {};
lines.forEach(l => { lineMap[l.key] = l; });

/* ---------- 数据校验 ---------- */
const errors = [];
const REQUIRED_LINE = ['key', 'name', 'el', 'dex', 'chain', 'final', 'pvp', 'pve'];
function needCfgFields(cfg, who) {
  ['nature', 'plus', 'minus', 'adds', 'skills'].forEach(k => {
    if (cfg[k] === undefined) errors.push(`${who} 缺少 cfg.${k}`);
  });
  if (cfg.adds && cfg.adds.length > 3) errors.push(`${who} adds 超过 3 条（随机加成最多 3 条）`);
  /* 计算机制硬校验：增减方向必须与 30 性格表一致；落点合法、不重复、不与减益重合 */
  const n = NATURE_MAP[cfg.nature];
  if (n) {
    if (cfg.plus !== n.plus || cfg.minus !== n.minus)
      errors.push(`${who}: ${cfg.nature} 增减写错（应为 ${n.plus}↑${n.minus}↓，实际 ${cfg.plus}↑${cfg.minus}↓）`);
  } else if (cfg.nature) {
    errors.push(`${who}: 性格「${cfg.nature}」不在 30 性格表`);
  }
  (cfg.adds || []).forEach(a => {
    if (!STATS6.includes(a)) errors.push(`${who}: adds 含非法属性键 ${a}`);
  });
  if (cfg.adds && new Set(cfg.adds).size !== cfg.adds.length) errors.push(`${who}: adds 有重复`);
  if (cfg.adds && cfg.adds.includes(cfg.minus))
    errors.push(`${who}: adds 与性格减益重合（${cfg.minus}），随机加成落在被减属性上会被抵消`);
}
lines.forEach(l => {
  REQUIRED_LINE.forEach(k => { if (l[k] === undefined) errors.push(`${l.key || '?'} 缺少字段 ${k}`); });
  (l.pvp || []).forEach((t, i) => needCfgFields(t, `${l.key}.pvp[${i}]`));
  needCfgFields(l.pve || {}, `${l.key}.pve`);
  /* 性格排行校验：PVE/PVP 各 3 条，第 1 名必须等于该场景推荐性格 */
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const nr = l.natureRank;
  if (!nr || !nr.pve || !nr.pvp) {
    errors.push(`${l.key} 缺少 natureRank.pve / natureRank.pvp`);
  } else {
    ['pve', 'pvp'].forEach(sc => {
      const arr = nr[sc];
      if (!Array.isArray(arr) || arr.length !== 3) { errors.push(`${l.key}.natureRank.${sc} 必须为 3 条`); return; }
      arr.forEach((x, i) => {
        if (!x.nature || !STATS.includes(x.plus) || !STATS.includes(x.minus) || !x.why)
          errors.push(`${l.key}.natureRank.${sc}[${i}] 缺少 nature/plus/minus/why 或属性键非法`);
        const n = NATURE_MAP[x.nature];
        if (x.nature && !n) errors.push(`${l.key}.natureRank.${sc}[${i}] 性格「${x.nature}」不在 30 性格表`);
        else if (n && (x.plus !== n.plus || x.minus !== n.minus))
          errors.push(`${l.key}.natureRank.${sc}[${i}]: ${x.nature} 增减写错（应为 ${n.plus}↑${n.minus}↓）`);
      });
      if (new Set(arr.map(x => x.nature)).size !== arr.length)
        errors.push(`${l.key}.natureRank.${sc} 内性格重复`);
      const best = sc === 'pve' ? l.pve.nature : l.pvp[0].nature;
      if (arr[0].nature !== best)
        errors.push(`${l.key}.natureRank.${sc}[0]（${arr[0].nature}）必须等于该场景推荐性格（${best}）`);
    });
  }
  (l.leaders || []).forEach(ld => {
    if (!ld.key || !ld.name || !ld.via || ld.inherit === undefined) errors.push(`${l.key} 首领 ${ld.key || '?'} 缺少 key/name/via/inherit`);
    if (ld.inherit === false) {
      if (!ld.cfg || !ld.choice || !ld.pageNotice) errors.push(`${l.key} 首领 ${ld.key}（非继承型）缺少 cfg/choice/pageNotice`);
      if (ld.cfg) needCfgFields(ld.cfg, `${l.key}.${ld.key}.cfg`);
    }
  });
  /* 形态校验：配置走同一套硬校验；形态独立 Top3 的第 1 名必须等于该形态该场景结论 */
  (l.forms || []).forEach(fm => {
    if (!fm.key || !fm.name || !fm.pve || !fm.pvp) {
      errors.push(`${l.key} 形态 ${fm.key || '?'} 缺少 key/name/pve/pvp`);
      return;
    }
    needCfgFields(fm.pve, `${l.key}.form:${fm.key}.pve`);
    needCfgFields(fm.pvp, `${l.key}.form:${fm.key}.pvp`);
    if (fm.natureRank) {
      ['pve', 'pvp'].forEach(sc => {
        const arr = fm.natureRank[sc];
        if (!Array.isArray(arr) || arr.length !== 3) { errors.push(`${l.key}.form:${fm.key}.natureRank.${sc} 必须为 3 条`); return; }
        arr.forEach((x, i) => {
          const n = NATURE_MAP[x.nature];
          if (x.nature && !n) errors.push(`${l.key}.form:${fm.key}.natureRank.${sc}[${i}] 性格「${x.nature}」不在 30 性格表`);
          else if (n && (x.plus !== n.plus || x.minus !== n.minus))
            errors.push(`${l.key}.form:${fm.key}.natureRank.${sc}[${i}]: ${x.nature} 增减写错（应为 ${n.plus}↑${n.minus}↓）`);
          if (!x.why) errors.push(`${l.key}.form:${fm.key}.natureRank.${sc}[${i}] 缺少 why`);
        });
        if (new Set(arr.map(x => x.nature)).size !== arr.length)
          errors.push(`${l.key}.form:${fm.key}.natureRank.${sc} 内性格重复`);
        if (arr[0].nature !== fm[sc].nature)
          errors.push(`${l.key}.form:${fm.key}.natureRank.${sc}[0]（${arr[0].nature}）必须等于形态结论（${fm[sc].nature}）`);
      });
    }
  });
});
lines.forEach(l => {
  (l.leaders || []).forEach(ld => {
    if (lineMap[ld.line]) errors.push(`${ld.key}: line 字段不应写在首领里（首领内嵌于自己的线）`);
  });
});

/* ---------- 伙伴能力数据校验 ---------- */
const UTIL_MODES = ['奔跑', '飞行', '游泳', '攀爬'];
if (!utility || !utility.lines || typeof utility.lines !== 'object')
  errors.push('utility.json 缺少 lines 对象');
else {
  Object.keys(utility.lines).forEach(key => {
    if (!lineMap[key]) errors.push(`utility.lines.${key} 对应的精灵线不存在`);
    const u = utility.lines[key];
    if (u.ride) {
      if (!Array.isArray(u.ride.modes) || !u.ride.modes.length)
        errors.push(`utility.lines.${key}.ride.modes 必须为非空数组`);
      else u.ride.modes.forEach(m => {
        if (!UTIL_MODES.includes(m)) errors.push(`utility.lines.${key}.ride.modes 含非法方式「${m}」`);
      });
      Object.keys(u.ride.speeds || {}).forEach(m => {
        if (!UTIL_MODES.includes(m)) errors.push(`utility.lines.${key}.ride.speeds 含非法方式「${m}」`);
        if (typeof u.ride.speeds[m] !== 'number') errors.push(`utility.lines.${key}.ride.speeds.${m} 必须为数值`);
      });
      if (u.ride.stamina !== undefined && typeof u.ride.stamina !== 'number')
        errors.push(`utility.lines.${key}.ride.stamina 必须为数值`);
    }
    if (u.note && typeof u.note !== 'string') errors.push(`utility.lines.${key}.note 必须为文本`);
  });
}
(utility.officialMechanics || []).forEach((m, i) => {
  if (!['A', 'B', 'C'].includes(m.grade)) errors.push(`utility.officialMechanics[${i}].grade 非法：${m.grade}`);
});
if (errors.length) {
  console.error('数据校验失败：');
  errors.forEach(e => console.error('  - ' + e));
  process.exit(1);
}

/* ---------- 页面模板 ---------- */
function safeJson(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
function pageHtml(title, pageObj, bodyHtml, isIndex) {
  const assetPath = isIndex ? 'assets/' : '../../assets/';
  return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n' +
    '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    '<title>' + title + '</title>\n' +
    '<link rel="stylesheet" href="' + assetPath + 'style.css">\n' +
    '</head>\n<body>\n<div class="wrap">\n' + bodyHtml + '\n</div>\n' +
    '<script>window.__PAGE__=' + safeJson(pageObj) + ';</script>\n' +
    '<script src="' + assetPath + 'app.js"></script>\n</body>\n</html>\n';
}
function indexBody() {
  const rule = site.ruleHtml.replace('__OFFICIAL__', site.officialUrl);
  return '<div class="hero">\n  <span class="hero-badge">' + site.badge + '</span>\n' +
    '  <h1>' + site.heroTitle + '</h1>\n  <p class="hero-sub">' + site.heroSub + '</p>\n</div>\n' +
    '<div class="note">' + site.noteHtml + '</div>\n' +
    '<div class="rule">' + rule + '</div>\n' +
    '<div id="main"></div>\n' +
    '<div class="foot">' + site.footHtml + '</div>';
}
function shellBody() {
  return '<div id="main"></div>\n<div class="foot">' + site.footHtml + '</div>';
}

/* ---------- 生成 ---------- */
function mkdirp(p) { fs.mkdirSync(p, { recursive: true }); }
mkdirp(path.join(OUT, 'assets'));
mkdirp(path.join(OUT, 'pets'));
mkdirp(path.join(OUT, 'leaders'));

fs.copyFileSync(path.join(TPL, 'style.css'), path.join(OUT, 'assets', 'style.css'));
fs.copyFileSync(path.join(TPL, 'app.js'), path.join(OUT, 'assets', 'app.js'));

/* 首页：嵌入全部线的导航数据（链条 + 首领），供图鉴列表与搜索使用 */
const indexLines = lines.map(l => ({
  key: l.key, name: l.name, el: l.el, chain: l.chain, final: l.final,
  leaders: (l.leaders || []).map(ld => ({ key: ld.key, name: ld.name, via: ld.via }))
}));
fs.writeFileSync(path.join(OUT, 'index.html'),
  pageHtml(site.heroTitle + ' · ' + site.badge.replace(/[《》]/g, ''),
    { type: 'index', site, lines: indexLines }, indexBody(), true));

let petCount = 0, leaderCount = 0;
lines.forEach(l => {
  const dir = path.join(OUT, 'pets', l.key);
  mkdirp(dir);
  fs.writeFileSync(path.join(dir, 'index.html'),
    pageHtml(l.final + '（' + l.name + '线） · 精灵成长图鉴',
      { type: 'pet', site, line: l, utility, utilityLine: (utility.lines || {})[l.key] || null }, shellBody(), false));
  petCount++;
  (l.leaders || []).forEach(ld => {
    const ldir = path.join(OUT, 'leaders', ld.key);
    mkdirp(ldir);
    fs.writeFileSync(path.join(ldir, 'index.html'),
      pageHtml(ld.name + ' · 精灵成长图鉴',
        { type: 'leader', site, line: l, leaderKey: ld.key, utility, utilityLine: (utility.lines || {})[l.key] || null }, shellBody(), false));
    leaderCount++;
  });
});

console.log('构建完成：');
console.log('  线路 ' + lines.length + ' 条 → pets/ 页面 ' + petCount + ' 个');
console.log('  首领形态 ' + leaderCount + ' 个 → leaders/ 页面');
console.log('  首页 index.html + assets（style.css / app.js）');
console.log('  输出目录：' + OUT);

/* ---------- 详情页导航索引 ----------
 * 详情页 app.js 通过 fetch('assets/nav.json') 加载本文件，渲染
 * 「搜索框 + 上一只/下一只 + 编号选择」导航条（见 web/site-template/app.js 的 mountPetNav）。
 * 按官方图鉴编号排序（与 lines 排序一致），不重复内嵌进每个 HTML，避免 470+ 页面体积膨胀。 */
const navList = lines.map(l => ({
  key: l.key, name: l.name, final: l.final, no: (l.chain[0] || {}).no || '',
  stages: (l.chain || []).map(c => [c.name, c.no]),
  leaders: (l.leaders || []).map(ld => ({ key: ld.key, name: ld.name, via: ld.via }))
}));
fs.writeFileSync(path.join(OUT, 'assets', 'nav.json'),
  JSON.stringify({ disclaimer: '非官方演示数据', lines: navList }));
console.log('  导航索引 assets/nav.json（' + navList.length + ' 条线）');
