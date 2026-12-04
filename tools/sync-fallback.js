/* 同步 index.html 内联兜底数据块 ← data/*.json
   用法：node tools/sync-fallback.js            # 写入
         node tools/sync-fallback.js --check    # 只校验，不一致退出码 1 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const NAMES = ['areas', 'spirits', 'treasures', 'dialogue'];
const HTML = path.join(ROOT, 'index.html');

const data = {};
for (const n of NAMES) {
  data[n] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json'), 'utf8'));
}
const blob = JSON.stringify(data);           // 单行，与现有格式一致

const html = fs.readFileSync(HTML, 'utf8');
const OPEN = '<script id="fallback-data" type="application/json">';
const CLOSE = '</script>';
const i = html.indexOf(OPEN);
if (i < 0) { console.error('未找到 fallback-data 块'); process.exit(1); }
const j = html.indexOf(CLOSE, i);
if (j < 0) { console.error('fallback-data 块未闭合'); process.exit(1); }
const current = html.slice(i + OPEN.length, j);

if (process.argv.includes('--check')) {
  if (current === blob) { console.log('fallback-sync: OK（内联兜底与 data/*.json 一致）'); process.exit(0); }
  console.error('fallback-sync: MISMATCH（内联兜底与 data/*.json 不一致，运行 node tools/sync-fallback.js 同步）');
  process.exit(1);
}

fs.writeFileSync(HTML, html.slice(0, i + OPEN.length) + blob + html.slice(j), 'utf8');
console.log('fallback-sync: 已写入，字节数', blob.length);
