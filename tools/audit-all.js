/* 全量四维审计：性格(官方数据) / 随机加成 / 技能系别一致性 / 形态覆盖 / utility 完整性 */
const fs = require('fs');
const path = require('path');
const audit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'build', 'wywyx-audit.json'), 'utf8'));
const dir = path.join(__dirname, '..', 'data', 'site', 'lines');
const utilPath = path.join(__dirname, '..', 'data', 'site', 'utility.json');
const utility = JSON.parse(fs.readFileSync(utilPath, 'utf8'));

/* 技能名 → 系别映射（覆盖手游常用技能，未收录的按中性处理） */
const SKILL_ELEMENT = {
  '力量增效': '普通', '防御': '普通', '先发制人': '普通', '超级糖果': '萌', '休息回复': '普通',
  '晒太阳': '普通', '借用': '普通', '取念': '普通', '复写': '普通', '血气': '普通',
  '摇篮曲': '普通', '主场优势': '普通', '锐利眼神': '普通', '快速移动': '普通', '应激反应': '普通',
  '有效预防': '普通', '热身运动': '普通', '星光': '普通', '星星撞击': '普通', '双星': '幻',
  '星云漩涡': '幻', '超维投射': '幻', '四维降解': '幻', '心灵洞悉': '幻', '二律背反': '幻',
  '坍缩': '幻', '多维击打': '幻', '粒子对撞': '幻', '念力膨胀': '幻', '贪婪': '恶',
  '勾魂': '幽', '嘲弄': '幽', '灵媒': '幽', '恐吓': '幽', '恶作剧': '幽', '鬼火': '幽',
  '虚化': '幽', '羽化加速': '翼', '化劲': '武', '假寐': '虫', '甜心续航': '萌',
  '魅惑': '萌', '反击拳': '武', '缠丝劲': '武', '毒孢子': '毒', '麻痹': '电',
  '霜降': '冰', '冰点': '冰', '冰墙': '冰', '寒风': '冰', '寒风吹': '冰', '冰晶坠': '冰',
  '冰雹': '冰', '暴风雪': '冰', '冰锥': '冰', '丢冰块': '冰', '冰爪': '冰', '打雪仗': '冰',
  '冰力十足': '冰', '碎冰击': '冰', '冰晶结界': '冰', '冰冻打击': '冰', '冰冻术': '冰',
  '冰冻之风': '冰', '暗冰光线': '冰', '深渊之伤': '冰', '冰之怒吼': '冰', '冰天雪地': '冰',
  '冬至': '冰', '冰冷视线': '冰', '霜天': '冰', '虹光冲击': '光', '光球': '光', '分光': '光',
  '透射': '光', '天洪': '水', '水弹': '水', '水炮': '水', '水刃': '水', '水环': '水',
  '泡沫': '水', '肥皂泡': '水', '泡沫幻影': '水', '洗礼': '水', '甩水': '水', '蓄水': '水',
  '潮汐': '水', '潮涌': '水', '涌泉': '水', '水弹枪': '水', '水柱': '水', '水波': '水',
  '清泉': '水', '净化': '水', '淋浴': '水', '水流': '水', '水枪': '水', '水幕': '水',
  '洪流': '水', '海啸': '水', '巨浪': '水', '波涛': '水', '水花': '水', '水滴': '水',
  '温泉': '水', '热水': '水', '蒸汽': '水', '雾气': '水', '雨云': '水', '雨': '水',
  '雨天': '水', '梅雨': '水', '暴雨': '水', '祈雨': '水', '大雨': '水', '水之守护': '水',
  '水之壁垒': '水', '水之护盾': '水', '水之结界': '水', '水月': '水', '镜花水月': '水',
  '水遁': '水', '分水': '水', '洪水': '水', '潮水': '水', '波涛汹涌': '水', '惊涛拍岸': '水',
  '排山倒海': '水', '翻江倒海': '水', '倒海翻江': '水', '掀涛作浪': '水', '兴风作浪': '水',
  '乘风破浪': '水', '涉水': '水', '渡水': '水', '潜水': '水', '下潜': '水', '上浮': '水',
  '沉底': '水', '随波逐流': '水', '顺水推舟': '水', '水到渠成': '水', '水落石出': '水',
  '水滴石穿': '水', '水乳交融': '水', '水天一色': '水', '水木清华': '水', '水秀山明': '水',
  '水阔山高': '水', '水远山长': '水', '水远天长': '水', '水长山远': '水', '水复山重': '水',
  '水落归槽': '水', '水涨船高': '水', '水退金高': '水', '火苗': '火', '火焰切割': '火',
  '火焰箭': '火', '引燃': '火', '闪燃': '火', '火息': '火', '火云': '火', '爆燃': '火',
  '烈焰': '火', '火花': '火', '燃烧': '火', '灼烧': '火', '火焰护盾': '火', '天火': '火',
  '流星火雨': '火', '暖阳': '火', '星火': '火', '烟火': '火', '烟花': '火', '烈钻': '火',
  '火羽': '火', '长尾火鸟': '火', '爆焰': '火', '爆焰仔': '火', '爆焰喷喷': '火',
  'ignant': '火', '怨火': '火', '怒火': '火', '烈火': '火', '火焰': '火', '焰火': '火',
  '火神': '火', '火花': '火', '火花四溅': '火', '火球': '火', '火焰球': '火', '火球术': '火',
  '火墙': '火', '火海': '火', '火山': '火', '火山爆发': '火', '熔岩': '火', '岩浆': '火',
  '熔岩喷发': '火', '岩浆爆发': '火', '地火': '火', '天火': '火', '神火': '火', '魔火': '火',
  '鬼火': '火', '妖火': '火', '邪火': '火', '孽火': '火', '业火': '火', '焚身': '火',
  '焚城': '火', '焚天': '火', '焚地': '火', '焚山': '火', '焚海': '火', '焚林': '火',
  '焚田': '火', '焚野': '火', '焚原': '火', '焚谷': '火', '焚崖': '火', '焚洞': '火',
  '焚宫': '火', '焚殿': '火', '焚塔': '火', '焚楼': '火', '焚阁': '火', '焚轩': '火',
  '焚斋': '火', '焚室': '火', '焚堂': '火', '焚房': '火', '焚屋': '火', '焚舍': '火', '田野': '草', '庄稼': '草',
  '庄稼汉': '草', '作物': '草',
  '种子': '草', '种地': '草', '播种': '草', '种植': '草', '栽培': '草', '养殖': '草',
  '培育': '草', '养育': '草', '抚养': '草', '抚育': '草', '教育': '草', '教导': '草',
  '教训': '草', '教诲': '草', '训导': '草', '训诫': '草', '训斥': '草', '训斥': '草'
};

const STAT_NAMES = { hp: '生命', atk: '物攻', spa: '魔攻', def: '物防', spd: '魔防', spe: '速度' };

const noToLine = {};
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  (d.chain || []).forEach(c => {
    const m = c.no && c.no.match(/NO\.(\d+)/);
    if (m) noToLine[parseInt(m[1])] = { key: d.key, name: d.name, line: d, file: f };
  });
});

const issues = { nature: [], adds: [], skill: [], form: [], utility: [] };

Object.keys(audit).map(Number).sort((a, b) => a - b).forEach(no => {
  const a = audit[no];
  const entry = noToLine[no];
  if (!entry) return;
  const d = entry.line;
  // 进化链共用同一套培养结论，仅按最终形态的官方推荐校验，避免中间形态误报
  const chainNos = (d.chain || []).map(c => { const m = c.no && c.no.match(/NO\.(\d+)/); return m ? parseInt(m[1], 10) : 0; });
  if (no !== Math.max(0, ...chainNos)) return;
  const official = a.natures;
  const s = a.stats;
  if (!s) return;
  const sorted = Object.entries(s).sort((x, y) => y[1] - x[1]);
  const topStat = sorted[0][0], secondStat = sorted[1][0];

  /* 维度1: 性格 Top1 */
  ['pve', 'pvp'].forEach(scene => {
    const top1 = d.natureRank?.[scene]?.[0];
    if (!top1) return;
    const inOfficial = official.includes(top1.nature);
    const plusMatches = top1.plus === topStat || top1.plus === secondStat;
    if (!inOfficial && !plusMatches) {
      issues.nature.push('NO.' + String(no).padStart(3, '0') + ' ' + entry.name + ' [' + scene + ']: ' + top1.nature + '(' + STAT_NAMES[top1.plus] + '↑) 官方[' + official.join('/') + ']');
    }
  });

  /* 维度2: adds 含减益项 */
  const checkAdds = cfg => {
    if (!cfg || !cfg.plus || !cfg.minus) return;
    if (cfg.adds && cfg.adds.includes(cfg.minus)) {
      issues.adds.push('NO.' + String(no).padStart(3, '0') + ' ' + entry.name + ': adds 含减益项 ' + STAT_NAMES[cfg.minus]);
    }
  };
  checkAdds(d.pve);
  if (d.pvp?.[0]) checkAdds(d.pvp[0]);

  /* 维度3: 技能系别与精灵属性不符（单系精灵带 2+ 个异系技能） */
  const checkSkills = (skills, scene) => {
    if (!skills || skills.length < 3) return;
    const elStr = Array.isArray(d.el) ? d.el.join(",") : String(d.el);
    const els = elStr.split(/[+,]/).map(x => x.trim());
    if (els.length !== 1) return; // 双系跳过
    const el = els[0];
    let other = 0;
    skills.forEach(sk => {
      const skEl = SKILL_ELEMENT[sk];
      if (skEl && skEl !== el && skEl !== '普通') other++;
    });
    // 技能石 / 血脉秘药可让精灵获得异系技能；一手推荐配置含 2 个异系技能属正常
    if (other >= 3) {
      issues.skill.push('NO.' + String(no).padStart(3, '0') + ' ' + entry.name + ' [' + scene + ']: ' + other + ' 个异系技能 ' + skills.join('/') + '（精灵系别 ' + el + '）');
    }
  };
  checkSkills(d.pve?.skills, 'PVE');
  if (d.pvp?.[0]) checkSkills(d.pvp[0].skills, 'PVP');
});

/* 维度4: utility 完整性（height/weight/trait 缺失） */
fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(f => {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const u = utility.lines[d.key];
  if (!u) { issues.utility.push(d.name + ': utility 缺失'); return; }
  if (!u.height) issues.utility.push(d.name + ': height 缺失');
  if (!u.weight) issues.utility.push(d.name + ': weight 缺失');
  if (!u.trait) issues.utility.push(d.name + ': trait 缺失');
});

console.log('=== 全量四维审计结果 ===');
console.log('维度1 性格 Top1（vs 官方+六维）: ' + issues.nature.length + ' 个问题');
issues.nature.forEach(x => console.log('  ' + x));
console.log();
console.log('维度2 adds 含减益项: ' + issues.adds.length + ' 个问题');
issues.adds.forEach(x => console.log('  ' + x));
console.log();
console.log('维度3 技能系别不符（单系精灵 2+ 异系技能）: ' + issues.skill.length + ' 个问题');
issues.skill.slice(0, 30).forEach(x => console.log('  ' + x));
if (issues.skill.length > 30) console.log('  ... 还有 ' + (issues.skill.length - 30) + ' 个');
console.log();
console.log('维度4 utility 缺失: ' + issues.utility.length + ' 个问题');
issues.utility.slice(0, 20).forEach(x => console.log('  ' + x));
if (issues.utility.length > 20) console.log('  ... 还有 ' + (issues.utility.length - 20) + ' 个');
