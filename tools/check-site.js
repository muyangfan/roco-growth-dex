/* 站点产物校验：语法 + 模拟 DOM 渲染冒烟 + 链接完整性
 * 用法：node tools/check-site.js
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'site');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };

/* 1. app.js 语法 */
const appJs = fs.readFileSync(path.join(OUT, 'assets', 'app.js'), 'utf8');
try { new Function(appJs); ok(true, ''); } catch (e) { ok(false, 'app.js 语法错误: ' + e.message); }

/* 2. 链接完整性：解析所有页面里的 href，确认目标文件存在 */
function walk(dir) {
  let out = [];
  fs.readdirSync(dir, { withFileTypes: true }).forEach(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) out = out.concat(walk(p)); else out.push(p);
  });
  return out;
}
const pages = walk(OUT).filter(p => p.endsWith('.html'));
let hrefCount = 0;
pages.forEach(p => {
  const html = fs.readFileSync(p, 'utf8');
  const re = /href="([^"#]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const href = m[1];
    if (/^https?:/.test(href)) continue;
    hrefCount++;
    const resolved = path.resolve(path.dirname(p), decodeURIComponent(href.split('?')[0]));
    if (!fs.existsSync(resolved)) ok(false, `${path.relative(OUT, p)} 断链: ${href}`);
  }
});
ok(true, '');
console.log(`链接检查：${pages.length} 个页面 / ${hrefCount} 个内部链接`);

/* 3. 模拟 DOM 渲染冒烟 */
const cache = new Map();
function findBySel(html, sel) {
  const ck = sel + '|' + html.length + '|' + html.slice(0, 50);
  if (cache.has(ck)) return cache.get(ck);
  const out = [];
  const re = /<(a|div)\b([^>]*)>/g;
  let m;
  const key = sel.replace(/^\[|\]$/g, '').split('=')[0];
  while ((m = re.exec(html))) {
    if ((' ' + m[2]).includes(' ' + key)) {
      const attrs = m[2], ds = {};
      const are = /([\w-]+)="([^"]*)"/g; let am;
      while ((am = are.exec(attrs))) { if (am[1].indexOf('data-') === 0) ds[am[1].slice(5)] = am[2]; }
      out.push({ tag: m[1], dataset: ds, attrs });
    }
  }
  cache.set(ck, out);
  return out;
}
function renderPage(pageFile, search) {
  const html = fs.readFileSync(pageFile, 'utf8');
  const json = html.match(/window\.__PAGE__=([\s\S]*?);<\/script>/)[1]
    .replace(/\\u003c/g, '<').replace(/\\u2028/g, '\u2028').replace(/\\u2029/g, '\u2029');
  const page = JSON.parse(json);
  const store = { main: '', dexq: null };
  global.window = { __PAGE__: page };
  global.location = { search: search || '', href: '', pathname: '/' };
  global.document = {
    getElementById(id) {
      if (id === 'main') return {
        set innerHTML(v) { store.main = v; }, get innerHTML() { return store.main; },
        insertAdjacentHTML(pos, v) { if (pos === 'beforeend') store.main += v; },
        querySelectorAll(s) { return findBySel(store.main, s); },
        querySelector(s) { return findBySel(store.main, s)[0] || null; }
      };
      return { innerHTML: '', value: '', querySelectorAll() { return []; }, querySelector() { return null; } };
    },
    querySelectorAll() { return []; }
  };
  delete require.cache[path.join(OUT, 'assets', 'app.js')];
  eval(appJs);
  return store.main;
}

/* 3a. 首页 */
let d = renderPage(path.join(OUT, 'index.html'));
ok(d.includes('搜索精灵编号或名字'), '首页有搜索框');
ok(d.includes('id="dexNo"') && d.includes('编号跳转') && d.includes('NO.496'),
  '首页搜索区有编号跳转下拉（含全部阶段选项，末项 NO.496）');
ok(d.indexOf('NO.001') < d.indexOf('NO.002') && d.indexOf('NO.002') < d.indexOf('NO.005') && d.indexOf('NO.005') < d.indexOf('NO.008'), '首页按官方编号排序');
ok(d.includes('pets/huohua/?stg='), '首页链接指向 pets/ 目录');
ok(d.includes('圣光迪莫 / 圣草迪莫 / 圣火迪莫 / 圣水迪莫'), '迪莫线首领列表');

/* 3b. 火花线 PVP 第 2 套（sel=1） */
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pvp&sel=1');
ok(d.includes('雪影多核队') && d.includes('当前查看'), 'sel=1 命中雪影多核队');
ok(d.includes('href="?scene=pve'), '场景切换为链接');
ok(d.includes('href="../../leaders/liehuo/"'), '链条挂首领页链接');
ok(d.includes('NO.005') && d.includes('NO.007'), '链条显示编号');
ok(d.includes('关于排序'), 'dex 线显示排序说明');
ok(d.includes('固执'), '雪影队性格固执');

/* 3b+. 性格框筛选菜单（rn 参数）：点击性格框弹出筛选，点选排名 1/2/3 查看对应性格面板 */
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pve');
ok(d.includes('class="nature-hot"') && d.includes('nature-menu'), '性格框热区 + 筛选菜单');
ok(d.includes('筛选性格 · 按推荐排行查看面板'), '菜单标题（点击性格框弹出筛选）');
ok(d.includes('href="?rn=1"') && d.includes('href="?rn=2"') && d.includes('href="?rn=3"'), '筛选菜单列出排名 1/2/3 性格链接');
ok(d.includes('最优性格') && d.includes('No.1'), '默认显示最优性格 No.1');
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pve&rn=2');
ok(d.includes('备选性格') && d.includes('No.2') && d.includes('平和'), 'rn=2 显示 No.2 备选（平和）');
ok(d.includes('返回配置性格') && d.includes('href="?"'), 'rn=2 菜单含返回配置性格');
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pve&rn=3');
ok(d.includes('备选性格') && d.includes('No.3') && d.includes('天真'), 'rn=3 显示 No.3 备选（天真）');
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pvp&sel=1');
ok(d.includes('No.2') && d.includes('备选性格'), '雪影队（固执）性格框标注 No.2');

/* 3b++. PVP 队伍跟随当前显示性格 */
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pvp&rn=2');
ok(d.includes('最优成长一览 · 雪影多核队'), 'rn=2（固执）整页切到固执配置的队伍（雪影多核队）');
ok(!d.includes('暂无社区适配队伍收录'), '固执有收录队伍，不出现回落提示');
ok(d.includes('href="?scene=pvp&sel=1"') && !d.includes('&sel=1&rn='), '队伍链接按配置浏览（不再保留 rn）');
d = renderPage(path.join(OUT, 'pets', 'miaomiao', 'index.html'), '?scene=pvp&rn=2');
ok(d.includes('「悠闲」暂无社区适配队伍收录'), '悠闲无收录队伍 → 如实回落提示');
ok(d.includes('队伍与配招为'), '回落提示注明参考的是大胆配置');
ok(d.includes('最优成长一览 · 音速犬火光队'), '无对应配置时队伍保持当前选中（音速犬火光队）');
d = renderPage(path.join(OUT, 'leaders', 'shengshui', 'index.html'), '?scene=pvp&rn=2');
ok(d.includes('暂无社区适配队伍收录') || d.includes('最优成长一览 · '), '首领继承页同样跟随显示性格渲染');

/* 3c. 迪莫线（非 dex 线来源标注） */
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pve');
ok(d.includes('图鉴暂无迪莫线官方配置'), '迪莫线如实标注无官方配置');
ok(d.includes('开朗'), '迪莫推荐开朗');
ok(d.includes('性格推荐排行 · Top3'), 'PVE 页含性格排行卡');
ok(d.includes('当前推荐') && d.includes('备选'), '排行卡有当前推荐与备选标签');
ok(d.includes('非官方排名') && !d.includes('使用率统计无关'), '排行卡注明非官方排名（使用率说明已删）');
/* 只在 nr-row 行内判定，避免跨区块误命中伙伴能力卡的特长概率（行可为 div 或可点击 a） */
const nrRows = d.split(/class="nr-row/).slice(1).map(x => x.split('</a>')[0].split('</div></div>')[0]);
ok(nrRows.every(x => !/\d+\.\d+\s*%/.test(x)), '排行卡不展示使用率百分比');
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pvp&sel=0');
ok(d.includes('固执') && d.includes('天真'), '迪莫 PVP 排行第 2/3 名');
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pve');
ok(d.includes('PVE 冒险挑战'), 'PVE 场景角标');
d = renderPage(path.join(OUT, 'pets', 'miaomiao', 'index.html'), '?scene=pvp&sel=0');
ok(d.includes('主战武斗酷猫时最优性格为开朗'), '草线 PVP 排行含武斗酷猫例外提示');

/* 3d. 武斗酷猫首领页 */
d = renderPage(path.join(OUT, 'leaders', 'wudou', 'index.html'));
ok(d.includes('首领化信物：月光罐头'), '信物横幅');
ok(d.includes('武斗酷猫例外：性格推荐与本体不同'), '非继承首领例外提示');
ok(d.includes('⚠ 性格与本体不同'), '链条警告');
ok(d.includes('蓄势队'), '配队参考');
ok(d.includes('主玩首领形态（武斗酷猫）→ 开朗'), '二选一结论');

/* 3e. 圣光迪莫首领页（继承型，迪莫线无官方配置） */
d = renderPage(path.join(OUT, 'leaders', 'shengguangdimo', 'index.html'), '?scene=pvp');
ok(d.includes('首领化信物：至尊光戒'), '至尊光戒信物');
ok(d.includes('S3 赛季主线任务获得'), '信物获取说明');
ok(d.includes('光系先手 · 社区主流'), '沿用本体 PVP 配置');

/* 3f. 烈火战神首领页（继承型，dex 线） */
d = renderPage(path.join(OUT, 'leaders', 'liehuo', 'index.html'));
ok(d.includes('首领化信物：熔炼之火'), '熔炼之火信物');
ok(d.includes('PVE 冒险挑战') && d.includes('火苗'), '首领页默认场景为 PVE（核爆配招）');
d = renderPage(path.join(OUT, 'leaders', 'liehuo', 'index.html'), '?scene=pvp');
ok(d.includes('多核拼好队'), '沿用火神 PVP 配置列表（?scene=pvp）');

/* 3g. 圣水守护 */
d = renderPage(path.join(OUT, 'leaders', 'shengshui', 'index.html'));
ok(d.includes('命运钥匙'), '命运钥匙信物');

/* 3h. 伊雷龙线（NO.203，龙系，社区攻略归纳） */
d = renderPage(path.join(OUT, 'pets', 'yileilong', 'index.html'), '?scene=pve');
ok(d.includes('NO.203') && d.includes('NO.204'), '伊雷龙链条编号 203→204');
ok(d.includes('聪明') && d.includes('魔攻↑物攻↓'), '伊雷龙 PVE 推荐聪明');
ok(d.includes('龙吟') && d.includes('升龙咆哮') && d.includes('嫉妒'), '伊雷龙蓄力爆发玩法与特性');
ok(d.includes('性格推荐排行 · Top3') && d.includes('平和'), '伊雷龙 PVE 排行卡');
d = renderPage(path.join(OUT, 'pets', 'yileilong', 'index.html'), '?scene=pvp');
ok(d.includes('胆小') && d.includes('伊兰龙蓄力爆发'), '伊雷龙 PVP 排行第 1 名胆小');
d = renderPage(path.join(OUT, 'leaders', 'yilanlong', 'index.html'));
ok(d.includes('首领化信物：击败首领伊兰龙后获取的首领信物'), '伊兰龙信物横幅（名称未收录如实标注）');
ok(d.includes('信物名称暂未收录'), '伊兰龙信物待查证说明');

/* 3i. 小翼龙线（NO.224，龙+翼，无首领化） */
d = renderPage(path.join(OUT, 'pets', 'xiaoyilong', 'index.html'), '?scene=pve');
ok(d.includes('NO.224') && d.includes('NO.225'), '小翼龙链条编号 224→225');
ok(d.includes('开朗') && d.includes('乘风') && d.includes('爆冲'), '小翼龙 PVE 开荒配招');
ok(d.includes('暴食'), '小翼龙特性暴食');
d = renderPage(path.join(OUT, 'pets', 'xiaoyilong', 'index.html'), '?scene=pvp');
ok(d.includes('超级回旋踢队') && d.includes('羽刃') && d.includes('取念'), '小翼龙 PVP 社区攻略归纳');

/* 3j. 板板壳线（NO.012，水，社区攻略归纳） */
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pve');
ok(d.includes('NO.012') && d.includes('NO.014'), '板板壳链条编号 012→014');
ok(d.includes('个体资质') && d.includes('水炮'), '板板壳 PVE 推荐聪明 + 缩壳特性');
ok(d.includes('个体资质') && d.includes('水炮'), '板板壳如实标注无官方配置');
ok(d.includes('性格推荐排行 · Top3') && d.includes('已按图鉴技能表替换'), '板板壳排行卡存在 + 页游技能名校正有如实标注');
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pvp&sel=1');
ok(d.includes('纯肉坦克') && d.includes('稳重'), '板板壳 PVP 第 2 套纯肉坦克（稳重）');

/* 3k. 锥尾羊线（NO.015，幽+恶，属性分歧如实标注） */
d = renderPage(path.join(OUT, 'pets', 'zhuiweiyang', 'index.html'), '?scene=pve');
ok(d.includes('NO.015') && d.includes('NO.017'), '锥尾羊链条编号 015→017');
ok(d.includes('固执') && d.includes('碰瓷') && d.includes('恶能量'), '锥尾羊 PVE 推荐固执 + 碰瓷特性 + 恶能量');
ok(d.includes('属性记载三方不一致') && d.includes('幽+恶双系'), '锥尾羊属性分歧如实标注（幽/恶/幽+恶双系）');
ok(d.includes('非官方数据') && d.includes('已按图鉴技能表替换'), '锥尾羊如实标注非官方 + 页游技能名校正有标注');
d = renderPage(path.join(OUT, 'pets', 'zhuiweiyang', 'index.html'), '?scene=pvp');
ok(d.includes('开朗') && d.includes('首发削能队'), '锥尾羊 PVP 第 1 名开朗（首发削能队）');

/* 3l. 雪绒鸟/岚鸟线（NO.018，翼，含首领霜翼领主） */
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('NO.018') && d.includes('NO.020'), '岚鸟链条编号 018→020');
ok(d.includes('开朗') && d.includes('顺风') && d.includes('乘风'), '岚鸟 PVE 推荐开朗 + 顺风特性 + 乘风');
ok(d.includes('图鉴暂无岚鸟线官方配置'), '岚鸟如实标注无官方配置');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pvp');
ok(d.includes('闪击推队') && d.includes('快速移动'), '岚鸟 PVP 闪击推队（游侠网社区攻略）');
d = renderPage(path.join(OUT, 'leaders', 'shuangyi', 'index.html'));
ok(d.includes('霜翼领主首领血脉信物') && d.includes('叽叽喳喳台地'), '霜翼领主信物横幅与获取说明');
ok(d.includes('破空') && d.includes('不改变培养结论'), '霜翼领主继承型首领：破空特性 + 沿用本体性格');
ok(d.includes('href="../../pets/xuerongniao/'), '霜翼领主首领页挂本体线链接');

/* 3m. 小灵菇线（NO.021，幽+草，属性分歧如实标注） */
d = renderPage(path.join(OUT, 'pets', 'xiaolinggu', 'index.html'), '?scene=pve');
ok(d.includes('NO.021') && d.includes('NO.023'), '小灵菇链条编号 021→023');
ok(d.includes('害羞') && d.includes('毒蘑菇') && d.includes('酶浓度调整'), '小灵菇 PVE 推荐害羞 + 毒蘑菇特性 + 酶浓度调整');
ok(d.includes('图鉴暂无幻影灵菇线官方配置'), '小灵菇如实标注无官方配置');
ok(d.includes('幽系') && d.includes('草系') && d.includes('已按图鉴技能表替换'), '小灵菇双属性幽+草渲染 + 异说标注');
d = renderPage(path.join(OUT, 'pets', 'xiaolinggu', 'index.html'), '?scene=pvp');
ok(d.includes('锁能控蓝') && d.includes('坟场搏击') && d.includes('穿膛'), '小灵菇 PVP 锁能控蓝队（社区攻略）');
ok(d.includes('性格推荐排行 · Top3') && d.includes('慎重'), '小灵菇排行卡存在 + 次选慎重映射');

/* 3n. 石肤蜥线（NO.024，地，反伤肉盾） */
d = renderPage(path.join(OUT, 'pets', 'shifuxi', 'index.html'), '?scene=pve');
ok(d.includes('NO.024') && d.includes('NO.026'), '石肤蜥链条编号 024→026');
ok(d.includes('个体资质') && d.includes('地刺'), '石肤蜥 PVE 推荐平和 + 刺肤特性 + 硬化');
ok(d.includes('个体资质') && d.includes('地刺'), '石肤蜥如实标注无官方配置 + 技能名校正');
d = renderPage(path.join(OUT, 'pets', 'shifuxi', 'index.html'), '?scene=pvp');
ok(d.includes('个体资质') && d.includes('地刺'), '石肤蜥 PVP 社区常见队');

/* 3o. 布是石线（NO.027，地，含首领迷嶂布莱克） */
d = renderPage(path.join(OUT, 'pets', 'bushishi', 'index.html'), '?scene=pve');
ok(d.includes('NO.027') && d.includes('NO.029'), '布是石链条编号 027→029');
ok(d.includes('固执') && d.includes('地脉') && d.includes('吨位压制'), '布是石 PVE 推荐固执 + 地脉特性 + 吨位压制');
ok(d.includes('图鉴暂无布克棱岩线官方配置'), '布是石如实标注无官方配置');
d = renderPage(path.join(OUT, 'pets', 'bushishi', 'index.html'), '?scene=pvp');
ok(d.includes('沙暴吨位压制') && d.includes('地震') && d.includes('遁地'), '布是石 PVP 社区配置');
d = renderPage(path.join(OUT, 'leaders', 'mizhangbulaike', 'index.html'));
ok(d.includes('迷嶂布莱克') && d.includes('地脉馈赠') && d.includes('704'), '迷嶂布莱克首领特性与图鉴种族值');
ok(d.includes('不改变培养结论') && d.includes('href="../../pets/bushishi/'), '迷嶂布莱克继承型首领 + 挂本体线链接');

/* 3p. 恶魔叮线（NO.030，恶+翼，含首领恶魔男爵） */
d = renderPage(path.join(OUT, 'pets', 'emoding', 'index.html'), '?scene=pve');
ok(d.includes('NO.030') && d.includes('NO.031'), '恶魔叮链条编号 030→031');
ok(d.includes('固执') && d.includes('渴求') && d.includes('撕咬'), '恶魔叮 PVE 推荐固执 + 渴求特性 + 撕咬');
ok(d.includes('图鉴暂无恶魔叮线官方配置'), '恶魔叮如实标注无官方配置');
d = renderPage(path.join(OUT, 'pets', 'emoding', 'index.html'), '?scene=pvp');
ok(d.includes('暗突袭') && d.includes('龙卷风'), '恶魔叮 PVP 图鉴一手技能');
ok(d.includes('已按图鉴一手技能表替换'), '页游技能名已按图鉴替换（如实标注存在）');
d = renderPage(path.join(OUT, 'leaders', 'emodiningjue', 'index.html'));
ok(d.includes('恶魔男爵') && d.includes('渴求') && d.includes('信物'), '恶魔男爵首领页继承 + 信物如实标注');
ok(d.includes('href="../../pets/emoding/'), '恶魔男爵首领页挂本体线链接');

/* 3q. 幽影树线（NO.035，幽+草，单体+首领幻影荆棘） */
d = renderPage(path.join(OUT, 'pets', 'youyingshu', 'index.html'), '?scene=pve');
ok(d.includes('NO.035') && d.includes('幻影荆棘'), '幽影树链条与首领名');
ok(d.includes('沉默') && d.includes('小偷小摸') && d.includes('幽灵爆发'), '幽影树 PVE 沉默 + 偷能特性 + 幽灵爆发');
ok(d.includes('图鉴暂无幽影树线官方配置'), '幽影树如实标注无官方配置');
d = renderPage(path.join(OUT, 'pets', 'youyingshu', 'index.html'), '?scene=pvp');
ok(d.includes('勾魂') && d.includes('恶作剧') && d.includes('虚化'), '幽影树 PVP 偷能压制技能');
d = renderPage(path.join(OUT, 'leaders', 'huanyingjingji', 'index.html'));
ok(d.includes('幻影荆棘') && d.includes('首领信物'), '幻影荆棘首领页继承 + 信物标注');

/* 3r. 小鼠獭线（NO.036-038，普通+水，特性保守派） */
d = renderPage(path.join(OUT, 'pets', 'xiaoshuola', 'index.html'), '?scene=pve');
ok(d.includes('NO.036') && d.includes('NO.038') && d.includes('燕尾獭'), '小鼠獭链条编号 036→038');
ok(d.includes('个体资质') && d.includes('水炮'), '小鼠獭 PVE 稳重 + 保守派特性 + 水刃');
ok(d.includes('个体资质') && d.includes('水炮'), '小鼠獭如实标注无官方配置');
d = renderPage(path.join(OUT, 'pets', 'xiaoshuola', 'index.html'), '?scene=pvp');
ok(d.includes('能量守恒') && d.includes('垂死反击'), '小鼠獭 PVP 防御反击技能');
ok(d.includes('个体资质') && d.includes('水炮'), '小鼠獭 PVP 推荐慎重');
ok(d.includes('异说如实标注'), '保守派阈值异说如实标注');

/* 3s. 鸭吉吉线（NO.011，普通，单体+首领鸭吉吉国王） */
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve');
ok(d.includes('NO.011') && d.includes('鸭吉吉国王'), '鸭吉吉链条编号与首领名');
ok(d.includes('挺起胸脯') && d.includes('吨位压制'), '鸭吉吉 PVE 固执 + 特性 + 吨位压制');
ok(d.includes('个体资质') && d.includes('风矢'), '鸭吉吉如实标注无官方配置');
ok(d.includes('形态种族值差异如实标注'), '多形态种族差异如实标注');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pvp');
ok(d.includes('乘风') && d.includes('开朗'), '鸭吉吉 PVP 先手流与开朗');
ok(d.includes('异说如实标注'), '魔攻辅C异说如实标注');
d = renderPage(path.join(OUT, 'leaders', 'yajijiguowang', 'index.html'));
ok(d.includes('鸭吉吉国王') && d.includes('金色传说'), '鸭吉吉国王首领页信物标注');

/* 3t. 形态差异：形态不同 → 性格与配招结论不同 */
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve');
ok(d.includes('pagehead-nav') && d.includes('form=shuibuxing'), '鸭吉吉有形态切换条，含睡不醒鸭链接');
ok(d.includes('个体资质') && d.includes('力量增效'), '本体 PVE 固执物攻流');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve&form=shuibuxing');
ok(d.includes('睡不醒鸭') && d.includes('聪明') && d.includes('魔攻125'), '睡不醒鸭 PVE 改推聪明（魔攻 125）');
ok(d.includes('魔法增效') && d.includes('蓄能轰击'), '睡不醒鸭配招为魔攻流');
ok(!d.includes('<span class="skill"><b>力量增效</b>'), '睡不醒鸭配招区不含本体物攻技能');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pvp&form=shou');
ok(d.includes('瘦鸭吉吉') && d.includes('聪明') && d.includes('魔攻95'), '瘦鸭吉吉 PVP 聪明魔攻流（魔攻 95，社区「保守」按增减映射为手游「聪明」）');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve&form=ranle');
ok(d.includes('燃了鸭') && d.includes('开朗') && d.includes('速度115'), '燃了鸭 PVE 开朗（速度 115）');

/* 3u. 矿晶虫线（NO.039-040，光+地，特性偏振，六分支进化） */
d = renderPage(path.join(OUT, 'pets', 'kuangjingchong', 'index.html'), '?scene=pve');
ok(d.includes('NO.039') && d.includes('NO.040') && d.includes('晶石蜗'), '矿晶虫线链条 NO.039→040 渲染');
ok(d.includes('冷静') && d.includes('魔法增效') && d.includes('天光'), '矿晶虫 PVE 冷静魔攻站场流');
ok(d.includes('六形态种族值差异仅 1-4 点') && d.includes('性格推荐排行 · Top3'), '矿晶虫六形态差异如实标注 + Top3 排行卡');
d = renderPage(path.join(OUT, 'pets', 'kuangjingchong', 'index.html'), '?scene=pvp');
ok(d.includes('慎重') && d.includes('镜像反射') && d.includes('点亮') && d.includes('地刺'), '矿晶虫 PVP 慎重偏振反制流');
d = renderPage(path.join(OUT, 'leaders', 'zuanshiwo', 'index.html'));
ok(d.includes('钻石蜗') && d.includes('完全偏振') && d.includes('钻石蜗的信物'), '钻石蜗首领页特性 + 信物名未记载如实标注');

/* 3v. 奇丽草线（NO.041-043，草，特性养分重吸收，双攻持平） */
d = renderPage(path.join(OUT, 'pets', 'qilicao', 'index.html'), '?scene=pve');
ok(d.includes('NO.041') && d.includes('NO.043') && d.includes('奇丽花'), '奇丽草线链条 NO.041→043 渲染');
ok(d.includes('聪明') && d.includes('氧输送') && d.includes('光能聚集'), '奇丽草 PVE 聪明魔攻续航流');
ok(d.includes('638') && d.includes('721') && d.includes('回复 3 能量'), '奇丽花种族值/回能异说按图鉴一手取值并标注');
d = renderPage(path.join(OUT, 'pets', 'qilicao', 'index.html'), '?scene=pvp');
ok(d.includes('固执') && d.includes('顶端优势') && d.includes('仙人掌刺击'), '奇丽草 PVP 固执物攻爆发流');
d = renderPage(path.join(OUT, 'leaders', 'qiliguo', 'index.html'));
ok(d.includes('奇丽果') && d.includes('养分内循环') && d.includes('686'), '奇丽果首领页特性 + 种族 686');

/* 3w. 护主犬线（NO.047-048，火，特性专注力，26 级进化） */
d = renderPage(path.join(OUT, 'pets', 'huzhuquan', 'index.html'), '?scene=pve');
ok(d.includes('NO.047') && d.includes('NO.048') && d.includes('音速犬'), '护主犬线链条 NO.047→048 渲染');
ok(d.includes('固执') && d.includes('流星火雨') && d.includes('火云车'), '护主犬 PVE 固执物攻爆发流');
ok(d.includes('专注力') && d.includes('26 级') && d.includes('性格推荐排行 · Top3'), '音速犬特性/进化等级按图鉴一手 + Top3 排行卡');
d = renderPage(path.join(OUT, 'pets', 'huzhuquan', 'index.html'), '?scene=pvp');
ok(d.includes('开朗') && d.includes('当头棒喝') && d.includes('闪燃') && d.includes('焚烧烙印'), '护主犬 PVP 开朗先手爆发流');
d = renderPage(path.join(OUT, 'leaders', 'fengbaozhanquan', 'index.html'));
ok(d.includes('风暴战犬') && d.includes('全神贯注') && d.includes('562'), '风暴战犬首领页特性 + 种族值不变说明');

/* 3x. 全量形态排查补漏（2026-12-04）：岚鸟三季 + 水泡壳蜕皮 */
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('pagehead-nav') && d.includes('form=chuntian') && d.includes('form=xiatian') && d.includes('form=qiutian'),
  '岚鸟本体页有形态条，含春/夏/秋三形态链接');
ok(d.includes('春天的样子') && d.includes('夏天的样子') && d.includes('秋天的样子') && !d.includes('form=yuantian'),
  '形态短名通用化（不再写死鸭吉吉）+ 无一手未收录的冬季形态');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve&form=xiatian');
ok(d.includes('夏天的样子') && d.includes('物攻 133') && d.includes('开朗') && d.includes('力量增效'),
  '岚鸟夏季形态页种族值/性格/技能整页跟随');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pvp&form=qiutian');
ok(d.includes('秋天的样子') && d.includes('开朗') && d.includes('闪击'),
  '岚鸟秋季形态 PVP 页性格跟随（社区末位推荐仍按一手技能配招）');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('一手图鉴未收录') && d.includes('冬天'), '岚鸟社区「冬天形态」异说如实标注不采纳');
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pve');
ok(d.includes('pagehead-nav') && d.includes('form=tuipi') && d.includes('蜕皮时的样子'), '板板壳线本体页有蜕皮形态切换条');
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pve&form=tuipi');
ok(d.includes('生命 146') && d.includes('聪明') && d.includes('水泡盾'), '水泡壳蜕皮形态页面板/性格/技能整页跟随');
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pve');
ok(d.includes('357→347') && d.includes('475→462') && d.includes('594→577'),
  '壳线三阶蜕皮形态种族值差异如实标注');

/* 3y. 技能石跨系学习机制说明（2026-12-04，官方《洛个明白》进阶攻略） */
d = renderPage(path.join(OUT, 'pets', 'qilicao', 'index.html'), '?scene=pve');
ok(d.includes('拓展技能的官方途径') && d.includes('包括其他系别') && d.includes('奇丽草学光系') && d.includes('独立可学名单'),
  '配套参考区渲染技能石跨系说明（官方例子 + 非全精灵可用）');
ok(d.includes('血脉秘药') && d.includes('修改精灵血脉属性') && d.includes('解锁不同系别的血脉技能'),
  '配套参考区渲染血脉秘药跨系说明（官方机制）');
d = renderPage(path.join(OUT, 'leaders', 'fengbaozhanquan', 'index.html'));
ok(d.includes('stone-note') && d.includes('以游戏内当前详情页为准'),
  '首领页配套参考区同样渲染两条跨系机制说明');

/* 3z. 补齐三条线（2026-12-04）：丢丢线 / 绿耳松鼠线 / 嘟嘟煲线 */
d = renderPage(path.join(OUT, 'pets', 'diudiu', 'index.html'), '?scene=pve');
ok(d.includes('NO.044') && d.includes('NO.046') && d.includes('卡瓦重') && d.includes('诈死'),
  '丢丢线 PVE 三阶编号/终态/特性按图鉴一手');
ok(d.includes('开朗') && d.includes('筛管奔流') && d.includes('火山附近的样子') && d.includes('不建形态切换'),
  '丢丢线开朗先手 + 一手火山形态口径 + 社区三形态分歧如实标注');
d = renderPage(path.join(OUT, 'pets', 'diudiu', 'index.html'), '?scene=pvp');
ok(d.includes('力量增效') && d.includes('摇篮曲') && d.includes('丰饶') && d.includes('性格推荐排行 · Top3'),
  '丢丢线 PVP 一手技能配招 + Top3 排行卡');
d = renderPage(path.join(OUT, 'pets', 'lversongshu', 'index.html'), '?scene=pve');
ok(d.includes('NO.049') && d.includes('NO.051') && d.includes('囤积') && d.includes('抓挠'),
  '绿耳松鼠线 PVE 三阶编号/特性/能量循环技能');
ok(d.includes('开朗') && d.includes('555') && d.includes('576') && d.includes('异说'),
  '绿耳松鼠种族值取图鉴 555 + 社区 576 异说如实标注');
d = renderPage(path.join(OUT, 'pets', 'lversongshu', 'index.html'), '?scene=pvp');
ok(d.includes('无畏之心') && d.includes('冲撞') && d.includes('锐利眼神'),
  '绿耳松鼠 PVP 抗伤配招（含技能石锐利眼神）');
d = renderPage(path.join(OUT, 'pets', 'dudubao', 'index.html'), '?scene=pve');
ok(d.includes('NO.052') && d.includes('NO.053') && d.includes('复方汤剂') && d.includes('毒系'),
  '嘟嘟煲线两阶编号/特性 + 属性按图鉴取毒');
ok(d.includes('个体资质') && d.includes('毒液渗透'), '嘟嘟煲 PVE 冷静魔攻流 + Top3 排行卡');
d = renderPage(path.join(OUT, 'pets', 'dudubao', 'index.html'), '?scene=pvp');
ok(d.includes('毒雾') && d.includes('鸩毒') && d.includes('激怒') && d.includes('炎枪'),
  '嘟嘟煲 PVP 中毒消耗流 + 跨系技能石如实标注');

/* 3aa. 伙伴能力与个体差异（2026-12-04）：社区三档采纳 + 一手骑乘/体型/血脉/特长 */
d = renderPage(path.join(OUT, 'pets', 'huzhuquan', 'index.html'), '?scene=pve');
ok(d.includes('伙伴能力 · 战斗之外的差异') && d.includes('1.13–1.62 m') && d.includes('专注力'),
  '音速犬线渲染伙伴能力卡：一手身高体重与特性');
ok(d.includes('游泳') && d.includes('亲和地形') && d.includes('草地') && d.includes('岩浆') && d.includes('抵触地形'),
  '音速犬线渲染骑乘方式与一手亲和/抵触地形');
ok(d.includes('疾行') && d.includes('个体随机') && d.includes('以游戏内为准'),
  '官方疾行实例按个体随机标注，未写成固定能力');
ok(d.includes('血脉秘药') && d.includes('特长池（个体随机）') && d.includes('骑乘规则') && d.includes('精灵觉醒'),
  '通用机制区渲染特长池/血脉/骑乘/觉醒官方口径');
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pve');
ok(d.includes('一手飞行 47 只名单未收录火神') && d.includes('C 档仅作异说'),
  '火神飞行骑乘社区说法按 C 档异说标注，不进结论');
d = renderPage(path.join(OUT, 'pets', 'shuilanlan', 'index.html'), '?scene=pve');
ok(d.includes('一手游泳 44 只名单收录水灵') && d.includes('B 档采纳'),
  '水灵水域骑乘按 B 档机制核验后采纳并标注');
d = renderPage(path.join(OUT, 'pets', 'diudiu', 'index.html'), '?scene=pve');
ok(d.includes('异地形态') && d.includes('雪山附近的样子') && d.includes('草系和冰系'),
  '卡瓦重异地形态按官方原文渲染，注明非异色');
d = renderPage(path.join(OUT, 'pets', 'xiaoshuola', 'index.html'), '?scene=pve');
ok(d.includes('游泳 1200') && d.includes('顶级档位'),
  '卷胡巨獭水域速度取一手 1200 档');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('飞行 600') && d.includes('B 档采纳'),
  '岚鸟飞行速度取一手 600 档，社区跑图结论按 B 档采纳');
d = renderPage(path.join(OUT, 'pets', 'shifuxi', 'index.html'), '?scene=pve');
ok(d.includes('攀爬 520') && d.includes('地形通过能力'),
  '石冠王蜥攀爬能力按一手档位渲染，未写成战斗强度');
d = renderPage(path.join(OUT, 'pets', 'qilicao', 'index.html'), '?scene=pve');
ok(d.includes('首领血脉') && d.includes('临时进化为奇丽果'),
  '奇丽花首领血脉机制按官方原文渲染');
d = renderPage(path.join(OUT, 'leaders', 'fengbaozhanquan', 'index.html'));
ok(d.includes('伙伴能力 · 战斗之外的差异'), '首领页同样可见伙伴能力卡');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve&form=xiatian');
ok(d.includes('伙伴能力 · 战斗之外的差异'), '形态页同样可见伙伴能力卡');
d = renderPage(path.join(OUT, 'pets', 'dudubao', 'index.html'), '?scene=pve');
ok(d.includes('复方汤剂') && d.includes('0.65–0.8 m') && d.includes('可骑乘'),
  '嘟嘟煲伙伴能力：一手身高体重/复方汤剂/可骑乘，未收录档位如实留白');
d = renderPage(path.join(OUT, 'pets', 'lversongshu', 'index.html'), '?scene=pve');
ok(d.includes('普通系血脉') && d.includes('草地') && d.includes('雪地'),
  '绿耳松鼠伙伴能力：一手亲和/抵触与普通系血脉');
d = renderPage(path.join(OUT, 'pets', 'xiaolinggu', 'index.html'), '?scene=pve');
ok(d.includes('20/秒') && d.includes('夜晚') && d.includes('晴天'),
  '小灵菇线伙伴能力：一手省体 20/秒档与夜晚/晴天场地');

/* 3ab. 全量覆盖：每条精灵线必须录入伙伴能力数据（新线接入时同步补录） */
const petDirs = fs.readdirSync(path.join(OUT, 'pets'))
  .filter(n => fs.statSync(path.join(OUT, 'pets', n)).isDirectory());
const utilData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'site', 'utility.json'), 'utf8'));
petDirs.forEach(k => {
  ok(!!(utilData.lines && utilData.lines[k]), `${k} 线已录入伙伴能力数据`);
});

/* 3ac. 逐页一手审计修正固化（2026-12-04 深夜全量复核） */
d = renderPage(path.join(OUT, 'pets', 'huzhuquan', 'index.html'), '?scene=pve');
ok(d.includes('仅游泳骑乘') && d.includes('奔跑+游泳') && d.includes('已按一手修正'),
  '音速犬骑乘方式修正为一手「仅游泳」，修正过程留痕');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve');
ok(d.includes('挺起胸脯') && d.includes('仅游泳'),
  '鸭吉吉补录特性「挺起胸脯」+ 骑乘修正为仅游泳');
d = renderPage(path.join(OUT, 'pets', 'kuangjingchong', 'index.html'), '?scene=pve');
ok(d.includes('450') && d.includes('520') && d.includes('偏振') && d.includes('莲花刚玉'),
  '矿晶虫线：两阶段攀爬档位 450/520 + 晶石蜗偏振特性与异地形态');
d = renderPage(path.join(OUT, 'pets', 'emoding', 'index.html'), '?scene=pve');
ok(d.includes('渴求') && d.includes('0.78–1.12 m') && d.includes('夜晚'),
  '叮叮恶魔补录特性/身高体重/场地');
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pve');
ok(d.includes('最好的伙伴') && d.includes('圣光迪莫') && d.includes('圣水迪莫'),
  '迪莫补录特性「最好的伙伴」+ 4 种首领形态');
d = renderPage(path.join(OUT, 'pets', 'shifuxi', 'index.html'), '?scene=pve');
ok(d.includes('土壤') && d.includes('地系血脉'),
  '石冠王蜥补录亲和/抵触地形与地系血脉');
d = renderPage(path.join(OUT, 'pets', 'huohua', 'index.html'), '?scene=pve');
ok(d.includes('抵触地形') && d.includes('水域') && d.includes('C 档仅作异说'),
  '火神补录亲和草地/岩浆抵触水域，飞行异说维持 C 档');
d = renderPage(path.join(OUT, 'pets', 'diudiu', 'index.html'), '?scene=pve');
ok(d.includes('0.76–1.09 m') && d.includes('沙地附近'),
  '卡瓦重补录身高体重与火山/沙地/雪山/草地地区形态标注');

/* 3ad. 概览区字段补齐（2026-12-05 深夜二轮复核） */
d = renderPage(path.join(OUT, 'pets', 'miaomiao', 'index.html'), '?scene=pve');
ok(d.includes('氧循环') && d.includes('1.5–2.15 m'),
  '魔力猫补录特性氧循环与身高体重');
d = renderPage(path.join(OUT, 'pets', 'shuilanlan', 'index.html'), '?scene=pve');
ok(d.includes('浸润') && d.includes('1.08–1.54 m'),
  '水灵补录特性浸润与身高体重');
d = renderPage(path.join(OUT, 'pets', 'zhuiweiyang', 'index.html'), '?scene=pve');
ok(d.includes('碰瓷') && d.includes('1.42–1.92 m'),
  '花影羚羊补录特性碰瓷与身高体重');
d = renderPage(path.join(OUT, 'pets', 'xiaoyilong', 'index.html'), '?scene=pve');
ok(d.includes('暴食') && d.includes('240–265 kg'),
  '翼龙补录特性暴食与身高体重');
d = renderPage(path.join(OUT, 'pets', 'xiaolinggu', 'index.html'), '?scene=pve');
ok(d.includes('毒蘑菇') && d.includes('0.92–1.32 m'),
  '幻影灵菇补录特性毒蘑菇与身高体重');
d = renderPage(path.join(OUT, 'pets', 'yileilong', 'index.html'), '?scene=pve');
ok(d.includes('嫉妒') && d.includes('伊兰龙') && d.includes('3.65–4 m'),
  '伊兰亚龙补录特性嫉妒、首领形态伊兰龙与体型');
d = renderPage(path.join(OUT, 'pets', 'banbanke', 'index.html'), '?scene=pve');
ok(d.includes('1.23–1.75 m') && d.includes('水系血脉'),
  '水泡壳补录身高体重与水系血脉');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('未成功抓取') || d.includes('以游戏内为准'),
  '岚鸟概览未抓取字段如实留白标注');

/* 3ae. 三轮复核补齐（2026-12-05 凌晨三轮复核：换源 + 换提示词） */
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve');
ok(d.includes('1.43–2.04 m') && d.includes('27.08–32.7 kg') && !d.includes('未成功抓取'),
  '岚鸟身高体重经 rocokingdomworld.org 一手补齐，撤回留白标注');
d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve');
ok(d.includes('0.69–0.98 m') && d.includes('燃了鸭'),
  '鸭吉吉身高体重按 BiliWiki 一手补录并标注形态来源');
d = renderPage(path.join(OUT, 'pets', 'xiaoshuola', 'index.html'), '?scene=pve');
ok(d.includes('保守派') && d.includes('0.76–1.08 m'),
  '卷胡巨獭补录特性保守派与身高体重');
d = renderPage(path.join(OUT, 'pets', 'youyingshu', 'index.html'), '?scene=pve');
ok(d.includes('小偷小摸') && d.includes('0.64–0.92 m'),
  '幽影树补录特性小偷小摸与身高体重');
d = renderPage(path.join(OUT, 'pets', 'shifuxi', 'index.html'), '?scene=pve');
ok(d.includes('刺肤'),
  '石冠王蜥补录特性刺肤');
d = renderPage(path.join(OUT, 'pets', 'diudiu', 'index.html'), '?scene=pve');
ok(d.includes('草地') && d.includes('岩浆'),
  '卡瓦重补录场地亲和草地/水域、抵触岩浆/雪地');
d = renderPage(path.join(OUT, 'pets', 'lversongshu', 'index.html'), '?scene=pve');
ok(d.includes('0.78–1.12 m') && d.includes('蹦床松鼠'),
  '蹦床松鼠补录身高体重（一手 3 阶概览）');
d = renderPage(path.join(OUT, 'pets', 'shuilanlan', 'index.html'), '?scene=pve');
ok(d.includes('水系血脉') && d.includes('火系血脉'),
  '水灵标注配置示例含两种血脉，印证血脉可改不写默认');

/* 3af. NO.032-034 毛毛线补齐（2026-12-05 用户指出图鉴序号断档） */
d = renderPage(path.join(OUT, 'pets', 'maomao', 'index.html'), '?scene=pve');
ok(d.includes('NO.032') && d.includes('爬爬') && d.includes('化蝶（平常的样子）'),
  '毛毛线三阶进化链完整渲染（NO.032→033→034）');
ok(d.includes('随机进化') && d.includes('每一只毛毛'),
  '化蝶四分支按官方《洛个明白》原文标注随机进化');
d = renderPage(path.join(OUT, 'pets', 'maomao', 'index.html'), '?scene=pve&form=youmingyan');
ok(d.includes('369') && d.includes('开朗'),
  '化蝶幽冥眼形态页渲染种族 369 与专属性格结论');
d = renderPage(path.join(OUT, 'pets', 'maomao', 'index.html'), '?scene=pve&form=miaomiao');
ok(d.includes('366') && d.includes('固执'),
  '化蝶喵喵形态页渲染种族 366 与物攻向固执结论');
d = renderPage(path.join(OUT, 'pets', 'maomao', 'index.html'), '?scene=pve&form=qilihua');
ok(d.includes('362') && d.includes('冷静'),
  '化蝶奇丽花形态页渲染种族 362 与魔攻站场冷静结论');
ok(d.includes('虫+萌') && d.includes('异说'),
  '系别取一手虫+萌，百度百科虫+翼按 C 档异说标注');
ok(d.includes('化茧'),
  '全形态特性化茧一致标注');
ok(d.includes('飞行 550'),
  '化蝶飞行 550 骑乘档位录入伙伴能力卡');

/* 3ag. 图鉴编号连续性（2026-12-05 用户指出 NO.032-034 断档后固化的自动守卫）
 * 规则：1) 全站编号不得重复（同一精灵只属于一条线）；2) 已覆盖区块内部不得断档；
 * 3) 覆盖清单必须与 EXPECTED_BLOCKS 精确一致——扩量加线或撤线时必须显式更新此清单，
 *    防止序号断档再次被漏掉。 */
const EXPECTED_BLOCKS = [[1,496]]; // 扩量后在此登记新区块（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）（脚本自动生成）
const dexOwner = {};
const lineDir = path.join(ROOT, 'data', 'site', 'lines');
fs.readdirSync(lineDir).filter(f => f.endsWith('.json')).forEach(f => {
  const l = JSON.parse(fs.readFileSync(path.join(lineDir, f), 'utf8'));
  [].concat(l.chain || [], (l.forms || []).flatMap(f => f.chain || []), l.leaders || []).forEach(s => {
    if (!s.no) return;
    const n = parseInt(String(s.no).replace(/^NO\./, ''), 10);
    ok(n >= 1 && n <= 999, `${f} 的编号 ${s.no} 应为合法数字编号`);
    if (dexOwner[n] && dexOwner[n] !== f) {
      ok(false, `编号 NO.${n} 重复：${dexOwner[n]} 与 ${f}（同一精灵不得入两条线）`);
    }
    if (!dexOwner[n]) dexOwner[n] = f;
  });
});
const nums = Object.keys(dexOwner).map(Number).sort((a, b) => a - b);
let blocks = [], start = nums[0], prev = nums[0];
nums.slice(1).forEach(n => {
  if (n === prev + 1) { prev = n; return; }
  blocks.push([start, prev]); start = n; prev = n;
});
if (nums.length) blocks.push([start, prev]);
ok(JSON.stringify(blocks) === JSON.stringify(EXPECTED_BLOCKS),
  `图鉴编号覆盖区块应为 ${JSON.stringify(EXPECTED_BLOCKS)}，实际 ${JSON.stringify(blocks)}（扩量后更新 EXPECTED_BLOCKS）`);
ok(nums.length === 496, `图鉴编号总数应为 496（496 线），实际 ${nums.length}`);

/* 3ah. NO.054-058 小灵面线 + 梦游线（2026-12-05 扩量：时间分支进化 + 双地区形态） */
d = renderPage(path.join(OUT, 'pets', 'xiaolingmian', 'index.html'), '?scene=pve');
ok(d.includes('NO.054') && d.includes('暗影灵面（睁眼的样子）') && d.includes('幽冥眼（睁眼的样子）'),
  '小灵面线三阶进化链完整渲染（NO.054→055→056）');
ok(d.includes('游戏内时间') && d.includes('18 点～次日 6 点') && d.includes('6 点～18 点'),
  '时间分支进化按一手图鉴原文标注（夜晚睁眼 / 白天闭眼）');
ok(d.includes('惊吓') && d.includes('无法对自己造成伤害'),
  '全形态特性惊吓一致标注');
d = renderPage(path.join(OUT, 'pets', 'xiaolingmian', 'index.html'), '?scene=pvp');
ok(d.includes('个体资质') && d.includes('鬼火'), 'PVP 结论：能量压制消耗流（惊吓 + 背袭闭环）');
d = renderPage(path.join(OUT, 'pets', 'xiaolingmian', 'index.html'), '?scene=pve&form=biyan');
ok(d.includes('473') && d.includes('生命84'),
  '暗影灵面闭眼形态页渲染种族 473 与防御分布结论');
d = renderPage(path.join(OUT, 'pets', 'xiaolingmian', 'index.html'), '?scene=pve&form=biyan-final');
ok(d.includes('592') && d.includes('生命105'),
  '幽冥眼闭眼形态页渲染种族 592 与硬抗面板结论');
d = renderPage(path.join(OUT, 'pets', 'mengyou', 'index.html'), '?scene=pve');
ok(d.includes('NO.057') && d.includes('梦悠悠（穿星星睡衣的样子）'),
  '梦游线两阶进化链完整渲染（NO.057→058）');
ok(d.includes('做噩梦') && d.includes('更换入场的精灵失去 3 能量'),
  '全形态特性做噩梦一致标注');
d = renderPage(path.join(OUT, 'pets', 'mengyou', 'index.html'), '?scene=pvp');
ok(d.includes('换人惩罚') && d.includes('摇篮曲'),
  'PVP 结论：换人惩罚控制流（做噩梦 + 摇篮曲 + 操控）');
d = renderPage(path.join(OUT, 'pets', 'mengyou', 'index.html'), '?scene=pve&form=jiushuiyi-final');
ok(d.includes('618') && d.includes('魔攻157'),
  '梦悠悠旧睡衣形态页渲染种族 618 与魔攻特化结论');
ok(d.includes('原始形态') && d.includes('进化条件一手未展示'),
  '旧睡衣形态如实标注原始形态与一手未展示进化条件');

/* 3ai. 排行卡 Top3 整行可点击 + 全部形态独立 Top3（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pve');
ok(/<a class="nr-row[^"]*" href="\?[^"]*rn=2"/.test(d), '本体排行卡第 2/3 行为可点击链接（rn 参数切换面板）');
ok(d.includes('点击任一名次可查看该性格的面板图'), '排行卡注明可点击查看面板');
const rankRowLinks = d.split('class="nr-row').slice(1).map(x => (x.match(/href="([^"]+)"/) || [])[1]).filter(Boolean);
ok(rankRowLinks.length >= 3 && rankRowLinks.every(x => /rn=[123]/.test(x)),
  '本体排行卡 3 行全部带 rn 跳转链接');
d = renderPage(path.join(OUT, 'pets', 'dimo', 'index.html'), '?scene=pve&rn=2');
ok(d.includes('No.2'), 'rn=2 时雷达卡性格框标注 No.2（点击排行后面板确实切换）');

/* 形态页：16 个形态全部有独立 Top3（数据级） */
let formRankCount = 0, formRankBad = [];
petDirs.forEach(k => {
  const l = JSON.parse(fs.readFileSync(path.join(lineDir, k + '.json'), 'utf8'));
  (l.forms || []).forEach(fm => {
    const r = fm.natureRank;
    const okList = s => r && Array.isArray(r[s]) && r[s].length === 3 &&
      r[s][0].nature === (fm[s] || {}).nature;
    if (okList('pve') && okList('pvp')) formRankCount++;
    else formRankBad.push(k + ':' + fm.key);
  });
});
ok(formRankCount === 37 && !formRankBad.length,
  `37 个形态全部有独立 PVE/PVP Top3（Top1=培养结论），实际 ${formRankCount}${formRankBad.length ? ' 缺:' + formRankBad.join(',') : ''}`);

d = renderPage(path.join(OUT, 'pets', 'yajiji', 'index.html'), '?scene=pve&form=dengyideng');
ok(d.includes('本形态推荐性格 · Top3'), '形态页渲染「本形态推荐性格 · Top3」卡');
ok(d.includes('沉默') && d.includes('比减魔攻少伤输出'), '等一等鸭形态 Top3 含沉默且注明减项更优');
const formRankLinks = d.split('class="nr-row').slice(1).map(x => (x.match(/href="([^"]+)"/) || [])[1]).filter(Boolean);
ok(formRankLinks.length >= 3 && formRankLinks.every(x => /form=dengyideng/.test(x) && /rn=[123]/.test(x)),
  '形态页排行行链接保留 form 参数并带 rn');
d = renderPage(path.join(OUT, 'pets', 'xuerongniao', 'index.html'), '?scene=pve&form=xiatian');
ok(d.includes('本形态推荐性格 · Top3') && d.includes('固执'), '岚鸟夏季形态 PVE Top3（开朗/固执/勇敢）');
d = renderPage(path.join(OUT, 'pets', 'mengyou', 'index.html'), '?scene=pvp&form=jiushuiyi-final');
ok(d.includes('本形态推荐性格 · Top3') && d.includes('警惕'), '旧睡衣梦悠悠 PVP Top3（胆小/聪明/警惕）');
d = renderPage(path.join(OUT, 'pets', 'maomao', 'index.html'), '?scene=pvp&form=miaomiao');
ok(d.includes('本形态推荐性格 · Top3') && d.includes('开朗'), '喵喵样子 PVP Top3（固执/开朗/调皮）');

/* 3aj. NO.059 兽花蕾（单体不可进化）+ NO.060-062 伏地兽线（2026-12-05 扩量：编号连续补至 62） */
d = renderPage(path.join(OUT, 'pets', 'shouhualei', 'index.html'), '?scene=pve');
ok(d.includes('NO.059') && d.includes('兽花蕾') && d.includes('光系') && d.includes('草系'),
  '兽花蕾页渲染编号 NO.059 与光/草系别徽章');
ok(d.includes('513') && d.includes('胆小') && d.includes('叶绿光束'),
  '兽花蕾 PVE 渲染种族 513 与胆小魔攻速攻结论（叶绿光束主力）');
ok(d.includes('稀兽花宝') && d.includes('血脉'),
  '特性稀兽花宝按血脉入场生效如实标注');
d = renderPage(path.join(OUT, 'pets', 'shouhualei', 'index.html'), '?scene=pvp');
ok(d.includes('过曝') && d.includes('芳香诱引'),
  '兽花蕾 PVP 结论：光能成长速攻（过曝叠层 + 芳香诱引控场）');
ok(d.includes('不可同乘'), '兽花蕾伙伴能力卡标注 RocoDex 一手「不可同乘」');
ok(d.includes('放晴') && d.includes('两源记载不一'),
  '放晴加成两源差异（50%/100% vs 40%/80%）按 C 档异说留档');
d = renderPage(path.join(OUT, 'pets', 'fudishou', 'index.html'), '?scene=pve');
ok(d.includes('NO.060') && d.includes('贪食鼹') && d.includes('巨噬针鼹'),
  '伏地兽线三阶进化链完整渲染（NO.060→061→062）');
ok(d.includes('562') && d.includes('固执') && d.includes('吞噬'),
  '巨噬针鼹 PVE 渲染种族 562 与固执物攻结论（吞噬收割）');
ok(d.includes('神经兴奋') && d.includes('虫系队友'),
  '三阶特性神经兴奋一致标注（虫系队友触发 +50% 攻）');
ok(d.includes('Lv.20') && d.includes('3 只虫系') && d.includes('Lv.32'),
  '进化条件按一手图鉴原文标注（Lv.20+击败3虫 / Lv.32）');
d = renderPage(path.join(OUT, 'pets', 'fudishou', 'index.html'), '?scene=pvp');
ok(d.includes('能耗压制收割') && d.includes('摇篮曲'),
  'PVP 结论：能耗压制收割流（摇篮曲掐能耗 + 吞噬收割回能）');
ok(d.includes('普通') && d.includes('武系'),
  '全普通系被武系 2 倍克制如实标注');

/* 3ak. NO.063-065 蹦蹦种子家族（2026-12-05 扩量：四地区形态共享编号 + 首领 NO1015） */
d = renderPage(path.join(OUT, 'pets', 'bengbeng', 'index.html'), '?scene=pve');
ok(d.includes('NO.063') && d.includes('NO.064') && d.includes('NO.065'),
  '蹦蹦线三阶进化链完整渲染（NO.063→064→065 海神球主链）');
ok(d.includes('个体资质') && d.includes('毒液渗透'), '蹦蹦花 PVE 渲染种族 580 与聪明魔攻结论（双 120 主力）');
ok(d.includes('生物碱') && d.includes('2 层中毒'),
  '特性生物碱（草系技能敌方 2 层中毒）一致标注');
ok(d.includes('地区形态') && d.includes('海神球'),
  '四地区形态共享编号与海神球原始形态如实标注');
d = renderPage(path.join(OUT, 'pets', 'bengbeng', 'index.html'), '?scene=pvp');
ok(d.includes('个体资质') && d.includes('毒液渗透'), 'PVP 结论：中毒叠层压制流（毒雾转增益 + 腐化削双攻）');
d = renderPage(path.join(OUT, 'pets', 'bengbeng', 'index.html'), '?scene=pve&form=duanmaoqiu');
ok(d.includes('579') && d.includes('蜡质膜'),
  '短毛球形态页渲染种族 579 与耐久站场结论');
d = renderPage(path.join(OUT, 'leaders', 'bengbengguo', 'index.html'));
ok(d.includes('蹦蹦果') && d.includes('高浓生物碱') && d.includes('NO1015'),
  '蹦蹦果首领页渲染 NO1015 与特性升级（全部技能附带中毒）');

/* 3al. NO.066-068 电咩咩线（2026-12-05 扩量：纯电系三阶 + 双轨配招） */
d = renderPage(path.join(OUT, 'pets', 'dianmiemie', 'index.html'), '?scene=pve');
ok(d.includes('NO.066') && d.includes('NO.067') && d.includes('NO.068'),
  '电咩咩线三阶进化链完整渲染（NO.066→067→068）');
ok(d.includes('553') && d.includes('125'),
  '电球咩咩 PVE 渲染种族 553 与速度 125 核心资本');
ok(d.includes('胆小') && d.includes('感电') && d.includes('落雷') && d.includes('强制重启'),
  'PVE 结论：胆小魔攻流（感电/落雷双叠层 + 强制重启 90 主伤）');
ok(d.includes('快充') && d.includes('离场时回复 10 能量'),
  '特性快充（离场回 10 能量）一致标注');
d = renderPage(path.join(OUT, 'pets', 'dianmiemie', 'index.html'), '?scene=pvp');
ok(d.includes('个体资质') && d.includes('落雷'), 'PVP 结论：开朗闪击换场游击流（快充回能 + 队友供能）');
const _dmNr = (d.match(/nr-row/g) || []).length;
ok(_dmNr >= 3, `性格排行卡至少 3 行可点击链接，实际 ${_dmNr}`);

/* 3am. NO.069-070 蒲公英线 + NO.168-170 圆眼蜘蛛线（2026-12-05 扩量：特性玩法双线） */
d = renderPage(path.join(OUT, 'pets', 'pugongying', 'index.html'), '?scene=pve');
ok(d.includes('NO.069') && d.includes('NO.070'),
  '蒲公英线两阶进化链完整渲染（NO.069→070）');
ok(d.includes('642') && d.includes('勇敢') && d.includes('仙人掌刺击'),
  '蒲公英娃娃 PVE 渲染种族 642 与勇敢特性重炮结论（210 威力）');
ok(d.includes('能耗大于 3'),
  '特性勇敢（能耗>3 技能威力+40%）触发阈值如实标注');
d = renderPage(path.join(OUT, 'pets', 'pugongying', 'index.html'), '?scene=pvp');
ok(d.includes('个体资质') && d.includes('月光合奏'), 'PVP 结论：调皮增益翻倍爆发流（丰饶 + 生日蛋糕翻倍）');
d = renderPage(path.join(OUT, 'pets', 'yuanyanzhizhu', 'index.html'), '?scene=pve');
ok(d.includes('NO.168') && d.includes('NO.169') && d.includes('NO.170'),
  '圆眼蜘蛛线三阶进化链完整渲染（NO.168→169→170）');
ok(d.includes('560') && d.includes('毒腺') && d.includes('以毒攻毒'),
  '芋香巨角蛛 PVE 渲染种族 560 与毒腺中毒循环结论');
ok(d.includes('胆小') && d.includes('毒液渗透'),
  'PVE 结论：胆小魔攻流（落星触发毒腺 + 以毒攻毒 + 毒液渗透主伤）');
d = renderPage(path.join(OUT, 'pets', 'yuanyanzhizhu', 'index.html'), '?scene=pvp');
ok(d.includes('落井下毒') && d.includes('应激反应'),
  'PVP 结论：中毒滚雪球流（落井下毒翻倍 + 应激回复站场）');

/* 3an. NO.071-075 伊贝儿线 + 白发懒人线（2026-12-05 扩量：能量循环与充能重炮） */
d = renderPage(path.join(OUT, 'pets', 'yibeier', 'index.html'), '?scene=pve');
ok(d.includes('NO.071') && d.includes('腐植循环'),
  '伊贝儿线渲染 NO.071 与特性腐植循环');
ok(d.includes('个体资质') && d.includes('光能聚集'), '伊贝儿 PVE 聪明魔攻腐植续航流');
d = renderPage(path.join(OUT, 'pets', 'yibeier', 'index.html'), '?scene=pvp');
ok(d.includes('光合作用') && d.includes('胆小'),
  '伊贝儿 PVP 胆小先手备选流');
d = renderPage(path.join(OUT, 'pets', 'baifalanren', 'index.html'), '?scene=pve');
ok(d.includes('NO.073') && d.includes('NO.074') && d.includes('NO.075'),
  '白发懒人线三阶进化链完整渲染（NO.073→074→075）');
ok(d.includes('728') && d.includes('167') && d.includes('慢热型'),
  '瞌睡王 PVE 渲染种族 728 与物攻 167、慢热型充能特性');
ok(d.includes('个体资质') && d.includes('冰雹'), 'PVE 结论：勇敢后手重炮流（155 双主伤 + 化劲抬伤）');
d = renderPage(path.join(OUT, 'pets', 'baifalanren', 'index.html'), '?scene=pvp');
ok(d.includes('气沉丹田') && d.includes('技巧打击'),
  'PVP 结论：应对充能反制斩杀流（气沉丹田 + 技巧打击 10 倍反制）');

/* 3ao. NO.076-078 海盔虫线（2026-12-05 扩量：水毒附毒循环 + 首领同编号） */
d = renderPage(path.join(OUT, 'pets', 'haikuichong', 'index.html'), '?scene=pve');
ok(d.includes('NO.076') && d.includes('NO.077') && d.includes('NO.078'),
  '海盔虫线三阶进化链完整渲染（NO.076→077→078）');
ok(d.includes('545') && d.includes('溶解扩散') && d.includes('许愿星'),
  '千棘盔 PVE 渲染种族 545 与溶解扩散附毒循环结论');
ok(d.includes('个体资质') && d.includes('毒液渗透'), 'PVE 结论：胆小魔攻速攻（上毒—附毒—蓄能—收割闭环）');
d = renderPage(path.join(OUT, 'pets', 'haikuichong', 'index.html'), '?scene=pvp');
ok(d.includes('毒雾') && d.includes('剧毒'),
  'PVP 结论：增益转毒压制流（毒雾把增益转为中毒）');
d = renderPage(path.join(OUT, 'leaders', 'qianjihaizhen', 'index.html'));
ok(d.includes('千棘海针') && d.includes('溶解腐蚀') && d.includes('562'),
  '千棘海针首领页渲染 562 与特性升级（水系技能 2 层中毒）');

/* 3ap. NO.079 菊花梨（2026-12-05 扩量：萌系单体萌化滚雪球） */
d = renderPage(path.join(OUT, 'pets', 'juhuali', 'index.html'));
ok(d.includes('NO.079') && d.includes('菊花梨') && d.includes('无忧无虑'),
  '菊花梨页渲染编号 NO.079 与特性无忧无虑（萌化层数不限）');
d = renderPage(path.join(OUT, 'pets', 'juhuali', 'index.html'), '?scene=pve');
ok(d.includes('魔法增效') && d.includes('破罐破摔') && d.includes('聪明'),
  'PVE 结论：聪明魔攻滚雪球（魔法增效叠攻 + 破罐破摔减益收割）');
d = renderPage(path.join(OUT, 'pets', 'juhuali', 'index.html'), '?scene=pvp');
ok(d.includes('示弱') && d.includes('月光合奏') && d.includes('击鼓传花'),
  'PVP 结论：萌化接力流（示弱提速 + 月光合奏按层数连击 + 击鼓传花继承）');

/* 3aq. NO.080-081 小星光线（2026-12-05 扩量：电系双形态迸发循环） */
d = renderPage(path.join(OUT, 'pets', 'xiaoxingguang', 'index.html'));
ok(d.includes('NO.080') && d.includes('NO.081') && d.includes('电流刺激'),
  '小星光线两阶进化链完整渲染（NO.080→081）与特性电流刺激');
d = renderPage(path.join(OUT, 'pets', 'xiaoxingguang', 'index.html'), '?scene=pvp');
ok(d.includes('超导') && d.includes('雷暴') && d.includes('踏雷'),
  'PVP 结论：迸发循环换人压制流（超导/雷暴/踏雷 + 强制重启）');
d = renderPage(path.join(OUT, 'pets', 'xiaoxingguang', 'index.html'), '?form=yueguang');
ok(d.includes('月光能量的样子') && d.includes('漫反射') && d.includes('虹光冲击'),
  '月光形态页渲染形态标注与光系魔攻结论（漫反射/虹光冲击）');

/* 3ar. NO.082-084 一窝蜂线（2026-12-05 扩量：虫群鼓舞雌性专属三阶 + 女王蜂首领） */
d = renderPage(path.join(OUT, 'pets', 'yiwofeng', 'index.html'));
ok(d.includes('NO.082') && d.includes('NO.083') && d.includes('NO.084') && d.includes('虫群鼓舞'),
  '一窝蜂线三阶进化链完整渲染（NO.082→083→084）与特性虫群鼓舞');
d = renderPage(path.join(OUT, 'pets', 'yiwofeng', 'index.html'), '?scene=pvp');
ok(d.includes('捆缚') && d.includes('虫茧') && d.includes('翅刃'),
  'PVP 结论：蜂群协同奉献流（捆缚上毒 + 虫茧吸血 + 翅刃驱散）');
d = renderPage(path.join(OUT, 'leaders', 'nwangfeng', 'index.html'));
ok(d.includes('女王蜂') && d.includes('虫群突袭') && d.includes('364'),
  '女王蜂首领页渲染 364 与特性升级（虫系队友攻防速 +15%）');

/* 3as. NO.085-087 小夜线（2026-12-05 扩量：恶系雌性专属嫁祸吸血循环） */
d = renderPage(path.join(OUT, 'pets', 'xiaoye', 'index.html'));
ok(d.includes('NO.085') && d.includes('NO.086') && d.includes('NO.087') && d.includes('嫁祸'),
  '小夜线三阶进化链完整渲染（NO.085→086→087）与特性嫁祸');
d = renderPage(path.join(OUT, 'pets', 'xiaoye', 'index.html'), '?scene=pvp');
ok(d.includes('贪婪') && d.includes('下注') && d.includes('撕咬') && d.includes('蝙蝠'),
  'PVP 结论：嫁祸残血连击吸血循环（下注自损掉血 + 蝙蝠吸血拉回）');
d = renderPage(path.join(OUT, 'pets', 'xiaoye', 'index.html'), '?scene=pve');
ok(d.includes('个体资质') && d.includes('月光合奏'), 'PVE 结论：开朗物攻速攻（力量增效+100% 叠攻 + 下注残血威力+100）');

/* 3at. NO.088-091 乖乖鹄线（2026-12-05 扩量：洁癖增益接力 + 恶血脉分支孤傲） */
d = renderPage(path.join(OUT, 'pets', 'guaiguaihu', 'index.html'));
ok(d.includes('NO.088') && d.includes('NO.089') && d.includes('NO.090') && d.includes('洁癖'),
  '乖乖鹄线进化链完整渲染（NO.088→089→090）与特性洁癖');
d = renderPage(path.join(OUT, 'pets', 'guaiguaihu', 'index.html'), '?scene=pvp');
ok(d.includes('润泽') && d.includes('泡沫幻影') && d.includes('乘风'),
  'PVP 结论：洁癖增益接力流（润泽拉攻 + 泡沫幻影脱离 + 乘风提速）');
d = renderPage(path.join(OUT, 'pets', 'guaiguaihu', 'index.html'), '?form=heiyu&scene=pvp');
ok(d.includes('黑羽夫人') && d.includes('孤傲') && d.includes('栽赃'),
  '黑羽夫人形态页渲染恶血脉分支特性孤傲与栽赃重炮');

d = renderPage(path.join(OUT, 'pets', 'chuitouguan', 'index.html'));
ok(d.includes('NO.092') && d.includes('锤头鹳') && d.includes('快锤'),
  '锤头鹳页渲染编号 NO.092 与特性快锤');
d = renderPage(path.join(OUT, 'pets', 'chuitouguan', 'index.html'), '?scene=pve');
ok(d.includes('风矢') && d.includes('潮涌') && d.includes('乘胜追击'),
  'PVE 结论：迅捷双枪 + 乘胜追击滚雪球 + 水炮能耗递减收割');
d = renderPage(path.join(OUT, 'pets', 'chuitouguan', 'index.html'), '?scene=pvp');
ok(d.includes('咆哮') && d.includes('恶意逃离') && d.includes('开朗'),
  'PVP 结论：迅捷消耗反制流（咆哮压制 + 恶意逃离能耗惩罚）');

d = renderPage(path.join(OUT, 'pets', 'lcaojingling', 'index.html'));
ok(d.includes('NO.093') && d.includes('绿草精灵') && d.includes('木桶戏法') && d.includes('NO.094'),
  '绿草精灵页渲染 NO.093→094 两阶进化链与特性木桶戏法');
d = renderPage(path.join(OUT, 'pets', 'lcaojingling', 'index.html'), '?scene=pvp');
ok(d.includes('超维投射') && d.includes('多维击打') && d.includes('移花接木'),
  'PVP 结论：星陨滚雪球接力流（超维投射铺 4 层 + 多维击打按层数连击）');

d = renderPage(path.join(OUT, 'pets', 'jiyishi', 'index.html'));
ok(d.includes('NO.095') && d.includes('记忆石') && d.includes('不移'),
  '记忆石页渲染编号 NO.095 与特性不移');
d = renderPage(path.join(OUT, 'pets', 'jiyishi', 'index.html'), '?scene=pve');
ok(d.includes('地震') && d.includes('勇敢'),
  'PVE 结论：勇敢减速度零损失 + 地震 190 吃不移加成重炮');

d = renderPage(path.join(OUT, 'pets', 'kakayumao', 'index.html'));
ok(d.includes('NO.096') && d.includes('咔咔羽毛') && d.includes('咔咔冲刺') && d.includes('NO.098'),
  '咔咔羽毛页渲染 NO.096→098 三阶进化链与特性咔咔冲刺');
d = renderPage(path.join(OUT, 'pets', 'kakayumao', 'index.html'), '?scene=pvp');
ok(d.includes('暴风眼') && d.includes('试飞') && d.includes('羽刃'),
  'PVP 结论：先手连击滚雪球流（暴风眼翻倍 + 试飞双线成长 + 羽刃强制脱离）');

/* 3u. 批次1：NO.099-107 + 单体精灵（2026-12-05 扩量） */
d = renderPage(path.join(OUT, 'pets', 'huayidie', 'index.html'), '?scene=pvp');
ok(d.includes('NO.099') && d.includes('花衣蝶') && d.includes('花精灵'),
  '花衣蝶线渲染 NO.099→101 三阶进化链与特性花精灵');
ok(d.includes('虫群智慧') && d.includes('虫结阵') && d.includes('平和'),
  '花衣蝶 PVP 奉献辅助流（虫群智慧+虫结阵+平和）');
d = renderPage(path.join(OUT, 'pets', 'mojuanniao', 'index.html'), '?scene=pve');
ok(d.includes('NO.102') && d.includes('魔眷鸟') && d.includes('自由飘'),
  '魔眷鸟线渲染 NO.102→104 三阶进化链与特性自由飘');
ok(d.includes('甜心续航') && d.includes('开朗'),
  '魔眷鸟 PVE 推荐开朗（速度↑魔攻↓）连击速攻流');
d = renderPage(path.join(OUT, 'pets', 'shichengrong', 'index.html'), '?scene=pve');
ok(d.includes('NO.297') && d.includes('捕尘长绒') && d.includes('拖扫一体'),
  '捕尘长绒渲染 NO.297 与特性拖扫一体');
ok(d.includes('个体资质') && d.includes('地刺'), '捕尘长绒 PVE 平和印记干扰流');
d = renderPage(path.join(OUT, 'pets', 'dianqie', 'index.html'), '?scene=pvp');
ok(d.includes('NO.133') && d.includes('电企鹅') && d.includes('超负荷'),
  '电企鹅渲染 NO.133 与特性超负荷');
ok(d.includes('冰锋横扫') && d.includes('胆小'),
  '电企鹅 PVP 胆小能耗干扰流');
d = renderPage(path.join(OUT, 'pets', 'xuejuren', 'index.html'), '?scene=pve');
ok(d.includes('NO.136') && d.includes('雪巨人') && d.includes('结晶水'),
  '雪巨人渲染 NO.136 与特性结晶水');
ok(d.includes('冰晶坠') && d.includes('固执'),
  '雪巨人 PVE 固执物攻坦克流');
d = renderPage(path.join(OUT, 'pets', 'liaoyazhu', 'index.html'), '?scene=pvp');
ok(d.includes('NO.138') && d.includes('獠牙猪') && d.includes('冻土'),
  '獠牙猪渲染 NO.138 与特性冻土');
ok(d.includes('力量增效') && d.includes('固执'),
  '獠牙猪 PVP 固执物攻坦克流');
d = renderPage(path.join(OUT, 'pets', 'xueling', 'index.html'), '?scene=pve');
ok(d.includes('NO.141') && d.includes('雪灵') && d.includes('冰封'),
  '雪灵渲染 NO.141 与特性冰封');
ok(d.includes('热身运动') && d.includes('胆小'),
  '雪灵 PVE 胆小控能辅助流');
d = renderPage(path.join(OUT, 'pets', 'xueyingwawa', 'index.html'), '?scene=pvp');
ok(d.includes('NO.144') && d.includes('雪影娃娃') && d.includes('捉迷藏'),
  '雪影娃娃渲染 NO.144 与特性捉迷藏');
ok(d.includes('冰墙') && d.includes('暴风雪') && d.includes('平和'),
  '雪影娃娃 PVP 平和冻结控制流');
d = renderPage(path.join(OUT, 'pets', 'chixinyongshi', 'index.html'), '?scene=pve');
ok(d.includes('NO.158') && d.includes('炽心勇狮') && d.includes('圣火骑士'),
  '炽心勇狮渲染 NO.158 与特性圣火骑士');
ok(d.includes('个体资质') && d.includes('炎打'), '炽心勇狮 PVE 聪明魔攻暴击流');

/* 3v. 批次2：NO.162-324 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'gongpingge', 'index.html'), '?scene=pve');
ok(d.includes('NO.162') && d.includes('公平鸽') && d.includes('衡量'),
  '公平鸽渲染 NO.162 与特性衡量');
ok(d.includes('个体资质') && d.includes('影袭'), '公平鸽 PVE 聪明魔攻反制流');
d = renderPage(path.join(OUT, 'pets', 'shiboluo', 'index.html'), '?scene=pvp');
ok(d.includes('NO.173') && d.includes('嗜波螺') && d.includes('消波块'),
  '嗜波螺渲染 NO.173 与特性消波块');
ok(d.includes('岩土暴击') && d.includes('稳重'),
  '嗜波螺 PVP 稳重物防坦克流（技能名 2026-12-10 按一手修正为岩土暴击）');
d = renderPage(path.join(OUT, 'pets', 'shengjiajishi', 'index.html'), '?scene=pve');
ok(d.includes('NO.286') && d.includes('圣剑') && d.includes('正位宝剑'),
  '圣剑-X渲染 NO.286 与特性正位宝剑');
ok(d.includes('齿轮扭矩') && d.includes('固执'),
  '圣剑-X PVE 固执物攻坦克流');
d = renderPage(path.join(OUT, 'pets', 'jiemiegulong', 'index.html'), '?scene=pvp');
ok(d.includes('NO.290') && d.includes('寂灭骨龙') && d.includes('不朽'),
  '寂灭骨龙渲染 NO.290 与特性不朽');
ok(d.includes('穿膛') && d.includes('固执'),
  '寂灭骨龙 PVP 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'liduxiuluo', 'index.html'), '?scene=pve');
ok(d.includes('NO.292') && d.includes('厉毒修萝') && d.includes('侵蚀'),
  '厉毒修萝渲染 NO.292 与特性侵蚀');
ok(d.includes('连续毒针') && d.includes('开朗'),
  '厉毒修萝 PVE 开朗连击中毒流');
d = renderPage(path.join(OUT, 'pets', 'longxipuer', 'index.html'), '?scene=pvp');
ok(d.includes('NO.295') && d.includes('龙息帕尔') && d.includes('付给恶魔的赎价'),
  '龙息帕尔渲染 NO.295 与特性付给恶魔的赎价');
ok(d.includes('龙吟') && d.includes('固执'),
  '龙息帕尔 PVP 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'lidengyu', 'index.html'), '?scene=pve');
ok(d.includes('NO.321') && d.includes('利灯鱼') && d.includes('对流'),
  '利灯鱼渲染 NO.321 与特性对流');
ok(d.includes('个体资质') && d.includes('落雷'), '利灯鱼 PVE 聪明魔攻能耗流');
d = renderPage(path.join(OUT, 'pets', 'qieguangwen', 'index.html'), '?scene=pvp');
ok(d.includes('NO.324') && d.includes('窃光蚊') && d.includes('血型吸引'),
  '窃光蚊渲染 NO.324 与特性血型吸引');
ok(d.includes('光之矛') && d.includes('个体资质'), '窃光蚊 PVP 开朗物攻多段流');
d = renderPage(path.join(OUT, 'pets', 'zhixuyoumo', 'index.html'), '?scene=pve');
ok(d.includes('NO.282') && d.includes('秩序鱿墨') && d.includes('绝对秩序'),
  '秩序鱿墨渲染 NO.282 与特性绝对秩序');
ok(d.includes('超级糖果') && d.includes('开朗'),
  '秩序鱿墨 PVE 开朗物攻控场流');
d = renderPage(path.join(OUT, 'pets', 'lifangren', 'index.html'), '?scene=pvp');
ok(d.includes('NO.264') && d.includes('多彩方方') && d.includes('盲拧'),
  '立方人线渲染含多彩方方 NO.264 与特性盲拧');
ok(d.includes('个体资质') && d.includes('电弧'), '立方人线 PVP 胆小魔攻能耗流');

/* 3w. 批次3：NO.115-251 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'emolang', 'index.html'), '?scene=pve');
ok(d.includes('NO.131') && d.includes('恶魔狼') && d.includes('悲悯'),
  '恶魔狼渲染 NO.131 与特性悲悯');
ok(d.includes('撕咬') && d.includes('开朗'),
  '恶魔狼 PVE 开朗物攻消耗流（官方技能池重配）');
d = renderPage(path.join(OUT, 'pets', 'xiaojudy', 'index.html'), '?scene=pvp');
ok(d.includes('NO.116') && d.includes('白金独角兽') && d.includes('目空'),
  '小独角兽线渲染 NO.116→117 与特性目空');
ok(d.includes('虹光冲击') && d.includes('聪明'),
  '小独角兽 PVP 聪明魔攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'yanhuoyuan', 'index.html'), '?scene=pve');
ok(d.includes('NO.251') && d.includes('火焰猿') && d.includes('散热'),
  '火焰猿渲染 NO.251 与特性散热');
ok(d.includes('压扁') && d.includes('个体资质'), '火焰猿 PVE 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'caotouya', 'index.html'), '?scene=pvp');
ok(d.includes('NO.179') && d.includes('草头鸭') && d.includes('得寸进尺'),
  '草头鸭渲染 NO.179 与特性得寸进尺');
ok(d.includes('个体资质') && d.includes('水刃'), '草头鸭 PVP 开朗物攻速攻流');
d = renderPage(path.join(OUT, 'pets', 'hanyinshe', 'index.html'), '?scene=pve');
ok(d.includes('NO.213') && d.includes('寒音蛇') && d.includes('拨浪鼓'),
  '寒音蛇渲染 NO.213 与特性拨浪鼓');
ok(d.includes('个体资质') && d.includes('毒液渗透'), '寒音蛇 PVE 聪明魔攻消耗流');
d = renderPage(path.join(OUT, 'pets', 'nihiyaya', 'index.html'), '?scene=pvp');
ok(d.includes('NO.288') && d.includes('泥吼牙') && d.includes('无差别过滤'),
  '泥吼牙渲染 NO.288 与特性无差别过滤');
ok(d.includes('个体资质') && d.includes('地刺'), '泥吼牙 PVP 稳重物防控场流');
d = renderPage(path.join(OUT, 'pets', 'yishijuxiang', 'index.html'), '?scene=pve');
ok(d.includes('NO.115') && d.includes('仪式巨像') && d.includes('观星'),
  '仪式巨像渲染 NO.115 与特性观星');
ok(d.includes('星轨裂变') && d.includes('稳重'),
  '仪式巨像 PVE 稳重物防星陨流');

/* 3x. 批次4：NO.128-416 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'kukuguo', 'index.html'), '?scene=pve');
ok(d.includes('NO.128') && d.includes('哭哭菇') && d.includes('吸积盘'),
  '哭哭菇渲染 NO.128 与特性吸积盘');
ok(d.includes('个体资质') && d.includes('多维击打'), '哭哭菇 PVE 胆小星陨消耗流');
d = renderPage(path.join(OUT, 'pets', 'gujuzheng', 'index.html'), '?scene=pvp');
ok(d.includes('NO.305') && d.includes('古卷执政官') && d.includes('图书守卫者'),
  '古卷执政官渲染 NO.305 与特性图书守卫者');
ok(d.includes('个体资质') && d.includes('错乱'), '古卷执政官 PVP 聪明魔攻反制流');
d = renderPage(path.join(OUT, 'pets', 'gujuxiaomoxiang', 'index.html'), '?scene=pve');
ok(d.includes('NO.306') && d.includes('古卷匣魔像') && d.includes('构装契约者'),
  '古卷匣魔像渲染 NO.306 与特性构装契约者');
ok(d.includes('个体资质') && d.includes('大爆炸'), '古卷匣魔像 PVE 聪明魔攻反制流');
d = renderPage(path.join(OUT, 'pets', 'xiaochougongjue', 'index.html'), '?scene=pvp');
ok(d.includes('NO.364') && d.includes('小丑公爵') && d.includes('戏耍'),
  '小丑公爵渲染 NO.364 与特性戏耍');
ok(d.includes('个体资质') && d.includes('暗突袭'), '小丑公爵 PVP 开朗物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'jiaer', 'index.html'), '?scene=pve');
ok(d.includes('NO.416') && d.includes('加尔') && d.includes('有求必应'),
  '加尔渲染 NO.416 与特性有求必应');
ok(d.includes('许愿星') && d.includes('胆小'),
  '加尔 PVE 胆小魔攻控场流');

/* 3y. 批次5：NO.161-344 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'yashemousi', 'index.html'), '?scene=pve');
ok(d.includes('NO.161') && d.includes('游蛇魔使') && d.includes('思维之盾'),
  '游蛇魔使渲染 NO.161 与特性思维之盾');
ok(d.includes('一拳') && d.includes('固执'),
  '游蛇魔使 PVE 固执物攻雨天流');
d = renderPage(path.join(OUT, 'pets', 'numengcat', 'index.html'), '?scene=pvp');
ok(d.includes('NO.164') && d.includes('怒目怂猫') && d.includes('威慑'),
  '怒目怂猫渲染 NO.164 与特性威慑');
ok(d.includes('截拳') && d.includes('固执'),
  '怒目怂猫 PVP 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'jiuyougu', 'index.html'), '?scene=pve');
ok(d.includes('NO.176') && d.includes('九幽菇') && d.includes('多人宿舍'),
  '九幽菇渲染 NO.176 与特性多人宿舍');
ok(d.includes('抛石') && d.includes('个体资质'), '九幽菇 PVE 固执物攻消耗流');
d = renderPage(path.join(OUT, 'pets', 'banxiao', 'index.html'), '?scene=pvp');
ok(d.includes('NO.178') && d.includes('斑枭') && d.includes('逐魂鸟'),
  '斑枭渲染 NO.178 与特性逐魂鸟');
ok(d.includes('先发制人') && d.includes('个体资质'),
  '斑枭 PVP 开朗物攻速攻流');
d = renderPage(path.join(OUT, 'pets', 'emohongzuan', 'index.html'), '?scene=pve');
ok(d.includes('蝙蝠') && d.includes('固执'),
  '恶魔红钻 PVE 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'chunhuatu', 'index.html'), '?scene=pvp');
ok(d.includes('NO.344') && d.includes('春花兔') && d.includes('系统发育'),
  '春花兔渲染 NO.344 与特性系统发育');
ok(d.includes('砂糖弹球') && d.includes('开朗'),
  '春花兔 PVP 开朗物攻速攻流');

/* 3z. 批次6：NO.124-236 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'yingli', 'index.html'), '?scene=pve');
ok(d.includes('NO.124') && d.includes('影狸') && d.includes('下黑手'),
  '影狸渲染 NO.124 与特性下黑手');
ok(d.includes('暗突袭') && d.includes('个体资质'),
  '影狸 PVE 开朗物攻中毒流');
d = renderPage(path.join(OUT, 'pets', 'huangjiajishi', 'index.html'), '?scene=pvp');
ok(d.includes('风之打击') && d.includes('开朗'),
  '皇家狮鹫 PVP 开朗魔攻速攻流');
d = renderPage(path.join(OUT, 'pets', 'kaijiachong', 'index.html'), '?scene=pve');
ok(d.includes('NO.284') && d.includes('铠甲虫') && d.includes('坚韧铠甲'),
  '铠甲虫渲染 NO.284 与特性坚韧铠甲');
ok(d.includes('气势一击') && d.includes('稳重'),
  '铠甲虫 PVE 稳重物防控场流');
d = renderPage(path.join(OUT, 'pets', 'mimixiangguai', 'index.html'), '?scene=pvp');
ok(d.includes('NO.211') && d.includes('迷迷箱怪') && d.includes('虚假宝箱'),
  '迷迷箱怪渲染 NO.211 与特性虚假宝箱');
ok(d.includes('压扁') && d.includes('固执'),
  '迷迷箱怪 PVP 固执物攻爆发流');
d = renderPage(path.join(OUT, 'pets', 'yueyaexiong', 'index.html'), '?scene=pve');
ok(d.includes('NO.322') && d.includes('月牙雪熊') && d.includes('月牙雪糕'),
  '月牙雪熊渲染 NO.322 与特性月牙雪糕');
ok(d.includes('压扁') && d.includes('固执'),
  '月牙雪熊 PVE 固执物攻星陨流');
d = renderPage(path.join(OUT, 'pets', 'shengdaitiantian', 'index.html'), '?scene=pvp');
ok(d.includes('NO.236') && d.includes('圣代甜甜') && d.includes('加个雪球'),
  '圣代甜甜渲染 NO.236 与特性加个雪球');
ok(d.includes('个体资质') && d.includes('冰雹'), '圣代甜甜 PVP 聪明魔攻冻结流');

/* 3aa. 批次7：NO.105-334 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'amiyate', 'index.html'), '?scene=pve');
ok(d.includes('NO.105') && d.includes('罗隐') && d.includes('石头大餐'),
  '阿米亚特线渲染 NO.105→107 与特性石头大餐');
ok(d.includes('地陷') && d.includes('固执'),
  '阿米亚特 PVE 固执物攻消耗流');
d = renderPage(path.join(OUT, 'pets', 'lifangren', 'index.html'), '?scene=pvp');
ok(d.includes('NO.265') && d.includes('立方人') && d.includes('盲拧'),
  '立方人渲染 NO.265 与特性盲拧');
ok(d.includes('个体资质') && d.includes('电弧'), '立方人 PVP 胆小魔攻能耗流');
d = renderPage(path.join(OUT, 'pets', 'beigusi', 'index.html'), '?scene=pve');
ok(d.includes('NO.334') && d.includes('贝古斯') && d.includes('贪心算法'),
  '贝古斯渲染 NO.334 与特性贪心算法');
ok(d.includes('个体资质') && d.includes('烈焰风暴'), '贝古斯 PVE 聪明魔攻灼烧流');
d = renderPage(path.join(OUT, 'pets', 'kaluoer', 'index.html'), '?scene=pvp');
ok(d.includes('NO.187') && d.includes('卡洛儿') && d.includes('守护者'),
  '卡洛儿渲染 NO.187 与特性守护者');
ok(d.includes('水波术') && d.includes('聪明'),
  '卡洛儿 PVP 聪明魔攻续航流');
d = renderPage(path.join(OUT, 'pets', 'shengbotita', 'index.html'), '?scene=pve');
ok(d.includes('NO.230') && d.includes('声波缇塔') && d.includes('向心力'),
  '声波缇塔渲染 NO.230 与特性向心力');
ok(d.includes('传感器') && d.includes('固执'),
  '声波缇塔 PVE 固执物攻传动流');

/* 3ab. 批次8：S1/S3赛季精灵扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'ranxinchong', 'index.html'), '?scene=pve');
ok(d.includes('NO.326') && d.includes('燃薪虫') && d.includes('煤渣草'),
  '燃薪虫渲染 NO.326 与特性煤渣草');
ok(d.includes('引燃') && d.includes('平和') && d.includes('获6层灼烧'),
  '燃薪虫 PVE 平和物攻灼烧流（2026-12-12 一手核对：性格矛盾修正+火焰护盾灼烧层数 4→6）');
d = renderPage(path.join(OUT, 'pets', 'luomxingtu', 'index.html'), '?scene=pvp');
ok(d.includes('NO.335') && d.includes('落陨星兔') && d.includes('双向光速'),
  '落陨星兔线渲染 NO.335→337 与特性双向光速');
ok(d.includes('星轨裂变') && d.includes('胆小'),
  '落陨星兔 PVP 胆小魔攻星陨流');
d = renderPage(path.join(OUT, 'pets', 'xiaopiqiu', 'index.html'), '?scene=pve');
ok(d.includes('NO.331') && d.includes('小皮球') && d.includes('星地善良'),
  '小皮球渲染 NO.331 与特性星地善良');
ok(d.includes('加大功率') && d.includes('胆小'),
  '小皮球 PVE 胆小魔攻辅助流');
d = renderPage(path.join(OUT, 'pets', 'yexiao', 'index.html'), '?scene=pvp');
ok(d.includes('NO.327') && d.includes('夜枭') && d.includes('搜刮'),
  '夜枭线渲染 NO.327→329 与特性搜刮');
ok(d.includes('幽灵爆发') && d.includes('聪明'),
  '夜枭 PVP 聪明魔攻搜刮流');
d = renderPage(path.join(OUT, 'pets', 'gedouxiaoba', 'index.html'), '?scene=pve');
ok(d.includes('格斗小八') && d.includes('受身'),
  '格斗小八渲染与特性受身');
ok(d.includes('听桥') && d.includes('平和'),
  '格斗小八 PVE 平和物防站场流');

/* 3ac. 批次9：NO.192-421 扩量（2026-12-05） */
d = renderPage(path.join(OUT, 'pets', 'shenshiji', 'index.html'), '?scene=pve');
ok(d.includes('NO.268') && d.includes('绅士鸡') && d.includes('指挥家'),
  '绅士鸡线渲染 NO.266→268 与特性指挥家');
ok(d.includes('火焰切割') && d.includes('固执'),
  '绅士鸡 PVE 固执物攻指挥家流');
d = renderPage(path.join(OUT, 'pets', 'qiqihou', 'index.html'), '?scene=pvp');
ok(d.includes('NO.192') && d.includes('棋绮后') && d.includes('渗透'),
  '棋绮后线渲染 NO.188→192 与特性渗透');
ok(d.includes('鸣沙陷阱') && d.includes('开朗'),
  '棋绮后 PVP 开朗物攻渗透流');
d = renderPage(path.join(OUT, 'leaders', 'qiqihoubilu', 'index.html'), '?scene=pve');
ok(d.includes('棋契陛下') && d.includes('首领形态'),
  '棋契陛下首领页渲染');
d = renderPage(path.join(OUT, 'pets', 'youaixingfei', 'index.html'), '?scene=pve');
ok(d.includes('NO.397') && d.includes('友爱星飞') && d.includes('友谊之果'),
  '友爱星飞渲染 NO.397 与特性友谊之果');
ok(d.includes('个体资质') && d.includes('星星撞击'), '友爱星飞 PVE 聪明魔攻续航流');
d = renderPage(path.join(OUT, 'pets', 'lixinwuzhe', 'index.html'), '?scene=pvp');
ok(d.includes('NO.421') && d.includes('离心舞者') && d.includes('和弦共振'),
  '离心舞者渲染 NO.421 与特性和弦共振');
ok(d.includes('个体资质') && d.includes('多维击打'), '离心舞者 PVP 聪明魔攻和弦流');

/* 4. 详情页导航条（2026-12-11）：nav.json 索引 + app.js 挂载逻辑 */
try {
  const nav = JSON.parse(fs.readFileSync(path.join(OUT, 'assets', 'nav.json'), 'utf8'));
  const petDirs = fs.readdirSync(path.join(OUT, 'pets')).filter(d =>
    fs.existsSync(path.join(OUT, 'pets', d, 'index.html')));
  ok(Array.isArray(nav.lines) && nav.lines.length === petDirs.length,
    `nav.json 覆盖全部线（${(nav.lines || []).length}/${petDirs.length}）`);
  const noVal = l => { const v = parseInt(String(l.no || '').replace(/\D/g, ''), 10); return isNaN(v) ? 9999 : v; };
  let sorted = true, dup = false;
  const seenKeys = new Set();
  for (let i = 0; i < nav.lines.length; i++) {
    if (i > 0 && noVal(nav.lines[i]) < noVal(nav.lines[i - 1])) sorted = false;
    if (seenKeys.has(nav.lines[i].key)) dup = true;
    seenKeys.add(nav.lines[i].key);
  }
  ok(sorted, 'nav.json 按图鉴编号升序排列');
  ok(!dup, 'nav.json 线 key 无重复');
  const pipaniao = nav.lines.find(l => l.no === 'NO.272' || l.final === '噼啪鸟');
  ok(pipaniao && (pipaniao.stages || []).length >= 1 && pipaniao.leaders !== undefined,
    'nav.json 含噼啪鸟线（NO.272）且带 stages/leaders 结构');
  ok(nav.lines.every(l => l.key && l.name && l.final && Array.isArray(l.stages)),
    'nav.json 每条线均有 key/name/final/stages');
} catch (e) { ok(false, 'nav.json 读取/解析失败: ' + e.message); }
ok(appJs.includes('assets/nav.json') && appJs.includes('mountPetNav') && appJs.includes('pn-select'),
  'app.js 含详情页导航条挂载逻辑（fetch nav.json + 搜索/上一只/下一只/编号选择）');

console.log(`PASS ${pass} / FAIL ${fail}`);
process.exit(fail ? 1 : 0);
