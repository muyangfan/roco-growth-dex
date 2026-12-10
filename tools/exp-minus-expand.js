/* 实验：减项白名单能否安全放宽到 def/spe（覆盖官方12条线）
 * 官方177线中有12条用白名单外性格：加atk/减def(4)、加hp/减spe(5)、加atk/减spe(2)、加spe/减def(1)。
 * 策略：允许减 def/spe，但加"短板约束"——只允许减该精灵种族值最低的维度之一。
 * 用法：node tools/exp-minus-expand.js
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
const PLUS_POOL = ['spe', 'hp', 'atk', 'spa'];
const HP_NATURES = new Set(['chenmo','pinghe','cuxin','tashi']);

function lineStats(j) {
  const r = RKT[j.key];
  if (r && r.stats && Object.keys(r.stats).length === 6) return r.stats;
  const no = Math.max(0, ...(j.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
  return WY[no] && WY[no].stats && Object.keys(WY[no].stats).length === 6 ? WY[no].stats : null;
}

function pick(sp, w, x, star, minusAllowed, shortfallK) {
  const gPlus = 1.10 + 0.02 * Math.max(0, Math.min(5, star));
  const b = sp.baseStats || {};
  const sorted = STATS.slice().sort((a, c) => (b[a]||0)-(b[c]||0));
  // 短板集合：最低 K 维
  const shorts = new Set(sorted.slice(0, shortfallK));
  const rank = [];
  for (const n of NATURES) {
    if (!PLUS_POOL.includes(n.plus)) continue;
    if (!minusAllowed.includes(n.minus)) continue;
    // 减 def/spe 时要求该维是短板（否则不准减）
    if ((n.minus==='def'||n.minus==='spe') && !shorts.has(n.minus)) continue;
    const score = w[n.plus]*(gPlus-1)*x[n.plus] - w[n.minus]*0.1*x[n.minus];
    rank.push({ id: n.id, name: n.name, score, n });
  }
  rank.sort((a, b2) => b2.score - a.score);
  return rank[0] ? rank[0].n : null;
}

function optimizeWith(sp, minusAllowed, shortfallK, star = 5) {
  const role = M.roleOf(sp), w = M.weightsOf(sp, role);
  const I0 = {}; STATS.forEach(s => I0[s]=0);
  const x0 = M.baseX(sp, I0, I0);
  const b1 = pick(sp, w, x0, star, minusAllowed, shortfallK);
  const adds = M.bestAdds(b1, w, sp);
  const I1 = {}; STATS.forEach(s => I1[s]=0);
  adds.forEach(s => I1[s]=31);
  const x1 = M.baseX(sp, I1, {});
  return pick(sp, w, x1, star, minusAllowed, shortfallK);
}

const byName = {}; ALL.forEach(s => byName[s.name]=s);
const refs = [];
for (const f of fs.readdirSync(LINES_DIR)) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(fs.readFileSync(path.join(LINES_DIR,f),'utf8')); } catch(e){continue;}
  const sp0=byName[j.name]; if(!sp0||!j.pvp||!j.pvp.length)continue;
  const rn=NATURES.find(n=>n.id===j.pvp[0].nature||n.name===j.pvp[0].nature); if(!rn)continue;
  const st=lineStats(j);
  refs.push({sp: st?Object.assign({},sp0,{baseStats:st}):sp0, ref:rn, refAdds:j.pvp[0].adds||[]});
}

const strategies = [
  ['baseline(atk/spa)', ['atk','spa'], 0],
  ['+def/spe短板1', ['atk','spa','def','spe'], 1],
  ['+def/spe短板2', ['atk','spa','def','spe'], 2],
  ['+def/spe短板3', ['atk','spa','def','spe'], 3],
  ['+def短板2', ['atk','spa','def'], 2],
  ['+spe短板2', ['atk','spa','spe'], 2],
];
console.log('同口径官方线 ' + refs.length + ' 条\n');
console.log('策略'.padEnd(20)+'Top1    plus    minus   adds    白名单外12条命中  不同性格');
for (const [label, allowed, k] of strategies) {
  let t1=0,ph=0,mh=0,ah=0,whiteHit=0;
  const OUT_PLUS=['spe','hp','atk','spa'],OUT_MINUS=['atk','spa'];
  for (const {sp,ref,refAdds} of refs) {
    const b = optimizeWith(sp, allowed, k);
    if(!b)continue;
    if(b.id===ref.id)t1++;
    if(b.plus===ref.plus)ph++;
    if(b.minus===ref.minus)mh++;
    const a=M.bestAdds(b,M.weightsOf(sp,M.roleOf(sp)),sp).slice().sort().join(',');
    const refA=(refAdds.length>=3?refAdds:(sp.recommendBuild&&sp.recommendBuild.adds)||[]).slice().sort().join(',');
    if(a===refA)ah++;
    if(!(OUT_PLUS.includes(ref.plus)&&OUT_MINUS.includes(ref.minus)) && b.id===ref.id)whiteHit++;
  }
  const dist={};let hpNat=0;
  for(const sp of ALL){const b=optimizeWith(sp,allowed,k);if(!b)continue;dist[b.name]=(dist[b.name]||0)+1;if(HP_NATURES.has(b.id))hpNat++;}
  const N=refs.length,pc=x=>(x/N*100).toFixed(1)+'%';
  console.log(label.padEnd(20)+pc(t1).padEnd(8)+pc(ph).padEnd(8)+pc(mh).padEnd(8)+pc(ah).padEnd(8)+String(whiteHit).padEnd(18)+Object.keys(dist).length+' 加HP'+(hpNat/ALL.length*100).toFixed(0)+'%');
}
