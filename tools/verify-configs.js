#!/usr/bin/env node
/* 全量验证：一手推荐逐字段一致 / 推导资质符合官方种族值排序 / 性格增减与 Top1 自洽 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const LINE_DIR = path.join(ROOT, 'data', 'site', 'lines');
const RKT = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'rkt-configs.json'), 'utf8'));
const WY = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'wywyx-audit.json'), 'utf8'));
const NATURES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'spirits.json'), 'utf8')).natures;
const NAT = Object.fromEntries(NATURES.map(n => [n.name, n]));
const ORDER = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const VALID = new Set(ORDER);
const eq = (a, b) => JSON.stringify([...(a || [])].slice().sort()) === JSON.stringify([...(b || [])].slice().sort());

function parseFormStats(text) {
  const m = String(text || '').match(/生命\s*(\d+)\/物攻\s*(\d+)\/魔攻\s*(\d+)\/物防\s*(\d+)\/魔防\s*(\d+)\/速度\s*(\d+)/);
  return m ? { hp: +m[1], atk: +m[2], spa: +m[3], def: +m[4], spd: +m[5], spe: +m[6] } : null;
}
function bestAdds(stats, plus, minus) {
  if (!stats || !plus) return null;
  const rest = ORDER.filter(k => k !== plus && k !== minus).sort((a, b) => (stats[b] || 0) - (stats[a] || 0) || ORDER.indexOf(a) - ORDER.indexOf(b));
  return [plus, ...rest.slice(0, 2)];
}
function lineStats(line) {
  const r = RKT[line.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(line.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}

const errors = [];
let cfgCount = 0, alignedCount = 0, derivedCount = 0, rankCount = 0;

function checkCfg(line, cfg, pathLabel, expected, stats, aligned) {
  cfgCount++;
  if (!cfg.nature || !NAT[cfg.nature]) errors.push(`${line.key} ${pathLabel}: 性格无效 ${cfg.nature}`);
  const n = NAT[cfg.nature];
  if (n && (cfg.plus !== n.plus || cfg.minus !== n.minus)) errors.push(`${line.key} ${pathLabel}: 性格增减不符 ${cfg.nature} ${cfg.plus}/${cfg.minus}，应为 ${n.plus}/${n.minus}`);
  const adds = cfg.adds || [];
  if (adds.length !== 3 || new Set(adds).size !== 3 || !adds.every(k => VALID.has(k))) errors.push(`${line.key} ${pathLabel}: 资质落点非法 ${adds.join('/')}`);
  if (n) {
    if (!adds.includes(n.plus)) errors.push(`${line.key} ${pathLabel}: 资质未含性格加项 ${n.plus}`);
    if (adds.includes(n.minus)) errors.push(`${line.key} ${pathLabel}: 资质落在性格减项 ${n.minus}`);
  }
  if (aligned && expected) {
    alignedCount++;
    if (!eq(cfg.skills, expected.skills)) errors.push(`${line.key} ${pathLabel}: 技能与一手推荐不符 ${(cfg.skills || []).join('/')} ≠ ${expected.skills.join('/')}`);
  }
  if (stats) {
    derivedCount++;
    const want = bestAdds(stats, cfg.plus, cfg.minus);
    if (want && !eq(adds, want)) errors.push(`${line.key} ${pathLabel}: 推导资质不符 ${adds.join('/')} ≠ ${want.join('/')}`);
  }
}

function checkRank(line, rank, nature, label) {
  if (!rank || !rank.length) return;
  rankCount++;
  if (rank[0].nature !== nature) errors.push(`${line.key} ${label}: Top1 ${rank[0].nature} ≠ 培养结论 ${nature}`);
  if (new Set(rank.map(r => r.nature)).size !== rank.length) errors.push(`${line.key} ${label}: Top3 性格重复`);
}

function main() {
  for (const f of fs.readdirSync(LINE_DIR).filter(f => f.endsWith('.json'))) {
    const line = JSON.parse(fs.readFileSync(path.join(LINE_DIR, f), 'utf8'));
    const r = RKT[line.key];
    const expected = r && (r.configs || []).find(c => c.kind === 'site');
    const stats = lineStats(line);
    // 多形态线首套 PVP 对齐一手推荐；其余形态专属配置只按形态种族值推导
    const formCfgCount = (line.forms || []).length ? 1 : (line.pvp || []).length;
    if (line.pve) checkCfg(line, line.pve, 'PVE', expected, stats, !!expected);
    (line.pvp || []).forEach((p, i) => {
      const aligned = !!expected && i < formCfgCount;
      const fmStats = aligned ? stats : (parseFormStats(((line.forms || [])[i - 1] || {}).stats) || stats);
      checkCfg(line, p, `PVP#${i}`, expected, fmStats, aligned);
    });
    checkRank(line, (line.natureRank || {}).pve, (line.pve || {}).nature, 'PVE Top3');
    checkRank(line, (line.natureRank || {}).pvp, ((line.pvp || [])[0] || {}).nature, 'PVP Top3');
    (line.forms || []).forEach(fm => {
      const fs2 = parseFormStats(fm.stats) || stats;
      if (fm.pve) checkCfg(line, fm.pve, `${fm.key}/PVE`, null, fs2, false);
      if (fm.pvp) checkCfg(line, fm.pvp, `${fm.key}/PVP`, null, fs2, false);
      checkRank(line, (fm.natureRank || {}).pve, (fm.pve || {}).nature, `${fm.key}/PVE Top3`);
      checkRank(line, (fm.natureRank || {}).pvp, (fm.pvp || {}).nature, `${fm.key}/PVP Top3`);
    });
    (line.leaders || []).forEach(l => {
      if (l.cfg) checkCfg(line, l.cfg, `leader:${l.key}`, expected, stats, !!expected);
    });
  }
  console.log(`校验 ${cfgCount} 套配置（一手对齐 ${alignedCount} / 规则推导 ${derivedCount}）、${rankCount} 组 Top3`);
  console.log(errors.length ? `发现 ${errors.length} 个问题：\n` + errors.slice(0, 200).join('\n') : '全部通过 ✅');
  fs.writeFileSync(path.join(ROOT, 'build', 'config-verify.json'), JSON.stringify(errors, null, 2));
  process.exit(errors.length ? 1 : 0);
}
main();
