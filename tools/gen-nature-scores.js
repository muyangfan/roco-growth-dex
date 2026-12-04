/* 开发期工具：生成 332 精灵 × 30 种《洛克王国：世界》手游性格的演示评分，写回 data/spirits.json
 * 用法：
 *   node tools/gen-nature-scores.js          # 生成并写回
 *   node tools/gen-nature-scores.js --check  # 只校验，不写
 *
 * 性格名称与增减方向按《洛克王国：世界》手游公开资料整理：
 * 30 种性格，全部「一项 +10%、一项 -10%」，没有中性性格；星级只放大增益侧。
 * 评分是「演示推导」，不是游戏官方数值，只用于界面排序参考。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'spirits.json');
const CHECK = process.argv.includes('--check');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
// 内部 key 与游戏面板一一对应：生命 / 物攻 / 物防 / 魔攻 / 魔防 / 速度
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };

// 手游 30 性格：[id, 名称, 增益属性, 减益属性]
const NATURES = [
  ['chenmo', '沉默', 'hp', 'atk'], ['youyu', '忧郁', 'hp', 'def'],
  ['pinghe', '平和', 'hp', 'spa'], ['cuxin', '粗心', 'hp', 'spd'],
  ['tashi', '踏实', 'hp', 'spe'],
  ['dadan', '大胆', 'atk', 'def'], ['guzhi', '固执', 'atk', 'spa'],
  ['tiaopi', '调皮', 'atk', 'spd'], ['yonggan', '勇敢', 'atk', 'spe'],
  ['chengqiang', '逞强', 'atk', 'hp'],
  ['congming', '聪明', 'spa', 'atk'], ['zhuanzhu', '专注', 'spa', 'def'],
  ['pianzhi', '偏执', 'spa', 'spd'], ['lengjing', '冷静', 'spa', 'spe'],
  ['lixing', '理性', 'spa', 'hp'],
  ['wenzhong', '稳重', 'def', 'atk'], ['tianzhen', '天真', 'def', 'spa'],
  ['lansan', '懒散', 'def', 'spd'], ['youxian', '悠闲', 'def', 'spe'],
  ['tanshuai', '坦率', 'def', 'hp'],
  ['jingti', '警惕', 'spd', 'atk'], ['wenshun', '温顺', 'spd', 'def'],
  ['haixiu', '害羞', 'spd', 'spa'], ['shenzhong', '慎重', 'spd', 'spe'],
  ['jiaolv', '焦虑', 'spd', 'hp'],
  ['danxiao', '胆小', 'spe', 'atk'], ['jizao', '急躁', 'spe', 'def'],
  ['kailang', '开朗', 'spe', 'spa'], ['mangzhuang', '莽撞', 'spe', 'spd'],
  ['reqing', '热情', 'spe', 'hp']
];

function modsOf(plus, minus) {
  const m = {};
  m[plus] = 1.1;
  m[minus] = 0.9;
  return m;
}
function noteOf(plus, minus) {
  return LABEL[plus] + ' +10%，' + LABEL[minus] + ' -10%';
}

/** 由精灵数据推导六维「重要性权重」（0~10）。 */
function weightsOf(sp) {
  const b = sp.baseStats || {};
  const ev = (sp.recommendBuild && sp.recommendBuild.ev) || {};
  const w = {};
  const maxBase = Math.max(...STATS.map(k => b[k] || 0), 1);
  STATS.forEach(k => { w[k] = (b[k] || 0) / maxBase * 8; });
  // 努力值投入是最强的定位信号：252 → +4，4 → +0.1
  STATS.forEach(k => { w[k] += (ev[k] || 0) / 252 * 4; });
  // 技能物/魔取向：只统计输出技能（power>0）
  const phys = (sp.skills || []).filter(s => s.power > 0 && /物理/.test(s.type || ''))
    .reduce((n, s) => n + s.power, 0);
  const magic = (sp.skills || []).filter(s => s.power > 0 && /特殊|魔法/.test(s.type || ''))
    .reduce((n, s) => n + s.power, 0);
  if (phys > magic) { w.atk += 2.5; w.spa -= 1.5; }
  else if (magic > phys) { w.spa += 2.5; w.atk -= 1.5; }
  // 辅助/回复技能多 → 耐久更重要
  const support = (sp.skills || []).filter(s => s.power === 0).length;
  if (support >= 2) { w.hp += 1.5; w.spd += 1; }
  STATS.forEach(k => { w[k] = Math.max(0, Math.min(10, w[k])); });
  return w;
}

/** 单个性格的评分。加成项命中努力值主投给大幅加权；减益落在主投项上重罚。 */
function scoreNature(w, evRank, plus, minus) {
  let s = 52 + 1.7 * w[plus] - 1.5 * w[minus];
  const pRank = evRank[plus] != null ? evRank[plus] : 99;
  const mRank = evRank[minus] != null ? evRank[minus] : 99;
  if (pRank === 0) s += 13;
  else if (pRank === 1) s += 6;
  else if (pRank === 2) s += 2;
  if (mRank === 0) s -= 13;
  else if (mRank === 1) s -= 6;
  else if (w[minus] < 3) s += 2; // 减掉的是低价值项 → 划算
  if (w[plus] > 8) s += 2;
  return Math.max(30, Math.min(99, Math.round(s)));
}

/** 努力值投入排名：返回 {statKey: 名次}，名次越小越核心。 */
function evRankOf(ev, w) {
  const keys = STATS.slice().sort((a, b) => {
    const d = (ev[b] || 0) - (ev[a] || 0);
    return d !== 0 ? d : w[b] - w[a];
  });
  const rank = {};
  keys.forEach((k, i) => { if ((ev[k] || 0) > 0) rank[k] = i; });
  return rank;
}

/** 按同一套评分规则求某只精灵的最优性格 id（迁移推荐性格用）。 */
function deriveBestNature(sp) {
  const w = weightsOf(sp);
  const evRank = evRankOf((sp.recommendBuild && sp.recommendBuild.ev) || {}, w);
  let best = NATURES[0][0], bestScore = -Infinity;
  NATURES.forEach(([id, , plus, minus]) => {
    const v = scoreNature(w, evRank, plus, minus);
    if (v > bestScore) { bestScore = v; best = id; }
  });
  return best;
}

function main() {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const errs = [];

  // 1. natures 规范到手游 30 种（保留 id 对应的显示名，其余字段一律重算）
  const oldById = {};
  (data.natures || []).forEach(n => { oldById[n.id] = n; });
  data.natures = NATURES.map(([id, name, plus, minus]) => ({
    id,
    name: oldById[id] && oldById[id].name ? oldById[id].name : name,
    plus, minus,
    mods: modsOf(plus, minus),
    note: noteOf(plus, minus)
  }));
  if (data.natures.length !== 30) errs.push('natures 数量不是 30');

  // 2. 生成评分，并强制 Top1 与 recommendBuild.nature 对齐
  data.natureScores = {};
  (data.spirits || []).forEach(sp => {
    const w = weightsOf(sp);
    const evRank = evRankOf((sp.recommendBuild && sp.recommendBuild.ev) || {}, w);
    const scores = {};
    NATURES.forEach(([id, , plus, minus]) => { scores[id] = scoreNature(w, evRank, plus, minus); });

    const ranked = NATURES.slice().sort((a, b) => scores[b[0]] - scores[a[0]] || NATURES.indexOf(a) - NATURES.indexOf(b));
    let top = ranked[0][0];
    const rec = sp.recommendBuild && sp.recommendBuild.nature;
    if (rec && scores[rec] != null && rec !== top) {
      scores[rec] = Math.min(99, Math.max(scores[top] + 1, scores[rec] + 6));
      top = rec;
    }
    data.natureScores[sp.id] = scores;
  });
  data.natureScoringNote = '演示评分：按《洛克王国：世界》手游 30 种性格的增益/减益规则，结合种族值、技能物魔取向、努力值投入与推荐定位离线推导（0-100），非游戏官方数值，仅供界面参考。';
  data.disclaimer = (data.disclaimer || '').replace(/性格名称为演示推导[^。]*。?/, '');
  data.disclaimer = (data.disclaimer || '').replace(/性格评分为演示推导[^。]*。?/, '');
  if (!/性格名称与增减按《洛克王国：世界》手游公开资料整理/.test(data.disclaimer)) {
    data.disclaimer += '性格名称与增减按《洛克王国：世界》手游公开资料整理，评分与具体数值为演示推导，非官方数值。';
  }

  // 3. 校验
  const nIds = data.natures.map(n => n.id);
  if (new Set(nIds).size !== 30) errs.push('性格 id 有重复');
  NATURES.forEach(([id, , plus, minus]) => {
    const n = data.natures.find(x => x.id === id);
    if (!n || n.plus !== plus || n.minus !== minus) errs.push('性格 ' + id + ' 的增减属性与手游规则不一致');
  });
  (data.spirits || []).forEach(sp => {
    const s = data.natureScores[sp.id] || {};
    nIds.forEach(id => {
      if (typeof s[id] !== 'number' || s[id] < 30 || s[id] > 99) errs.push(sp.id + ' 的 ' + id + ' 分数异常: ' + s[id]);
    });
    const ranked = nIds.slice().sort((a, b) => s[b] - s[a]);
    const rec = sp.recommendBuild && sp.recommendBuild.nature;
    if (ranked[0] !== rec) errs.push(sp.id + ' Top1=' + ranked[0] + ' 与推荐=' + rec + ' 不一致');
    ((sp.profile || {}).styles || []).forEach((st, i) => {
      if (!nIds.includes(st.nature)) errs.push(sp.id + ' styles[' + i + '] 性格 ' + st.nature + ' 不在手游 30 性格内');
    });
  });

  if (errs.length) {
    console.error('校验失败：\n' + errs.slice(0, 40).join('\n') + (errs.length > 40 ? '\n...共 ' + errs.length + ' 处' : ''));
    process.exit(1);
  }
  if (CHECK) {
    const disk = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (JSON.stringify(disk.natureScores) !== JSON.stringify(data.natureScores)) {
      console.error('natureScores 与生成结果不一致，请运行 node tools/gen-nature-scores.js');
      process.exit(1);
    }
    if ((disk.natures || []).length !== 30) {
      console.error('natures 不是 30 种');
      process.exit(1);
    }
    console.log('CHECK OK: ' + data.natures.length + ' 性格 / ' +
      (data.spirits.length * data.natures.length) + ' 评分 / Top1 全部对齐推荐');
    return;
  }

  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log('已写入 ' + FILE);
  console.log('精灵 ' + (data.spirits || []).length + ' 只 × 性格 ' + data.natures.length + ' 种 = ' +
    (data.spirits || []).length * data.natures.length + ' 条评分');
  const s19 = data.natureScores.s19;
  const top5 = nIds.slice().sort((a, b) => s19[b] - s19[a]).slice(0, 5)
    .map(id => id + '=' + s19[id]).join(' ');
  console.log('邪眼巨魔 Top5: ' + top5);
}

module.exports = { NATURES, STATS, LABEL, weightsOf, scoreNature, evRankOf, deriveBestNature };
if (require.main === module) main();
