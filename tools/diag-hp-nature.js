/* 诊断：为什么模型 45.8% 精灵推荐 平和/沉默（官方仅 33.2%）
 * 拆分两问：
 *   ① 官方确实用加HP性格的线，模型命中率（召回）
 *   ② 官方不用加HP性格的线，模型却推荐加HP（误报）—— 这才是趋同源头
 * 按角色分组定位误报集中在哪类精灵。
 * 用法：node tools/diag-hp-nature.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('./optimize-build.js');
const { ALL, NATURES, STATS } = M;
const ROOT = path.join(__dirname, '..');
const RKT = fs.existsSync(path.join(ROOT, 'build/rkt-configs.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/rkt-configs.json'), 'utf8')) : {};
const WY = fs.existsSync(path.join(ROOT, 'build/wywyx-audit.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/wywyx-audit.json'), 'utf8')) : {};
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const HP_NATURES = new Set(['chenmo', 'pinghe', 'cuxin', 'tashi']); // +hp 的4种性格

function lineStats(j) {
  const r = RKT[j.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(j.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}

const byName = {}; ALL.forEach(s => byName[s.name] = s);
const rows = [];
for (const f of fs.readdirSync(LINES_DIR)) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8')); } catch (e) { continue; }
  const sp0 = byName[j.name]; if (!sp0 || !j.pvp || !j.pvp.length) continue;
  const id = j.pvp[0].nature;
  const rn = NATURES.find(n => n.id === id || n.name === id); if (!rn) continue;
  const st = lineStats(j);
  const sp = st ? Object.assign({}, sp0, { baseStats: st }) : sp0;
  const r = M.optimize(sp, 5);
  rows.push({
    name: j.name, role: r.role, roleKey: r.roleKey,
    modelNature: r.natureName, modelHP: HP_NATURES.has(r.nature),
    refNature: rn.name, refHP: HP_NATURES.has(rn.id),
    base: sp.baseStats, orient: M.orientationOf(sp, sp.skills || []),
    modelScore: r.score
  });
}
const N = rows.length;
console.log('同口径对照线数：' + N + '\n');

// ① 召回
const refHP = rows.filter(r => r.refHP), modelHP = rows.filter(r => r.modelHP);
let hit = 0; refHP.forEach(r => { if (r.modelHP) hit++; });
console.log('=== ① 官方用加HP性格的线 ' + refHP.length + ' 条，模型也用加HP：' + hit +
  '（召回 ' + (hit / refHP.length * 100).toFixed(1) + '%）===');

// ② 误报
const falsePos = rows.filter(r => !r.refHP && r.modelHP);
const refNoHP = rows.filter(r => !r.refHP);
console.log('=== ② 官方不用加HP的线 ' + refNoHP.length + ' 条，模型却用加HP：' + falsePos.length +
  '（误报率 ' + (falsePos.length / refNoHP.length * 100).toFixed(1) + '%）===');

// 按角色拆分误报
console.log('\n--- 误报按角色分布 ---');
const byRole = {};
rows.forEach(r => {
  byRole[r.role] = byRole[r.role] || { total: 0, refHP: 0, modelHP: 0, fp: 0 };
  byRole[r.role].total++;
  if (r.refHP) byRole[r.role].refHP++;
  if (r.modelHP) byRole[r.role].modelHP++;
  if (!r.refHP && r.modelHP) byRole[r.role].fp++;
});
Object.entries(byRole).sort((a, b) => b[1].fp - a[1].fp).forEach(([k, v]) => {
  console.log(k.padEnd(18) + ' 总' + String(v.total).padEnd(4) + ' 官方HP+' + String(v.refHP).padEnd(4) +
    ' 模型HP+' + String(v.modelHP).padEnd(4) + ' 误报' + v.fp);
});

// 误报样例：看这些精灵的实际种族值，判断是不是真该判耐久
console.log('\n--- 误报样例（前25，含官方性格/模型性格/种族值）---');
falsePos.slice(0, 25).forEach(r => {
  const b = r.base;
  console.log(r.name.padEnd(9) + ' 官方:' + r.refNature.padEnd(5) + ' 模型:' + r.modelNature.padEnd(5) +
    ' 角色:' + r.role.padEnd(13) + ' 种族 hp' + (b.hp || 0) + '/atk' + (b.atk || 0) +
    '/def' + (b.def || 0) + '/spa' + (b.spa || 0) + '/spd' + (b.spd || 0) + '/spe' + (b.spe || 0));
});

// 命中样例：官方真用HP+的，模型也对
console.log('\n--- 召回命中样例（前15）---');
refHP.filter(r => r.modelHP).slice(0, 15).forEach(r => {
  const b = r.base;
  console.log(r.name.padEnd(9) + ' 官方:' + r.refNature.padEnd(5) + ' 模型:' + r.modelNature.padEnd(5) +
    ' 角色:' + r.role.padEnd(13) + ' 种族 hp' + (b.hp || 0) + '/atk' + (b.atk || 0) +
    '/def' + (b.def || 0) + '/spa' + (b.spa || 0) + '/spd' + (b.spd || 0) + '/spe' + (b.spe || 0));
});
