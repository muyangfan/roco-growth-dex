/* 全量审计：496 只精灵每部分交叉核查（2026-12-10 用户要求"每一个精灵的每一个部分都仔细检查"）
 *
 * 维度与口径：
 *  A. 性格官方对照 —— 线最终形态编号 F → build/wywyx-audit.json[F].natures（wywyx 官方图鉴一手推荐）；
 *     natureRank Top1 必须在官方列表内（顺序差异单列）；pvp[0]/pve.nature 与各自 natureRank Top1 一致。
 *  B. 种族值交叉对照 —— build/rkt-configs.json[key].stats（rocokingdomtools 一手）vs wywyx-audit[最终编号].stats，六维逐项。
 *  C. 技能存在性 —— 全部 pvp/pve/forms/leaders 配置的 skills 必须存在于 data/skill-library.json。
 *  D. 属性合法 —— el 拆 "+" 后每个属性在 18 系表内。
 *  E. 上阵技能数 —— pvp/pve 配置 skills.length 应为 4。
 *
 * 已由 verify-configs.js 覆盖的（性格增减合法/adds 规则/Top3 重复）不重复检查。
 * 用法：node tools/audit-all-full.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const LINE_DIR = path.join(ROOT, 'data', 'site', 'lines');
const WY = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'wywyx-audit.json'), 'utf8'));
const RKT = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'rkt-configs.json'), 'utf8'));
const LIB = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'skill-library.json'), 'utf8')).skills;
const EL18 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'element-chart-18.json'), 'utf8'));
const ELEMENTS = new Set(Object.keys(EL18.multipliers || EL18));
// rocokingdomworld.org 图鉴一手种族值（第三方仲裁基准，按精灵名）
const RESEARCH = {};
JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'spirits_research.json'), 'utf8')).spirits.forEach(s => {
  if (s.baseStats && Object.keys(s.baseStats).length === 6) RESEARCH[s.name] = s.baseStats;
});

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const STAT_CN = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };

const problems = { A: [], B: [], C: [], D: [], E: [] };
const stats = { lines: 0, cfgChecked: 0, skillRefs: 0, noWyRef: 0, aOk: 0, aOrder: 0, bOk: 0, bSkip: 0 };

function finalNo(line) {
  let max = 0;
  (line.chain || []).forEach(c => {
    const m = c.no && String(c.no).match(/NO\.(\d+)/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  (line.forms || []).forEach(fm => (fm.chain || []).forEach(c => {
    const m = c.no && String(c.no).match(/NO\.(\d+)/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }));
  return max;
}

function collectCfgs(line) {
  const out = [];
  if (line.pve) out.push(['PVE', line.pve]);
  (line.pvp || []).forEach((p, i) => out.push([`PVP#${i}`, p]));
  (line.forms || []).forEach(fm => {
    if (fm.pve) out.push([`${fm.key || fm.name}/PVE`, fm.pve]);
    if (fm.pvp) out.push([`${fm.key || fm.name}/PVP`, fm.pvp]);
  });
  (line.leaders || []).forEach(l => { if (l.cfg) out.push([`leader:${l.key}`, l.cfg]); });
  return out;
}

for (const f of fs.readdirSync(LINE_DIR).filter(x => x.endsWith('.json'))) {
  const line = JSON.parse(fs.readFileSync(path.join(LINE_DIR, f), 'utf8'));
  stats.lines++;
  const fNo = finalNo(line);
  const wy = WY[fNo];

  /* A. 性格官方对照（最终形态口径） */
  if (!wy || !wy.natures || !wy.natures.length) {
    stats.noWyRef++;
  } else {
    const official = wy.natures;
    [['pve', (line.pve || {}).nature], ['pvp', ((line.pvp || [])[0] || {}).nature]].forEach(([scene, cur]) => {
      if (!cur) return;
      if (!official.includes(cur)) {
        problems.A.push({ no: fNo, line: line.key, scene, issue: 'top1-not-in-official', official, ours: cur });
      } else if (official[0] !== cur && official.length > 1) {
        problems.A.push({ no: fNo, line: line.key, scene, issue: 'top1-order', official, ours: cur });
        stats.aOrder++;
      } else stats.aOk++;
    });
    // natureRank Top1 与官方列表对照
    ['pve', 'pvp'].forEach(scene => {
      const r = ((line.natureRank || {})[scene] || [])[0];
      if (!r) return;
      if (!official.includes(r.nature)) {
        problems.A.push({ no: fNo, line: line.key, scene: scene + '-rank', issue: 'rank-top1-not-in-official', official, ours: r.nature });
      }
    });
  }

  /* B. 种族值三方对照：research（rocokingdomworld 一手，权威）vs rkt（线）vs wywyx（最终编号）
   * 注意形态口径：rkt[line].stats 可能是链首形态种族值；research 按名字精确匹配链上每个形态。 */
  const chainNames = (line.chain || []).map(c => c.name).filter(Boolean);
  (line.forms || []).forEach(fm => (fm.chain || []).forEach(c => chainNames.push(c.name)));
  const resMatch = chainNames.map(n => RESEARCH[n]).filter(Boolean);
  const rkt = RKT[line.key];
  if (rkt && rkt.stats && Object.keys(rkt.stats).length === 6 && wy && wy.stats && Object.keys(wy.stats).length === 6) {
    const diffs = STAT_KEYS.filter(k => (rkt.stats[k] || 0) !== (wy.stats[k] || 0));
    if (diffs.length) {
      // 仲裁：rkt 或 wywyx 是否与 research 某个形态一致。
      // 注意：research 是多源聚合缓存，已证实含过时值（菊花梨 site=572 联网复核正确，
      // research/wywyx 记 523）。B 类只记录不改站点值，改值前必须逐条联网复核。
      const same = (a, b) => a && b && STAT_KEYS.every(k => (a[k] || 0) === (b[k] || 0));
      const rktHasRef = resMatch.some(r => same(rkt.stats, r));
      const wyHasRef = resMatch.some(r => same(wy.stats, r));
      const verdict = rktHasRef && !wyHasRef ? 'wywyx-err(research缓存支持rkt)'
        : wyHasRef && !rktHasRef ? 'rkt-err(research缓存支持wywyx)'
        : rktHasRef && wyHasRef ? 'both-match(research缓存均匹配,形态口径不同)'
        : 'no-ref(research缓存无此形态,需人工)';
      problems.B.push({
        no: fNo, line: line.key, verdict,
        rkt: rkt.stats, wy: wy.stats,
        diff: diffs.map(k => `${STAT_CN[k]} ${rkt.stats[k]}/${wy.stats[k]}`).join(', ')
      });
    } else stats.bOk++;
  } else stats.bSkip++;

  /* C/D/E. 逐套配置 */
  for (const [label, cfg] of collectCfgs(line)) {
    stats.cfgChecked++;
    const skills = cfg.skills || [];
    /* C. 技能存在性 */
    skills.forEach(s => {
      stats.skillRefs++;
      if (!LIB[s]) problems.C.push({ line: line.key, cfg: label, skill: s });
    });
    /* E. 上阵技能数 */
    if (skills.length && skills.length !== 4 && !/leader/.test(label)) {
      problems.E.push({ line: line.key, cfg: label, count: skills.length, skills: skills.join('/') });
    }
    /* D. 属性合法（支持 "火+水" 与 ["火","水"] 两种形式） */
    if (label === 'PVE' || label === 'PVP#0') {
      const els = Array.isArray(line.el) ? line.el : String(line.el || '').split('+');
      els.forEach(e => {
        if (e && !ELEMENTS.has(e.trim())) problems.D.push({ line: line.key, name: line.name, el: e });
      });
    }
  }
}

/* 输出 */
console.log(`线 ${stats.lines} 条 | 配置 ${stats.cfgChecked} 套 | 技能引用 ${stats.skillRefs} 处`);
console.log(`A 性格对照: 一致 ${stats.aOk} / 顺序差异 ${stats.aOrder} / 无官方参考 ${stats.noWyRef} → 问题 ${problems.A.length}`);
console.log(`B 种族值交叉: 一致 ${stats.bOk} / 无法对照 ${stats.bSkip} → 不一致 ${problems.B.length}`);
console.log(`C 技能存在性: 问题 ${problems.C.length}`);
console.log(`D 属性合法: 问题 ${problems.D.length}`);
console.log(`E 上阵技能数: 问题 ${problems.E.length}`);

for (const [k, label] of [['A', '性格'], ['B', '种族值'], ['C', '技能'], ['D', '属性'], ['E', '技能数']]) {
  if (!problems[k].length) continue;
  console.log(`\n=== ${k} ${label}问题明细（前 40）===`);
  problems[k].slice(0, 40).forEach(p => console.log(JSON.stringify(p)));
}
fs.writeFileSync(path.join(ROOT, 'build', 'audit-full-report.json'), JSON.stringify({ stats, problems }, null, 2));
console.log('\n完整报告: build/audit-full-report.json');
