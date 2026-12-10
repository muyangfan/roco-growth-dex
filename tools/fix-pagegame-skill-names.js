/* 全量审计修复（2026-12-10）：页游残留技能名 → rocokingdomworld.org 图鉴一手技能名
 *
 * 依据（一手页面逐页核对）：
 *  - 记忆石 NO095 页技能表：抛石(Ground物理140/30)、地陷(Ground物理80/5)、泥浆铠甲(Ground变化/2) —— 原"投石/陷地/泥甲"为页游简称
 *  - 嗜波螺 NO173 页（两种形态）：岩土暴击(Ground物理140/8)，无"岩石爆"
 *  - 伊贝粉粉 NO072 页：无魔法增效/飞叶快刀（页游残留）
 *  - 皇家狮鹫 NO167 页（高山地/崖间地）：无风之打击/空气切割/折翼求生/三角之力（纯页游名）
 *  - 迪莫 NO001 页：无光耀斩击/迷失方向/光能治愈（社区配招用页游名）
 * 用法：node tools/fix-pagegame-skill-names.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function load(k) {
  const p = path.join(ROOT, 'data/site/lines', k + '.json');
  return { p, j: JSON.parse(fs.readFileSync(p, 'utf8')) };
}
function save(p, j) { fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n'); }

let changed = 0;

/* 1. 记忆石：投石→抛石、陷地→地陷、泥甲→泥浆铠甲（全文替换，含 role/why/refNote） */
{
  const { p, j } = load('jiyishi');
  const raw = JSON.stringify(j);
  const fixed = raw
    .replace(/投石/g, '抛石')
    .replace(/陷地/g, '地陷')
    .replace(/泥甲/g, '泥浆铠甲')
    .replace(/技能名按一手图鉴技能表核对：借用\/复写\/取念\/魔法增效均为手游技能表收录技能。/g, '');
  if (raw !== fixed) { save(p, JSON.parse(fixed)); changed++; console.log('✓ jiyishi 记忆石：投石→抛石、陷地→地陷、泥甲→泥浆铠甲'); }
}

/* 2. 嗜波螺：岩石爆→岩土暴击 */
{
  const { p, j } = load('shiboluo');
  const raw = JSON.stringify(j);
  const fixed = raw.replace(/岩石爆/g, '岩土暴击');
  if (raw !== fixed) { save(p, JSON.parse(fixed)); changed++; console.log('✓ shiboluo 嗜波螺：岩石爆→岩土暴击'); }
}

/* 3. 伊贝粉粉 forms：魔法增效/飞叶快刀 → 图鉴技能表内技能 */
{
  const { p, j } = load('yibeier');
  const fm = (j.forms || []).find(f => f.key === 'yibeifenfen');
  if (fm) {
    const NEW = ['光能聚集', '仙人掌刺击', '藤绞', '光合作用'];
    if (fm.pvp) fm.pvp.skills = NEW.slice();
    if (fm.pve) fm.pve.skills = NEW.slice();
    fm.refNotePvp = '原配置含魔法增效/飞叶快刀（页游残留名，rocokingdomworld.org NO072 伊贝粉粉技能表无此二技），2026-12-10 按一手技能表替换为 光能聚集/仙人掌刺击/藤绞/光合作用；藤绞/光合作用经核对保留。';
    fm.refNotePve = fm.refNotePvp;
    if (fm.natureRank) {
      // why 文本若提及旧技能名不替换（不含）
    }
    save(p, j); changed++; console.log('✓ yibeier/yibeifenfen 伊贝粉粉：→ 光能聚集/仙人掌刺击/藤绞/光合作用');
  }
}

/* 4. 皇家狮鹫：页游四技 → 图鉴翼系物攻组 + role/refNote/natureRank 修正 */
{
  const { p, j } = load('huangjiajishi');
  const NEW = ['龙卷风', '羽刃', '闪击', '扇风'];
  j.pvp.forEach(t => { t.skills = NEW.slice(); });
  j.pve.skills = NEW.slice();
  j.pvp.forEach(t => {
    t.role = '皇家狮鹫为翼系物攻速攻手（一手崖间地面板：物攻 116 / 速度 120 / 物防 127，魔攻仅 69）。特性乘风连击：使用翼系技能后连击数+1。配招龙卷风（70 威力迅捷，应对状态威力 1.5 倍）/羽刃（75 威力，应对状态回合末使敌方紧急脱离）/闪击（60 威力，速度差越高威力越高）/扇风（先手时威力+50%），全翼系物攻吃满特性连击。开朗（速度↑魔攻↓）：速度拉满先手，减魔攻零损失。原配置的风之打击/空气切割/折翼求生/三角之力为页游技能名（rocokingdomworld.org NO167 两形态技能表均无），2026-12-10 修正；原 role 文本「魔攻130/速度120双高」与一手面板不符，一并更正。';
  });
  j.pve.why = 'PVE 同 PVP 物攻速攻组：龙卷风/羽刃/闪击/扇风（一手图鉴技能表，翼系物攻吃满乘风连击特性），开朗（速度↑魔攻↓）。技能名 2026-12-10 按一手技能表修正（原页游名已替换）。';
  j.refNotePvp = '技能按 rocokingdomworld.org NO167 皇家狮鹫（高山地/崖间地两形态）技能表核对：原「风之打击/空气切割/折翼求生/三角之力」为页游技能名，图鉴两形态均未收录，2026-12-10 替换为龙卷风/羽刃/闪击/扇风。特性乘风连击（使用翼系技能后连击数+1）。原 refNote 的「均为手游技能表收录技能」表述有误，一并更正。';
  j.refNotePve = j.refNotePvp;
  // natureRank Top2/3：聪明(+魔攻−物攻)/胆小(+速度−物攻) 对物攻手不合理，且聪明不在官方列表[开朗/固执]
  if (j.natureRank && j.natureRank.pvp) {
    j.natureRank.pvp[1] = { nature: '固执', plus: 'atk', minus: 'spa', why: '官方图鉴推荐第 2 顺位：固执（物攻↑ 魔攻↓），物攻 116 拉满输出。' };
    j.natureRank.pvp[2] = { nature: '调皮', plus: 'atk', minus: 'spd', why: '本站补充：调皮（物攻↑ 魔防↓），魔防 65 为六维最低，减益零损失。' };
  }
  if (j.natureRank && j.natureRank.pve) {
    j.natureRank.pve[1] = { nature: '固执', plus: 'atk', minus: 'spa', why: '官方图鉴推荐第 2 顺位：固执（物攻↑ 魔攻↓）。' };
    j.natureRank.pve[2] = { nature: '调皮', plus: 'atk', minus: 'spd', why: '本站补充：调皮（物攻↑ 魔防↓），魔防 65 为六维最低，减益零损失。' };
  }
  save(p, j); changed++; console.log('✓ huangjiajishi 皇家狮鹫：技能/role/natureRank/refNote 全部修正');
}

/* 5. 迪莫：光耀斩击→闪光冲击、迷失方向→魔法增效、光能治愈→应激反应 */
{
  const { p, j } = load('dimo');
  const pvp = j.pvp[0];
  pvp.skills = ['折射', '闪光冲击', '魔法增效', '冰爪'];
  pvp.role = '先手干扰兼输出：折射为核心（按携带技能系别触发不同效果），搭配闪光冲击（光系物理 100）与冰爪（冰系物攻，应对状态能耗永久-3）多属性触发增益，魔法增效提供魔攻+70% 输出增幅。队友为攻略归纳组合（迪莫+火神 / 迪莫+魔力猫 / 迪莫+罗隐）。注：原配置的光耀斩击/迷失方向为页游技能名（rocokingdomworld.org NO001 迪莫技能表未收录），2026-12-10 按一手技能表替换。';
  j.pve.skills = ['折射', '棘突', '潮涌', '应激反应'];
  j.pve.why = (j.pve.why || '').replace(/光能治愈保障长线 BOSS 战续航、避免频繁嗑药/g, '应激反应（回复 25% 生命，应对防御改为 50%）保障长线 BOSS 战续航、避免频繁嗑药');
  j.refNotePvp = '技能为社区 PVP 竞技配招归纳（折射 + 多属性触发增益思路），非图鉴配置原文；原「光耀斩击/迷失方向」为页游技能名，2026-12-10 按一手图鉴技能表替换为闪光冲击/魔法增效。18183 打特定 BOSS 另有 闪光/折射/潮涌/防御 爆发套路，不作通用推荐收录。';
  j.refNotePve = '技能为社区 PVE 开荒配招归纳（折射多系别增益思路），非图鉴配置原文；原「光能治愈」为页游技能名，2026-12-10 按一手图鉴技能表替换为应激反应（一手回复技）。';
  save(p, j); changed++; console.log('✓ dimo 迪莫：3 个页游技能名按一手替换');
}

/* 6. 落陨星兔：幽光冲击核对声明诚实化 */
{
  const { p, j } = load('luomxingtu');
  const note = '技能名核对（2026-12-10 复核）：星轨裂变/超维投射/塌缩均在一手图鉴技能表证实（魔草巫灵 NO094 / 迪莫 NO001 页收录）；「幽光冲击」未能在 rocokingdomworld.org 技能表与 rocokingdomtools 技能搜索定位，疑为「虹光冲击」书写变体或社区攻略用名，待游戏内核实，暂保留攻略原文。';
  j.refNotePvp = (j.refNotePvp || '').replace(/技能名按一手图鉴技能表核对：星轨裂变\/超维投射\/塌缩\/幽光冲击均为手游技能表收录技能。/, note);
  j.refNotePve = (j.refNotePve || '').replace(/技能名按一手图鉴技能表核对：星轨裂变\/超维投射\/塌缩\/幽光冲击均为手游技能表收录技能。/, note);
  save(p, j); changed++; console.log('✓ luomxingtu 落陨星兔：幽光冲击声明诚实化');
}

console.log('\n修复完成：' + changed + ' 条线');
