/* 实验：辅助手判定(changes)数据源对比
 * changes = 变化技能数，用于 roleOf 的 support 分支。旧版用演示3技能池。
 * 对比：演示池 vs 官方4技能池，对177条官方线一致率的影响。
 * 用法：node tools/exp-changes-source.js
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

function orientationOf(sp, skills) {
  const b = sp.baseStats || {};
  const base = () => (b.atk || 0) >= (b.spa || 0) ? 'atk' : 'spa';
  const pool = POOLS[sp.name] || [];
  if (pool.length >= 4) {
    let p = 0, m = 0;
    pool.forEach(nm => { const L = LIB[nm] || {}; const v = L.power || 0;
      if (/物理/.test(L.category || '')) p += v; else if (/特殊|魔法/.test(L.category || '')) m += v; });
    return p !== m ? (p >= m ? 'atk' : 'spa') : base();
  }
  return (b.atk || 0) !== (b.spa || 0) ? base() : (() => {
    let p = 0, m = 0;
    skills.forEach(k => { const v = k.power || 0;
      if (v > 0 && k.type === '物理') p += v; else if (v > 0 && /特殊|魔法/.test(k.type || '')) m += v; });
    return p >= m ? 'atk' : 'spa';
  })();
}
function changesOf(sp, strategy) {
  if (strategy === 'demo') return (sp.skills || []).filter(k => (k.power || 0) === 0).length;
  const pool = POOLS[sp.name] || [];
  if (pool.length >= 4) {
    return pool.filter(nm => { const L = LIB[nm] || {}; return (L.power || 0) === 0 || /状态|变化/.test(L.category || ''); }).length;
  }
  return (sp.skills || []).filter(k => (k.power || 0) === 0).length;
}
function solve(sp, strat, star = 5) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const bulk = (b.hp||0)+(b.def||0)+(b.spd||0), off = (b.atk||0)+(b.spa||0);
  const offAvg = off/2, bulkAvg = bulk/3;
  const changes = changesOf(sp, strat), orient = orientationOf(sp, skills);
  const coef = {}; STATS.forEach(s => coef[s] = W.offNeg);
  let key;
  if((b.spe||0)>=100 && offAvg>=bulkAvg*0.75){key='sweeper';coef.spe=W.speedBoost;coef[orient]=W.roleBoost;coef.hp=1.0;}
  else if(bulkAvg>offAvg*1.12){key='wall';['hp','def','spd'].forEach(s=>coef[s]=W.bulkBoost);}
  else if(changes>=2&&offAvg<bulkAvg){key='support';['hp','def','spd'].forEach(s=>coef[s]=W.bulkBoost);coef.spe=W.roleBoost;}
  else if(orient==='spa'){key='special';coef.spa=W.roleBoost;coef.hp=1.0;coef.spe=1.2;}
  else{key='physical';coef.atk=W.roleBoost;coef.hp=1.0;coef.spe=1.2;}
  const maxB=Math.max(...STATS.map(s=>b[s]||0),1),raw={};
  STATS.forEach(s=>raw[s]=(b[s]/maxB)*coef[s]);
  const norm=Math.sqrt(STATS.reduce((n,s)=>n+raw[s]*raw[s],0))||1;
  STATS.forEach(s=>raw[s]/=norm);
  const I0={};STATS.forEach(s=>I0[s]=0);
  const x={};STATS.forEach(s=>x[s]=2*(b[s]||0));
  const g=1.10+0.02*clamp(star,0,5),rank=[];
  for(const n of NATURES){
    const sc=raw[n.plus]*(g-1)*x[n.plus]-raw[n.minus]*0.1*x[n.minus];
    rank.push({id:n.id,score:sc,compliant:PLUS_POOL.includes(n.plus)&&MINUS_POOL.includes(n.minus)});
  }
  rank.sort((a,b)=>b.score-a.score);
  return {key,rank,best:rank.find(r=>r.compliant),changes};
}
const byName={};ALL.forEach(s=>byName[s.name]=s);
const refs=[];
for(const f of fs.readdirSync(LINES_DIR)){
  if(!f.endsWith('.json'))continue;
  let j;try{j=JSON.parse(fs.readFileSync(path.join(LINES_DIR,f),'utf8'));}catch(e){continue;}
  const sp0=byName[j.name];if(!sp0||!j.pvp||!j.pvp.length)continue;
  const rn=natureByName(j.pvp[0].nature);if(!rn)continue;
  const st=RKT[j.key]&&RKT[j.key].stats||(WY[(j.chain||[]).reduce((m,c)=>Math.max(m,parseInt(String(c.no||'').replace(/\D/g,''),10)||0),0)]||{}).stats;
  const sp=st&&Object.keys(st).length===6?Object.assign({},sp0,{baseStats:st}):sp0;
  refs.push({sp,rn});
}
console.log('=== changes 数据源对177线一致率 ===');
console.log('策略'.padEnd(10)+'Top1    Top3    support角色数(332)');
for(const st of ['demo','official']){
  let t1=0,t3=0;
  for(const {sp,rn} of refs){const r=solve(sp,st);if(r.best.id===rn.id)t1++;if(r.rank.slice(0,3).some(x=>x.id===rn.id))t3++;}
  const sup=ALL.filter(s=>solve(s,st).key==='support').length;
  const N=refs.length,pc=x=>(x/N*100).toFixed(1)+'%';
  console.log(st.padEnd(10)+pc(t1).padEnd(8)+pc(t3).padEnd(8)+sup);
}
console.log('\n=== 角色翻转 ===');
let flip=0;ALL.forEach(s=>{if(solve(s,'demo').key!==solve(s,'official').key)flip++;});
console.log('角色类型翻转:',flip+'/332');
