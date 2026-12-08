#!/usr/bin/env node
/* 将本地 211 条线的培养配置与 rocokingdomtools.dev「本站推荐」逐条比对 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const LINE_DIR = path.join(ROOT, 'data', 'site', 'lines');
const RKT = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 'rkt-configs.json'), 'utf8'));

const eq = (a, b) => JSON.stringify([...(a || [])].slice().sort()) === JSON.stringify([...(b || [])].slice().sort());

function checkCfg(ref, cfg, label, issues) {
  if (!cfg) return;
  if (cfg.nature !== ref.nature) issues.push(`${label}: 性格 ${cfg.nature} ≠ 图鉴 ${ref.nature}`);
  if (cfg.plus !== ref.plus || cfg.minus !== ref.minus) issues.push(`${label}: 增减 ${cfg.plus}/${cfg.minus} ≠ 图鉴 ${ref.plus}/${ref.minus}`);
  if (!eq(cfg.adds, ref.adds)) issues.push(`${label}: 资质 ${(cfg.adds || []).join('/')} ≠ 图鉴 ${(ref.adds || []).join('/')}`);
  if (!eq(cfg.skills, ref.skills)) issues.push(`${label}: 技能 ${(cfg.skills || []).join('/')} ≠ 图鉴 ${(ref.skills || []).join('/')}`);
}

function main() {
  const files = fs.readdirSync(LINE_DIR).filter(f => f.endsWith('.json'));
  let total = 0, bad = 0, noRef = 0, badStats = 0;
  const report = [];
  for (const f of files) {
    const line = JSON.parse(fs.readFileSync(path.join(LINE_DIR, f), 'utf8'));
    const refLine = RKT[line.key];
    if (!refLine || refLine.error || !refLine.configs || !refLine.configs.length) {
      noRef++;
      report.push({ key: line.key, name: line.name, issues: ['无一手配置: ' + (refLine ? refLine.error || '页面无配置卡' : '未找到 slug')] });
      continue;
    }
    const ref = refLine.configs.find(c => c.kind === 'site') || refLine.configs[0];
    if (!refLine.stats || Object.keys(refLine.stats).length !== 6) badStats++;
    const issues = [];
    (line.pvp || []).forEach((p, i) => checkCfg(ref, p, `PVP#${i} ${p.name || ''}`, issues));
    checkCfg(ref, line.pve, 'PVE', issues);
    for (const [scene, key] of [['pve', 'pve'], ['pvp', 'pvp']]) {
      const rank = (line.natureRank || {})[scene];
      if (rank && rank.length && rank[0].nature !== ref.nature) issues.push(`Top1(${scene}) ${rank[0].nature} ≠ 图鉴 ${ref.nature}`);
    }
    total++;
    if (issues.length) { bad++; report.push({ key: line.key, name: line.name, refLine: refLine.no, ref: { nature: ref.nature, adds: ref.adds, skills: ref.skills }, issues }); }
  }
  fs.writeFileSync(path.join(ROOT, 'build', 'config-mismatch.json'), JSON.stringify(report, null, 2));
  console.log(`比对 ${total} 条线：有差异 ${bad}，无一手配置 ${noRef}，种族值缺失 ${badStats}`);
  console.log('报告: build/config-mismatch.json');
}
main();
