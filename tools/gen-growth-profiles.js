/* 开发期工具：为精灵图鉴生成「多维成长攻略」演示字段（profile + 技能效果）。
 * 用法：
 *   node tools/gen-growth-profiles.js          # 生成并写回（已有 profile 会跳过，保留人工精修）
 *   node tools/gen-growth-profiles.js --check  # 只校验，不写
 *   node tools/gen-growth-profiles.js --force  # 强制覆盖所有 profile（含精修）
 *
 * 说明：
 * - profile 的所有文案都是「非官方演示数据」，依据种族值 / 技能取向 / 属性克制离线推导，
 *   仅用于界面效果展示。s19「邪眼巨魔」为人工精修样板，内容写死在 S19 常量中。
 * - 技能效果字段（effect/accuracy/pp/priority）就地补到 skills[]，作为界面解读的唯一数据源。
 * - 幂等：已存在且不 --force 的 profile 原样保留；技能字段缺失才补。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'data', 'spirits.json');
const ARGS = process.argv.slice(2);
const CHECK = ARGS.includes('--check');
const FORCE = ARGS.includes('--force');
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };

/* ---------- 演示用文案素材 ---------- */
const ELEMENT_NOTE = {
  光: '光系克制恶系、被龙系压制，面对龙系时注意换人。',
  火: '火系打击草/冰/虫，但被水/地/龙联防，避免硬拼水系。',
  水: '水系压制火/地，遇到草/电系应尽快换人。',
  草: '草系克水/地，怕火/冰/翼/虫，联防时需避开这些属性。',
  电: '电系覆盖面广，地面系完全免疫电系攻击。',
  冰: '冰系打击草/地/翼，但防守端弱点较多，注意站位。',
  地: '地系克火/电/草系输出位，被水系联防。',
  翼: '翼系克草/虫，怕电/冰，速攻向收益高。',
  光系: '光系打击面稳定。',
  恶: '恶系克萌系、被光系压制，面对光系技能要谨慎。',
  龙: '龙系打击面优秀，但被冰/萌系反制。',
  虫: '虫系克草系、被火/翼压制，适合针对草系阵容。',
  萌: '萌系克龙/地、被恶系压制。',
  普通: '普通系打击面中性，依赖技能效果。'
};

const TAG_EFFECT = {
  输出: '对目标造成稳定属性伤害，是常规输出手段。',
  爆发: '高威力招式，但 PP 较少，适合抓机会收割。',
  回复: '恢复自身或队友体力，提升续航。',
  辅助: '强化自身能力或提供增益，为后续输出铺路。',
  场地: '布置场地效果，持续影响全场数回合。',
  干扰: '干扰对手节奏，逼迫换人或限制行动。',
  防御: '提升防御能力或减免伤害，增强站场。',
  先手: '优先出手，适合抢节奏与补刀。',
  抗性: '抵抗特定属性伤害，针对性强。',
  反制: '针对对手行动做出反击，后手收益更高。',
  强化: '提升自身关键能力，越战越强。'
};

// 《洛克王国：世界》手游 30 性格（拼音 id → 中文名）
const NATURE_CN = {
  chenmo: '沉默', youyu: '忧郁', pinghe: '平和', cuxin: '粗心', tashi: '踏实',
  dadan: '大胆', guzhi: '固执', tiaopi: '调皮', yonggan: '勇敢', chengqiang: '逞强',
  congming: '聪明', zhuanzhu: '专注', pianzhi: '偏执', lengjing: '冷静', lixing: '理性',
  wenzhong: '稳重', tianzhen: '天真', lansan: '懒散', youxian: '悠闲', tanshuai: '坦率',
  jingti: '警惕', wenshun: '温顺', haixiu: '害羞', shenzhong: '慎重', jiaolv: '焦虑',
  danxiao: '胆小', jizao: '急躁', kailang: '开朗', mangzhuang: '莽撞', reqing: '热情'
};

/* ---------- 通用工具 ---------- */
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function sumEv(ev) { return STATS.reduce((n, k) => n + (ev[k] || 0), 0); }
function topStat(base) {
  return STATS.slice().sort((a, b) => (base[b] || 0) - (base[a] || 0))[0];
}

/** 依据种族值、EV 投入与技能取向推导定位标签与核心思路。
 *  EV 是最强的定位信号（玩家实际投入），种族值作基线，避免迪莫这类均衡精灵被误判为盾。 */
function roleOf(sp) {
  const b = sp.baseStats || {};
  const ev = (sp.recommendBuild && sp.recommendBuild.ev) || {};
  const bulk = (b.hp || 0) + (b.def || 0) + (b.spd || 0);
  const off = (b.atk || 0) + (b.spa || 0);
  const support = (sp.skills || []).filter(s => s.power === 0).length;
  const top = topStat(b);
  const evBulk = (ev.hp || 0) + (ev.def || 0) + (ev.spd || 0);
  const evOff = (ev.atk || 0) + (ev.spa || 0) + (ev.spe || 0);
  const evTop = STATS.slice().sort((a, c) => (ev[c] || 0) - (ev[a] || 0))[0];
  // 有 EV 投入时以 EV 为主信号
  if (sumEv(ev) > 0) {
    if (evBulk > evOff && support >= 1) return { key: 'support', role: '辅助 / 干扰手' };
    if (evBulk > evOff) return { key: 'wall', role: '耐久盾 / 联防核心' };
    if ((ev.spe || 0) >= 252) return { key: 'sweeper', role: '速攻输出手' };
    if (evTop === 'spa') return { key: 'special', role: '特攻输出手' };
    if (evTop === 'atk') return { key: 'physical', role: '物攻输出手' };
  }
  if (support >= 2 && bulk > off) return { key: 'support', role: '辅助 / 干扰手' };
  if (bulk > off * 1.35) return { key: 'wall', role: '耐久盾 / 联防核心' };
  if ((b.spe || 0) >= 80 && off > bulk) return { key: 'sweeper', role: '速攻输出手' };
  if (top === 'spa') return { key: 'special', role: '特攻输出手' };
  if (top === 'atk') return { key: 'physical', role: '物攻输出手' };
  if (top === 'spe') return { key: 'sweeper', role: '速攻先手' };
  return { key: 'balanced', role: '均衡成长' };
}

/** 技能效果字段补全（演示文案，按 tag 生成，可被精修覆盖）。 */
function fillSkillFields(sk, idx) {
  const out = Object.assign({}, sk);
  if (typeof out.effect !== 'string' || !out.effect) {
    out.effect = (TAG_EFFECT[out.tag] || '属性招式，效果为演示文案。');
  }
  if (typeof out.accuracy !== 'number' && out.accuracy !== null) {
    out.accuracy = out.type === '变化' ? null : (idx % 2 === 0 ? 100 : 95);
  }
  if (typeof out.pp !== 'number') {
    if (out.type === '变化') out.pp = 20;
    else if ((out.power || 0) >= 90) out.pp = 10;
    else if ((out.power || 0) >= 60) out.pp = 15;
    else out.pp = 25;
  }
  if (typeof out.priority !== 'number') {
    out.priority = out.tag === '先手' ? 1 : (out.tag === '爆发' ? -1 : 0);
  }
  return out;
}

/** 依据现有克制关系，挑一只队友：能打 sp 的弱点，且与自身属性互补。 */
function pickSynergy(sp, all, elementChart, exclude) {
  const weak = (elementChart[sp.element] || {}).weak || [];
  for (const w of weak) {
    const mate = all.find(t => t.id !== sp.id && !exclude.includes(t.id) &&
      ((elementChart[t.element] || {}).strong || []).includes(w));
    if (mate) return mate;
  }
  return all.find(t => t.id !== sp.id && !exclude.includes(t.id) && t.element !== sp.element) || all[0];
}

/** 为普通精灵生成默认 profile。 */
function deriveProfile(sp, all, elementChart) {
  const r = roleOf(sp);
  const rec = sp.recommendBuild || {};
  const ev = Object.assign({}, rec.ev || {});
  const elemNote = ELEMENT_NOTE[sp.element] || '';
  const subNote = sp.subElement ? (ELEMENT_NOTE[sp.subElement] || '') : '';
  const moves = (rec.skills || []).slice();
  if (moves.length < 2) moves.push('k1');
  const styleNature = rec.nature || 'guzhi';
  const styleName = (NATURE_CN[styleNature] || '推荐') + '流 · ' + r.role;

  // 备选流派：耐久型给速攻思路，输出型给稳健思路
  const altNature = r.key === 'wall' || r.key === 'support' ? 'guzhi' : 'wenzhong';
  const altEv = r.key === 'wall' || r.key === 'support'
    ? { atk: 252, hp: 252, spe: 4 }
    : { hp: 252, def: 252, spd: 4 };

  const pvpEv = Object.assign({}, ev);
  const pveEv = Object.assign({}, ev);
  if (sumEv(pveEv) === 0) { pveEv.atk = 252; pveEv.hp = 252; pveEv.spd = 4; }

  const mateA = pickSynergy(sp, all, elementChart, []);
  const mateB = pickSynergy(sp, all, elementChart, [mateA.id]);

  return {
    isDemo: true,
    role: r.role,
    roleSummary: (sp.flavor || sp.name) + '。核心思路是围绕「' + r.role + '」展开：' +
      (r.key === 'support' || r.key === 'wall'
        ? '先用变化技干扰或建立联防，再寻找反制机会，不必强求站场输出。'
        : '抓住属性克制窗口，用主力输出技快速建立优势，残局再考虑收割。') +
      (elemNote ? elemNote : '') + (subNote ? subNote : ''),
    styles: [
      {
        name: styleName,
        nature: styleNature,
        ev: ev,
        reason: rec.note || ('主投' + STATS.filter(k => (ev[k] || 0) >= 100).map(k => LABEL[k]).join('/') + '，契合精灵的' + r.role + '定位。'),
        tip: '性格与努力值互相配合，换性格前先确认 EV 是否仍匹配。'
      },
      {
        name: (NATURE_CN[altNature] || '备选') + ' · ' + (r.key === 'wall' ? '强攻补充' : '稳健站场'),
        nature: altNature,
        ev: altEv,
        reason: '备选思路，用于针对不同的对局节奏；数据为演示推导。',
        tip: '两套流派不要同时套用，按对手阵容择一。'
      }
    ],
    movesets: {
      pvp: { moves: moves.slice(), note: 'PVP 演示配招：以主力输出搭配变化技，注意先手与换人时机。' },
      pve: { moves: moves.slice().reverse(), note: 'PVE 演示配招：侧重稳定输出与续航，减少无效回合。' }
    },
    bloodline: {
      recommend: r.key === 'wall' || r.key === 'support' ? '坚韧血脉（偏耐久）' : '强攻血脉（偏输出）',
      alternatives: r.key === 'wall' || r.key === 'support' ? ['迅捷血脉（偏速度）'] : ['坚韧血脉（偏耐久）'],
      reason: '血脉为演示设定，仅用于展示界面效果，不影响真实游戏数值。'
    },
    trainingEV: {
      pvp: { ev: pvpEv, note: 'PVP 演示加点：优先保证核心输出或耐久，再补速度/血量。' },
      pve: { ev: pveEv, note: 'PVE 演示加点：偏向稳定清场，追求回合效率。' }
    },
    synergy: [
      { spiritId: mateA.id, why: '可针对本精灵的弱点属性，补足进攻盲区。' },
      { spiritId: mateB.id, why: '属性互补，适合与本精灵组成联防。' }
    ],
    tips: [
      '本页所有技能效果、血脉、配招均为非官方演示数据，仅用于界面展示。',
      elementChart && elemNote ? elemNote : '属性克制关系见下表，实战请以游戏内为准。',
      '性格评分 Top1 与「套用推荐培养」一致，可直接点击排行切换。'
    ]
  };
}

/* ---------- s19 精修样板（对照豆包截图，界面展示用演示数据） ---------- */
const S19 = {
  id: 's19',
  name: '邪眼巨魔',
  aliases: ['巨魔', '邪眼'],
  element: '恶',
  subElement: '虫',
  stage: 1,
  evolveLevel: null,
  evolveTo: null,
  baseStats: { hp: 95, atk: 68, def: 90, spa: 66, spd: 92, spe: 76 },
  growth: { hp: 9.5, atk: 6.8, def: 9, spa: 6.6, spd: 9.2, spe: 7.6 },
  skills: [
    {
      id: 'k1', name: '吓退', element: '恶', power: 0, type: '变化', learnLevel: 1, tag: '干扰',
      effect: '先手逼退对手，强制其换上另一只精灵，用来打断对方的强化或站场节奏。',
      accuracy: 100, pp: 20, priority: 1
    },
    {
      id: 'k2', name: '虫袭', element: '虫', power: 65, type: '物理', learnLevel: 12, tag: '输出',
      effect: '虫系物理攻击，针对草系效果拔群；面对火/翼系时伤害会被削减。',
      accuracy: 95, pp: 15, priority: 0
    },
    {
      id: 'k3', name: '呈光对决', element: '恶', power: 0, type: '变化', learnLevel: 26, tag: '场地',
      effect: '布置持续数回合的场地，期间提升队伍的续航与反制能力，适合配合干扰打法。',
      accuracy: null, pp: 10, priority: 0
    }
  ],
  recommendBuild: {
    nature: 'kailang',
    ev: { spe: 252, hp: 252, def: 4 },
    skills: ['k1', 'k3'],
    note: '演示：开朗速攻，用先手干扰掌控节奏'
  },
  catchAreas: ['a07'],
  flavor: '暗影与虫群交织的巨魔，擅长搅乱战局而非正面站桩（演示设定）',
  _profile: {
    isDemo: true,
    role: '血亲工具人 / 干扰辅助',
    roleSummary: '邪眼巨魔不是站场 C，而是靠先手干扰与场地续航帮队友创造机会的「血亲工具人」。' +
      '先用「吓退」打乱对手节奏，再铺「呈光对决」撑起队伍续航，最后视情况用「虫袭」补一点伤害。' +
      '核心是辅助队友，不要把它当主 C 硬拼。恶系克萌、虫系克草；面对光/火/翼系时要谨慎换人。',
    styles: [
      {
        name: '开朗速攻 · 先手干扰',
        nature: 'kailang',
        ev: { spe: 252, hp: 252, def: 4 },
        reason: '加速度抢先手，先把「吓退」打出去；剩余投入生命提升生存，保证能多次上场干扰。',
        tip: '先手是关键，速度不够就换保守打法。'
      },
      {
        name: '稳重双防 · 生命站场',
        nature: 'wenzhong',
        ev: { hp: 252, def: 128, spd: 128 },
        reason: '偏耐久的肉盾思路，靠生命与双防扛住伤害，持续铺场地辅助队友。',
        tip: '这套放弃先手，适合对手节奏偏慢的对局。'
      }
    ],
    movesets: {
      pvp: { moves: ['k1', 'k3', 'k2'], note: 'PVP：吓退先手打断 → 呈光对决续航 → 虫袭补伤害，主打干扰与节奏。' },
      pve: { moves: ['k2', 'k3', 'k1'], note: 'PVE：虫袭稳定输出 → 呈光对决续航 → 吓退处理麻烦对手。' }
    },
    bloodline: {
      recommend: '坚韧血脉（偏耐久）',
      alternatives: ['迅捷血脉（偏速度）'],
      reason: '作为工具人，活得更久比打得更疼更有价值；需要抢先手时可换迅捷血脉。'
    },
    trainingEV: {
      pvp: { ev: { spe: 252, hp: 252, def: 4 }, note: '开朗速攻：速度拉满抢先手，生命保证续航。' },
      pve: { ev: { hp: 252, def: 128, spd: 128 }, note: '平和肉：堆生命双防，减少回城补给次数。' }
    },
    synergy: [
      { spiritId: 's11', why: '魔力猫特攻强，能补足本精灵输出不足的短板。' },
      { spiritId: 's05', why: '火神可压制克制本精灵的草/虫系，形成属性互补。' }
    ],
    tips: [
      '定位是工具人：先干扰、再辅助，别急着让它打伤害。',
      '怕光/火/翼系，遇到这些属性尽早换人。',
      '血脉与技能效果为非官方演示设定，仅供界面展示。'
    ]
  }
};

/* ---------- 主流程 ---------- */
function main() {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const elementChart = data.elementChart || {};
  const errs = [];

  // 1. 确保 s19 存在（精修样板）
  let s19 = data.spirits.find(s => s.id === 's19');
  if (!s19) {
    s19 = Object.assign({}, S19);
    delete s19._profile; // 暂存字段稍后赋给 profile
    data.spirits.push(s19);
    console.log('已新增精修样板 s19 邪眼巨魔');
  }

  // 2. 遍历：补技能字段 + 生成 profile
  data.spirits.forEach(sp => {
    sp.skills = (sp.skills || []).map((sk, i) => fillSkillFields(sk, i));
    const refined = sp.id === 's19' ? S19._profile : null;
    if (!sp.profile || FORCE) {
      sp.profile = refined ? JSON.parse(JSON.stringify(refined)) : deriveProfile(sp, data.spirits, elementChart);
    }
    const p = sp.profile;
    if (!p || p.isDemo !== true) errs.push(sp.id + ' profile.isDemo 必须为 true');
    if (!p || typeof p.role !== 'string' || !p.role) errs.push(sp.id + ' profile.role 缺失');
    if (!p || !Array.isArray(p.styles) || !p.styles.length) errs.push(sp.id + ' profile.styles 缺失');
  });

  if (errs.length) {
    console.error('校验失败：\n' + errs.join('\n'));
    process.exit(1);
  }

  if (CHECK) {
    const missing = data.spirits.filter(s => !s.profile || !Array.isArray(s.profile.styles) || !s.profile.styles.length);
    if (missing.length) {
      console.error('CHECK 失败：缺少 profile 的精灵：' + missing.map(s => s.id).join(', '));
      process.exit(1);
    }
    console.log('CHECK OK: ' + data.spirits.length + ' 只精灵 profile 结构完整');
    return;
  }

  fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log('已写入 ' + FILE);
  console.log('精灵 ' + data.spirits.length + ' 只；profile 覆盖 ' + data.spirits.filter(s => s.profile).length + ' 只');
}

main();
