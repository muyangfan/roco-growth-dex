/* 开发期一次性迁移脚本：修复演示数据的自洽问题。
 * 用法：node tools/fix-data.js   （可重复运行，幂等）
 * 修复：属性限定宝箱无解/本区无对应精灵、spiritIds 缺点位、点位越界、elementChart 不对称。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = n => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json'), 'utf8'));
const wr = (n, d) => fs.writeFileSync(path.join(ROOT, 'data', n + '.json'), JSON.stringify(d, null, 2) + '\n', 'utf8');
const A = rd('areas'), S = rd('spirits'), T = rd('treasures');

// ---- 1. 属性限定宝箱：改成图鉴确有、且本区可获得的属性 ----
const fixTreasure = (id, element, name, contents, hint, tags) => {
  const t = T.items.find(x => x.id === id);
  if (!t) throw new Error('宝物不存在: ' + id);
  Object.assign(t, { requiredElement: element, name, contents, hint, tags });
};
fixTreasure('t07', '水', '水系灵碎宝箱', ['水系灵碎 x3', '无花果 x1'],
  '农庄东南废弃遗迹旁；带水属性精灵投掷开启', ['属性限定', '一次性', '水']);
fixTreasure('t11', '光', '光系灵碎宝箱', ['光系灵碎 x3', '无花果 x1'],
  '信仰者村落东北角木架高处；带光属性精灵投掷开启', ['属性限定', '一次性', '光', '高处']);
fixTreasure('t15', '萌', '萌系灵碎宝箱', ['萌系灵碎 x3', '无花果 x1'],
  '梦兽之森西南山丘，入夜泛粉紫微光；带萌属性精灵投掷开启', ['属性限定', '一次性', '萌', '夜间']);

const area = id => A.areas.find(a => a.id === id);
const point = (aid, pid) => (area(aid).points || []).find(p => p.id === pid);
// 同步地图点位标签与提示文案
Object.assign(point('a04', 'p0403'), { label: '水系限定宝箱' });
Object.assign(point('a06', 'p0603'), { label: '光系限定宝箱' });
Object.assign(point('a08', 'p0803'), { label: '萌系限定宝箱' });
area('a04').tips[0] = '遗迹旁的水系宝箱需带水属性精灵投掷开启';
area('a06').tips[0] = '光系宝箱在木架高处，别只盯着地面';
area('a08').tips[0] = '萌系宝箱入夜后会泛粉紫微光';
area('a08').tips[2] = '夜色下冰、翼系精灵更活跃';

// ---- 2. spiritIds 补地图点位 ----
const addPoint = (aid, p) => {
  const a = area(aid);
  if (!(a.points || []).some(x => x.id === p.id)) a.points.push(p);
};
addPoint('a07', { id: 'p0705', type: 'spirit', x: 820, y: 300, ref: 's06', label: '水蓝蓝出没' });
addPoint('a09', { id: 'p0905', type: 'spirit', x: 620, y: 280, ref: 's18', label: '水泡壳出没' });

// ---- 3. 越界坐标移入 zone（areas 与 treasures 联动） ----
const move = (aid, pid, x, y) => {
  const p = point(aid, pid);
  p.x = x; p.y = y;
  if (p.ref) {
    const t = T.items.find(t => t.id === p.ref);
    if (t) { t.x = x; t.y = y; }
  }
};
move('a02', 'p0205', 820, 500);  // 任务公告板 → 喷泉庭院
move('a04', 'p0404', 350, 260);  // 无花果丛 → 麦田
move('a05', 'p0504', 820, 200);  // 屋顶发光点 → 屋顶区
move('a05', 'p0505', 380, 290);  // 杂货商人 → 街市
move('a08', 'p0804', 300, 500);  // 夜光菇 → 西南山丘
move('a10', 'p1004', 600, 260);  // 皇城秘藏 → 皇城主殿

// ---- 4. elementChart 对称化：只定义 strong，weak 由反向自动推导 ----
const STRONG = {
  '草': ['水', '地'],
  '火': ['草', '冰', '虫'],
  '水': ['火', '地'],
  '电': ['水', '翼'],
  '冰': ['草', '翼', '龙'],
  '地': ['火', '电', '冰'],
  '翼': ['草', '虫'],
  '光': ['恶'],
  '恶': ['萌'],
  '龙': ['火', '光'],
  '虫': ['草'],
  '萌': ['龙', '地'],
  '普通': []
};
const chart = {};
Object.keys(STRONG).forEach(a => { chart[a] = { strong: STRONG[a].slice(), weak: [] }; });
Object.keys(STRONG).forEach(a => STRONG[a].forEach(b => {
  if (!chart[b]) throw new Error('elementChart 未知属性: ' + b);
  chart[b].weak.push(a);
}));
S.elementChart = chart;

wr('areas', A); wr('treasures', T); wr('spirits', S);
console.log('数据修复完成：宝箱 3 处、灵点 2 处、坐标 6 处、克制表 13 属性');
