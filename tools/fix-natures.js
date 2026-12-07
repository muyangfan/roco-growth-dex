/* 批量对齐 v2：官方推荐 Top1 + 同步 adds + 去重 */
const fs = require('fs');
const path = require('path');
const audit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'build', 'wywyx-audit.json'), 'utf8'));
const dir = path.join(__dirname, '..', 'data', 'site', 'lines');

const NATURE_MAP = {
  '沉默': ['hp', 'atk'], '忧郁': ['hp', 'def'], '平和': ['hp', 'spa'], '粗心': ['hp', 'spd'], '踏实': ['hp', 'spe'],
  '大胆': ['atk', 'hp'], '固执': ['atk', 'spa'], '调皮': ['atk', 'spd'], '勇敢': ['atk', 'spe'], '逞强': ['atk', 'def'],
  '聪明': ['spa', 'atk'], '专注': ['spa', 'def'], '偏执': ['spa', 'spd'], '冷静': ['spa', 'spe'], '理性': ['spa', 'hp'],
  '稳重': ['def', 'atk'], '天真': ['def', 'spa'], '懒散': ['def', 'spd'], '悠闲': ['def', 'spe'], '坦率': ['def', 'hp'],
  '警惕': ['spd', 'atk'], '温顺': ['spd', 'def'], '害羞': ['spd', 'spa'], '慎重': ['spd', 'spe'], '焦虑': ['spd', 'hp'],
  '胆小': ['spe', 'atk'], '急躁': ['spe', 'def'], '开朗': ['spe', 'spa'], '莽撞': ['spe', 'spd'], '热情': ['spe', 'hp']
};
const STAT_NAMES = { hp: '生命', atk: '物攻', spa: '魔攻', def: '物防', spd: '魔防', spe: '速度' };

const noToLine = {};
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  (d.chain || []).forEach(c => {
    const m = c.no && c.no.match(/NO\.(\d+)/);
    if (m) noToLine[parseInt(m[1])] = { key: d.key, line: d, file: f };
  });
});

function pickAdds(plus, minus, s) {
  // 随机加成落点：除 plus/minus 外挑最高的两项
  const pool = Object.entries(s).filter(([k]) => k !== plus && k !== minus)
    .sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k);
  return pool.length >= 3 ? pool : [plus, ...pool].slice(0, 3);
}

let fixed = 0;
Object.keys(audit).map(Number).sort((a, b) => a - b).forEach(no => {
  const a = audit[no];
  const entry = noToLine[no];
  if (!entry || !a.stats || !a.natures.length) return;
  const d = entry.line;
  if (!d.natureRank) return;
  const official = a.natures;
  const s = a.stats;
  const sorted = Object.entries(s).sort((x, y) => y[1] - x[1]);
  const topStat = sorted[0][0], secondStat = sorted[1][0];

  ['pve', 'pvp'].forEach(scene => {
    const rank = d.natureRank[scene];
    if (!rank || !rank.length) return;
    const top1 = rank[0];
    const inOfficial = official.includes(top1.nature);
    const plusMatchesTop = top1.plus === topStat || top1.plus === secondStat;
    if (inOfficial || plusMatchesTop) return;

    const bestOfficial = official.find(n => {
      const [plus] = NATURE_MAP[n];
      return plus === topStat || plus === secondStat;
    }) || official[0];
    if (top1.nature === bestOfficial) return;
    const [plus, minus] = NATURE_MAP[bestOfficial];

    // 重建 Top3：官方推荐优先 + 原列表里不与官方重复的补充
    const kept = rank.filter(n => n.nature !== top1.nature && !official.includes(n.nature)).slice(0, 2);
    const newRank = [{ nature: bestOfficial, plus, minus, why: '官方图鉴推荐（' + STAT_NAMES[plus] + '↑' + STAT_NAMES[minus] + '↓），六维最高 ' + STAT_NAMES[topStat] + '/' + STAT_NAMES[secondStat] }];
    official.slice(1).forEach(n => { if (newRank.length < 3 && !newRank.some(x => x.nature === n)) {
      const [p, m] = NATURE_MAP[n];
      newRank.push({ nature: n, plus: p, minus: m, why: '官方图鉴备选推荐' });
    }});
    kept.forEach(n => { if (newRank.length < 3) newRank.push(n); });
    d.natureRank[scene] = newRank.slice(0, 3);
    fixed++;
  });

  // 同步 pve/pvp 配置性格 + adds
  if (d.natureRank.pve?.[0] && d.pve) {
    const t = d.natureRank.pve[0];
    d.pve.nature = t.nature; d.pve.plus = t.plus; d.pve.minus = t.minus;
    d.pve.adds = pickAdds(t.plus, t.minus, s);
  }
  if (d.natureRank.pvp?.[0] && d.pvp?.[0]) {
    const t = d.natureRank.pvp[0];
    d.pvp[0].nature = t.nature; d.pvp[0].plus = t.plus; d.pvp[0].minus = t.minus;
    d.pvp[0].adds = pickAdds(t.plus, t.minus, s);
  }
  fs.writeFileSync(path.join(dir, entry.file), JSON.stringify(d, null, 2) + '\n');
});

console.log('修复条数: ' + fixed);
