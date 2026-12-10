/* 实验：角色物魔取向(orient)判定数据源对比（临时分析脚本）
 * 根因假设：roleOf() 用演示3技能池判物魔取向，残缺技能导致物攻手被判成魔攻手
 * （典型案例火花：演示池特殊65>物理40→魔攻手；官方池6技能全物理→物攻手）。
 * 对比不同 orient 数据源对火花判定 + 177条官方线一致率的影响。
 * 用法：node tools/exp-role-orient.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SPIRITS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/spirits.json'), 'utf8'));
const RKT = fs.existsSync(path.join(ROOT, 'build/rkt-configs.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/rkt-configs.json'), 'utf8')) : {};
const WY = fs.existsSync(path.join(ROOT, 'build/wywyx-audit.json'))
  ? JSON.parse(fs.readFileSync(path.join(ROOT, 'build/wywyx-audit.json'), 'utf8')) : {};
const POOLS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/official-skill-pools.json'), 'utf8')).pools;
const LIB = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/skill-library.json'), 'utf8')).skills;
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const ALL = SPIRITS.spirits, NATURES = SPIRITS.natures;
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const W = { roleBoost: 1.5, bulkBoost: 1.3, speedBoost: 2.0, offNeg: 0.6 };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const natureByName = name => NATURES.find(n => n.name === name || n.id === name);
const MINUS_POOL = ['atk', 'spa'], PLUS_POOL = ['spe', 'hp', 'atk', 'spa'];

function orientOf(sp, strategy) {
  const b = sp.baseStats || {};
  if (strategy === 'base') return (b.atk || 0) >= (b.spa || 0) ? 'atk' : 'spa';
  let physPow = 0, magiPow = 0, src;
  if (strategy === 'demo') {
    src = (sp.skills || []).map(k => ({ cat: k.type || '', power: k.power || 0 }));
  } else if (strategy === 'official' || strategy === 'hybrid') {
    const pool = POOLS[sp.name] || [];
    if (pool.length >= 4) {
      src = pool.map(nm => { const L = LIB[nm] || {}; return { cat: L.category || '', power: L.power || 0 }; });
    } else if (strategy === 'hybrid') {
      // 无官方池退回种族值
      return (b.atk || 0) >= (b.spa || 0) ? 'atk' : 'spa';
    } else {
      src = (sp.skills || []).map(k => ({ cat: k.type || '', power: k.power || 0 }));
    }
  }
  src.forEach(k => {
    if ((k.power || 0) > 0 && /物理/.test(k.cat)) physPow += k.power;
    else if ((k.power || 0) > 0 && /特殊|魔法/.test(k.cat)) magiPow += k.power;
  });
  // 技能威力打平或都为0时，用种族值
  if (physPow === magiPow) return (b.atk || 0) >= (b.spa || 0) ? 'atk' : 'spa';
  return physPow >= magiPow ? 'atk' : 'spa';
}

function roleOf(sp, strategy) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const bulk = (b.hp||0)+(b.def||0)+(b.spd||0), off = (b.atk||0)+(b.spa||0);
  const offAvg = off/2, bulkAvg = bulk/3;
  const changes = skills.filter(k => (k.power||0)===0).length;
  const orient = orientOf(sp, strategy);
  const coef={}; STATS.forEach(s=>coef[s]=W.offNeg);
  let key;
  if((b.spe||0)>=100 && offAvg>=bulkAvg*0.75){key='sweeper';coef.spe=W.speedBoost;coef[orient]=W.roleBoost;coef.hp=1.0;}
  else if(bulkAvg>offAvg*1.12){key='wall';['hp','def','spd'].forEach(s=>coef[s]=W.bulkBoost);}
  else if(changes>=2&&offAvg<bulkAvg){key='support';['hp','def','spd'].forEach(s=>coef[s]=W.bulkBoost);coef.spe=W.roleBoost;}
  else if(orient==='spa'){key='special';coef.spa=W.roleBoost;coef.hp=1.0;coef.spe=1.2;}
  else{key='physical';coef.atk=W.roleBoost;coef.hp=1.0;coef.spe=1.2;}
  return {key,coef,orient};
}
function weightsOf(sp,role){
  const b=sp.baseStats||{},maxB=Math.max(...STATS.map(s=>b[s]||0),1),raw={};
  STATS.forEach(s=>raw[s]=(b[s]/maxB)*role.coef[s]);
  const norm=Math.sqrt(STATS.reduce((n,s)=>n+raw[s]*raw[s],0))||1;
  STATS.forEach(s=>raw[s]/=norm); return raw;
}
function baseX(sp,I){const b=sp.baseStats||{},x={};STATS.forEach(s=>x[s]=2*(b[s]||0)+(I[s]||0));return x;}
function bestAdds(n,sp){const bs=sp.baseStats||{};const mids=STATS.filter(s=>s!==n.plus&&s!==n.minus).sort((a,b)=>(bs[b]||0)-(bs[a]||0)||STATS.indexOf(a)-STATS.indexOf(b));return [n.plus,mids[0],mids[1]];}
function lineStats(j){
  const r=RKT[j.key];
  if(r&&r.stats&&Object.keys(r.stats).length===6)return r.stats;
  const no=Math.max(0,...(j.chain||[]).map(c=>parseInt(String(c.no||'').replace(/\D/g,''),10)||0));
  return WY[no]&&WY[no].stats&&Object.keys(WY[no].stats).length===6?WY[no].stats:null;
}
function solve(sp,strategy,star=5){
  const role=roleOf(sp,strategy), w=weightsOf(sp,role);
  const I0={};STATS.forEach(s=>I0[s]=0);
  const x0=baseX(sp,I0),gPlus=1.10+0.02*clamp(star,0,5);
  const rank=[];
  for(const n of NATURES){
    const sc=w[n.plus]*(gPlus-1)*x0[n.plus]-w[n.minus]*0.1*x0[n.minus];
    rank.push({id:n.id,name:n.name,score:sc,plus:n.plus,minus:n.minus,
      compliant:PLUS_POOL.includes(n.plus)&&MINUS_POOL.includes(n.minus)});
  }
  rank.sort((a,b)=>b.score-a.score);
  const ok=rank.filter(r=>r.compliant);
  return {role,n:w.name?n:null,best:ok[0],rank,okRank:ok};
}

// 案例：火花
const spark=ALL.find(s=>s.name==='火花');
console.log('=== 火花角色判定与Top5（按orient策略） ===');
for(const st of ['demo','official','hybrid','base']){
  const r=solve(spark,st);
  console.log(st.padEnd(9),'orient='+r.role.orient,'role='+r.role.key,
    '| 合规Top5:',r.okRank.slice(0,5).map(x=>x.name+'('+x.score.toFixed(1)+')').join(' '));
}

// 177线对照
const byName={};ALL.forEach(s=>byName[s.name]=s);
const refs=[];
for(const f of fs.readdirSync(LINES_DIR)){
  if(!f.endsWith('.json'))continue;
  let j;try{j=JSON.parse(fs.readFileSync(path.join(LINES_DIR,f),'utf8'));}catch(e){continue;}
  const sp0=byName[j.name];if(!sp0||!j.pvp||!j.pvp.length)continue;
  const rn=natureByName(j.pvp[0].nature);if(!rn)continue;
  const st=lineStats(j);const sp=st?Object.assign({},sp0,{baseStats:st}):sp0;
  refs.push({sp,rn,line:j.name});
}
console.log('\n=== 177条官方线一致率（按orient策略） ===');
console.log('策略'.padEnd(10)+'Top1    Top3    add hit');
for(const st of ['demo','official','hybrid','base']){
  let t1=0,t3=0;
  for(const {sp,rn} of refs){
    const r=solve(sp,st);
    if(r.best&&r.best.id===rn.id)t1++;
    if(r.rank.slice(0,3).some(x=>x.id===rn.id))t3++;
  }
  const N=refs.length,pc=x=>(x/N*100).toFixed(1)+'%';
  console.log(st.padEnd(10)+pc(t1).padEnd(8)+pc(t3).padEnd(8));
}

// orient 判定翻转统计（有多少精灵的策略结果不同）
console.log('\n=== orient 判定翻转统计（332只） ===');
for(const st of ['official','hybrid','base']){
  let flip=0;
  ALL.forEach(sp=>{
    const d=solve(sp,'demo').role.orient, o=solve(sp,st).role.orient;
    if(d!==o)flip++;
  });
  console.log('demo → '+st+' : '+flip+'/332 翻转');
}
