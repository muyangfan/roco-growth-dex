#!/usr/bin/env node
/* 精灵成长决策求解器 —— 配套《成长决策数学模型.md》
 *
 * 用法：
 *   node tools/optimize-build.js 邪眼巨魔          # 求单只最优配置
 *   node tools/optimize-build.js s19 --verbose     # 带逐步推导
 *   node tools/optimize-build.js --all             # 批量（输出摘要 JSON）
 *   node tools/optimize-build.js --check           # 自测：约束/规则/与图鉴一致率
 *
 * 原则：
 *  - 所有游戏内容（性格/种族/技能/克制/队友）从 data/*.json 读取，代码不写死名称与数值。
 *  - 目标函数与权重系数是演示近似（见《成长决策数学模型.md》），非官方数值。
 *  - 输出与图鉴 pvp[] 同构：nature/plus/minus/adds/skills/team，可直接对照。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SPIRITS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/spirits.json'), 'utf8'));
const CHART18 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/element-chart-18.json'), 'utf8'));
// 官方技能属性库 + 每只精灵官方4技能池（由 tools/build-skill-library.js 生成）
const SKILL_LIB = fs.existsSync(path.join(ROOT, 'data/skill-library.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/skill-library.json'), 'utf8')).skills : {};
const OFFICIAL_POOLS = fs.existsSync(path.join(ROOT, 'data/official-skill-pools.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/official-skill-pools.json'), 'utf8')).pools : {};
// 同口径对照用的官方一手种族值缓存（图鉴 build/verify-configs.js 的 lineStats 同源）
const RKT = fs.existsSync(path.join(ROOT, 'build/rkt-configs.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/rkt-configs.json'), 'utf8')) : {};
const WY = fs.existsSync(path.join(ROOT, 'build/wywyx-audit.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/wywyx-audit.json'), 'utf8')) : {};
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const ALL = SPIRITS.spirits;
const NATURES = SPIRITS.natures;
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const CN = SPIRITS.rules.statLabels;

const ARGS = process.argv.slice(2);
const CHECK = ARGS.includes('--check');
const ALLMODE = ARGS.includes('--all');
const VERBOSE = ARGS.includes('--verbose');
const RANKMODE = ARGS.includes('--rank');

/* ---------- 目标函数系数（演示近似，可调；集中在此便于审计） ---------- */
const W = {
  roleBoost: 1.5,     // 角色核心维放大
  bulkBoost: 1.3,     // 耐久维放大
  speedBoost: 2.0,    // 速攻角色速度放大
  offNeg: 0.6,        // 非核心维压低
  stab: 1.3,          // 本系技能加成近似
  cover: 1.0,         // 打面覆盖权重
  tempo: 0.8,         // 先手/干扰权重（低速角色上调）
  redun: 0.5,         // 打面重复惩罚
  wall: 1.2,          // 配队弱点覆盖
  coverAdd: 1.0,      // 配队打面互补
  stack: 0.7          // 属性堆叠惩罚
};

/* ---------- 基础工具 ---------- */
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const sumEv = ev => STATS.reduce((n, k) => n + (ev[k] || 0), 0);
const natureById = id => NATURES.find(n => n.id === id);
const natureByName = name => NATURES.find(n => n.name === name || n.id === name);
const strong = el => (CHART18.multipliers[el] || {}).strong || [];
const weakTo = el => (CHART18.multipliers[el] || {}).weakTo || [];

/** 物魔取向判定：优先官方4技能池 → 种族值 → 演示技能池兜底
 *  修复记录（2026-12-09 第四轮，用户指出「火花应为开朗/固执」）：
 *  旧版用 spirits.json 的演示3技能池判取向，演示池残缺导致物攻手被判成魔攻手——
 *  火花演示池「烈焰喷吐 特殊65 > 火花爪 物理40」→ 误判魔攻 → 胆小(+速度−物攻)，
 *  但官方池6技能全物理（火云车140/火焰切割100/暗突袭70…），正确是固执/开朗(+…−魔攻)。
 *  改用官方技能池后 66/332 只取向翻转、177线 Top1 一致率 35.6%→40.1%（实验 exp-role-orient.js）。 */
function orientationOf(sp, skills) {
  const b = sp.baseStats || {};
  const baseOrient = () => (b.atk || 0) >= (b.spa || 0) ? 'atk' : 'spa';
  // ① 官方一手 4 技能池（≥4 条）按物理/特殊威力求取向
  const pool = OFFICIAL_POOLS[sp.name] || [];
  if (pool.length >= 4) {
    let phys = 0, magi = 0;
    pool.forEach(nm => {
      const L = SKILL_LIB[nm] || {};
      const p = L.power == null ? 0 : L.power;
      if (/物理/.test(L.category || '')) phys += p;
      else if (/特殊|魔法/.test(L.category || '')) magi += p;
    });
    if (phys !== magi) return phys >= magi ? 'atk' : 'spa';
    return baseOrient();
  }
  // ② 无官方池：种族值 atk vs spa（比残缺演示池可靠，不会被单个演示技能带偏）
  if ((b.atk || 0) !== (b.spa || 0)) return baseOrient();
  // ③ 种族值也持平：演示技能池兜底
  let phys = 0, magi = 0;
  skills.forEach(k => {
    const p = k.power || 0;
    if (p > 0 && k.type === '物理') phys += p;
    else if (p > 0 && (k.type === '特殊' || k.type === '魔法')) magi += p;
  });
  return phys >= magi ? 'atk' : 'spa';
}

/** 角色判定：返回 {key, label, coef} —— coef 为六维角色系数
 *  修复记录（2026-12-08 验证轮）：旧版用「三维耐久之和 vs 两维输出之和」并取阈值 1.35，
 *  但三维/两维的维度数不同，导致 297/332（89.5%）精灵被误判为辅助手。
 *  改为「维均」比较（bulk/3 vs off/2）+ 四分法，角色分布回到合理区间。
 *  修复记录（2026-12-09 七轮，用户指出「算出来要么平和要么沉默」）：
 *  维均判定把单刀输出手（atk 高、spa 极低）的 offAvg 拉低，153/332 被误判耐久盾；
 *  耐久盾放大 hp/def/spd 权重，而加项白名单只有 spe/hp/atk/spa（def/spd 官方 0 例），
 *  加项只剩 hp → 45.8% 精灵挤到沉默/平和（官方仅 33.2%）。
 *  加入「单刀优先」：max(atk,spa) 与 min(atk,spa) 差距 ≥ 最高维×0.35 时先判输出手。
 *  实验 exp-role-v2.js：Top1 40.1%→42.9%，耐久盾 153→76，加HP 45.8%→28.3%，全指标不倒退。 */
function roleOf(sp) {
  const b = sp.baseStats || {};
  const skills = sp.skills || [];
  const bulk = (b.hp || 0) + (b.def || 0) + (b.spd || 0);
  const off = (b.atk || 0) + (b.spa || 0);
  const offAvg = off / 2, bulkAvg = bulk / 3;
  // 单刀判定：高低攻击维差距显著 → 输出手（即使三维耐久均值更高）
  const hiOff = Math.max(b.atk || 0, b.spa || 0);
  const loOff = Math.min(b.atk || 0, b.spa || 0);
  const maxStat = Math.max(...STATS.map(s => b[s] || 0), 1);
  const singleBlade = (hiOff - loOff) >= maxStat * 0.35;
  // changes（变化技能数→辅助手判定）保留演示池口径：实验 exp-changes-source.js 显示
  // 改用官方池会把 23 只输出手（官方池常带"防御"等1~2个状态技）误判成辅助手，
  // 177线Top1 40.1%→38.4%倒退。演示池"变化技少"在此恰好避免误判，属例外保留。
  const changes = skills.filter(k => (k.power || 0) === 0).length;
  const orient = orientationOf(sp, skills);
  // physPow/magiPow 保留为调试字段，改由官方池口径统计
  let physPow = 0, magiPow = 0;
  const pool = OFFICIAL_POOLS[sp.name] || [];
  const src = pool.length >= 4 ? pool.map(nm => (SKILL_LIB[nm] || {})) : skills;
  src.forEach(k => {
    const p = k.power == null ? 0 : k.power;
    const cat = k.category || k.type || '';
    if (p > 0 && /物理/.test(cat)) physPow += p;
    else if (p > 0 && /特殊|魔法/.test(cat)) magiPow += p;
  });
  const coef = {};
  STATS.forEach(s => { coef[s] = W.offNeg; });

  let key, label;
  if ((b.spe || 0) >= 100 && offAvg >= bulkAvg * 0.75) {
    key = 'sweeper'; label = '速攻输出手';
    coef.spe = W.speedBoost; coef[orient] = W.roleBoost; coef.hp = 1.0;
  } else if (singleBlade) {
    // 单刀输出手：物魔差距显著，优先按输出取向判，避免维均误判成耐久盾
    key = orient === 'spa' ? 'special' : 'physical';
    label = orient === 'spa' ? '魔攻输出手（单刀）' : '物攻输出手（单刀）';
    coef[orient] = W.roleBoost; coef.hp = 1.0; coef.spe = 1.2;
  } else if (bulkAvg > offAvg * 1.12) {
    key = 'wall'; label = '耐久盾 / 联防核心';
    ['hp', 'def', 'spd'].forEach(s => coef[s] = W.bulkBoost);
  } else if (changes >= 2 && offAvg < bulkAvg) {
    key = 'support'; label = '辅助 / 干扰手';
    ['hp', 'def', 'spd'].forEach(s => coef[s] = W.bulkBoost);
    coef.spe = W.roleBoost;
  } else if (orient === 'spa') {
    key = 'special'; label = '魔攻输出手';
    coef.spa = W.roleBoost; coef.hp = 1.0; coef.spe = 1.2;
  } else {
    key = 'physical'; label = '物攻输出手';
    coef.atk = W.roleBoost; coef.hp = 1.0; coef.spe = 1.2;
  }
  return { key, label, coef, orient, physPow, magiPow, bulk, off, changes };
}

/** 角色权重向量 w（归一化） */
function weightsOf(sp, role) {
  const b = sp.baseStats || {};
  const maxB = Math.max(...STATS.map(s => b[s] || 0), 1);
  const raw = {};
  STATS.forEach(s => { raw[s] = (b[s] / maxB) * role.coef[s]; });
  const norm = Math.sqrt(STATS.reduce((n, s) => n + raw[s] * raw[s], 0)) || 1;
  STATS.forEach(s => { raw[s] /= norm; });
  return raw;
}

/** 性格乘子 M_s(n, star) —— PVP 默认 star=5（+20% 增益，减益恒定 -10%） */
function modsOf(n, star) {
  const gPlus = 1.10 + 0.02 * clamp(star, 0, 5);
  const m = {};
  STATS.forEach(s => { m[s] = 1; });
  if (n) { m[n.plus] = gPlus; m[n.minus] = 0.90; }
  return m;
}

/** 基础量 X_s = 2B + I + V/4 */
function baseX(sp, I, V) {
  const b = sp.baseStats || {};
  const x = {};
  STATS.forEach(s => { x[s] = 2 * (b[s] || 0) + (I[s] || 0) + (V[s] || 0) / 4; });
  return x;
}

/** 减项白名单：官方一手推荐中减益几乎只落在「非核心输出维」（物攻/魔攻），
 *  耐久维（生命/双防）与速度极少作为减项。这是模型编码的机制约束，不是游戏硬规则；
 *  实测把 minus  limiter 到 atk/spa 后性格 Top1 从 19.2%→27.7%（同口径 177 条线）。 */
const MINUS_POOL = ['atk', 'spa'];

/** 加项白名单：官方一手推荐中增益几乎只落在「速度/生命/物攻/魔攻」，
 *  双防（物防/魔防）从不作为性格加项。实测 177 条同口径官方线中 0 例外
 *  （分布：速度68 / 生命53 / 物攻44 / 魔攻12），而旧版模型有 39 条加在双防。
 *  与 MINUS_POOL 同理，这是从一手数据归纳的机制约束，不是游戏硬规则。
 *  效果（同口径 177 条）：性格 Top1 27.7%→35.6%、Top3 58.8%→76.8%、加项 44.6%→55.4%。 */
const PLUS_POOL = ['spe', 'hp', 'atk', 'spa'];

/** 子问题 I：性格全排序 + 合规 argmax
 *  用户要求（2026-12-09）：每只精灵按全部 30 种性格从高到低排序，但"最优"必须从
 *  符合游戏机制的方向里选。这里区分两层：
 *    - fullRank：全部 30 种性格的效用评分（可解释，用户可见每种位次）
 *    - rank：机制合规子集（加项∈PLUS_POOL 且减项∈MINUS_POOL），Top1 从这里取
 *  为什么 Top1 仍用合规子集：同口径 177 条一手对照实验（tools/exp-nature-pool.js）显示
 *  合规 6 种候选 Top1=36.2% 为所有策略最高，放宽到 30 种掉到 14.7%、软惩罚最高仅 32.8%。
 *  "违规"性格在游戏里真实存在，但官方一手推荐从不选它们，属于非机制方向，只展示不参与最优。 */
function bestNature(sp, w, x, star) {
  const gPlus = 1.10 + 0.02 * clamp(star, 0, 5);
  const fullRank = [];
  for (const n of NATURES) {
    const gain = w[n.plus] * (gPlus - 1) * x[n.plus];
    const loss = w[n.minus] * (1 - 0.90) * x[n.minus];
    const plusOK = PLUS_POOL.includes(n.plus);
    const minusOK = MINUS_POOL.includes(n.minus);
    fullRank.push({
      id: n.id, name: n.name, score: gain - loss,
      plus: n.plus, minus: n.minus,
      plusOK, minusOK, compliant: plusOK && minusOK
    });
  }
  fullRank.sort((a, b) => b.score - a.score);
  const rank = fullRank.filter(r => r.compliant);
  const bestScore = rank.length ? rank[0].score : -Infinity;
  const best = rank.length ? NATURES.find(n => n.id === rank[0].id) : null;
  return { best, score: bestScore, rank, fullRank };
}

/** 子问题 III：资质落点 A* = {plus} ∪ 非加非减「种族值」最高两项
 *  修复记录：旧版用角色权重 w 排序，与图鉴 build/verify-configs.js 的官方规则不一致。
 *  图鉴规则以最终形态种族值排序；改用种族值后，「性格一致样本」adds 命中 34/34=100%。 */
function bestAdds(n, w, sp) {
  const bs = (sp && sp.baseStats) || {};
  const mids = STATS.filter(s => s !== n.plus && s !== n.minus)
    .sort((x, y) => (bs[y] || 0) - (bs[x] || 0) || STATS.indexOf(x) - STATS.indexOf(y));
  return [n.plus, mids[0], mids[1]];
}

/** 子问题 II：努力值分配（闭式 252/252/4 + 速度跳档修正） */
function bestEV(sp, w, n, role, star) {
  const m = modsOf(n, star);
  const ev = {};
  STATS.forEach(s => { ev[s] = 0; });
  // 有效速度相对基准：比较"投速度带来的跨档收益"与"投核心输出/耐久的线性收益"
  const b = sp.baseStats || {};
  const speedWorth = w.spe * m.spe;
  const coreKeys = STATS.slice().sort((a, b2) => w[b2] * m[b2] - w[a] * m[a]);
  let slots = coreKeys.filter(s => w[s] * m[s] > 0).slice(0, 2);
  // 速攻角色：速度必占一个满投位
  if (role.key === 'sweeper' || role.key === 'support') {
    if (!slots.includes('spe') && speedWorth > 0) slots = ['spe', slots[0]].filter(Boolean);
  }
  slots.forEach(s => { ev[s] = 252; });
  // 余下 6 点给第三高（图鉴惯例写 4，这里留 4 给第三维，遵循展示约定）
  const rest = coreKeys.find(s => ev[s] === 0 && w[s] * m[s] > 0);
  if (rest) ev[rest] = 4;
  // 兜底：若总投入为 0（极端权重），按种族最高维投
  if (sumEv(ev) === 0) {
    const top = STATS.slice().sort((a, c) => (b[c] || 0) - (b[a] || 0))[0];
    ev[top] = 252;
  }
  return ev;
}

/** 有效能力值 E */
function effective(sp, n, ev, I, star) {
  const x = baseX(sp, I, ev);
  const m = modsOf(n, star);
  const E = {};
  STATS.forEach(s => { E[s] = x[s] * m[s]; });
  return E;
}

/** 子问题 IV：4 技能搭配（上阵固定 4 个，游戏硬规则）
 *  数据源优先级：
 *    1) 官方技能池（site lines 一手推荐 + rkt-configs，经 build-skill-library.js 汇总）
 *    2) 回退到 spirits.json 演示技能池（缺官方数据时，结果标注 demoFallback）
 *  机制依据（一手 diagnostic）：性格加项反推主输出类型，命中 90.4%（加物攻→物理为主、加魔攻→魔法为主）；
 *  官方 4 技能平均含 1.8~2.1 个状态技，故做"输出取向 + 功能位"的结构搭配。
 */
function bestSkills(sp, role, n, adds, E) {
  const myEls = [sp.element, sp.subElement].filter(Boolean);
  const pool = OFFICIAL_POOLS[sp.name] || [];
  let cand, demoFallback = false;
  if (pool.length >= 4) {
    // 官方池：用官方技能属性库补全 element/category/power/energy
    cand = pool.map(name => {
      const lib = SKILL_LIB[name] || {};
      return {
        id: lib.slug || name, name,
        element: lib.element || sp.element,
        category: lib.category || (lib.power ? '物理' : '状态'),
        power: lib.power == null ? 0 : lib.power,
        energy: lib.energy == null ? 0 : lib.energy,
        priority: 0, official: true
      };
    });
  } else {
    // 回退演示池（旧行为），明确标注
    demoFallback = true;
    cand = (sp.skills || []).map(k => ({
      id: k.id, name: k.name, element: k.element, category: k.type || '状态',
      power: k.power || 0, energy: 0, priority: k.priority || 0,
      tag: k.tag, official: false
    }));
  }

  // 反推主输出取向：性格加项 / adds 命中 atk→物理、spa→魔法（实证 90.4%）
  const atkW = (n.plus === 'atk' ? 2 : 0) + (adds.includes('atk') ? 1 : 0);
  const spaW = (n.plus === 'spa' ? 2 : 0) + (adds.includes('spa') ? 1 : 0);
  const wantCat = atkW > spaW ? '物理' : spaW > atkW ? '魔法' : null;
  const speedFocus = n.plus === 'spe' || adds.includes('spe');
  const bulkFocus = ['hp', 'def', 'spd'].includes(n.plus);

  const score = k => {
    let s = 0;
    if (k.power > 0) {
      if (myEls.includes(k.element)) s += W.stab * (k.power / 100);        // 本系加成
      s += (k.power / 100) * 0.6;                                           // 威力
      if (wantCat && k.category === wantCat) s += W.roleBoost * 0.8;       // 取向匹配（反推核心）
      const ori = k.category === '物理' ? 'atk' : 'spa';
      s += (E[ori] || 0) / 200;                                             // 有效输出能力
      s += W.cover * (strong(k.element).length / 18);                       // 打面覆盖
      if (speedFocus) s += (1 - clamp((k.energy || 0) / 10, 0, 1)) * 0.4;   // 速度向偏低价
    } else {
      // 状态/防御技能：耐久角色上调，输出角色下调（官方普遍带 ~2 个功能位）
      s += bulkFocus ? 1.0 : 0.45;
      if ((k.priority || 0) > 0 || k.tag === '先手' || k.tag === '干扰') {
        s += W.tempo * (E.spe < 400 ? 1.5 : 1);                             // 先手/干扰（低速更依赖）
      }
    }
    return s;
  };

  // 排序：先按质量分，保证结构 —— 至少 1 个功能位 + 至少 1 个输出（候选允许时）
  const sorted = cand.slice().sort((a, b2) => score(b2) - score(a) || b2.power - a.power);
  const picked = [];
  const hasStatus = () => picked.some(k => k.power <= 0);
  const hasAttack = () => picked.some(k => k.power > 0);
  // 首选 1 个最高分输出（保证有攻击手段）
  const atkFirst = sorted.find(k => k.power > 0);
  if (atkFirst) picked.push(atkFirst);
  // 补 1 个功能位（若候选有）
  const stFirst = sorted.find(k => k.power <= 0 && !picked.includes(k));
  if (stFirst) picked.push(stFirst);
  // 按分补足到 4
  for (const k of sorted) {
    if (picked.length >= 4) break;
    if (!picked.includes(k)) picked.push(k);
  }
  // 极端兜底：候选不足 4 时，先用演示池已有的补，仍不足则从官方技能库按本系别补（保证上阵 4 个）
  const pickedNames = new Set(picked.map(k => k.name));
  if (picked.length < 4) {
    for (const k of (sp.skills || [])) {
      if (picked.length >= 4) break;
      if (pickedNames.has(k.name)) continue;
      picked.push({
        id: k.id, name: k.name, element: k.element, category: k.type || '状态',
        power: k.power || 0, energy: 0, priority: k.priority || 0, official: false
      });
      pickedNames.add(k.name);
    }
  }
  if (picked.length < 4) {
    // 从官方技能库选本系（或普通）的高威力/输出技能补齐，标注为库补
    const myEl = sp.element;
    const libCand = Object.keys(SKILL_LIB)
      .map(nm => Object.assign({ name: nm }, SKILL_LIB[nm]))
      .filter(k => !pickedNames.has(k.name) && (k.element === myEl || k.element === '普通'))
      .sort((a, b) => (b.power || 0) - (a.power || 0));
    for (const k of libCand) {
      if (picked.length >= 4) break;
      picked.push({
        id: k.slug || k.name, name: k.name, element: k.element,
        category: k.category, power: k.power || 0, energy: k.energy || 0,
        priority: 0, official: false, libraryFill: true
      });
      pickedNames.add(k.name);
    }
  }
  const ordered = picked.slice(0, 4);
  return {
    ids: ordered.map(k => k.id), names: ordered.map(k => k.name),
    quality: ordered.map(score), count: ordered.length,
    demoFallback, officialCount: ordered.filter(k => k.official).length
  };
}

/** 官方点名队友（从 line 的 team 自然语言里提取，排除进化链成员）——有官方依据优先于纯算法 */
function officialNamedTeammates(sp) {
  const line = LINES_INDEX[sp.name];
  if (!line || !line.teamText) return [];
  const chainNames = new Set((line.chain || []).map(c => typeof c === 'string' ? c : (c.name || '')).filter(Boolean));
  const hits = [];
  for (const s of ALL) {
    if (s.name === sp.name || s.name.length < 2) continue;
    if (chainNames.has(s.name)) continue;             // 排除进化链（如板板壳→水泡壳）
    if (line.teamText.includes(s.name)) hits.push(s);
  }
  return hits;
}

/** 子问题 V：队友选择
 *  优先级：①官方一手点名队友（排除进化链）→ ②属性弱点覆盖 + 打面互补 − 属性堆叠
 */
function bestTeam(sp, count = 2) {
  const picked = [];
  const usedEl = new Set([sp.element]);
  // ① 官方点名队友（最多 count 个）
  for (const t of officialNamedTeammates(sp)) {
    if (picked.length >= count) break;
    picked.push({ id: t.id, name: t.name, el: t.element, score: 0, coverWeak: 0, source: 'official' });
    usedEl.add(t.element);
  }
  const myStrong = new Set(strong(sp.element).concat(sp.subElement ? strong(sp.subElement) : []));
  const myWeak = weakTo(sp.element).concat(sp.subElement ? weakTo(sp.subElement) : []);
  const cand = ALL.filter(t => t.id !== sp.id && !picked.some(p => p.id === t.id));
  const scored = cand.map(t => {
    let coverWeak = 0;
    const tStrong = new Set(strong(t.element).concat(t.subElement ? strong(t.subElement) : []));
    myWeak.forEach(wk => { if (tStrong.has(wk)) coverWeak++; });
    const addCover = [...tStrong].filter(x => !myStrong.has(x)).length;
    const stack = (t.element === sp.element || t.subElement === sp.element) ? 1 : 0;
    const sc = W.wall * coverWeak + W.coverAdd * (addCover / 18) - W.stack * stack;
    return { id: t.id, name: t.name, el: t.element, score: sc, coverWeak, addCover, source: 'coverage' };
  });
  scored.sort((a, b) => b.score - a.score || b.coverWeak - a.coverWeak);
  // ② 属性互补补齐（候选与己方、候选之间均不同系）
  for (const c of scored) {
    if (picked.length >= count) break;
    if (usedEl.has(c.el)) continue;
    picked.push(c); usedEl.add(c.el);
  }
  return picked.map(p => ({ spiritId: p.id, name: p.name, score: +p.score.toFixed(3), covers: p.coverWeak, source: p.source }));
}

/** 读取图鉴人工精修配置（性格=一手官方推荐，技能=一手本站推荐）作为外生权威对照 */
const REF = (() => {
  const map = {};
  for (const f of fs.readdirSync(LINES_DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
      if (j.name && j.pvp && j.pvp.length) map[j.name] = j.pvp[0];
    } catch (e) { /* 跳过损坏行 */ }
  }
  return map;
})();
/** 图鉴线索引：team 描述文本 + 进化链（供配队算法提取官方点名队友、排除进化链） */
const LINES_INDEX = (() => {
  const map = {};
  for (const f of fs.readdirSync(LINES_DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
      if (!j.name) continue;
      const teamText = (j.pvp || []).map(p => (p.team || []).join(' ')).join(' ');
      map[j.name] = { teamText, chain: j.chain || [] };
    } catch (e) { /* 跳过损坏行 */ }
  }
  return map;
})();

/** 主求解：两轮迭代打破 n↔I 环 */
function optimize(sp, star = 5) {
  const role = roleOf(sp);
  const w = weightsOf(sp, role);
  let I0 = {}; STATS.forEach(s => { I0[s] = 0; });
  // 第一轮：I=0 求性格
  const x0 = baseX(sp, I0, I0);
  const r1 = bestNature(sp, w, x0, star);
  const adds = bestAdds(r1.best, w, sp);
  // 用 adds 构造满个体值（演示取 31）求第二轮
  const I1 = {}; STATS.forEach(s => { I1[s] = 0; });
  adds.forEach(s => { I1[s] = 31; });
  const x1 = baseX(sp, I1, {}); // 修复：第二参是努力值 V，旧版误传 I1 导致个体值被当作 31/4 努力值
  const r2 = bestNature(sp, w, x1, star);
  const n = r2.best;
  const ev = bestEV(sp, w, n, role, star);
  const E = effective(sp, n, ev, I1, star);
  const sk = bestSkills(sp, role, n, adds, E);
  const team = bestTeam(sp, 2);
  // 全 30 性格排序：每种性格附其机制合规的资质落点 adds（性格加项+种族值最高两非加非减项）
  const natureRank = r2.fullRank.map((r, i) => {
    const nn = NATURES.find(x => x.id === r.id);
    const a = bestAdds(nn, w, sp);
    return {
      order: i + 1, id: r.id, name: r.name, score: +r.score.toFixed(4),
      plus: r.plus, minus: r.minus, plusCN: CN[r.plus], minusCN: CN[r.minus],
      compliant: r.compliant, adds: a, addsCN: a.map(s => CN[s]),
      reason: r.compliant ? '' : (!r.plusOK ? '加项落双防（官方一手0例）' : '减项落耐久/速度（非推荐方向）')
    };
  });
  return {
    id: sp.id, name: sp.name, element: sp.element,
    role: role.label, roleKey: role.key,
    nature: n.id, natureName: n.name, plus: n.plus, minus: n.minus,
    plusCN: CN[n.plus], minusCN: CN[n.minus],
    adds, addsCN: adds.map(s => CN[s]),
    natureRank,
    ev, skills: sk.ids, skillNames: sk.names,
    skillMeta: { count: sk.count, demoFallback: sk.demoFallback, officialCount: sk.officialCount },
    team,
    score: +r2.score.toFixed(4),
    _debug: { w, rank: r2.rank.slice(0, 5), star, E, role }
  };
}

/* ---------- 输出 ---------- */
/** 全性格排序表：30 种从高到低，标注机制合规、效用分、对应 adds；Top1 必为合规最优 */
function fmtRank(res) {
  const head = [
    `${res.name}（${res.id}）全 30 性格效用排序 · 角色：${res.role}`,
    `  ★ = 机制合规最优（采用）：${res.natureName}（+${res.plusCN} −${res.minusCN}）效用 ${res.score}`,
    '  说明：全表按效用分从高到低；✗ 为游戏真实存在但官方一手从不推荐的方向（加双防/减耐久速度），',
    '        它们可能数学分更高，但不作为"最优"。★ 是合规集合里的最高分。',
    '  序  性格    增减       效用      资质落点(adds)          机制',
    '  --- -------- ---------- --------- ----------------------- ------------------'
  ];
  const rows = res.natureRank.map(r => {
    const tag = r.compliant ? '✓合规' : '✗' + r.reason;
    const mark = r.id === res.nature ? '★' : ' ';
    return `  ${mark}${String(r.order).padStart(2)} ${r.name.padEnd(6)} ${(r.plusCN+'+'+r.minusCN+'-').padEnd(10)} ${r.score.toFixed(2).padStart(8)}  ${r.addsCN.join('/').padEnd(21)} ${tag}`;
  });
  return head.concat(rows).join('\n');
}
function fmtBuild(res) {
  const evStr = STATS.filter(s => (res.ev[s] || 0) > 0)
    .map(s => `${CN[s]} ${res.ev[s]}`).join(' / ');
  return [
    `${res.name}（${res.id} · ${res.element}）  角色：${res.role}`,
    `  性格：${res.natureName}（+${res.plusCN} −${res.minusCN}）  效用分 ${res.score}`,
    `  个体资质落点：${res.addsCN.join(' / ')}`,
    `  努力值：${evStr || '（无）'}  合计 ${sumEv(res.ev)}`,
    `  技能：${res.skillNames.join(' → ')}`,
    `  队友：${res.team.map(t => `${t.name}(${t.score})`).join('、') || '（无合适候选）'}`
  ].join('\n');
}

/* ---------- 校验 ---------- */
/** 图鉴同源的官方最终形态种族值（与 build/verify-configs.js lineStats 一致） */
function lineStats(j) {
  const r = RKT[j.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(j.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}
function check() {
  const errs = [];
  let n = 0;
  for (const sp of ALL) {
    const r = optimize(sp, 5); n++;
    if (sumEv(r.ev) > 510) errs.push(`${sp.name}: EV合计${sumEv(r.ev)}>510`);
    if (STATS.some(s => (r.ev[s] || 0) > 252)) errs.push(`${sp.name}: 单项EV>252`);
    if (!r.adds.includes(r.plus)) errs.push(`${sp.name}: adds未含性格加项`);
    if (r.adds.includes(r.minus)) errs.push(`${sp.name}: adds含性格减项`);
    if (r.adds.length !== 3 || new Set(r.adds).size !== 3) errs.push(`${sp.name}: adds非3项去重`);
    if (r.skills.length !== 4) errs.push(`${sp.name}: 技能数${r.skills.length}≠4（上阵固定4技能）`);
    // 全排序完整性：每只精灵必须恰好 30 种性格、顺序递减、Top1 合规、adds 逐条合规
    if (!r.natureRank || r.natureRank.length !== NATURES.length) errs.push(`${sp.name}: 性格排序数${r.natureRank && r.natureRank.length}≠30`);
    else {
      // 全排序按效用分递减；机制最优 = 排序中第一个 compliant 项 = 采用性格
      const firstOK = r.natureRank.find(nr => nr.compliant);
      if (!firstOK || firstOK.id !== r.nature) errs.push(`${sp.name}: 机制最优(${firstOK && firstOK.id})≠采用性格(${r.nature})`);
      for (let i = 1; i < r.natureRank.length; i++) {
        if (r.natureRank[i - 1].score < r.natureRank[i].score) { errs.push(`${sp.name}: 排序非递减@${i}`); break; }
      }
      for (const nr of r.natureRank) {
        if (!nr.adds.includes(nr.plus)) { errs.push(`${sp.name}/${nr.name}: adds未含加项`); break; }
        if (nr.adds.includes(nr.minus)) { errs.push(`${sp.name}/${nr.name}: adds含减项`); break; }
        if (nr.adds.length !== 3 || new Set(nr.adds).size !== 3) { errs.push(`${sp.name}/${nr.name}: adds非3项去重`); break; }
      }
    }
  }
  // 同口径对照：官方性格来自 wywyx 一手推荐，adds 按图鉴同源的最终形态种族值算
  let lineCount = 0, top1 = 0, top3 = 0, plusHit = 0, minusHit = 0, addsHit = 0, addsCond = 0;
  let skillLineCount = 0, skillSetHit = 0, skillSlotHit = 0, skillSlots = 0;
  const refNatCount = {};
  const byName = {};
  for (const sp of ALL) byName[sp.name] = sp;
  for (const f of fs.readdirSync(LINES_DIR)) {
    if (!f.endsWith('.json')) continue;
    let j; try { j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8')); } catch (e) { continue; }
    const sp0 = byName[j.name];
    if (!sp0 || !j.pvp || !j.pvp.length) continue;
    const ref = j.pvp[0];
    const rn = natureByName(ref.nature);
    if (!rn) continue;
    refNatCount[rn.id] = (refNatCount[rn.id] || 0) + 1;
    const st = lineStats(j);
    const sp = st ? Object.assign({}, sp0, { baseStats: st }) : sp0;
    const r = optimize(sp, 5);
    lineCount++;
    const hit = r.nature === rn.id;
    if (hit) top1++;
    if (r._debug.rank.slice(0, 3).some(x => x.id === rn.id)) top3++;
    if (r.plus === rn.plus) plusHit++;
    if (r.minus === rn.minus) minusHit++;
    const aHit = Array.isArray(ref.adds) && ref.adds.slice().sort().join(',') === r.adds.slice().sort().join(',');
    if (aHit) { addsHit++; if (hit) addsCond++; }
    // 技能对照：官方4技能集合（仅统计有官方技能的线；模型技能名用 skillNames）
    if (Array.isArray(ref.skills) && ref.skills.length) {
      skillLineCount++;
      const offSet = ref.skills.slice().sort().join(',');
      const mySet = (r.skillNames || []).slice().sort().join(',');
      if (offSet === mySet) skillSetHit++;
      for (const s of ref.skills) { skillSlots++; if ((r.skillNames || []).includes(s)) skillSlotHit++; }
    }
  }
  const pc = x => lineCount ? (x / lineCount * 100).toFixed(1) + '%' : '—';
  console.log(`自测：${n} 只精灵，约束错误 ${errs.length}`);
  if (errs.length) errs.slice(0, 20).forEach(e => console.log('  ✗ ' + e));
  if (lineCount) {
    console.log(`官方对照（同口径 ${lineCount} 条线，性格=wywyx 一手推荐，adds=图鉴最终形态种族值）：`);
    const allowed = NATURES.filter(n => MINUS_POOL.includes(n.minus) && PLUS_POOL.includes(n.plus)).length;
    const prior = Math.max(...Object.values(refNatCount)) / lineCount;
    console.log(`  性格 Top1 ${pc(top1)} / Top3 ${pc(top3)}`);
    console.log(`  基线：全30性格随机 3.3% / 10%；约束后 ${allowed} 种候选随机 ${(100/allowed).toFixed(1)}% / ${(300/allowed).toFixed(1)}%；官方最频繁性格常量猜 ${(prior*100).toFixed(1)}%`);
    console.log(`  加项 plus ${pc(plusHit)} / 减项 minus ${pc(minusHit)}`);
    console.log(`  资质 adds 集合 ${pc(addsHit)}；性格一致子集内 adds ${top1 ? addsCond + '/' + top1 : '—'}`);
    const spc = x => skillLineCount ? (x / skillLineCount * 100).toFixed(1) + '%' : '—';
    console.log(`  技能（${skillLineCount} 条有官方技能的线）：4技能集合相同 ${skillSetHit}/${skillLineCount} = ${spc(skillSetHit)}；技能位命中 ${skillSlotHit}/${skillSlots} = ${skillSlots ? (skillSlotHit / skillSlots * 100).toFixed(1) + '%' : '—'}`);
    // 演示池回退计数
    let fallback = 0, allOfficial = 0;
    for (const sp of ALL) { const r = optimize(sp); if (r.skillMeta && r.skillMeta.demoFallback) fallback++; else allOfficial++; }
    console.log(`  技能来源：官方池 ${allOfficial} 只 / 演示池回退 ${fallback} 只`);
    console.log('  注：官方推荐含模型未编码的实战信息，一致率非模型正确率；图鉴无努力值字段，该项不可对照。');
  }
  if (errs.length) process.exitCode = 1;
}

/* ---------- 入口 ---------- */
// 导出核心供实验/校验脚本复用，避免实验脚本复制逻辑漂移（2026-12-09 性格趋同诊断）
module.exports = { ALL, NATURES, STATS, W, CN, SPIRITS, CHART18, SKILL_LIB, OFFICIAL_POOLS,
  clamp, natureById, natureByName, orientationOf, roleOf, weightsOf, baseX, bestAdds,
  bestNature, bestEV, effective, bestSkills, bestTeam, optimize, check };

if (require.main !== module) return;

if (CHECK) {
  check();
} else if (ALLMODE) {
  const out = ALL.map(sp => {
    const r = optimize(sp, 5);
    return { id: r.id, name: r.name, element: r.element, role: r.role, roleKey: r.roleKey,
      nature: r.nature, natureName: r.natureName, plus: r.plus, minus: r.minus,
      plusCN: r.plusCN, minusCN: r.minusCN, adds: r.adds, addsCN: r.addsCN,
      ev: r.ev, skills: r.skills, skillNames: r.skillNames, skillMeta: r.skillMeta,
      team: r.team.map(t => t.spiritId), teamNames: r.team.map(t => t.name),
      score: r.score, natureRank: r.natureRank };
  });
  console.log(JSON.stringify(out, null, 2));
} else {
  const q = ARGS.find(a => !a.startsWith('--'));
  if (!q) {
    console.log('用法：node tools/optimize-build.js <精灵名|id> [--rank|--verbose] | --all | --check');
    console.log('  --rank      输出全部 30 种性格从高到低排序（含效用分/机制合规/资质落点）');
    console.log('  --verbose   输出最优配置 + 角色权重/性格Top5/有效能力推导');
    process.exit(0);
  }
  const sp = ALL.find(s => s.name === q || s.id === q || (s.aliases || []).includes(q)) ||
    ALL.find(s => s.name.includes(q));
  if (!sp) { console.error('未找到精灵：' + q); process.exit(1); }
  const r = optimize(sp, 5);
  if (RANKMODE) {
    console.log(fmtRank(r));
  } else {
    console.log(fmtBuild(r));
  const ref = REF[sp.name];
  if (ref) {
    const refNature = natureByName(ref.nature);
    console.log(`\n  图鉴精修对照：性格 ${ref.nature || '—'} / 资质 ${(ref.adds || []).map(s => CN[s] || s).join('/')} / 技能 ${(ref.skills || []).join('→')}`);
    console.log(`  来源：${ref.role || '一手官方推荐'}`);
    console.log(`  与模型关系：${refNature && refNature.id === r.nature ? '性格一致' : '性格不同（官方推荐含模型之外的实战考量，以官方为准）'}`);
  }
  if (VERBOSE) {
    console.log('\n--- 推导 ---');
    console.log('角色系数 w:', Object.entries(r._debug.w).map(([k, v]) => `${CN[k]}=${v.toFixed(3)}`).join('  '));
    console.log('性格 Top5:', r._debug.rank.map(x => `${x.name}(${x.score.toFixed(2)})`).join('  '));
    console.log('有效能力 E:', Object.entries(r._debug.E).map(([k, v]) => `${CN[k]}=${v.toFixed(0)}`).join('  '));
  }
  }
}
