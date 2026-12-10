/* 实验：角色判定规则对比 v2 —— 修复"输出手被误判耐久盾→性格趋同平和/沉默"
 *
 * 现状根因：roleOf 用 bulkAvg(hp/def/spd 三维均) > offAvg(atk/spa 两维均)*1.12 判耐久盾。
 * 单刀输出手（atk 高、spa 极低）offAvg 被拉低，bulkAvg 占优 → 误判耐久盾。
 * 耐久盾权重放大 hp/def/spd，但加项白名单只有 spe/hp/atk/spa（def/spd 官方0例），
 * 于是加项只剩 hp → 全部挤到沉默(+hp-atk)/平和(+hp-spa)。
 *
 * 本实验只替换 roleOf，其余决策链复用 optimize-build.js 真实函数，评估：
 *   - 177 条同口径官方线 Top1 一致率
 *   - 全 332 只性格分布（加HP占比 = 趋同度指标）
 *
 * 用法：node tools/exp-role-v2.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('./optimize-build.js');
const { ALL, NATURES, STATS, W } = M;
const ROOT = path.join(__dirname, '..');
const RKT = fs.existsSync(path.join(ROOT, 'build/rkt-configs.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/rkt-configs.json'), 'utf8')) : {};
const WY = fs.existsSync(path.join(ROOT, 'build/wywyx-audit.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/wywyx-audit.json'), 'utf8')) : {};
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const HP_NATURES = new Set(['chenmo', 'pinghe', 'cuxin', 'tashi']);

function lineStats(j) {
  const r = RKT[j.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(j.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}

/* ---------- 候选角色判定规则 ---------- */
function mkCoef(key, orient) {
  const coef = {}; STATS.forEach(s => coef[s] = W.offNeg);
  if (key === 'sweeper') { coef.spe = W.speedBoost; coef[orient] = W.roleBoost; coef.hp = 1.0; }
  else if (key === 'wall') { ['hp', 'def', 'spd'].forEach(s => coef[s] = W.bulkBoost); }
  else if (key === 'support') { ['hp', 'def', 'spd'].forEach(s => coef[s] = W.bulkBoost); coef.spe = W.roleBoost; }
  else if (key === 'special') { coef.spa = W.roleBoost; coef.hp = 1.0; coef.spe = 1.2; }
  else { coef.atk = W.roleBoost; coef.hp = 1.0; coef.spe = 1.2; }
  return coef;
}

// 规则1：现状（维均）
function roleCurrent(sp) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const bulk = (b.hp||0)+(b.def||0)+(b.spd||0), off = (b.atk||0)+(b.spa||0);
  const offAvg = off/2, bulkAvg = bulk/3;
  const changes = skills.filter(k=>(k.power||0)===0).length;
  const orient = M.orientationOf(sp, skills);
  let key;
  if((b.spe||0)>=100 && offAvg>=bulkAvg*0.75) key='sweeper';
  else if(bulkAvg>offAvg*1.12) key='wall';
  else if(changes>=2&&offAvg<bulkAvg) key='support';
  else key = orient==='spa'?'special':'physical';
  return { key, label:key, roleKey:key, coef:mkCoef(key,orient), orient };
}

// 规则2：长板优先——六维最高维决定角色
function roleLongest(sp) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const orient = M.orientationOf(sp, skills);
  const maxStat = Math.max(...STATS.map(s=>b[s]||0));
  const longest = STATS.filter(s=>(b[s]||0)===maxStat)[0];
  const offAvg=((b.atk||0)+(b.spa||0))/2, bulkAvg=((b.hp||0)+(b.def||0)+(b.spd||0))/3;
  const changes = skills.filter(k=>(k.power||0)===0).length;
  let key;
  if (longest==='spe' || ((b.spe||0)>=100 && offAvg>=bulkAvg*0.7)) key='sweeper';
  else if (longest==='atk') key='physical';
  else if (longest==='spa') key='special';
  else if (changes>=2 && offAvg<bulkAvg) key='support';
  else key='wall';
  return { key, label:key, roleKey:key, coef:mkCoef(key,orient), orient };
}

// 规则3：单刀优先——物魔差距明显时先判输出手（即使耐久维更高）
function roleSingleBlade(sp, ratio) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const orient = M.orientationOf(sp, skills);
  const offAvg=((b.atk||0)+(b.spa||0))/2, bulkAvg=((b.hp||0)+(b.def||0)+(b.spd||0))/3;
  const changes = skills.filter(k=>(k.power||0)===0).length;
  const hi = Math.max(b.atk||0, b.spa||0), lo = Math.min(b.atk||0, b.spa||0);
  const maxStat = Math.max(...STATS.map(s=>b[s]||0));
  const singleBlade = (hi-lo) >= maxStat*ratio; // 单刀：高低攻击维差距超过阈值
  let key;
  if((b.spe||0)>=100 && offAvg>=bulkAvg*0.75) key='sweeper';
  else if(singleBlade) key = orient==='spa'?'special':'physical';
  else if(bulkAvg>offAvg*1.12) key='wall';
  else if(changes>=2&&offAvg<bulkAvg) key='support';
  else key = orient==='spa'?'special':'physical';
  return { key, label:key, roleKey:key, coef:mkCoef(key,orient), orient };
}

// 规则4：输出维达标——max(atk,spa) 达到 max(hp,def,spd) 的一定比例即判输出手
function roleOutputFloor(sp, ratio) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const orient = M.orientationOf(sp, skills);
  const offAvg=((b.atk||0)+(b.spa||0))/2, bulkAvg=((b.hp||0)+(b.def||0)+(b.spd||0))/3;
  const changes = skills.filter(k=>(k.power||0)===0).length;
  const hiOff = Math.max(b.atk||0,b.spa||0), hiBulk = Math.max(b.hp||0,b.def||0,b.spd||0);
  let key;
  if((b.spe||0)>=100 && offAvg>=bulkAvg*0.75) key='sweeper';
  else if(hiOff >= hiBulk*ratio) key = orient==='spa'?'special':'physical';
  else if(bulkAvg>offAvg*1.12) key='wall';
  else if(changes>=2&&offAvg<bulkAvg) key='support';
  else key = orient==='spa'?'special':'physical';
  return { key, label:key, roleKey:key, coef:mkCoef(key,orient), orient };
}

/* ---------- 用指定 roleOf 跑完整决策链（其余复用真实函数） ---------- */
function optimizeWith(sp, roleFn, star = 5) {
  const role = roleFn(sp);
  const w = M.weightsOf(sp, role);
  const I0 = {}; STATS.forEach(s => I0[s] = 0);
  const x0 = M.baseX(sp, I0, I0);
  const r1 = M.bestNature(sp, w, x0, star);
  const adds = M.bestAdds(r1.best, w, sp);
  const I1 = {}; STATS.forEach(s => I1[s] = 0);
  adds.forEach(s => I1[s] = 31);
  const x1 = M.baseX(sp, I1, {});
  const r2 = M.bestNature(sp, w, x1, star);
  return { best: r2.best, nature: r2.best.id, name: r2.best.name, role: role.key, adds };
}

const byName = {}; ALL.forEach(s => byName[s.name] = s);
const refs = [];
for (const f of fs.readdirSync(LINES_DIR)) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8')); } catch (e) { continue; }
  const sp0 = byName[j.name]; if (!sp0 || !j.pvp || !j.pvp.length) continue;
  const id = j.pvp[0].nature;
  const rn = NATURES.find(n => n.id === id || n.name === id); if (!rn) continue;
  const st = lineStats(j);
  refs.push({ sp: st ? Object.assign({}, sp0, { baseStats: st }) : sp0, ref: rn });
}

const rules = [
  ['current', sp => roleCurrent(sp)],
  ['longest', sp => roleLongest(sp)],
  ['singleB.15', sp => roleSingleBlade(sp, 0.15)],
  ['singleB.25', sp => roleSingleBlade(sp, 0.25)],
  ['singleB.35', sp => roleSingleBlade(sp, 0.35)],
  ['outFloor.70', sp => roleOutputFloor(sp, 0.70)],
  ['outFloor.80', sp => roleOutputFloor(sp, 0.80)],
  ['outFloor.90', sp => roleOutputFloor(sp, 0.90)],
];

console.log('同口径官方线 ' + refs.length + ' 条；全量精灵 ' + ALL.length + ' 只\n');
console.log('规则'.padEnd(13) + 'Top1    Top3    plus    minus   adds    角色墙  加HP占比  不同性格数');
for (const [label, fn] of rules) {
  let t1=0,t3=0,ph=0,mh=0,ah=0;
  for (const { sp, ref } of refs) {
    const r = optimizeWith(sp, fn);
    if (r.nature===ref.id) t1++;
    const rk=[]; // 简化：Top3 用 fullRank 会重复算，这里用 bestNature 的 rank
    const role=fn(sp), w=M.weightsOf(sp,role);
    const I0={};STATS.forEach(s=>I0[s]=0);const x0=M.baseX(sp,I0,I0);
    const rr=M.bestNature(sp,w,x0,5);
    if(rr.rank.slice(0,3).some(x=>x.id===ref.id)) t3++;
    if(r.best.plus===ref.plus)ph++;
    if(r.best.minus===ref.minus)mh++;
    const adds=r.adds.slice().sort().join(',');
    const refA=(sp.recommendBuild&&sp.recommendBuild.adds||[]).slice().sort().join(',');
    if(adds===refA)ah++;
  }
  let wall=0,hpNat=0; const dist={};
  for(const sp of ALL){
    const r=optimizeWith(sp,fn);
    if(r.role==='wall')wall++;
    if(HP_NATURES.has(r.nature))hpNat++;
    dist[r.name]=(dist[r.name]||0)+1;
  }
  const N=refs.length,pc=x=>(x/N*100).toFixed(1)+'%';
  console.log(label.padEnd(13)+pc(t1).padEnd(8)+pc(t3).padEnd(8)+pc(ph).padEnd(8)+pc(mh).padEnd(8)+pc(ah).padEnd(8)+
    String(wall).padEnd(8)+(hpNat/ALL.length*100).toFixed(1)+'%'.padEnd(8)+'  '+Object.keys(dist).length);
}
