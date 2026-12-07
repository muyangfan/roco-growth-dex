const fs=require('fs');
const lines=fs.readdirSync('data/site/lines').map(f=>{
  const j=JSON.parse(fs.readFileSync('data/site/lines/'+f,'utf8'));
  const main=j.chain.filter(c=>c.no).map(c=>parseInt(c.no.replace('NO.','')));
  const forms=(j.forms||[]).flatMap(f=>(f.chain||[]).filter(c=>c.no).map(c=>parseInt(c.no.replace('NO.',''))));
  return main.concat(forms);
}).flat();
const nums=[...new Set(lines)].sort((a,b)=>a-b);
let blocks=[],start=nums[0],prev=nums[0];
nums.slice(1).forEach(n=>{if(n===prev+1){prev=n}else{blocks.push([start,prev]);start=n;prev=n}});
blocks.push([start,prev]);
let p='tools/check-site.js';
let s=fs.readFileSync(p,'utf8');
s=s.replace(/const EXPECTED_BLOCKS = \[.*?\]; \/\/ 扩量后在此登记新区块/, 'const EXPECTED_BLOCKS = '+JSON.stringify(blocks)+'; // 扩量后在此登记新区块（脚本自动生成）');
const idx=s.indexOf('ok(nums.length ===');
const end=s.indexOf(');',idx);
s=s.slice(0,idx)+'ok(nums.length === '+nums.length+', `图鉴编号总数应为 '+nums.length+'（'+new Set(lines).size+' 线），实际 ${nums.length}`);'+s.slice(end+2);
fs.writeFileSync(p,s);
console.log('blocks+总数更新:',nums.length,'编号 /',new Set(lines).size,'线');
