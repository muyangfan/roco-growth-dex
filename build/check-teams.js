// 一次性校验脚本：比对 growth-preview.html 中全部 team 成员名与本地精灵名录
'use strict';
const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/spirits.json', 'utf8'));
const roster = new Set(d.spirits.map(x => x.name));
let research = [];
try { research = JSON.parse(fs.readFileSync('build/spirits_research.json', 'utf8')); } catch (e) {}
const rset = new Set((Array.isArray(research) ? research : (research.spirits || [])).map(x => x.name || x));

const html = fs.readFileSync('web/growth-preview.html', 'utf8');
const teams = [...html.matchAll(/team:\[([^\]]+)\]/g)].map(m => m[1]);
const names = new Set();
for (const t of teams) for (const m of t.matchAll(/'([^']+)'/g)) names.add(m[1]);
console.log('队伍数:', teams.length, '| 成员去重:', names.size);
const miss = [...names].filter(n => !roster.has(n));
console.log('不在 spirits.json 332 名录:', miss.join('、') || '(无)');
const miss2 = miss.filter(n => !rset.has(n));
console.log('研究底稿也没有:', miss2.join('、') || '(无)');
