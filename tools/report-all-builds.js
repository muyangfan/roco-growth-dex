/* 生成全量 332 只精灵测算报告（基于 optimize-build.js --all）
 * 用法：node tools/optimize-build.js --all > build/lkw-all-tmp.json && node tools/report-all-builds.js
 * 输出：模型全量测算报告.md
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/lkw-all-tmp.json'), 'utf8'));
const SPIRITS_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/spirits.json'), 'utf8'));
const SPIRITS = SPIRITS_JSON.spirits;
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const CN = SPIRITS_JSON.rules.statLabels;
const byId = {}, byName = {};
SPIRITS.forEach(s => { byId[s.id] = s; byName[s.name] = s; });

// 图鉴官方推荐（每只精灵取第一个 pvp 的性格）
const REF = {};
for (const f of fs.readdirSync(LINES_DIR)) {
  if (!f.endsWith('.json')) continue;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
    if (j.name && j.pvp && j.pvp.length && j.pvp[0].nature) REF[j.name] = j.pvp[0].nature;
  } catch (e) { /* skip */ }
}
const NATURES = SPIRITS_JSON.natures;
const natIdToName = {}; NATURES.forEach(n => natIdToName[n.id] = n.name);
const natNameToId = {}; NATURES.forEach(n => natNameToId[n.name] = n.id);

// 编号（NO.xxx）从 spirits.json 的 no 字段或 id 顺序
function noOf(r) {
  const sp = byId[r.id];
  if (sp && sp.no) return String(sp.no).replace(/[^\d]/g, '').padStart(3, '0');
  return r.id.replace(/[^\d]/g, '').padStart(3, '0');
}
const evStr = ev => {
  const order = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  return order.filter(s => (ev[s] || 0) > 0).map(s => CN[s] + ' ' + ev[s]).join(' / ') || '—';
};

// 统计
let match = 0, mismatch = 0, noRef = 0;
const roleCount = {};
ALL.forEach(r => {
  roleCount[r.role] = (roleCount[r.role] || 0) + 1;
  const ref = REF[r.name];
  if (!ref) { noRef++; return; }
  if (natIdToName[r.nature] === ref || r.nature === ref) match++; else mismatch++;
});

const L = [];
L.push('# 全量精灵成长测算报告（332 只）');
L.push('');
L.push('> 生成命令：`node tools/optimize-build.js --all > build/lkw-all-tmp.json && node tools/report-all-builds.js`');
L.push('> 数据源：求解器七轮修复后（物魔取向优先官方 4 技能池 + 单刀输出手判定，修复「算出来要么平和要么沉默」）；性格 Top1 从机制合规集合取，全 30 性格排序见 `tools/optimize-build.js <精灵> --rank`。');
L.push('> 说明：效用分是种族值驱动的演示近似，非官方数值；图荐含模型未编码的实战信息，冲突时**以官方为准**。');
L.push('> 口径：本报告用 `spirits.json` 每只精灵的**原始种族值**逐只测算（演示性质）；`模型验证报告.md` 的 42.9% 一致率用**图鉴最终形态同口径种族值**对照，两者口径不同不可直接比较。');
L.push('> 同质化：无一手技能的精灵（技能带 ⚠）走演示池回退，技能/队友会重复，属数据缺失边界，不代表其真实配招。');
L.push('');
L.push('## 汇总');
L.push('');
L.push('| 项 | 值 |');
L.push('| --- | --- |');
L.push('| 精灵总数 | ' + ALL.length + ' |');
L.push('| 有图鉴官方推荐性格 | ' + (match + mismatch) + ' |');
L.push('| 与官方一致 | ' + match + '（' + (match / (match + mismatch) * 100).toFixed(1) + '%） |');
L.push('| 与官方不同 | ' + mismatch + '（' + (mismatch / (match + mismatch) * 100).toFixed(1) + '%） |');
L.push('| 无图荐参考 | ' + noRef + ' |');
L.push('| 角色分布 | ' + Object.entries(roleCount).map(([k, v]) => k + ' ' + v).join(' / ') + ' |');
L.push('');
L.push('## 逐只测算（按编号）');
L.push('');
L.push('| NO | 精灵 | 系 | 角色 | 最优性格 | adds | 努力值 | 技能 | 队友 | 官方 |');
L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
const sorted = ALL.slice().sort((a, b) => noOf(a).localeCompare(noOf(b)));
for (const r of sorted) {
  const ref = REF[r.name];
  const refName = ref ? (natIdToName[ref] || ref) : '—';
  const myName = r.natureName || natIdToName[r.nature] || r.nature;
  const mark = !ref ? '—' : (refName === myName ? '✓' : '✗' + refName);
  L.push('| ' + noOf(r) + ' | ' + r.name + ' | ' + (r.element || '—') + ' | ' + r.role +
    ' | ' + myName + '(+' + r.plusCN + '−' + r.minusCN + ') ' + r.score +
    ' | ' + r.addsCN.join('/') + ' | ' + evStr(r.ev) +
    ' | ' + r.skillNames.join('·') + (r.skillMeta && r.skillMeta.demoFallback ? '⚠' : '') +
    ' | ' + (r.teamNames || []).join('·') + ' | ' + mark + ' |');
}
L.push('');
L.push('> ✓=与图鉴官方推荐一致；✗=模型结果与官方不同（附官方性格）；—=无图鉴参考。');
L.push('> 技能带 ⚠ 表示走演示池回退（无一手技能数据）。');
L.push('> 完整 30 性格排序（含每档效用分/机制合规/对应 adds）用 `node tools/optimize-build.js <精灵> --rank` 查。');
L.push('');
fs.writeFileSync(path.join(ROOT, '模型全量测算报告.md'), L.join('\n'), 'utf8');
console.log('已生成 模型全量测算报告.md：' + ALL.length + ' 只，一致 ' + match + '，不同 ' + mismatch + '，无参考 ' + noRef);
