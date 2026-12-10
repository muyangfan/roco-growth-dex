// 审计脚本 v2：修正 utility 层级 + 别名映射
const fs = require('fs');
const path = require('path');

const BASE = path.join(__dirname, '..');
const ROSTER = JSON.parse(fs.readFileSync(path.join(BASE, 'build/spirits_research.json'), 'utf8'));
const UTILITY = JSON.parse(fs.readFileSync(path.join(BASE, 'data/site/utility.json'), 'utf8'));
const LINES_DIR = path.join(BASE, 'data/site/lines');

// 别名映射（名录名 → 图鉴已收录名）
const ALIAS = {
  '伊贝儿': '伊贝尔',
  '龙西帕尔': '龙息帕尔',
  '玻璃水母': '琉璃水母',
  '古贝斯': '贝古斯',
  '乖乖鸟': '乖乖鹄',
  '大耳兜帽': '大耳帽兜',
  '忽幽狐': '忽幽狸',
  '棋齐垒': '棋骑士',
  '月亮坨': '月亮砣',
  '嗜光蚊': '窃光蚊',
};

// 1. 收集名录所有精灵名
const rosterNames = new Set();
ROSTER.spirits.forEach(s => rosterNames.add(s.name));
console.log(`名录精灵: ${rosterNames.size} 只`);

// 2. 收集图鉴已收录的所有精灵名
const lineKeys = fs.readdirSync(LINES_DIR).filter(f => f.endsWith('.json'));
const covered = new Set();
const lineMap = {};

lineKeys.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
  lineMap[data.key] = data;
  (data.chain || []).forEach(c => covered.add(c.name));
  (data.forms || []).forEach(form => {
    covered.add(form.name);
    (form.chain || []).forEach(c => covered.add(c.name));
  });
  (data.leaders || []).forEach(l => {
    covered.add(l.name);
    if (l.from) covered.add(l.from);
  });
});

// 3. 名录中未被图鉴收录的精灵（考虑别名）
const rosterMissing = [];
const aliasUsed = [];
rosterNames.forEach(name => {
  if (covered.has(name)) return;
  if (ALIAS[name] && covered.has(ALIAS[name])) {
    aliasUsed.push(`${name} → ${ALIAS[name]}`);
    return;
  }
  rosterMissing.push(name);
});
console.log(`图鉴已收录精灵名: ${covered.size} 个`);
console.log(`名录中真正未被图鉴收录: ${rosterMissing.length} 只`);
if (rosterMissing.length) console.log('  → ' + rosterMissing.join(', '));
console.log(`别名已覆盖: ${aliasUsed.length} 只`);
if (aliasUsed.length) aliasUsed.forEach(a => console.log('  → ' + a));

// 4. 逐线信息完整性检查（修正 utility 层级）
const UTIL_LINES = UTILITY.lines || {};
const REQUIRED_FIELDS = ['key', 'name', 'el', 'chain', 'final', 'sourceNotePvp', 'sourceNotePve', 'pvp', 'pve', 'natureRank', 'leaders'];

console.log('\n=== 逐线信息完整性 ===');
let incomplete = 0;
const issuesByType = {};

lineKeys.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
  const issues = [];
  REQUIRED_FIELDS.forEach(fld => {
    if (data[fld] === undefined || data[fld] === null) {
      issues.push(`缺字段: ${fld}`);
    }
  });
  // pvp 数组检查
  if (Array.isArray(data.pvp)) {
    data.pvp.forEach((p, i) => {
      if (p.team === undefined || p.team === null) {
        issues.push(`pvp[${i}] 缺 team`);
      }
    });
  }
  // pve 检查
  if (data.pve) {
    const pveReq = ['nature', 'plus', 'minus', 'adds', 'skills', 'why'];
    pveReq.forEach(fld => {
      if (data.pve[fld] === undefined || data.pve[fld] === null) {
        issues.push(`pve 缺: ${fld}`);
      }
    });
  } else {
    issues.push('缺 pve');
  }
  // natureRank 检查
  if (data.natureRank) {
    ['pve', 'pvp'].forEach(scene => {
      if (!Array.isArray(data.natureRank[scene])) {
        issues.push(`natureRank.${scene} 非数组`);
      } else if (data.natureRank[scene].length === 0) {
        issues.push(`natureRank.${scene} 空`);
      }
    });
  } else {
    issues.push('缺 natureRank');
  }
  // utility 检查（修正层级）
  if (!UTIL_LINES[data.key]) {
    issues.push('utility.json 无此线');
  }
  if (issues.length) {
    incomplete++;
    issues.forEach(iss => {
      issuesByType[iss] = (issuesByType[iss] || 0) + 1;
    });
    if (issues.length <= 3) {
      console.log(`  [${data.key}] ${data.name}: ${issues.join('; ')}`);
    } else {
      console.log(`  [${data.key}] ${data.name}: ${issues.length} 个问题 (${issues.slice(0,3).join('; ')}...)`);
    }
  }
});
console.log(`不完整线: ${incomplete} / ${lineKeys.length}`);
console.log('\n问题类型统计:');
Object.entries(issuesByType).sort((a,b) => b[1]-a[1]).forEach(([k,v]) => console.log(`  ${k}: ${v} 条线`));

// 5. utility.json 覆盖检查
console.log('\n=== utility.json 覆盖 ===');
let utilMissing = 0, utilIncomplete = 0;
lineKeys.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
  const u = UTIL_LINES[data.key];
  if (!u) { utilMissing++; return; }
  const req = ['height', 'weight', 'trait', 'ride', 'affinity', 'aversion'];
  const missing = req.filter(k => u[k] === undefined || u[k] === null || (Array.isArray(u[k]) && u[k].length === 0));
  if (missing.length) {
    utilIncomplete++;
    console.log(`  [${data.key}] ${data.name}: utility 缺 ${missing.join(', ')}`);
  }
});
console.log(`utility 缺失: ${utilMissing}, 不完整: ${utilIncomplete}`);

// 6. forms 完整性
console.log('\n=== forms 检查 ===');
let formsIssues = 0;
lineKeys.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
  (data.forms || []).forEach((form, fi) => {
    // forms 继承父线数据是设计如此，只检查 name 和 pvp/pve/natureRank 是否存在
    const req = ['name', 'pvp', 'pve', 'natureRank'];
    const missing = req.filter(k => form[k] === undefined || form[k] === null);
    if (missing.length) {
      formsIssues++;
      console.log(`  [${data.key}] form[${fi}] ${form.name}: 缺 ${missing.join(', ')}`);
    }
  });
});
console.log(`forms 问题: ${formsIssues}`);

// 7. leaders 完整性
console.log('\n=== leaders 检查 ===');
let leaderIssues = 0;
lineKeys.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(LINES_DIR, f), 'utf8'));
  (data.leaders || []).forEach((l, li) => {
    if (l.inherit) {
      const req = ['name', 'from', 'via'];
      const missing = req.filter(k => l[k] === undefined || l[k] === null);
      if (missing.length) {
        leaderIssues++;
        console.log(`  [${data.key}] leader[${li}] ${l.name}: 缺 ${missing.join(', ')}`);
      }
    } else {
      const req = ['name', 'from', 'via', 'cfg'];
      const missing = req.filter(k => l[k] === undefined || l[k] === null);
      if (missing.length) {
        leaderIssues++;
        console.log(`  [${data.key}] leader[${li}] ${l.name}: 缺 ${missing.join(', ')}`);
      }
    }
  });
});
console.log(`leaders 问题: ${leaderIssues}`);

console.log('\n=== 汇总 ===');
console.log(`名录: ${rosterNames.size} | 图鉴覆盖: ${covered.size} | 真正缺失: ${rosterMissing.length} | 别名覆盖: ${aliasUsed.length}`);
console.log(`线: ${lineKeys.length} | 不完整: ${incomplete} | utility缺失: ${utilMissing} | utility不完整: ${utilIncomplete} | forms问题: ${formsIssues} | leaders问题: ${leaderIssues}`);
