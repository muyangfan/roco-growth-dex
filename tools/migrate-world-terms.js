/* 一次性迁移：把演示数据从页游 25 性格体系对齐到《洛克王国：世界》手游术语。
 *  - 性格：25 种（含中性）→ 手游 30 种（全部一增一减）
 *  - 属性：生命 / 物攻 / 物防 / 魔攻 / 魔防 / 速度（内部 key 不变）
 *  - 培养：天赋 IV → 个体值 / 天分，EV → 努力值
 * 幂等：重复运行不会重复改写结果。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { NATURES, deriveBestNature } = require('./gen-nature-scores');

const FILE = path.join(__dirname, '..', 'data', 'spirits.json');
const IDS = new Set(NATURES.map(n => n[0]));
const CN = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };

// 旧页游性格 → 手游性格（按「增益 / 减益」语义等价迁移，用于备选流派）
const LEGACY = {
  hardy: 'tashi', docile: 'pinghe', serious: 'chenmo', bashful: 'cuxin', quirky: 'tiaopi',
  adamant: 'guzhi', lonely: 'dadan', brave: 'yonggan', naughty: 'tiaopi',
  bold: 'wenzhong', impish: 'tianzhen', lax: 'lansan', relaxed: 'youxian',
  modest: 'congming', mild: 'zhuanzhu', rash: 'pianzhi', quiet: 'lengjing',
  calm: 'jingti', gentle: 'wenshun', careful: 'haixiu', sassy: 'jiaolv',
  timid: 'danxiao', hasty: 'jizao', jolly: 'kailang', naive: 'mangzhuang'
};

function bestFor(sp, ev) {
  const probe = Object.assign({}, sp, { recommendBuild: Object.assign({}, sp.recommendBuild || {}, { ev }) });
  return deriveBestNature(probe);
}
function fixText(s) {
  return String(s == null ? '' : s)
    .replace(/特攻/g, '魔攻').replace(/特防/g, '魔防')
    .replace(/攻击/g, '物攻').replace(/防御/g, '物防')
    .replace(/精力/g, '生命')
    .replace(/天赋\s*IV/g, '个体值').replace(/\bIV\b/g, '个体值')
    .replace(/\bEV\b/g, '努力值').replace(/努力值\s*EV/g, '努力值')
    .replace(/配招/g, '技能搭配')
    .replace(/性格评分/g, '性格适配');
}

function main() {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));

  // 1. natures 全量替换（字段以 gen-nature-scores 的规则为准）
  const oldById = {};
  (data.natures || []).forEach(n => { oldById[n.id] = n; });
  data.natures = NATURES.map(([id, name, plus, minus]) => ({
    id,
    name: (oldById[id] && oldById[id].name) || name,
    plus, minus,
    mods: { [plus]: 1.1, [minus]: 0.9 },
    note: CN[plus] + ' +10%，' + CN[minus] + ' -10%'
  }));

  // 2. 每只精灵重算推荐性格，流派同步迁移
  let changed = 0;
  data.spirits.forEach(sp => {
    const rec = sp.recommendBuild || (sp.recommendBuild = {});
    let main = sp.id === 's19' ? 'kailang' : bestFor(sp, rec.ev || {});
    if (!IDS.has(main)) main = 'guzhi';
    if (rec.nature !== main) { rec.nature = main; changed++; }
    if (rec.note) rec.note = fixText(rec.note);

    const styles = (sp.profile || {}).styles || [];
    styles.forEach((st, i) => {
      const migrated = sp.id === 's19' && i === 1
        ? 'wenzhong'
        : (i === 0 ? main : (IDS.has(st.nature) ? st.nature : (LEGACY[st.nature] || bestFor(sp, st.ev || {}))));
      st.nature = migrated;
      if (st.name) st.name = fixText(st.name);
      if (st.reason) st.reason = fixText(st.reason);
      if (st.tip) st.tip = fixText(st.tip);
    });

    const p = sp.profile;
    if (p) {
      if (p.roleSummary) p.roleSummary = fixText(p.roleSummary);
      if (p.movesets) Object.keys(p.movesets).forEach(k => {
        const m = p.movesets[k];
        if (m && m.note) m.note = fixText(m.note);
      });
      if (p.trainingEV) Object.keys(p.trainingEV).forEach(k => {
        const m = p.trainingEV[k];
        if (m && m.note) m.note = fixText(m.note);
      });
      (p.synergy || []).forEach(sy => { if (sy.why) sy.why = fixText(sy.why); });
      (p.tips || []).forEach((t, i) => { p.tips[i] = fixText(t); });
    }
    (sp.skills || []).forEach(sk => { if (sk.effect) sk.effect = fixText(sk.effect); });
  });

  // 3. 规则文案：手游能力值口径
  data.rules = Object.assign({}, data.rules, {
    talentRange: [0, 31],
    evCap: 510,
    evPerStat: 252,
    maxLevel: 100,
    statLabels: { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' },
    formulaNote: '演示近似式：生命≈(种族值×2+个体值+努力值/4)×等级/100+等级+10；其余≈(种族值×2+个体值+努力值/4)×性格修正×等级/100+5。性格增益随星级提高，减益固定 -10%。'
  });

  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log('迁移完成：' + data.natures.length + ' 种手游性格，' + data.spirits.length + ' 只精灵，' + changed + ' 个推荐性格被重算');
}

main();
