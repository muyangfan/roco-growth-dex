/* 开发期工具：数据自洽校验（areas / spirits / treasures / dialogue）
 * 用法：node tools/check-data.js
 * 退出码非 0 表示存在不一致。只做检查，不改文件。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json'), 'utf8'));
const A = read('areas'), S = read('spirits'), T = read('treasures'), D = read('dialogue');
const errs = [], warns = [];
const spiritById = id => (S.spirits || []).find(s => s.id === id);

// 1. 属性限定宝箱必须有对应属性精灵，且最好本区就有
const attrsWithSpirit = new Set();
(S.spirits || []).forEach(s => { [s.element, s.subElement].filter(Boolean).forEach(e => attrsWithSpirit.add(e)); });
(T.items || []).forEach(t => {
  if (!t.requiredElement) return;
  if (!attrsWithSpirit.has(t.requiredElement)) {
    errs.push(t.id + ' ' + t.name + ' 需要 ' + t.requiredElement + ' 系，但图鉴无该属性精灵');
    return;
  }
  const area = (A.areas || []).find(a => a.id === t.areaId);
  const local = (area && area.spiritIds || []).map(spiritById).filter(Boolean);
  const ok = local.some(s => [s.element, s.subElement].filter(Boolean).includes(t.requiredElement));
  if (!ok) warns.push(t.id + ' ' + t.name + ' 在 ' + (area && area.name) + ' 本地图无 ' + t.requiredElement + ' 系精灵');
});

// 2. spiritIds 与地图 spirit 点位一致
(A.areas || []).forEach(a => {
  const inIds = new Set((a.spiritIds || []));
  const pointIds = new Set((a.points || []).filter(p => p.type === 'spirit').map(p => p.ref).filter(Boolean));
  inIds.forEach(id => { if (!pointIds.has(id)) errs.push(a.id + ' ' + a.name + ' spiritIds 含 ' + id + ' 但地图无 spirit 点'); });
  pointIds.forEach(id => { if (!inIds.has(id)) errs.push(a.id + ' ' + a.name + ' 地图 spirit 点 ' + id + ' 不在 spiritIds'); });
});

// 3. 点位坐标必须落在某个 zone 矩形内
function inZone(p, zones) {
  return (zones || []).some(z => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h);
}
(A.areas || []).forEach(a => {
  (a.points || []).forEach(p => {
    if (!inZone(p, a.map && a.map.zones)) errs.push(a.id + ' 点位 ' + p.id + '(' + p.name + ') 坐标越出所有 zone');
  });
});
// treasures 与 areas 中同 id 点位坐标一致
(T.items || []).forEach(t => {
  (A.areas || []).forEach(a => {
    const p = (a.points || []).find(p => p.ref === t.id);
    if (p && (p.x !== t.x || p.y !== t.y)) errs.push(t.id + ' 坐标不一致：areas=' + p.x + ',' + p.y + ' treasures=' + t.x + ',' + t.y);
  });
});

// 4. elementChart 对称性：A strong B ⇔ B weak A
const chart = S.elementChart || {};
const attrs = Object.keys(chart);
attrs.forEach(a => attrs.forEach(b => {
  if (a === b) return;
  const strong = (chart[a].strong || []).includes(b);
  const weak = (chart[b].weak || []).includes(a);
  if (strong !== weak) errs.push('elementChart: ' + a + ' strong ' + b + ' = ' + strong + ' 但 ' + b + ' weak ' + a + ' = ' + weak);
}));
attrs.forEach(a => {
  const s = chart[a].strong || [], w = chart[a].weak || [];
  const both = s.filter(x => w.includes(x));
  if (both.length) errs.push('elementChart: ' + a + ' 的 strong/weak 同时含 ' + both.join(','));
});

// 5. 性格体系
if ((S.natures || []).length !== 30) errs.push('natures 数量 ' + (S.natures || []).length + ' ≠ 30（手游 30 性格）');
const nIds = (S.natures || []).map(n => n.id);
(S.spirits || []).forEach(sp => {
  const sc = S.natureScores && S.natureScores[sp.id];
  if (!sc) { errs.push(sp.id + ' 缺 natureScores'); return; }
  nIds.forEach(id => { if (typeof sc[id] !== 'number') errs.push(sp.id + ' 缺 ' + id + ' 评分'); });
  const top = nIds.slice().sort((a, b) => sc[b] - sc[a])[0];
  if (top !== (sp.recommendBuild || {}).nature) errs.push(sp.id + ' Top1 ' + top + ' ≠ 推荐 ' + (sp.recommendBuild || {}).nature);
});

// 6. 引用完整性
(S.spirits || []).forEach(s => {
  if (s.evolveTo && !spiritById(s.evolveTo)) errs.push(s.id + ' evolveTo ' + s.evolveTo + ' 不存在');
  (s.catchAreas || []).forEach(id => { if (!(A.areas || []).some(a => a.id === id)) errs.push(s.id + ' catchAreas ' + id + ' 不存在'); });
});
(T.items || []).forEach(t => { if (!(A.areas || []).some(a => a.id === t.areaId)) errs.push(t.id + ' areaId ' + t.areaId + ' 不存在'); });
(A.areas || []).forEach(a => {
  (a.treasureIds || []).forEach(id => { if (!(T.items || []).some(t => t.id === id)) errs.push(a.id + ' treasureIds ' + id + ' 不存在'); });
});

// 7. 成长攻略 profile 与技能解读字段（演示数据自洽）
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const EV_CAP = (S.rules && S.rules.evCap) || 510;
const EV_PER = (S.rules && S.rules.evPerStat) || 252;
function checkEv(ev, label) {
  if (!ev || typeof ev !== 'object') { errs.push(label + ' ev 不是对象'); return; }
  let sum = 0;
  STAT_KEYS.forEach(k => {
    const v = ev[k] || 0;
    if (typeof v !== 'number' || v < 0 || v > EV_PER) errs.push(label + ' ev.' + k + '=' + v + ' 超出 0~' + EV_PER);
    sum += v;
  });
  if (sum > EV_CAP) errs.push(label + ' EV 总和 ' + sum + ' > ' + EV_CAP);
}
(S.spirits || []).forEach(sp => {
  const skillIds = (sp.skills || []).map(s => s.id);
  // 技能解读字段
  (sp.skills || []).forEach(sk => {
    if (!['物理', '特殊', '变化'].includes(sk.type)) errs.push(sp.id + '/' + sk.id + ' type 非法: ' + sk.type);
    if (typeof sk.power !== 'number' || sk.power < 0) errs.push(sp.id + '/' + sk.id + ' power 非法');
    if (!(sk.learnLevel >= 1 && sk.learnLevel <= 100)) errs.push(sp.id + '/' + sk.id + ' learnLevel 非法');
    if (sk.accuracy !== null && (typeof sk.accuracy !== 'number' || sk.accuracy < 0 || sk.accuracy > 100)) errs.push(sp.id + '/' + sk.id + ' accuracy 非法');
    if (typeof sk.pp !== 'number' || sk.pp < 0) errs.push(sp.id + '/' + sk.id + ' pp 非法');
    if (!Number.isInteger(sk.priority)) errs.push(sp.id + '/' + sk.id + ' priority 非整数');
    if (typeof sk.effect !== 'string' || !sk.effect) errs.push(sp.id + '/' + sk.id + ' 缺 effect 解读文案');
  });
  // profile
  const p = sp.profile;
  if (!p) { errs.push(sp.id + ' 缺 profile'); return; }
  if (p.isDemo !== true) errs.push(sp.id + ' profile.isDemo 必须为 true');
  if (typeof p.role !== 'string' || !p.role) errs.push(sp.id + ' profile.role 缺失');
  if (typeof p.roleSummary !== 'string' || !p.roleSummary) errs.push(sp.id + ' profile.roleSummary 缺失');
  if (!Array.isArray(p.styles) || !p.styles.length) errs.push(sp.id + ' profile.styles 为空');
  (p.styles || []).forEach((st, i) => {
    if (!nIds.includes(st.nature)) errs.push(sp.id + ' styles[' + i + '] 性格 ' + st.nature + ' 不存在');
    checkEv(st.ev, sp.id + ' styles[' + i + ']');
    if (typeof st.reason !== 'string' || !st.reason) errs.push(sp.id + ' styles[' + i + '] 缺 reason');
  });
  ['pvp', 'pve'].forEach(scene => {
    const ms = p.movesets && p.movesets[scene];
    if (!ms || !Array.isArray(ms.moves) || !ms.moves.length) { errs.push(sp.id + ' movesets.' + scene + ' 为空'); return; }
    ms.moves.forEach(mid => { if (!skillIds.includes(mid)) errs.push(sp.id + ' movesets.' + scene + ' 引用技能 ' + mid + ' 不存在'); });
    const te = p.trainingEV && p.trainingEV[scene];
    if (!te) errs.push(sp.id + ' trainingEV.' + scene + ' 缺失');
    else checkEv(te.ev, sp.id + ' trainingEV.' + scene);
  });
  const bl = p.bloodline;
  if (!bl || typeof bl.recommend !== 'string' || !bl.recommend) errs.push(sp.id + ' bloodline.recommend 缺失');
  if (bl && !Array.isArray(bl.alternatives)) errs.push(sp.id + ' bloodline.alternatives 非数组');
  if (!Array.isArray(p.synergy) || !p.synergy.length) errs.push(sp.id + ' synergy 为空');
  (p.synergy || []).forEach((sy, i) => {
    if (sy.spiritId && !spiritById(sy.spiritId)) errs.push(sp.id + ' synergy[' + i + '] 引用精灵 ' + sy.spiritId + ' 不存在');
    if (!sy.why) errs.push(sp.id + ' synergy[' + i + '] 缺 why');
  });
  if (!Array.isArray(p.tips) || !p.tips.length) errs.push(sp.id + ' tips 为空');
});

console.log('区域 ' + (A.areas || []).length + ' · 精灵 ' + (S.spirits || []).length + ' · 宝物 ' + (T.items || []).length +
  ' · 性格 ' + (S.natures || []).length + ' · 评分 ' + Object.keys(S.natureScores || {}).length * (S.natures || []).length);
if (warns.length) { console.log('\n提示 ' + warns.length + ' 条：'); warns.forEach(w => console.log('  - ' + w)); }
if (errs.length) { console.error('\n错误 ' + errs.length + ' 条：'); errs.forEach(e => console.error('  - ' + e)); process.exit(1); }
console.log('\n校验通过：0 错误');
