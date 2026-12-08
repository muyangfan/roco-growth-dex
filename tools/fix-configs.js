#!/usr/bin/env node
/* 按一手图鉴「本站推荐」对齐 211 条线的性格/资质落点/技能；无单精灵推荐时按官方种族值推导资质落点 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const LINE_DIR = path.join(ROOT, 'data', 'site', 'lines');
const RKT = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'rkt-configs.json'), 'utf8'));
const WY = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'wywyx-audit.json'), 'utf8'));
const NATURES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'spirits.json'), 'utf8')).natures;
const NAT = Object.fromEntries(NATURES.map(n => [n.name, n]));
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };
const ORDER = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const DRY = process.argv.includes('--dry');

function parseFormStats(text) {
  if (!text) return null;
  const m = String(text).match(/生命\s*(\d+)\/物攻\s*(\d+)\/魔攻\s*(\d+)\/物防\s*(\d+)\/魔防\s*(\d+)\/速度\s*(\d+)/);
  if (!m) return null;
  return { hp: +m[1], atk: +m[2], spa: +m[3], def: +m[4], spd: +m[5], spe: +m[6] };
}
function lineStats(line) {
  const nos = (line.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0);
  const no = Math.max(0, ...nos);
  const r = RKT[line.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}
function bestAdds(stats, plus, minus) {
  if (!stats || !plus) return null;
  const rest = ORDER.filter(k => k !== plus && k !== minus).sort((a, b) => (stats[b] || 0) - (stats[a] || 0) || ORDER.indexOf(a) - ORDER.indexOf(b));
  return [plus, ...rest.slice(0, 2)];
}
function syncNature(cfg, nature) {
  const n = NAT[nature];
  if (!n) return;
  cfg.nature = nature;
  cfg.plus = n.plus;
  cfg.minus = n.minus;
}
function officialNature(line) {
  const nos = (line.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0).sort((a, b) => b - a);
  for (const no of nos) {
    const ns = WY[no] && WY[no].natures;
    if (ns && ns.length && ns.some(x => NAT[x])) return ns.find(x => NAT[x]);
  }
  return null;
}
function alignToRef(cfg, ref, label, stat, official) {
  const chosen = official && NAT[official] ? official : ref.nature;
  syncNature(cfg, chosen);
  // 性格按官方推荐时，资质落点按官方种族值重算；否则直接沿用一手推荐落点
  cfg.adds = bestAdds(stat, cfg.plus, cfg.minus) || ref.adds.slice();
  cfg.skills = ref.skills.slice();
  const text = `性格 ${chosen}（${LABEL[cfg.plus]}↑ ${LABEL[cfg.minus]}↓）· 个体资质 ${cfg.adds.map(k => LABEL[k]).join('/')} · 技能 ${cfg.skills.join('/')}（性格取官方推荐，技能取一手图鉴本站推荐，资质按官方种族值推导）。`;
  if (label === 'pve') cfg.why = text;
  else { cfg.role = text; cfg.name = '官方性格+一手配招'; cfg.tag = chosen; }
}
function fixAdds(cfg, stats, label) {
  const a = bestAdds(stats, cfg.plus, cfg.minus);
  if (!a) return false;
  if (JSON.stringify(a.slice().sort()) !== JSON.stringify((cfg.adds || []).slice().sort())) { cfg.adds = a; return true; }
  return false;
}
function fixRank(rankList, nature) {
  if (!Array.isArray(rankList) || !rankList.length) return;
  const n = NAT[nature];
  rankList[0].nature = nature;
  rankList[0].plus = n.plus;
  rankList[0].minus = n.minus;
  rankList[0].why = `官方推荐 / 一手配置一致性格：${nature}（${LABEL[n.plus]}↑ ${LABEL[n.minus]}↓）。`;
  const seen = new Set([nature]);
  for (let i = rankList.length - 1; i >= 1; i--) {
    if (seen.has(rankList[i].nature)) rankList.splice(i, 1);
    else seen.add(rankList[i].nature);
  }
  // 不足 3 条时用同加项/同减项的中性备选补齐
  const candidates = NATURES.filter(x => x.plus === n.plus || x.minus === n.minus).map(x => x.name).filter(x => !seen.has(x));
  while (rankList.length < 3 && candidates.length) {
    const name = candidates.shift();
    const c = NAT[name];
    rankList.push({ nature: name, plus: c.plus, minus: c.minus, why: `备选：${LABEL[c.plus]}↑ ${LABEL[c.minus]}↓，按同向增减补齐推荐排行。` });
    seen.add(name);
  }
}

function main() {
  const files = fs.readdirSync(LINE_DIR).filter(f => f.endsWith('.json'));
  let aligned = 0, derived = 0, untouched = 0, formFixed = 0;
  const report = [];
  for (const f of files) {
    const file = path.join(LINE_DIR, f);
    const line = JSON.parse(fs.readFileSync(file, 'utf8'));
    const refLine = RKT[line.key];
    const siteCfg = refLine && (refLine.configs || []).find(c => c.kind === 'site');
    const stats = lineStats(line);
    const official = officialNature(line);
    const changes = [];
    if (siteCfg) {
      aligned++;
      line.sourceNotePvp = '性格取 wywyx 官方图鉴推荐（如有），技能取 rocokingdomtools.dev「本站推荐」逐精灵配置（2026-12-08 抓取），个体资质按官方种族值与性格推导；非本站臆造。';
      line.sourceNotePve = line.sourceNotePvp;
      const chosen = official || siteCfg.nature;
      if (line.pve) alignToRef(line.pve, siteCfg, 'pve', stats, official);
      // 多形态线：首套配置对齐本体一手推荐，其余形态专属配置只重算资质落点，保留形态差异
      (line.pvp || []).forEach((p, i) => {
        if (i === 0 || !(line.forms || []).length) alignToRef(p, siteCfg, 'pvp', stats, official);
        else fixAdds(p, parseFormStats((line.forms || [])[i - 1] && (line.forms || [])[i - 1].stats) || stats, 'pvp');
      });
      ['pve', 'pvp'].forEach(s => fixRank((line.natureRank || {})[s], chosen));
      changes.push('对齐：性格 ' + chosen + ' / 技能 ' + siteCfg.skills.join(','));
    } else if (stats) {
      derived++;
      if (line.pve) {
        if (official) syncNature(line.pve, official);
        if (fixAdds(line.pve, stats, 'pve')) changes.push('PVE 资质重算');
      }
      (line.pvp || []).forEach((p, i) => {
        if (official && i === 0) { syncNature(p, official); p.tag = official; }
        if (fixAdds(p, stats, 'pvp')) changes.push('PVP#' + i + ' 资质重算');
      });
      ['pve', 'pvp'].forEach(s => {
        const r = (line.natureRank || {})[s];
        const cfgNature = s === 'pve' ? (line.pve || {}).nature : ((line.pvp || [])[0] || {}).nature;
        if (r && r.length && NAT[cfgNature]) fixRank(r, cfgNature);
      });
    } else {
      untouched++;
      changes.push('无种族值来源，保持原配置');
    }
    // 形态：保留形态专属性格/技能，仅按该形态种族值重算资质落点
    (line.forms || []).forEach(fm => {
      const fs2 = parseFormStats(fm.stats) || stats;
      [['pve', fm.pve], ['pvp', fm.pvp]].forEach(([scene, cfg]) => {
        if (!cfg) return;
        if (siteCfg && !fs2) { alignToRef(cfg, siteCfg, scene, fs2); formFixed++; }
        else if (fixAdds(cfg, fs2, scene)) formFixed++;
      });
      ['pve', 'pvp'].forEach(s => {
        const r = (fm.natureRank || {})[s];
        if (r && r.length && r[0].nature !== (fm[s] || {}).nature && NAT[(fm[s] || {}).nature]) fixRank(r, fm[s].nature);
      });
    });
    // 首领：性格与个体资质继承本体
    (line.leaders || []).forEach(l => {
      const cfg = l.cfg;
      if (!cfg) return;
      if (siteCfg) { alignToRef(cfg, siteCfg, 'pve', stats, official); }
      else if (stats) { if (official && NAT[official]) syncNature(cfg, official); fixAdds(cfg, stats, 'leader'); }
    });
    if (changes.length) report.push({ key: line.key, name: line.name, changes });
    if (!DRY) fs.writeFileSync(file, JSON.stringify(line, null, 2) + '\n');
  }
  console.log(`一手推荐对齐 ${aligned} 条；按种族值推导 ${derived} 条；缺少来源 ${untouched} 条；形态修正 ${formFixed} 项`);
  fs.writeFileSync(path.join(ROOT, 'build', 'config-fix-report.json'), JSON.stringify(report, null, 2));
  console.log(DRY ? '[dry-run] 未写文件' : '已写回 data/site/lines/*.json');
}
main();
