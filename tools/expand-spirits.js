/* 开发期工具：把 build/spirits_research.json 的精灵图鉴数据合并进 data/spirits.json。
 * 用法：
 *   node tools/expand-spirits.js          # 合并并写回（已有精灵按名称跳过，不改动精修数据）
 *   node tools/expand-spirits.js --check  # 只检查还差多少只，不写
 *
 * 说明：
 * - 数据来源为联网图鉴搜集（build/spirits_research.json，非官方），仅作演示数据。
 * - 已有精灵（按 name 匹配，含 s19 精修样板）一律保留，不会被覆盖。
 * - 种族值缺失的精灵用「同属性中位数 + 名称确定性扰动」补全，保证幂等且落在合理区间。
 * - 每只新精灵生成 3 个技能 + 推荐培养；profile / natureScores 由后续工具链生成。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SPIRITS = path.join(ROOT, 'data', 'spirits.json');
const RESEARCH = path.join(ROOT, 'build', 'spirits_research.json');
const AREAS = path.join(ROOT, 'data', 'areas.json');
const ARGS = process.argv.slice(2);
const CHECK = ARGS.includes('--check');

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
const LELEMENTS = ['草', '火', '水', '电', '冰', '地', '翼', '光', '恶', '龙', '虫', '萌', '普通'];

// 各属性通用技能名（演示文案），按主攻取向挑选物理/特殊
const SKILL_BASE = {
  草: ['飞叶快刀', '藤鞭', '光合作用'], 火: ['火花', '火焰旋涡', '热风'],
  水: ['水枪', '泡沫光线', '水之波纹'], 电: ['电光石火', '十万伏特', '电磁波'],
  冰: ['冰之砾', '冰冻光束', '冰雹'], 地: ['泥丸', '地震', '地裂'],
  翼: ['风刃', '空气切割', '羽翼齐飞'], 光: ['光能弹', '圣光冲击', '晨光'],
  恶: ['恶之波动', '咬碎', '欺诈'], 龙: ['龙息', '逆鳞', '龙之舞'],
  虫: ['虫咬', '虫袭', '吐丝'], 萌: ['萌化光线', '催眠粉', '甜甜香气'],
  普通: ['撞击', '影分身', '泰山压顶']
};
const NATURE_POOL = {
  atk: ['adamant', 'brave', 'lonely', 'naughty'],
  spa: ['modest', 'quiet', 'rash', 'mild'],
  spe: ['jolly', 'timid', 'hasty', 'naive'],
  def: ['impish', 'bold', 'relaxed', 'lax'],
  spd: ['calm', 'careful', 'sassy', 'gentle'],
  hp: ['bold', 'calm', 'impish', 'careful']
};

function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
function rnd(seed, i) { return ((hash(seed + '#' + i) % 1000) / 1000); }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function medianBaselines(all) {
  const by = {};
  LELEMENTS.forEach(e => by[e] = []);
  all.forEach(s => {
    const b = s.baseStats;
    if (b && STATS.every(k => typeof b[k] === 'number')) by[s.element].push(b);
  });
  const out = {};
  LELEMENTS.forEach(e => {
    const arr = by[e];
    if (!arr.length) { out[e] = { hp: 95, atk: 85, def: 85, spa: 85, spd: 85, spe: 80 }; return; }
    out[e] = {};
    STATS.forEach(k => {
      const vals = arr.map(b => b[k]).sort((a, c) => a - c);
      const mid = vals.length >> 1;
      out[e][k] = vals.length % 2 ? vals[mid] : Math.round((vals[mid - 1] + vals[mid]) / 2);
    });
  });
  return out;
}

function fillBase(sp, base, seed) {
  const b = Object.assign({}, sp.baseStats || {});
  STATS.forEach(k => {
    if (typeof b[k] !== 'number') {
      const jitter = Math.round((rnd(seed, k) - 0.5) * 24); // ±12
      b[k] = clamp(base[k] + jitter, 25, 180);
    }
  });
  return b;
}

function main() {
  const data = JSON.parse(fs.readFileSync(SPIRITS, 'utf8'));
  const research = JSON.parse(fs.readFileSync(RESEARCH, 'utf8'));
  const areas = JSON.parse(fs.readFileSync(AREAS, 'utf8'));
  const areaIds = (areas.areas || []).map(a => a.id);
  const existingNames = new Set(data.spirits.map(s => s.name));
  const base = medianBaselines(research.spirits);

  let nextNum = data.spirits.reduce((m, s) => Math.max(m, parseInt(String(s.id).replace(/\D/g, ''), 10) || 0), 0) + 1;
  const added = [];

  research.spirits.forEach(sp => {
    if (existingNames.has(sp.name)) return;
    const id = 's' + String(nextNum++).padStart(2, '0');
    const el = LELEMENTS.includes(sp.element) ? sp.element : '普通';
    const sub = (sp.subElement && LELEMENTS.includes(sp.subElement) && sp.subElement !== el) ? sp.subElement : null;
    const seed = sp.name;
    const bs = fillBase(sp, base[el], seed);
    const mainStat = STATS.slice().sort((a, c) => bs[c] - bs[a])[0];
    const isPhysical = (bs.atk + bs.spe) >= (bs.spa + bs.spd) ? '物理' : '特殊';
    const names = SKILL_BASE[el] || SKILL_BASE['普通'];
    const skills = [
      { id: 'k1', name: names[0], element: el, power: 40, type: isPhysical, learnLevel: 1, tag: '输出' },
      { id: 'k2', name: names[1], element: el, power: 65, type: isPhysical, learnLevel: 16, tag: '爆发' },
      { id: 'k3', name: names[2], element: el, power: 0, type: '变化', learnLevel: 24, tag: ['辅助', '回复', '强化', '干扰'][hash(seed) % 4] }
    ];
    const pool = NATURE_POOL[mainStat] || NATURE_POOL.atk;
    const nature = pool[hash(seed + 'n') % pool.length];
    const ev = {}; ev[mainStat] = 252; ev.spe = 252; ev.hp = 4;
    const areaId = areaIds[hash(seed + 'a') % areaIds.length];
    const growth = {}; STATS.forEach(k => growth[k] = Math.round(bs[k] / 10 * 10) / 10);

    const entry = {
      id, name: sp.name, aliases: [], element: el, subElement: sub,
      stage: 1, evolveLevel: null, evolveTo: null,
      baseStats: bs, growth, skills,
      recommendBuild: { nature, ev, skills: ['k1', 'k2'], note: '演示：' + LABEL[mainStat] + '流培养（图鉴批量生成）' },
      catchAreas: [areaId],
      flavor: el + '系精灵 · ' + (sub ? sub + '系副属性 · ' : '') + '非官方演示图鉴数据'
    };
    added.push(entry);
    existingNames.add(sp.name);
  });

  console.log('已有 ' + (data.spirits.length) + ' 只；研究数据 ' + research.spirits.length + ' 只；可新增 ' + added.length + ' 只');
  if (CHECK) { console.log('CHECK（未写入）'); return; }
  if (!added.length) { console.log('无新增，跳过写入'); return; }

  data.spirits = data.spirits.concat(added);
  data.disclaimer = '演示数据，非《洛克王国：世界》官方数据。精灵名称与属性参考公开图鉴资料，种族值（部分为同属性基线推演）、性格评分、技能效果、配招与血脉均为界面演示用示意值，请以游戏内实际数据为准。';
  fs.writeFileSync(SPIRITS, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log('已写入，图鉴合计 ' + data.spirits.length + ' 只');
}
main();
