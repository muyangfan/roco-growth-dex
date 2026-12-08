#!/usr/bin/env node
/* S5 14 条线攻略补漏：refNote 技能效果解读 + natureRank 备选性格 + team 队伍搭配 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const EXTRA = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 's5-extra.json'), 'utf8'));
const NATURES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'spirits.json'), 'utf8')).natures;
const NAT = Object.fromEntries(NATURES.map(n => [n.name, n]));
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };

function appendNote(old, addition) {
  if (!addition || (old || '').includes(addition)) return old || '';
  return (old ? old.replace(/\s+$/, '') + ' ' : '') + addition;
}

function setRank(list, alternatives, topNature, label) {
  if (!list || !list.length || !alternatives || alternatives.length < 2) return;
  const valid = alternatives.filter(n => NAT[n] && n !== topNature);
  list[0].nature = topNature;
  list[0].plus = NAT[topNature].plus;
  list[0].minus = NAT[topNature].minus;
  list[0].why = `${label}一手推荐性格 ${topNature}（${LABEL[NAT[topNature].plus]}↑ ${LABEL[NAT[topNature].minus]}↓）。`;
  for (let i = 1; i < 3; i++) {
    const n = valid[i - 1] || list[i].nature;
    if (!NAT[n]) continue;
    list[i] = {
      nature: n, plus: NAT[n].plus, minus: NAT[n].minus,
      why: `其他攻略备选性格 ${n}（${LABEL[NAT[n].plus]}↑ ${LABEL[NAT[n].minus]}↓），非一手主推。`
    };
  }
}

let changed = 0, noteCount = 0, teamCount = 0, rankCount = 0;
for (const key of Object.keys(EXTRA.altNatures)) {
  const file = path.join(ROOT, 'data', 'site', 'lines', key + '.json');
  if (!fs.existsSync(file)) { console.log('MISSING', key); continue; }
  const line = JSON.parse(fs.readFileSync(file, 'utf8'));
  const cfg = line.pve || {};
  const top = cfg.nature;

  // 1) refNote：技能效果解读 + 官方演示技能归属 + 其他攻略性格口径
  const effects = (cfg.skills || []).filter(s => EXTRA.skillEffects[s])
    .map(s => `${s}（${EXTRA.skillEffects[s]}）`);
  const parts = [];
  if (effects.length) parts.push('技能效果（官方 28 技能详解 / 社区攻略）：' + effects.join('；') + '。');
  if (EXTRA.officialDemo[key]) parts.push('官方演示技能归属：' + EXTRA.officialDemo[key] + '；配招仍是社区攻略方案，非官方唯一解。');
  if (EXTRA.altNatures[key]) parts.push('其他攻略性格口径：' + EXTRA.altNatures[key] + '。');
  const addition = parts.join(' ');
  if (addition) {
    line.refNotePve = appendNote(line.refNotePve, addition);
    line.refNotePvp = appendNote(line.refNotePvp, addition);
    noteCount += 2;
  }

  // 2) natureRank Top2/Top3 用其他攻略真实备选性格替换
  const alts = EXTRA.rankAlternatives[key];
  if (alts) {
    setRank((line.natureRank || {}).pve, alts, (line.pve || {}).nature, 'PVE');
    setRank((line.natureRank || {}).pvp, alts, ((line.pvp || [])[0] || {}).nature, 'PVP');
    rankCount += 2;
  }

  // 3) team：有社区来源的队伍搭配
  if (EXTRA.teams[key] && (line.pvp || []).length) {
    line.pvp[0].team = EXTRA.teams[key].slice();
    teamCount++;
  }

  fs.writeFileSync(file, JSON.stringify(line, null, 2) + '\n');
  changed++;
  console.log('OK', key, 'note=' + !!addition, 'alts=' + (alts || []).join('/'), 'team=' + (EXTRA.teams[key] || []).length);
}
console.log(`补齐 ${changed} 条线：${noteCount} 处技能/性格解读、${rankCount} 组 Top3 备选、${teamCount} 套队伍`);
