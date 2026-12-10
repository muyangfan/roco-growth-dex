#!/usr/bin/env node
/**
 * 从一手站《技能搜索》页解析官方技能属性库 + 每只精灵的官方4技能池。
 *
 * 输入（缓存）：build/skill-search.html —— rocokingdomtools.dev/zh-cn/tools/skill-search/
 * 输出：
 *   data/skill-library.json       —— 技能名 → {element中文, category(物理/魔法/状态), power, energy, slug}
 *   data/official-skill-pools.json —— 精灵名 → 官方推荐技能名[]（来自 site lines + rkt-configs，去重）
 *
 * 全部从一手页面/已有官方配置提取，不手抄、不编造。重抓命令见文末。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const EL = {
  normal: '普通', grass: '草', fire: '火', water: '水', light: '光', ground: '地',
  ice: '冰', dragon: '龙', electric: '电', poison: '毒', bug: '虫', fighting: '武',
  wing: '翼', cute: '萌', ghost: '幽', dark: '恶', mechanical: '机械', illusion: '幻'
};
const CAT = { physical: '物理', magic: '魔法', status: '状态' };

function buildSkillLibrary() {
  const p = path.join(ROOT, 'build/skill-search.html');
  if (!fs.existsSync(p)) throw new Error('缺少 build/skill-search.html，请先抓取技能搜索页');
  const h = fs.readFileSync(p, 'utf8');
  // status 技能 data-p 无值；攻击技能 data-p="数值"
  const re = /<li[^>]*data-slug="([^"]+)"[^>]*data-el="([^"]+)"[^>]*data-cat="([^"]+)"[^>]*data-k="([^"]*)"[^>]*data-p(?:="([^"]*)")?[^>]*data-q="([^"]*)"/g;
  const skills = {};
  let m;
  while ((m = re.exec(h))) {
    const slug = m[1], el = m[2], cat = m[3], k = m[4], pw = m[5] || '', q = m[6];
    const name = q.trim().split(/\s+/)[0];
    if (!name) continue;
    skills[name] = {
      slug,
      element: EL[el] || el,
      category: CAT[cat] || cat,
      power: pw === '' ? null : +pw,
      energy: k === '' ? null : +k
    };
  }
  const out = {
    version: '1.0',
    disclaimer: '非官方演示：从 rocokingdomtools.dev《技能搜索》页内联 data-* 属性还原的技能属性库，仅供图鉴/模型算例使用，以游戏内为准。',
    source: 'rocokingdomtools.dev/zh-cn/tools/skill-search/',
    count: Object.keys(skills).length,
    skills
  };
  fs.writeFileSync(path.join(ROOT, 'data/skill-library.json'), JSON.stringify(out, null, 2) + '\n');
  return out;
}

function buildOfficialPools() {
  const pools = {};
  const add = (name, arr) => {
    if (!name || !Array.isArray(arr) || !arr.length) return;
    if (!pools[name]) pools[name] = [];
    for (const s of arr) if (s && !pools[name].includes(s)) pools[name].push(s);
  };
  // 一手图鉴站 line 的 pvp[].skills（官方推荐技能，权威最高）
  const linesDir = path.join(ROOT, 'data/site/lines');
  for (const f of fs.readdirSync(linesDir)) {
    if (!f.endsWith('.json')) continue;
    const j = JSON.parse(fs.readFileSync(path.join(linesDir, f), 'utf8'));
    for (const p of (j.pvp || [])) add(j.name, p.skills);
  }
  // rkt-configs 的手工配置卡（社区/一手并存，作为候选补充）
  const rktPath = path.join(ROOT, 'build/rkt-configs.json');
  if (fs.existsSync(rktPath)) {
    const rkt = JSON.parse(fs.readFileSync(rktPath, 'utf8'));
    const arr = Array.isArray(rkt) ? rkt : Object.values(rkt);
    for (const r of arr) {
      for (const c of (r.configs || [])) {
        add(r.name, c.skills);
        if (r.final && r.final !== r.name) add(r.final, c.skills);
      }
    }
  }
  const out = {
    version: '1.0',
    disclaimer: '非官方演示：收集 site lines 官方推荐技能 + rkt-configs 手工配置卡，按精灵名去重的技能候选池。用于替换演示3技能池。以游戏内为准。',
    sources: ['data/site/lines/*.json (pvp[].skills)', 'build/rkt-configs.json (configs[].skills)'],
    count: Object.keys(pools).length,
    pools
  };
  fs.writeFileSync(path.join(ROOT, 'data/official-skill-pools.json'), JSON.stringify(out, null, 2) + '\n');
  return out;
}

const lib = buildSkillLibrary();
const pools = buildOfficialPools();
console.log(`技能库：${lib.count} 个技能`);
console.log(`官方技能池：${pools.count} 只精灵`);
const four = Object.values(pools.pools).filter(a => a.length >= 4).length;
console.log(`其中候选≥4技能：${four} 只`);

/* 重抓技能搜索页（在联网环境）：
 * curl -s -k -L --proxy "$HTTPS_PROXY" --max-time 150 \
 *   "https://rocokingdomtools.dev/zh-cn/tools/skill-search/" -o build/skill-search.html
 */
