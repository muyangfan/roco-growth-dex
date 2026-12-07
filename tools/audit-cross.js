/* 交叉审计：官方推荐性格 vs 本地 natureRank（集合匹配 + 六维逻辑） */
const fs = require('fs');
const path = require('path');
const audit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'build', 'wywyx-audit.json'), 'utf8'));
const dir = path.join(__dirname, '..', 'data', 'site', 'lines');

const noToLine = {};
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  (d.chain || []).forEach(c => {
    const m = c.no && c.no.match(/NO\.(\d+)/);
    if (m) noToLine[parseInt(m[1])] = { key: d.key, name: d.name, line: d };
  });
});

let okCount = 0;
const orderDiff = [];
const trueBad = [];
Object.keys(audit).map(Number).sort((a, b) => a - b).forEach(no => {
  const a = audit[no];
  const entry = noToLine[no];
  if (!entry) return;
  const official = a.natures;
  const oursPve = (entry.line.natureRank?.pve || []).map(n => n.nature);
  const oursPvp = (entry.line.natureRank?.pvp || []).map(n => n.nature);
  const oursNotInOfficial = oursPve.filter(n => !official.includes(n));
  const orderDiffFlag = official[0] !== oursPve[0];
  if (oursNotInOfficial.length === 0) {
    okCount++;
    if (orderDiffFlag) orderDiff.push({ no, name: entry.name, official: official.join('/'), ours: oursPve.join('/') });
  } else {
    trueBad.push({ no, name: entry.name, official: official.join('/'), ours: oursPve.join('/'), oursPvp: oursPvp.join('/'), stats: a.stats });
  }
});
console.log('Top3 全部在官方列表内: ' + okCount);
console.log('仅顺序差异: ' + orderDiff.length);
console.log('真正不匹配: ' + trueBad.length);
console.log();
console.log('=== 真正不匹配清单 ===');
trueBad.forEach(x => {
  const s = x.stats;
  const statStr = s ? '生命' + s.hp + '/物攻' + s.atk + '/魔攻' + s.spa + '/物防' + s.def + '/魔防' + s.spd + '/速度' + s.spe : '';
  console.log('NO.' + String(x.no).padStart(3, '0') + ' ' + x.name + ': 官方[' + x.official + '] 我们PVE[' + x.ours + '] PVP[' + x.oursPvp + '] ' + statStr);
});
