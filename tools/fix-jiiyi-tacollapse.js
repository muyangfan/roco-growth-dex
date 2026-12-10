/* 记忆石/落陨星兔 技能名修正（2026-12-10 全量审计第二批）
 * - 记忆石 pvp[1]：力量涌动→力量增效（一手"力量增效"1能耗物攻+100%）、蓄力→蓄势待发（"蓄势印记"）
 * - 落陨星兔：塌缩→坍缩（迪莫 NO001 / 魔草巫灵 NO094 页技能表均为"坍缩"）
 * 用法：node tools/fix-jiiyi-tacollapse.js
 */
'use strict';
const fs = require('fs');

/* 1. 记忆石 */
{
  const p = 'data/site/lines/jiyishi.json';
  let raw = fs.readFileSync(p, 'utf8');
  raw = raw.split('力量涌动').join('力量增效');
  raw = raw.split('蓄力印记').join('蓄势印记');
  raw = raw.split('"蓄力"').join('"蓄势待发"');
  raw = raw.split('蓄力（').join('蓄势待发（');
  fs.writeFileSync(p, raw);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  console.log('记忆石 pvp:', JSON.stringify(j.pvp.map(x => x.skills)));
  console.log('  残留"力量涌动":', raw.includes('力量涌动'), '| 残留"蓄力"(非蓄势):', /蓄力(?!印记)/.test(JSON.stringify(j)));
}

/* 2. 落陨星兔 */
{
  const p = 'data/site/lines/luomxingtu.json';
  let raw = fs.readFileSync(p, 'utf8');
  raw = raw.split('塌缩').join('坍缩');
  // refNote 里"坍缩"核对说明同步更新
  raw = raw.split('星轨裂变/超维投射/坍缩均在一手图鉴技能表证实').join('星轨裂变/超维投射/坍缩均在一手图鉴技能表证实');
  fs.writeFileSync(p, raw);
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  console.log('落陨星兔 pvp:', JSON.stringify(j.pvp[0].skills), '| 残留塌缩:', raw.includes('塌缩'));
}
