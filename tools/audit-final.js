/* 精准审计：只标记真问题——我们的 Top1 既不在官方推荐列表，又与六维最高项矛盾 */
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

const noToLine = {};
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  (d.chain || []).forEach(c => {
    const m = c.no && c.no.match(/NO\.(\d+)/);
    if (m) noToLine[parseInt(m[1])] = { key: d.key, name: d.name, line: d };
  });
});

const STAT_NAMES = { hp: '生命', atk: '物攻', spa: '魔攻', def: '物防', spd: '魔防', spe: '速度' };

const realBad = [];
let checked = 0;
Object.keys(audit).map(Number).sort((a, b) => a - b).forEach(no => {
  const a = audit[no];
  const entry = noToLine[no];
  if (!entry || !a.stats) return;
  checked++;
  const official = a.natures;
  const s = a.stats;
  // 六维排序
  const sorted = Object.entries(s).sort((x, y) => y[1] - x[1]);
  const topStat = sorted[0][0]; // 最高项
  const secondStat = sorted[1][0];

  ['pve', 'pvp'].forEach(scene => {
    const top1 = entry.line.natureRank?.[scene]?.[0];
    if (!top1) return;
    const inOfficial = official.includes(top1.nature);
    const plusMatchesTop = top1.plus === topStat || top1.plus === secondStat;
    // 真问题：不在官方列表 且 加项不是六维前二
    if (!inOfficial && !plusMatchesTop) {
      realBad.push({
        no, name: entry.name, scene,
        ours: top1.nature + '(' + STAT_NAMES[top1.plus] + '↑' + STAT_NAMES[top1.minus] + '↓)',
        official: official.join('/'),
        stats: '生命' + s.hp + '/物攻' + s.atk + '/魔攻' + s.spa + '/物防' + s.def + '/魔防' + s.spd + '/速度' + s.spe,
        topStats: STAT_NAMES[topStat] + '(' + sorted[0][1] + ')/' + STAT_NAMES[secondStat] + '(' + sorted[1][1] + ')'
      });
    }
  });
});

console.log('检查 ' + checked + ' 只精灵（有官方数据）');
console.log('真问题（Top1 不在官方列表 且 加项非六维前二）: ' + realBad.length);
console.log();
realBad.forEach(x => {
  console.log('NO.' + String(x.no).padStart(3, '0') + ' ' + x.name + ' [' + x.scene.toUpperCase() + ']');
  console.log('   我们: ' + x.ours + ' | 官方: ' + x.official);
  console.log('   六维: ' + x.stats + ' | 最高: ' + x.topStats);
});
