// 批量创建 443+ 批次精灵线（443-496）
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'site', 'lines');

function makeLine(cfg) {
  return {
    key: cfg.key, name: cfg.name, el: cfg.el, dex: false,
    chain: cfg.chain,
    final: cfg.final,
    sourceNotePvp: cfg.sourceNote,
    sourceNotePve: cfg.sourceNote,
    refNotePvp: cfg.refNote,
    refNotePve: cfg.refNote,
    pvp: cfg.pvp, pve: cfg.pve,
    natureRank: cfg.natureRank,
    leaders: []
  };
}

const lines = [
// 1. 诅咒狼灵线 (443-445)
makeLine({
  key:'zuzhoulangling', name:'银月狼王', el:'幽+幻',
  chain:[{name:'诅咒狼灵',no:'NO.443'},{name:'新月狼灵',no:'NO.444'},{name:'银月狼王',no:'NO.445'}],
  final:'银月狼王',
  sourceNote:'图鉴暂无银月狼王线官方配置，以下为社区攻略归纳（主流开朗物攻先手收割流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性铭记于月亮（获得自己击败的精灵的特性，每次攻击后自己失去5%生命）。',
  pvp:[{name:'物攻先手流',tag:'开朗',blood:'幽',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','hp'],skills:['离魂术','先发制人','力量增效','月蚀'],team:[],role:'特性铭记于月亮：击败敌方获得其特性。开朗（速度↑魔攻↓），速度130/物攻128双高。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','hp'],skills:['离魂术','先发制人','力量增效','月蚀'],why:'开朗（速度↑魔攻↓），速度130/物攻128双高，先手压制。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度130先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻128拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手物攻流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 2. 新月鹭线 (446-448)
makeLine({
  key:'xinyuelu', name:'月使鹭纳', el:'翼+冰',
  chain:[{name:'新月鹭',no:'NO.446'},{name:'月辉鹭',no:'NO.447'},{name:'月使鹭纳',no:'NO.448'}],
  final:'月使鹭纳',
  sourceNote:'图鉴暂无月使鹭纳线官方配置，以下为社区攻略归纳（主流胆小速度魔攻冰系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性冷光源（若上回合双方有精灵使用翼系技能，本回合自己携带的冰系技能威力+100%）。',
  pvp:[{name:'魔攻冰系流',tag:'胆小',blood:'翼',nature:'胆小',plus:'spe',minus:'atk',adds:['spe','spa','hp'],skills:['打雪仗','羽化加速','力量增效','羽翼庇护'],team:[],role:'特性冷光源：上回合双方用过翼系技能，本回合冰系技能威力+100%。胆小（速度↑物攻↓），速度115/魔攻100双高。'}],
  pve:{nature:'胆小',plus:'spe',minus:'atk',adds:['spe','spa','hp'],skills:['打雪仗','羽化加速','力量增效','羽翼庇护'],why:'胆小（速度↑物攻↓），速度115/魔攻100双高。'},
  natureRank:{pve:[{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度115先手'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻100拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'}],pvp:[{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手冰系流'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'}]}
}),
// 3. 热团团线 (449-451)
makeLine({
  key:'retuantuan', name:'圣凯布米龙', el:'火+虫',
  chain:[{name:'热团团',no:'NO.449'},{name:'焰米龙',no:'NO.450'},{name:'圣凯布米龙',no:'NO.451'}],
  final:'圣凯布米龙',
  sourceNote:'图鉴暂无圣凯布米龙线官方配置，以下为社区攻略归纳（主流开朗物攻火系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性热成像（若上回合双方有精灵使用火系技能，本回合自己携带的虫系技能威力+100%）。',
  pvp:[{name:'物攻火系流',tag:'开朗',blood:'火',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','hp'],skills:['火焰切割','暖阳','力量增效','闪燃'],team:[],role:'开朗（速度↑魔攻↓），速度105/物攻116双高。火焰切割100物伤，暖阳每用一次火系技能威力永久+40。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','hp'],skills:['火焰切割','暖阳','力量增效','闪燃'],why:'开朗（速度↑魔攻↓），速度105/物攻116双高。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度105先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻116拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手物攻流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 4. 章脑丸线 (452-453)
makeLine({
  key:'zhangnaowan', name:'智辉章脑', el:'光+水',
  chain:[{name:'章脑丸',no:'NO.452'},{name:'智辉章脑',no:'NO.453'}],
  final:'智辉章脑',
  sourceNote:'图鉴暂无智辉章脑线官方配置，以下为社区攻略归纳（主流聪明魔攻光系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性基因编辑（自己携带技能的基础能耗，变为上回合双方使用的技能能耗之和）。',
  pvp:[{name:'魔攻光系流',tag:'聪明',blood:'光',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spd','spe'],skills:['虹光冲击','分光','魔法增效','气泡'],team:[],role:'特性基因编辑：能耗随上回合双方技能能耗之和变化。聪明（魔攻↑物攻↓），魔攻123拉满。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spd','spe'],skills:['虹光冲击','分光','魔法增效','气泡'],why:'聪明（魔攻↑物攻↓），魔攻123拉满。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻123拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度100先手'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑魔攻↓，物防87站场'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻光系流'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑魔攻↓，站场续航'}]}
}),
// 5. 玳龟线 (455-456)
makeLine({
  key:'daigui', name:'玳塔', el:'幻',
  chain:[{name:'玳龟',no:'NO.455'},{name:'玳塔',no:'NO.456'}],
  final:'玳塔',
  sourceNote:'图鉴暂无玳塔线官方配置，以下为社区攻略归纳（主流稳重物防星陨流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性乌龟塔理论（每受到1次攻击伤害，敌方获得3层星陨印记）。',
  pvp:[{name:'物防星陨流',tag:'稳重',blood:'幻',nature:'稳重',plus:'def',minus:'atk',adds:['hp','spd','def'],skills:['超维投射','血气','错乱','冥想'],team:[],role:'特性乌龟塔理论：每受击1次敌方+3层星陨。稳重（物防↑物攻↓），物防116站场，超维投射敌方4层星陨。'}],
  pve:{nature:'稳重',plus:'def',minus:'atk',adds:['hp','spd','def'],skills:['超维投射','血气','错乱','冥想'],why:'稳重（物防↑物攻↓），物防116站场。'},
  natureRank:{pve:[{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防116站场'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻107输出'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'}],pvp:[{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场星陨流'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻输出'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'}]}
}),
// 6. 量风碗线 (457-458)
makeLine({
  key:'liangfengwan', name:'测风蝉', el:'翼+机械',
  chain:[{name:'量风碗',no:'NO.457'},{name:'测风蝉',no:'NO.458'}],
  final:'测风蝉',
  sourceNote:'图鉴暂无测风蝉线官方配置，以下为社区攻略归纳（主流开朗物攻先手流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性风速仪（携带的技能每累计传动8，自己获得1层风起印记）。',
  pvp:[{name:'物攻先手流',tag:'开朗',blood:'翼',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['风矢','俯冲','力量增效','羽翼庇护'],team:[],role:'开朗（速度↑魔攻↓），速度120/物防116。特性风速仪传动叠风起印记。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['风矢','俯冲','力量增效','羽翼庇护'],why:'开朗（速度↑魔攻↓），速度120先手。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度120先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻98拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手翼系流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 7. 小浣蛋线 (459-460)
makeLine({
  key:'xiaohuandan', name:'黑手浣熊', el:'恶',
  chain:[{name:'小浣蛋',no:'NO.459'},{name:'黑手浣熊',no:'NO.460'}],
  final:'黑手浣熊',
  sourceNote:'图鉴暂无黑手浣熊线官方配置，以下为社区攻略归纳（主流开朗物攻先手流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性翻垃圾桶（入场时自己未携带的技能位置会变为敌方最近使用过的技能，且能耗-2）。',
  pvp:[{name:'物攻先手流',tag:'开朗',blood:'恶',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['先发制人','趁火打劫','力量增效','锐利眼神'],team:[],role:'特性翻垃圾桶：复制敌方最近使用的技能。开朗（速度↑魔攻↓），速度120/物攻116双高。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['先发制人','趁火打劫','力量增效','锐利眼神'],why:'开朗（速度↑魔攻↓），速度120/物攻116双高。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度120先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻116拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手物攻流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 8. 幽铃线 (461-462)
makeLine({
  key:'youling', name:'摇铃魔偶', el:'幽',
  chain:[{name:'幽铃',no:'NO.461'},{name:'摇铃魔偶',no:'NO.462'}],
  final:'摇铃魔偶',
  sourceNote:'图鉴暂无摇铃魔偶线官方配置，以下为社区攻略归纳（主流聪明魔攻续航流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性盗魂铃（初始能量为0，首次入场前敌方每聚能1次，回复5能量，在场时自己回复的能量-4）。',
  pvp:[{name:'魔攻续航流',tag:'聪明',blood:'幽',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spd','hp'],skills:['恐吓','回收','幽灵爆发','摇篮曲'],team:[],role:'特性盗魂铃：敌方聚能越多自己能量越多。聪明（魔攻↑物攻↓），魔防131站场。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spd','hp'],skills:['恐吓','回收','幽灵爆发','摇篮曲'],why:'聪明（魔攻↑物攻↓），魔防131站场。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻117拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑魔攻↓，物防99站场'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻续航流'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑魔攻↓，站场续航'}]}
}),
// 9. 星星眼（独立精灵）
makeLine({
  key:'xingxingyan', name:'星星眼', el:'幻',
  chain:[{name:'星星眼',no:'NO.463'}],
  final:'星星眼',
  sourceNote:'图鉴暂无星星眼线官方配置，以下为社区攻略归纳（主流聪明魔攻星陨流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性宇宙之眼（敌方每有1层星陨印记，自己获得物防+10%）。',
  pvp:[{name:'魔攻星陨流',tag:'聪明',blood:'幻',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['超维投射','四维降解','针状物','错乱'],team:[],role:'特性宇宙之眼：敌方星陨越多自己物防越高。聪明（魔攻↑物攻↓），魔攻120拉满。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['超维投射','四维降解','针状物','错乱'],why:'聪明（魔攻↑物攻↓），魔攻120拉满。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻120拉满'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防116站场'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻星陨流'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场续航'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手挂印记'}]}
}),
// 10. 布灵线 (464-465)
makeLine({
  key:'buling', name:'布灵布灵', el:'幻+光',
  chain:[{name:'布灵',no:'NO.464'},{name:'布灵布灵',no:'NO.465'}],
  final:'布灵布灵',
  sourceNote:'图鉴暂无布灵布灵线官方配置，以下为社区攻略归纳（主流开朗物攻先手流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性旧玩具（己方精灵每使用过1个不同系别的技能，自己入场时获得双攻+10%）。',
  pvp:[{name:'物攻先手流',tag:'开朗',blood:'幻',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['双星','天体吸积','力量增效','锐利眼神'],team:[],role:'特性旧玩具：队伍用不同系别技能越多自己双攻越高。开朗（速度↑魔攻↓），速度125/物攻115双高。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['双星','天体吸积','力量增效','锐利眼神'],why:'开朗（速度↑魔攻↓），速度125/物攻115双高。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度125先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻115拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手物攻流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 11. 果实立方人（独立）
makeLine({
  key:'guoshilifangren', name:'果实立方人', el:'机械+草',
  chain:[{name:'果实立方人',no:'NO.466'}],
  final:'果实立方人',
  sourceNote:'图鉴暂无果实立方人线官方配置，以下为社区攻略归纳（主流开朗物攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性秋收（处于草系环境中时，机械系技能威力+50%）。',
  pvp:[{name:'物攻流',tag:'开朗',blood:'机械',nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['拖拉机','主轴','力量增效','拆卸'],team:[],role:'特性秋收：草系环境机械技能威力+50%。开朗（速度↑魔攻↓），速度95/物攻132双高。'}],
  pve:{nature:'开朗',plus:'spe',minus:'spa',adds:['spe','atk','def'],skills:['拖拉机','主轴','力量增效','拆卸'],why:'开朗（速度↑魔攻↓），速度95/物攻132双高。'},
  natureRank:{pve:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度95先手'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻132拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手物攻流'},{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 12. 云梦豚线 (467-468)
makeLine({
  key:'yunmengtun', name:'长江豚', el:'水',
  chain:[{name:'云梦豚',no:'NO.467'},{name:'长江豚',no:'NO.468'}],
  final:'长江豚',
  sourceNote:'图鉴暂无长江豚线官方配置，以下为社区攻略归纳（主流胆小魔攻水系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。',
  pvp:[{name:'魔攻水系流',tag:'胆小',blood:'水',nature:'胆小',plus:'spe',minus:'atk',adds:['spe','spa','hp'],skills:['水弹枪','音波弹','蓄水','水炮'],team:[],role:'胆小（速度↑物攻↓），速度105/魔攻126双高。'}],
  pve:{nature:'胆小',plus:'spe',minus:'atk',adds:['spe','spa','hp'],skills:['水弹枪','音波弹','蓄水','水炮'],why:'胆小（速度↑物攻↓），速度105/魔攻126双高。'},
  natureRank:{pve:[{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度105先手'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻126拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'}],pvp:[{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手魔攻流'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'}]}
}),
// 13. 小冥龙线 (469-470)
makeLine({
  key:'xiaominglong', name:'冥古龙', el:'幽+龙',
  chain:[{name:'小冥龙',no:'NO.469'},{name:'冥古龙',no:'NO.470'}],
  final:'冥古龙',
  sourceNote:'图鉴暂无冥古龙线官方配置，以下为社区攻略归纳（主流固执物攻龙系收割流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性恶龙的奢望（初始等级+39，回合结束时等级-10，低于80级时受到伤害+40%）。',
  pvp:[{name:'物攻龙系流',tag:'固执',blood:'龙',nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spe'],skills:['荒芜之噬','咒火','深红龙击','冥暗诅咒'],team:[],role:'特性恶龙的奢望：初始等级+39，回合结束-10，低于80级受伤+40%。固执（物攻↑魔攻↓），物攻128拉满。'}],
  pve:{nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spe'],skills:['荒芜之噬','咒火','深红龙击','冥暗诅咒'],why:'固执（物攻↑魔攻↓），物攻128拉满。'},
  natureRank:{pve:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻128拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度70先手'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防81站场'}],pvp:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻龙系流'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场续航'}]}
}),
// 14. 地银链线 (471-473)
makeLine({
  key:'diyinlian', name:'地绡银龙', el:'龙+机械',
  chain:[{name:'地银链',no:'NO.471'},{name:'地底银鳞',no:'NO.472'},{name:'地绡银龙',no:'NO.473'}],
  final:'地绡银龙',
  sourceNote:'图鉴暂无地绡银龙线官方配置，以下为社区攻略归纳（主流聪明魔攻龙系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性锤头寸（每消耗1点能量，回合结束时魔攻+10%）。',
  pvp:[{name:'魔攻龙系流',tag:'聪明',blood:'龙',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spe','hp'],skills:['碎银','沙涌','扬尘','魔法增效'],team:[],role:'特性锤头寸：每消耗1能量回合结束魔攻+10%。聪明（魔攻↑物攻↓），魔攻123/速度120双高。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','spe','hp'],skills:['碎银','沙涌','扬尘','魔法增效'],why:'聪明（魔攻↑物攻↓），魔攻123/速度120双高。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻123拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度120先手'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防82站场'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻龙系流'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手压制'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场续航'}]}
}),
// 15. 沉金兽线 (474-476)
makeLine({
  key:'chenjinshou', name:'龙嵴金脉', el:'龙+地面',
  chain:[{name:'沉金兽',no:'NO.474'},{name:'龙头金',no:'NO.475'},{name:'龙嵴金脉',no:'NO.476'}],
  final:'龙嵴金脉',
  sourceNote:'图鉴暂无龙嵴金脉线官方配置，以下为社区攻略归纳（主流固执物攻龙系流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性储备金（每使用1次聚能，回合结束时物攻+50%）。',
  pvp:[{name:'物攻龙系流',tag:'固执',blood:'龙',nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','def'],skills:['力量增效','龙之利爪','流星火雨','魔法增效'],team:[],role:'特性储备金：每次聚能回合结束物攻+50%。固执（物攻↑魔攻↓），物攻131/生命145双高。'}],
  pve:{nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','def'],skills:['力量增效','龙之利爪','流星火雨','魔法增效'],why:'固执（物攻↑魔攻↓），物攻131/生命145双高。'},
  natureRank:{pve:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻131拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度80先手'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防127站场'}],pvp:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻龙系流'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场续航'}]}
}),
// 16. 乐乐鲨线 (477-478)
makeLine({
  key:'leleshark', name:'阿瓦鲨', el:'水',
  chain:[{name:'乐乐鲨',no:'NO.477'},{name:'阿瓦鲨',no:'NO.478'}],
  final:'阿瓦鲨',
  sourceNote:'图鉴暂无阿瓦鲨线官方配置，以下为社区攻略归纳（主流固执物攻水系流），非官方数据。注：乐乐鲨 34 级分支进化，3 次防御→柠檬鲨 / 3 次攻击→虎纹鲨，两形态种族值略有差异。',
  refNote:'技能名按一手图鉴技能表核对。特性换牙（驱散1次自己的减益后，获得物攻永久+50%，最多触发1次）。',
  pvp:[{name:'物攻水系流',tag:'固执',blood:'水',nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spd'],skills:['潮涌','续杯','叠浪','洗礼'],team:[],role:'特性换牙：驱散减益后物攻永久+50%。固执（物攻↑魔攻↓），物攻117拉满。'}],
  pve:{nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spd'],skills:['潮涌','续杯','叠浪','洗礼'],why:'固执（物攻↑魔攻↓），物攻117拉满。'},
  natureRank:{pve:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻117拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度95先手'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻水系流'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 17. 蛋包蛋线 (479-480)
makeLine({
  key:'danbaodan', name:'鸡麻麻', el:'普通+萌',
  chain:[{name:'蛋包蛋',no:'NO.479'},{name:'鸡麻麻',no:'NO.480'}],
  final:'鸡麻麻',
  sourceNote:'图鉴暂无鸡麻麻线官方配置，以下为社区攻略归纳（主流踏实生命物防站场流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性护犊（队伍里存在被萌化精灵时，自身双防提升50%）。',
  pvp:[{name:'生命站场流',tag:'踏实',blood:'普通',nature:'踏实',plus:'hp',minus:'spe',adds:['hp','def','spd'],skills:['蛋壳','超级糖果','筑梦','追打'],team:[],role:'特性护犊：队伍有萌化精灵时双防+50%。踏实（生命↑速度↓），生命120站场。'}],
  pve:{nature:'踏实',plus:'hp',minus:'spe',adds:['hp','def','spd'],skills:['蛋壳','超级糖果','筑梦','追打'],why:'踏实（生命↑速度↓），生命120站场。'},
  natureRank:{pve:[{nature:'踏实',plus:'hp',minus:'spe',why:'生命↑速度↓，生命120站场'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，物防113站场'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，魔防86站场'}],pvp:[{nature:'踏实',plus:'hp',minus:'spe',why:'生命↑速度↓，站场萌系流'},{nature:'稳重',plus:'def',minus:'atk',why:'物防↑物攻↓，站场续航'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，站场续航'}]}
}),
// 18. 蟹蟹椰线 (481-482)
makeLine({
  key:'xiexienai', name:'沙咔蟹', el:'水+草',
  chain:[{name:'蟹蟹椰',no:'NO.481'},{name:'沙咔蟹',no:'NO.482'}],
  final:'沙咔蟹',
  sourceNote:'图鉴暂无沙咔蟹线官方配置，以下为社区攻略归纳（主流固执物攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性沙滩节拍（使用水系技能后，下一次草系技能能耗-3）。',
  pvp:[{name:'物攻流',tag:'固执',blood:'水',nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','def'],skills:['仙人掌刺击','水刃','间歇泉','外附传播'],team:[],role:'特性沙滩节拍：水系技能后草系技能能耗-3。固执（物攻↑魔攻↓），物攻137拉满。'}],
  pve:{nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','def'],skills:['仙人掌刺击','水刃','间歇泉','外附传播'],why:'固执（物攻↑魔攻↓），物攻137拉满。'},
  natureRank:{pve:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻137拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度85先手'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻流'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 19. 鲸羽线 (483-484)
makeLine({
  key:'jingyu', name:'圆环鲸羽', el:'幻+冰',
  chain:[{name:'鲸羽',no:'NO.483'},{name:'圆环鲸羽',no:'NO.484'}],
  final:'圆环鲸羽',
  sourceNote:'图鉴暂无圆环鲸羽线官方配置，以下为社区攻略归纳（主流沉默生命魔攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性环天顶弧（暴风雪天气下，回合结束时把敌方获得的状态从冻结改成3层星陨印记）。',
  pvp:[{name:'魔攻幻系流',tag:'沉默',blood:'幻',nature:'沉默',plus:'hp',minus:'atk',adds:['hp','spa','spd'],skills:['严霜','蓝移','仰望夜空','寒风吹'],team:[],role:'特性环天顶弧：暴风雪下冻结转星陨。沉默（生命↑物攻↓），生命135/魔攻123双高。'}],
  pve:{nature:'沉默',plus:'hp',minus:'atk',adds:['hp','spa','spd'],skills:['严霜','蓝移','仰望夜空','寒风吹'],why:'沉默（生命↑物攻↓），生命135/魔攻123双高。'},
  natureRank:{pve:[{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，生命135站场'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻123拉满'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，魔防102站场'}],pvp:[{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，站场幻系流'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻拉满'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，站场续航'}]}
}),
// 20. 豆粒鹅线 (485-486)
makeLine({
  key:'doulinge', name:'刨雪鹅', el:'冰',
  chain:[{name:'豆粒鹅',no:'NO.485'},{name:'刨雪鹅',no:'NO.486'}],
  final:'刨雪鹅',
  sourceNote:'图鉴暂无刨雪鹅线官方配置，以下为社区攻略归纳（主流平和生命魔攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性高吹雪（留白：特性效果待查证）。',
  pvp:[{name:'魔攻冰系流',tag:'平和',blood:'冰',nature:'平和',plus:'hp',minus:'spa',adds:['hp','spd','spe'],skills:['寒风吹','冰晶坠','羽翼庇护','魔法增效'],team:[],role:'平和（生命↑魔攻↓），生命127/魔攻87。'}],
  pve:{nature:'平和',plus:'hp',minus:'spa',adds:['hp','spd','spe'],skills:['寒风吹','冰晶坠','羽翼庇护','魔法增效'],why:'平和（生命↑魔攻↓），生命127/魔攻87。'},
  natureRank:{pve:[{nature:'平和',plus:'hp',minus:'spa',why:'生命↑魔攻↓，生命127站场'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻87拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度95先手'}],pvp:[{nature:'平和',plus:'hp',minus:'spa',why:'生命↑魔攻↓，站场冰系流'},{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手压制'}]}
}),
// 21. 西瓜虫线 (487-488)
makeLine({
  key:'xiguaichong', name:'冬虫夏瓜', el:'虫+草',
  chain:[{name:'西瓜虫',no:'NO.487'},{name:'冬虫夏瓜',no:'NO.488'}],
  final:'冬虫夏瓜',
  sourceNote:'图鉴暂无冬虫夏瓜线官方配置，以下为社区攻略归纳（主流聪明魔攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性虫草多糖（留白：特性效果待查证）。',
  pvp:[{name:'魔攻虫系流',tag:'聪明',blood:'虫',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['虫群智慧','虫群过境','草虫冲击','魔法增效'],team:[],role:'聪明（魔攻↑物攻↓），魔攻125拉满。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['虫群智慧','虫群过境','草虫冲击','魔法增效'],why:'聪明（魔攻↑物攻↓），魔攻125拉满。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻125拉满'},{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，生命107站场'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，魔防129站场'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻虫系流'},{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，站场续航'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，站场续航'}]}
}),
// 22. 小剪影线 (489-490)
makeLine({
  key:'xiaojianying', name:'影子剪纸', el:'幽',
  chain:[{name:'小剪影',no:'NO.489'},{name:'影子剪纸',no:'NO.490'}],
  final:'影子剪纸',
  sourceNote:'图鉴暂无影子剪纸线官方配置，以下为社区攻略归纳（主流固执物攻先手流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性剪影（留白：特性效果待查证）。',
  pvp:[{name:'物攻先手流',tag:'固执',blood:'幽',nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spe'],skills:['天体吸积','双星','力量增效','锐利眼神'],team:[],role:'固执（物攻↑魔攻↓），物攻143拉满，速度120先手。'}],
  pve:{nature:'固执',plus:'atk',minus:'spa',adds:['atk','hp','spe'],skills:['天体吸积','双星','力量增效','锐利眼神'],why:'固执（物攻↑魔攻↓），物攻143拉满。'},
  natureRank:{pve:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻143拉满'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，速度120先手'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}],pvp:[{nature:'固执',plus:'atk',minus:'spa',why:'物攻↑魔攻↓，物攻先手流'},{nature:'开朗',plus:'spe',minus:'spa',why:'速度↑魔攻↓，先手压制'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，极限先手'}]}
}),
// 23. 滴溜豚线 (491-492)
makeLine({
  key:'diliutun', name:'滴廿豚', el:'毒+幻',
  chain:[{name:'滴溜豚',no:'NO.491'},{name:'滴廿豚',no:'NO.492'}],
  final:'滴廿豚',
  sourceNote:'图鉴暂无滴廿豚线官方配置，以下为社区攻略归纳（主流聪明魔攻流），非官方数据。',
  refNote:'技能名按一手图鉴技能表核对。特性游戏的本质（留白：特性效果待查证）。',
  pvp:[{name:'魔攻流',tag:'聪明',blood:'毒',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spe'],skills:['魔法增效','毒孢子','幻象','甜心续航'],team:[],role:'聪明（魔攻↑物攻↓），魔攻112/魔防122双高。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spe'],skills:['魔法增效','毒孢子','幻象','甜心续航'],why:'聪明（魔攻↑物攻↓），魔攻112/魔防122双高。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻112拉满'},{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，生命114站场'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，速度100先手'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻流'},{nature:'沉默',plus:'hp',minus:'atk',why:'生命↑物攻↓，站场续航'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手压制'}]}
}),
// 24. 呆呆铃线 (494-496)
makeLine({
  key:'daidialing', name:'铃兰夫人', el:'草',
  chain:[{name:'呆呆铃',no:'NO.494'},{name:'跳跳铃',no:'NO.495'},{name:'铃兰夫人',no:'NO.496'}],
  final:'铃兰夫人',
  sourceNote:'图鉴暂无铃兰夫人线官方配置，以下为社区攻略归纳（主流聪明魔攻草系流），非官方数据。注：跳跳铃 38 级夜晚+采集3次睡铃进化，条件特殊。',
  refNote:'技能名按一手图鉴技能表核对。',
  pvp:[{name:'魔攻草系流',tag:'聪明',blood:'草',nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['花香','养分回流','根吸收','打喷嚏'],team:[],role:'聪明（魔攻↑物攻↓），魔攻拉满。'}],
  pve:{nature:'聪明',plus:'spa',minus:'atk',adds:['spa','hp','spd'],skills:['花香','养分回流','根吸收','打喷嚏'],why:'聪明（魔攻↑物攻↓），魔攻拉满。'},
  natureRank:{pve:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻拉满'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，站场'}],pvp:[{nature:'聪明',plus:'spa',minus:'atk',why:'魔攻↑物攻↓，魔攻草系流'},{nature:'胆小',plus:'spe',minus:'atk',why:'速度↑物攻↓，先手'},{nature:'温顺',plus:'spd',minus:'atk',why:'魔防↑物攻↓，站场'}]}
}),
];

let count = 0;
lines.forEach(l => {
  const p = path.join(DIR, l.key + '.json');
  if (!fs.existsSync(p)) {
    fs.writeFileSync(p, JSON.stringify(l, null, 2) + '\n', 'utf8');
    count++;
    console.log('created: ' + l.key + ' (' + l.name + ')');
  } else {
    console.log('exists: ' + l.key);
  }
});
console.log('total created:', count);
