/* 实验 v2：性格候选池策略对比（复用 optimize-build.js 真实逻辑）
 *
 * 背景：v1 实验（exp-nature-pool.js）内部复制了一份旧版 roleOf（演示池判物魔取向），
 * 在取向根因修复后结论失效。v2 直接 require 产品代码导出的 roleOf/weightsOf/baseX/bestAdds，
 * 唯一变量是候选池策略，避免"实验与产品漂移"。
 *
 * 用法：node tools/exp-nature-pool-v2.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('./optimize-build.js');
const { ALL, NATURES, STATS, NATURES: NAT, CN } = M;
const ROOT = path.join(__dirname, '..');
const RKT = fs.existsSync(path.join(ROOT, 'build/rkt-configs.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/rkt-configs.json'), 'utf8')) : {};
const WY = fs.existsSync(path.join(ROOT, 'build/wywyx-audit.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/wywyx-audit.json'), 'utf8')) : {};
const LINES_DIR = path.join(ROOT, 'data/site/lines');

// 白名单：官方 211 条线归纳的统计倾向（非游戏硬约束）
const PLUS_POOL = ['spe', 'hp', 'atk', 'spa'];
const MINUS_POOL = ['atk', 'spa'];

function lineStats(j) {
  const r = RKT[j.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(j.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}

// 策略化性格挑选：评分公式与 bestNature 完全一致，只改候选过滤
function pick(sp, w, x, star, strategy) {
  const gPlus = 1.10 + 0.02 * Math.max(0, Math.min(5, star));
  const rank = [];
  for (const n of NATURES) {
    const core = w[n.plus] * (gPlus - 1) * x[n.plus] - w[n.minus] * (1 - 0.90) * x[n.minus];
    let score = core;
    const plusOK = PLUS_POOL.includes(n.plus), minusOK = MINUS_POOL.includes(n.minus);
    if (strategy === 'both') { if (!plusOK || !minusOK) continue; }
    else if (strategy === 'minusOnly') { if (!minusOK) continue; }
    else if (strategy === 'plusOnly') { if (!plusOK) continue; }
    else if (strategy.startsWith('soft')) {
      const pen = parseFloat(strategy.slice(4));
      if (!plusOK) score -= pen;
      if (!minusOK) score -= pen;
    }
    rank.push({ id: n.id, name: n.name, score, n, plusOK, minusOK });
  }
  rank.sort((a, b) => b.score - a.score);
  return { best: rank[0] ? rank[0].n : null, rank };
}

// 与 optimize() 同构的两轮构造
function optimizeWith(sp, strategy, star = 5) {
  const role = M.roleOf(sp);
  const w = M.weightsOf(sp, role);
  const I0 = {}; STATS.forEach(s => I0[s] = 0);
  const x0 = M.baseX(sp, I0, I0);
  const r1 = pick(sp, w, x0, star, strategy);
  const adds = M.bestAdds(r1.best, w, sp);
  const I1 = {}; STATS.forEach(s => I1[s] = 0);
  adds.forEach(s => I1[s] = 31);
  const x1 = M.baseX(sp, I1, {});
  const r2 = pick(sp, w, x1, star, strategy);
  return { best: r2.best, rank: r2.rank, adds, role, w };
}

const byName = {}; ALL.forEach(s => byName[s.name] = s);
const refs = [];
for (const f of fs.readdirSync(LINES_DIR)) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8')); } catch (e) { continue; }
  const sp0 = byName[j.name]; if (!sp0 || !j.pvp || !j.pvp.length) continue;
  const id = j.pvp[0].nature;
  const rn = NATURES.find(n => n.id === id || n.name === id); if (!rn) continue;
  const st = lineStats(j);
  const sp = st ? Object.assign({}, sp0, { baseStats: st }) : sp0;
  refs.push({ sp, refNature: rn, line: j.name, refAdds: j.pvp[0].adds || [] });
}

const strategies = ['both', 'minusOnly', 'plusOnly', 'none', 'soft2', 'soft4', 'soft8', 'soft12'];
console.log('同口径官方对照线数：' + refs.length + '\n');
const header = ['策略'.padEnd(11), '候选', 'Top1', 'Top3', 'plus', 'minus', 'adds', '官方名次'];
console.log(header.join('  '));
const results = {};
for (const strategy of strategies) {
  let t1 = 0, t3 = 0, ph = 0, mh = 0, ah = 0, rankSum = 0;
  for (const { sp, refNature, refAdds } of refs) {
    const r = optimizeWith(sp, strategy);
    if (!r.best) continue;
    if (r.best.id === refNature.id) t1++;
    if (r.rank.slice(0, 3).some(x => x.id === refNature.id)) t3++;
    if (r.best.plus === refNature.plus) ph++;
    if (r.best.minus === refNature.minus) mh++;
    const a = r.adds.slice().sort().join(',');
    const refA = (refAdds.length >= 3 ? refAdds : (sp.recommendBuild && sp.recommendBuild.adds) || []).slice().sort().join(',');
    if (a === refA) ah++;
    const all = optimizeWith(sp, 'none').rank;
    const idx = all.findIndex(x => x.id === refNature.id);
    rankSum += (idx < 0 ? 30 : idx + 1);
  }
  const N = refs.length, pc = x => (x / N * 100).toFixed(1) + '%';
  const cand = strategy === 'both' ? 6 : strategy === 'minusOnly' ? 10 : strategy === 'plusOnly' ? 18 : 30;
  console.log([strategy.padEnd(11), String(cand).padEnd(4), pc(t1).padEnd(6), pc(t3).padEnd(6),
    pc(ph).padEnd(6), pc(mh).padEnd(6), pc(ah).padEnd(6), (rankSum / N).toFixed(1)].join('  '));
  results[strategy] = { t1, t3, ph, mh, ah };
}

// 全 332 只性格分布：看是否消除"平和/沉默占近半"
console.log('\n=== 全 332 只最优性格分布 ===');
for (const strategy of ['both', 'none', 'soft4', 'soft8']) {
  const dist = {};
  for (const sp of ALL) {
    const r = optimizeWith(sp, strategy);
    if (r.best) dist[r.best.name] = (dist[r.best.name] || 0) + 1;
  }
  const top = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  const hpAdd = (dist['沉默'] || 0) + (dist['平和'] || 0) + (dist['踏实'] || 0);
  console.log(strategy.padEnd(8) + '种数=' + String(top.length).padEnd(3) +
    ' 平和+沉默+踏实=' + hpAdd + '(' + (hpAdd / ALL.length * 100).toFixed(1) + '%)' +
    ' Top6: ' + top.slice(0, 6).map(([k, v]) => k + v).join(' '));
}
