#!/usr/bin/env node
/* 从 rocokingdomtools.dev 一手图鉴批量抓取「本站推荐」配置：性格 / 个体资质落点 / 技能 / 六维种族值 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = path.join(__dirname, '..');
const TEAM_HTML = path.join(ROOT, 'build', 'team.html');
const CACHE = path.join(ROOT, 'build', 'rkt-pages');
const OUT = path.join(ROOT, 'build', 'rkt-configs.json');
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || 'http://127.0.0.1:51613';
const BASE = 'https://rocokingdomtools.dev/zh-cn/creatures/';

function stripTags(s) {
  return s.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildNameMap() {
  const html = fs.readFileSync(TEAM_HTML, 'utf8');
  const map = {}, byNo = {};
  const re = /<li data-slug="([^"]+)" data-q="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[1];
    const parts = m[2].split(/\s+/);
    const name = parts[0];
    const no = parseInt(parts[parts.length - 1], 10);
    if (!map[name] || (no && no < map[name].no)) map[name] = { slug, no };
    if (no && !byNo[no]) byNo[no] = { slug, no };
  }
  return { map, byNo };
}

function fetchPage(slug) {
  const file = path.join(CACHE, slug + '.html');
  if (fs.existsSync(file) && fs.statSync(file).size > 10000) return Promise.resolve(fs.readFileSync(file, 'utf8'));
  return new Promise((resolve, reject) => {
    execFile('curl', ['-sS', '-L', '-k', '--proxy', PROXY, '--max-time', '40', '--retry', '2', '-o', file,
      '-w', '%{http_code}', BASE + encodeURIComponent(slug) + '/'],
      { maxBuffer: 1024 * 1024 }, (err, stdout) => {
        if (err) return reject(err);
        if (String(stdout).trim() !== '200') return reject(new Error('HTTP ' + String(stdout).trim()));
        if (!fs.existsSync(file) || fs.statSync(file).size < 10000) return reject(new Error('empty page'));
        resolve(fs.readFileSync(file, 'utf8'));
      });
  });
}

const STAT_KEY = { '生命': 'hp', '物攻': 'atk', '魔攻': 'spa', '物防': 'def', '魔防': 'spd', '速度': 'spe' };

function parsePage(html) {
  const res = { stats: null, configs: [] };
  // 六维：从「基础属性排名」列表提取
  const rankBlock = html.slice(html.indexOf('id="stat-ranks"'));
  for (const [label, key] of Object.entries(STAT_KEY)) {
    const m = rankBlock.match(new RegExp('<small[^>]*>' + label + '<\\/small>\\s*<b[^>]*>(\\d+)<\\/b>'));
    if (m) { res.stats = res.stats || {}; res.stats[key] = +m[1]; }
  }
  if (!res.stats) {
    // 退而求其次：从正文「基础属性，合计」句解析
    const m = html.replace(/<[^>]+>/g, ' ').match(/基础属性[，,]合?计?\s*\d+[：:]\s*生命\s*(\d+)[，,]\s*物攻\s*(\d+)[，,]\s*魔攻\s*(\d+)[，,]\s*物防\s*(\d+)[，,]\s*魔防\s*(\d+)[，,]\s*速度\s*(\d+)/);
    if (m) res.stats = { hp: +m[1], atk: +m[2], spa: +m[3], def: +m[4], spd: +m[5], spe: +m[6] };
  }
  // 配置卡：<article class="bdc ..."> … </article>
  const artRe = /<article class="bdc[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
  let a;
  while ((a = artRe.exec(html))) {
    const card = a[1];
    const kind = /bdc--site/.test(a[0]) ? 'site' : 'community';
    const nameM = card.match(/class="bdc__t"[^>]*>([\s\S]*?)<\/h3>/);
    const natureM = card.match(/<dt[^>]*>性格<\/dt>[\s\S]*?<a[^>]*>([^<]+)<\/a>/);
    const upM = card.match(/bdc__stat--up[^>]*>\s*<img[^>]*>\s*([^<]+)<\/span>/);
    const downM = card.match(/bdc__stat--down[^>]*>\s*<img[^>]*>\s*([^<]+)<\/span>/);
    const ivBlock = card.match(/<dt[^>]*>个体资质<\/dt>([\s\S]*?)(?:<dt|<\/dl>)/);
    const addRe = /<span class="bdc__stat"[^>]*>\s*<img[^>]*>\s*([^<]+)<\/span>/g;
    const adds = ivBlock ? Array.from(ivBlock[1].matchAll(addRe), m => stripTags(m[1])) : [];
    const skillBlock = card.match(/<dt[^>]*>技能<\/dt>([\s\S]*?)(?:<dt|<\/dl>)/);
    const skillRe = /class="bdc__skill"[^>]*>\s*<img[^>]*>\s*([^<]+)<\/a>/g;
    const skills = skillBlock ? Array.from(skillBlock[1].matchAll(skillRe), m => stripTags(m[1])) : [];
    if (!natureM) continue;
    res.configs.push({
      kind,
      name: nameM ? stripTags(nameM[1]) : '',
      nature: stripTags(natureM[1]),
      plus: upM ? STAT_KEY[stripTags(upM[1])] : null,
      minus: downM ? STAT_KEY[stripTags(downM[1])] : null,
      adds: adds.map(x => STAT_KEY[x] || x),
      skills
    });
  }
  return res;
}

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const { map: nameMap, byNo } = buildNameMap();
  const dir = path.join(ROOT, 'data', 'site', 'lines');
  const lines = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const tasks = [];
  for (const line of lines) {
    const names = [line.final, line.name, ...(line.chain || []).map(c => c.name).reverse()].filter(Boolean);
    const maxNo = Math.max(0, ...(line.chain || []).map(c => parseInt(String(c.no || '').replace(/\D/g, ''), 10) || 0));
    const hit = names.map(n => nameMap[n]).find(Boolean) || byNo[maxNo];
    if (!hit) { console.log('NO_SLUG', line.key, line.name); continue; }
    tasks.push({ key: line.key, name: line.name, final: line.final, slug: hit.slug, no: hit.no });
  }
  const out = {};
  const queue = tasks.slice();
  const workers = Array.from({ length: 2 }, async () => {
    while (queue.length) {
      const t = queue.shift();
      try {
        const parsed = parsePage(await fetchPage(t.slug));
        out[t.key] = { ...t, ...parsed };
        process.stdout.write('.');
      } catch (e) {
        out[t.key] = { ...t, error: e.message };
        process.stdout.write('!');
      }
    }
  });
  await Promise.all(workers);
  console.log('\n抓取完成：' + Object.keys(out).length + ' / ' + tasks.length);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log('输出 ' + OUT);
}
main();
