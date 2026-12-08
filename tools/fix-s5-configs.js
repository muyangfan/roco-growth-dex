#!/usr/bin/env node
/* 把 S5 单精灵一手推荐配置写入 14 条精灵线（性格/个体资质/技能逐字段对齐 build/s5-configs.json） */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'build', 's5-configs.json'), 'utf8'));
const NATURES = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'spirits.json'), 'utf8')).natures;
const NAT = Object.fromEntries(NATURES.map(n => [n.name, n]));
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };
const ORDER = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

const SOURCE_LABEL = {
  baikaishui: '白开水《S5新精灵性格&配招养成攻略》（2026-11-11；wywyx.com 2026-11-20 转载）',
  linglan: '铃兰夫人共创精灵攻略（2026-11-20 游戏内截图与技能效果）',
  gedou: '天命武队攻略（NO.336 格斗小八，武+翼，多站一致转载）'
};

function parseFormStats(text) {
  const m = String(text || '').match(/生命\s*(\d+)\/物攻\s*(\d+)\/魔攻\s*(\d+)\/物防\s*(\d+)\/魔防\s*(\d+)\/速度\s*(\d+)/);
  return m ? { hp: +m[1], atk: +m[2], spa: +m[3], def: +m[4], spd: +m[5], spe: +m[6] } : null;
}
function bestAdds(stats, plus, minus) {
  if (!stats || !plus) return null;
  const rest = ORDER.filter(k => k !== plus && k !== minus)
    .sort((a, b) => (stats[b] || 0) - (stats[a] || 0) || ORDER.indexOf(a) - ORDER.indexOf(b));
  return [plus, ...rest.slice(0, 2)];
}
function note(key) {
  const s = CFG.lines[key];
  return `单精灵推荐配置取自${SOURCE_LABEL[s.source]}：性格按增减查手游 30 性格表，个体资质三项与技能四项按攻略原文录入，非官方图鉴数据。${s.alt ? '备选：' + s.alt + '。' : ''}`;
}
function reason(s, nature) {
  const n = NAT[nature];
  return `一手攻略推荐：${nature}（${LABEL[n.plus]}↑ ${LABEL[n.minus]}↓）· 个体资质 ${s.adds.map(k => LABEL[k]).join('/')} · 技能 ${s.skills.join('/')}。${s.alt ? '备选：' + s.alt + '。' : ''}`;
}
function setCfg(cfg, s, nature, label) {
  if (!cfg) return;
  const n = NAT[nature];
  cfg.nature = nature;
  cfg.plus = n.plus;
  cfg.minus = n.minus;
  cfg.adds = s.adds.slice();
  cfg.skills = s.skills.slice();
  cfg.tag = nature;
  if (label === 'pve') cfg.why = reason(s, nature);
  else cfg.role = reason(s, nature);
  if (label === 'pvp' && !cfg.name) cfg.name = `${nature}推荐配置`;
}
function setRank(list, nature, s, label) {
  if (!list || !list.length) return;
  const n = NAT[nature];
  const want = list.slice(0, 3);
  while (want.length < 3) want.push({ nature: null });
  want[0] = {
    nature, plus: n.plus, minus: n.minus,
    why: `${label}一手推荐性格 ${nature}（${LABEL[n.plus]}↑ ${LABEL[n.minus]}↓）。`
  };
  // 与 Top1 重复的条目换成同加项、不同减项的备选性格，保持 Top3 不重复
  for (let i = 1; i < want.length; i++) {
    if (want[i].nature !== nature) continue;
    const used = want.map(x => x.nature).filter(Boolean);
    const cand = NATURES.find(x => x.plus === n.plus && x.minus !== n.minus && !used.includes(x.name))
      || NATURES.find(x => x.minus === n.minus && !used.includes(x.name))
      || NATURES.find(x => !used.includes(x.name));
    want[i] = { nature: cand.name, plus: cand.plus, minus: cand.minus, why: `${LABEL[cand.plus]}↑ ${LABEL[cand.minus]}↓，次选方向。` };
  }
  for (let i = 0; i < 3; i++) {
    if (!want[i] || !want[i].nature || !NAT[want[i].nature]) {
      const used = want.map(x => x && x.nature).filter(Boolean);
      const cand = NATURES.find(x => !used.includes(x.name));
      want[i] = { nature: cand.name, plus: cand.plus, minus: cand.minus, why: `${LABEL[cand.plus]}↑ ${LABEL[cand.minus]}↓，备选方向。` };
    }
  }
  list.splice(0, list.length, ...want.slice(0, 3));
}

let changed = 0, formChanged = 0;
for (const [key, s] of Object.entries(CFG.lines)) {
  const file = path.join(ROOT, 'data', 'site', 'lines', key + '.json');
  if (!fs.existsSync(file)) { console.log('MISSING', key); continue; }
  const line = JSON.parse(fs.readFileSync(file, 'utf8'));
  const src = note(key);
  line.sourceNotePve = src;
  line.sourceNotePvp = src;

  if (line.pve) setCfg(line.pve, s, s.pve, 'pve');
  if (line.pvp && line.pvp.length) {
    setCfg(line.pvp[0], s, s.pvp, 'pvp');
    const n = NAT[s.pvp];
    line.pvp[0].blood = s.blood && s.blood.length ? s.blood.join('+') : line.pvp[0].blood;
    if (s.pvpNature) { line.pvp[0].plus = s.pvpNature.up; line.pvp[0].minus = s.pvpNature.down; }
  }
  if (line.natureRank) {
    setRank(line.natureRank.pve, s.pve, s, 'PVE');
    setRank(line.natureRank.pvp, s.pvp, s, 'PVP');
  }

  // 多形态线：形态专属配置技能同步一手推荐，个体资质按各自种族值排序推导
  for (const fm of (line.forms || [])) {
    const stats = parseFormStats(fm.stats);
    const fAdds = bestAdds(stats, s.pve === '开朗' ? 'spe' : NAT[s.pve].plus, NAT[s.pve].minus);
    if (fm.pve) {
      fm.pve.skills = s.skills.slice();
      if (fAdds) fm.pve.adds = fAdds;
      fm.pve.why = reason(s, s.pve) + (fAdds ? ` 形态资质按本形态种族值排序推导：${fAdds.map(k => LABEL[k]).join('/')}。` : '');
      formChanged++;
    }
    if (fm.pvp) {
      fm.pvp.skills = s.skills.slice();
      if (fAdds) fm.pvp.adds = fAdds;
      fm.pvp.role = reason(s, s.pvp) + (fAdds ? ` 形态资质按本形态种族值排序推导：${fAdds.map(k => LABEL[k]).join('/')}。` : '');
      fm.pvp.tag = s.pvp;
      formChanged++;
    }
    if (fm.natureRank) {
      setRank(fm.natureRank.pve, s.pve, s, 'PVE');
      setRank(fm.natureRank.pvp, s.pvp, s, 'PVP');
    }
  }

  fs.writeFileSync(file, JSON.stringify(line, null, 2) + '\n');
  changed++;
  console.log('OK', key, line.name, s.pve + '/' + s.pvp, s.skills.join('/'), 'blood=' + s.blood.join('+'));
}
console.log(`写入 ${changed} 条线、${formChanged} 套形态配置`);
