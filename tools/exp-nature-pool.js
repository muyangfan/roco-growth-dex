/* 实验：性格候选池策略对比（临时分析脚本）
 * 对比不同"机制约束"口径下，模型性格排序与官方推荐的一致率。
 * 用法：node tools/exp-nature-pool.js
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
const LINES_DIR = path.join(ROOT, 'data/site/lines');
const ALL = SPIRITS.spirits;
const NATURES = SPIRITS.natures;
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const W = { roleBoost: 1.5, bulkBoost: 1.3, speedBoost: 2.0, offNeg: 0.6 };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const natureByName = name => NATURES.find(n => n.name === name || n.id === name);
const MINUS_POOL = ['atk', 'spa'];
const PLUS_POOL = ['spe', 'hp', 'atk', 'spa'];

function roleOf(sp) {
  const b = sp.baseStats || {}, skills = sp.skills || [];
  const bulk = (b.hp||0)+(b.def||0)+(b.spd||0), off = (b.atk||0)+(b.spa||0);
  const offAvg = off/2, bulkAvg = bulk/3;
  const changes = skills.filter(k => (k.power||0)===0).length;
  const physPow = skills.filter(k=>(k.power||0)>0&&k.type==='物理').reduce((n,k)=>n+k.power,0);
  const magiPow = skills.filter(k=>(k.power||0)>0&&k.type==='特殊').reduce((n,k)=>n+k.power,0);
  const orient = physPow>=magiPow?'atk':'spa';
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
  const b=sp.baseStats||{};
  const maxB=Math.max(...STATS.map(s=>b[s]||0),1), raw={};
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

// 统一用官方种族值，构造模型第二轮 x（与 optimize-build.js 一致）
function prep(sp0){
  const role=roleOf(sp0), w=weightsOf(sp0,role);
  const I0={}; STATS.forEach(s=>I0[s]=0);
  const x0=baseX(sp0,I0);
  // 第一轮：用无约束全30性格挑一个，得到 adds 构造 I1（避免策略间输入不一致）
  const gPlus=1.10+0.02*5;
  let b1=null,bs1=-Infinity;
  for(const n of NATURES){const sc=w[n.plus]*(gPlus-1)*x0[n.plus]-w[n.minus]*0.1*x0[n.minus];if(sc>bs1){bs1=sc;b1=n;}}
  const adds=bestAdds(b1,sp0); const I1={}; STATS.forEach(s=>I1[s]=0); adds.forEach(s=>I1[s]=31);
  const x1=baseX(sp0,I1);
  return {role,w,x1};
}

function rankFor(sp,prepData,star,strategy){
  const {w,x1}=prepData, gPlus=1.10+0.02*clamp(star,0,5);
  const rank=[];
  for(const n of NATURES){
    const core=w[n.plus]*(gPlus-1)*x1[n.plus]-w[n.minus]*(1-0.90)*x1[n.minus];
    let score=core, ok=true;
    if(strategy==='both'){ if(!MINUS_POOL.includes(n.minus)||!PLUS_POOL.includes(n.plus)) ok=false; }
    else if(strategy==='minusOnly'){ if(!MINUS_POOL.includes(n.minus)) ok=false; }
    else if(strategy==='plusOnly'){ if(!PLUS_POOL.includes(n.plus)) ok=false; }
    else if(strategy.startsWith('soft')){
      const pen=parseFloat(strategy.slice(4));
      if(!PLUS_POOL.includes(n.plus)) score-=pen;
      if(!MINUS_POOL.includes(n.minus)) score-=pen;
    }
    // none / soft* 全部纳入
    if(strategy!=='none'&&!strategy.startsWith('soft')&&!ok) continue;
    rank.push({id:n.id,name:n.name,score,plus:n.plus,minus:n.minus,plusOK:PLUS_POOL.includes(n.plus),minusOK:MINUS_POOL.includes(n.minus)});
  }
  rank.sort((a,b)=>b.score-a.score);
  return rank;
}

const byName={}; ALL.forEach(s=>byName[s.name]=s);
const refs=[];
for(const f of fs.readdirSync(LINES_DIR)){
  if(!f.endsWith('.json')) continue;
  let j; try{j=JSON.parse(fs.readFileSync(path.join(LINES_DIR,f),'utf8'));}catch(e){continue;}
  const sp0=byName[j.name]; if(!sp0||!j.pvp||!j.pvp.length)continue;
  const rn=natureByName(j.pvp[0].nature); if(!rn)continue;
  const st=lineStats(j); const sp=st?Object.assign({},sp0,{baseStats:st}):sp0;
  refs.push({sp,refNature:rn,line:j.name});
}

const strategies=['both','minusOnly','plusOnly','none','soft2','soft4','soft6','soft10'];
console.log('官方对照线数：'+refs.length+'\n');
console.log('策略'.padEnd(12)+'候选数  Top1   Top3   plus   minus  adds  官方在Top30名次均值');
const summary={};
for(const strategy of strategies){
  let t1=0,t3=0,ph=0,mh=0,ah=0,rankSum=0,candSum=0;
  for(const {sp,refNature} of refs){
    const pd=prep(sp);
    const rank=rankFor(sp,pd,5,strategy);
    candSum+=rank.length;
    if(rank[0]&&rank[0].id===refNature.id) t1++;
    if(rank.slice(0,3).some(x=>x.id===refNature.id)) t3++;
    if(rank[0]&&rank[0].plus===refNature.plus) ph++;
    if(rank[0]&&rank[0].minus===refNature.minus) mh++;
    // adds：用 Top1 性格推导，对照官方 adds
    if(rank[0]){
      const n=NATURES.find(x=>x.id===rank[0].id);
      const a=bestAdds(n,sp).slice().sort().join(',');
      const refA=(sp.recommendBuild&&sp.recommendBuild.adds||[]).slice().sort().join(',');
      // 用 line 的 adds 更准，这里 sp.recommendBuild 兜底
      if(a===refA) ah++;
    }
    const all=rankFor(sp,pd,5,'none');
    const idx=all.findIndex(x=>x.id===refNature.id);
    rankSum+=(idx<0?30:idx+1);
  }
  const N=refs.length, pc=x=>(x/N*100).toFixed(1)+'%';
  const line=strategy.padEnd(12)+String(Math.round(candSum/N)).padEnd(7)+pc(t1).padEnd(7)+pc(t3).padEnd(7)+pc(ph).padEnd(7)+pc(mh).padEnd(7)+pc(ah).padEnd(7)+(rankSum/N).toFixed(1);
  console.log(line);
  summary[strategy]={t1,t3,ph,mh,ah};
}
console.log('\n注：adds 用 sp.recommendBuild.adds 作对照（若精灵来自图鉴且已被改写，仅供趋势参考）。');
