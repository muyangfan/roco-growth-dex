/* 精灵成长图鉴 · 站点渲染脚本
 * 页面外壳由 tools/build-site.js 生成，并注入 window.__PAGE__：
 *   { type:'index'|'pet'|'leader', site:{...}, line?:{...}, lines?:[...], leaderKey?:'...' }
 * 场景与配队选择通过 URL 参数传递（?scene=pve|pvp&sel=n&stg=阶段名），每页均有独立可分享地址。
 */
(function () {
  'use strict';
  var P = window.__PAGE__;
  var site = P.site;
  var OFFICIAL_URL = site.officialUrl;
  var LABEL = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };
  var ICON = { hp: '♥', atk: '⚔', def: '⛨', spa: '✦', spd: '◈', spe: '➤' };
  var COLOR = { hp: '#ff8f8f', atk: '#ff9f5a', def: '#6fc7ff', spa: '#c9a6ff', spd: '#7fd3a0', spe: '#ffd45c' };
  var ORDER = ['hp', 'spa', 'spd', 'spe', 'def', 'atk'];
  /* 系别配色：取自游戏内筛选规则的 18 系图标颜色 */
  var ELEM_COLOR = {
    '普': '#3a86d6', '草': '#4fc44f', '火': '#f0592f', '水': '#41a8f0',
    '光': '#40c0f0', '地': '#a5824a', '冰': '#8fd0f5', '龙': '#e85555',
    '电': '#f4c81f', '毒': '#a86ee0', '虫': '#a5d13c', '武': '#f5952f',
    '翼': '#45c8c8', '萌': '#f273a5', '幽': '#9d6fe0', '恶': '#c94f6d',
    '机械': '#6fbb52', '幻': '#9070e8'
  };
  function hexA(h, a) {
    var n = parseInt(h.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  /* 双属性写法「光+水」拆成两枚同款色标签 */
  function elemBadges(elStr, cls) {
    return String(elStr).split('+').map(function (e) {
      e = e.trim();
      var c = ELEM_COLOR[e] || '#ff9a5a';
      return '<span class="' + cls + '" style="background:' + hexA(c, .15) + ';color:' + c + ';border-color:' + c + '">' + esc(e) + '系</span>';
    }).join('');
  }

  var IS_INDEX = P.type === 'index';
  var ROOT = IS_INDEX ? './' : '../../';
  function urlPet(key, stg, keepScene) {
    var u = ROOT + 'pets/' + key + '/';
    var q = [];
    if (stg) q.push('stg=' + encodeURIComponent(stg));
    if (keepScene) q.push('scene=' + scene);
    return q.length ? u + '?' + q.join('&') : u;
  }
  function urlLeader(key) { return ROOT + 'leaders/' + key + '/'; }
  function urlHome() { return ROOT + 'index.html'; }

  var qs = new URLSearchParams(location.search);
  var scene = qs.get('scene') === 'pvp' ? 'pvp' : 'pve';
  var sel = Math.max(0, parseInt(qs.get('sel') || '0', 10) || 0);
  var stage = qs.get('stg') || null;
  /* rn：雷达卡左下角性格框显示排行中第几名（0=配置自身性格，1..3=性格排行对应名次） */
  var rn = Math.min(3, Math.max(0, parseInt(qs.get('rn') || '0', 10) || 0));
  /* form：形态 key（仅当该线有 forms[] 时生效；空=本体基础配置） */
  var formKey = qs.get('form') || '';

  /* 当前形态对象（无则 null）；形态只在有独立面板/性格结论时使用 */
  function curForm() {
    var arr = (P.line && P.line.forms) || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].key === formKey) return arr[i];
    return null;
  }
  /* 当前形态下的显示名（形态页标题用） */
  function dispName(sp) {
    var f = curForm();
    return f ? f.name : (stage || sp.chain[0].name);
  }
  /* 形态切换条：形态不同→性格/配招整页跟随；点选保留场景与 rn */
  function formBar(sp) {
    var arr = sp.forms || [];
    if (!arr.length) return '';
    function href(k) {
      var q = [];
      if (scene === 'pvp') q.push('scene=pvp');
      if (k) q.push('form=' + encodeURIComponent(k));
      if (rn > 0) q.push('rn=' + rn);
      return '?' + q.join('&');
    }
    return '<div class="formbar"><span class="fb-lbl">形态：' +
      '<a class="' + (formKey ? '' : 'on') + '" href="' + href('') + '">本体</a>' +
      arr.map(function (f) {
        /* 形态短名：优先 formName 字段（通用），否则按「（xxx）」提取，最后才整名 */
        var short = f.formName || ((f.name.match(/（(.+)）/) || [])[1]) || f.name;
        return '<a class="' + (formKey === f.key ? 'on' : '') + '" href="' + href(f.key) + '">' + esc(short) + '</a>';
      }).join('') + '</span><span class="fb-hint">形态种族值不同 → 最优性格与配招不同</span></div>';
  }

  /* 当前页自跳转（切换性格排行用），保留场景 / 配队 / 阶段 / 形态参数 */
  function urlSelf(nextRn) {
    var q = [];
    if (scene === 'pvp') q.push('scene=pvp');
    if (sel > 0) q.push('sel=' + sel);
    if (nextRn > 0) q.push('rn=' + nextRn);
    if (formKey) q.push('form=' + encodeURIComponent(formKey));
    if (stage) q.push('stg=' + encodeURIComponent(stage));
    return '?' + q.join('&');
  }
  /* 该性格在排行中的名次（不在 Top3 内返回 null） */
  function rankNoOf(list, nature) {
    if (!list) return null;
    for (var i = 0; i < list.length; i++) { if (list[i].nature === nature) return i + 1; }
    return null;
  }
  /* 雷达卡展示配置：rn>0 时性格换成排行对应名次（★加成落点仍是该配置推荐）；_rank 供性格框标注名次 */
  function dispCfgOf(cfg, rankList) {
    var c = { nature: cfg.nature, plus: cfg.plus, minus: cfg.minus, adds: cfg.adds };
    if (rn > 0 && rankList && rankList[rn - 1]) {
      var x = rankList[rn - 1];
      c.nature = x.nature; c.plus = x.plus; c.minus = x.minus;
      c._rank = { no: rn, list: rankList };
    } else {
      c._rank = { no: rankNoOf(rankList, cfg.nature), list: rankList };
    }
    return c;
  }

  /* PVP 配置列表中该性格对应的下标（无则 -1） */
  function pvpIdxForNature(sp, nature) {
    var arr = sp.pvp || [];
    for (var i = 0; i < arr.length; i++) if (arr[i].nature === nature) return i;
    return -1;
  }
  /* PVP 渲染上下文：队伍与配招跟随当前显示性格——
     rn>0（筛选到排行性格）且有收录配置 → 整页切到该配置（队伍/配招/角色全部对应）；
     无收录配置 → 面板仍按排行显示该性格，队伍与配招回落到当前选中配置并如实标注；
     rn=0 → 始终用当前选中配置（用户点队伍就是想看那一套，不自动跳） */
  function pvpCtx(sp) {
    var rankList = (sp.natureRank || {}).pvp || [];
    var bi = Math.min(sel, sp.pvp.length - 1);
    var base = sp.pvp[bi];
    if (!(rn > 0 && rankList[rn - 1])) return { t: base, tIdx: bi, warn: '' };
    var disp = rankList[rn - 1].nature;
    var t, tIdx, warn;
    if (base.nature === disp) { t = base; tIdx = bi; warn = ''; }
    else {
      var mi = pvpIdxForNature(sp, disp);
      if (mi >= 0) { t = sp.pvp[mi]; tIdx = mi; warn = ''; }
      else {
        t = base; tIdx = bi;
        warn = '<div class="ranknote warn">性格「' + esc(disp) + '」暂无社区适配队伍收录，以下队伍与配招为「' + esc(t.nature) + '」配置的方案，仅供参考；若你以「' + esc(disp) + '」组出实战阵容，欢迎作为新配置投稿本站。</div>';
      }
    }
    return { t: t, tIdx: tIdx, warn: warn };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function radarSvg(cfg) {
    var cx = 260, cy = 205, R = 105, N = 6, D = 151;
    function pt(i, r) { var a = (-90 + i * 360 / N) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
    function poly(r) { return ORDER.map(function (k, i) { return pt(i, r).map(function (x) { return x.toFixed(1); }).join(','); }).join(' '); }
    var g = '';
    [0.34, 0.67, 1].forEach(function (t) { g += '<polygon class="grid" points="' + poly(R * t) + '"/>'; });
    ORDER.forEach(function (k, i) { var p = pt(i, R); g += '<line class="axis" x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '"/>'; });
    g += '<polygon class="poly" points="' + poly(R) + '"/>';
    ORDER.forEach(function (k, i) {
      var q = pt(i, D), isUp = cfg.plus === k, isDown = cfg.minus === k, hasAdd = cfg.adds.indexOf(k) >= 0;
      var cls = 'bubble' + (isUp ? ' up' : isDown ? ' down' : (hasAdd ? ' add' : ''));
      var w = 96, h = 32, bx = q[0], by = q[1], vp = pt(i, R);
      g += '<circle cx="' + vp[0].toFixed(1) + '" cy="' + vp[1].toFixed(1) + '" r="4" fill="#ffd45c" stroke="#fff" stroke-width="1"/>';
      g += '<rect class="' + cls + '" x="' + (bx - w / 2).toFixed(1) + '" y="' + (by - h / 2).toFixed(1) + '" width="' + w + '" height="' + h + '" rx="9"/>';
      g += '<text class="b-ico" x="' + (bx - 24).toFixed(1) + '" y="' + (by + 6).toFixed(1) + '" text-anchor="middle" fill="' + COLOR[k] + '">' + ICON[k] + '</text>';
      g += '<text class="b-name" x="' + (bx + (hasAdd ? 4 : 11)).toFixed(1) + '" y="' + (by + 5).toFixed(1) + '" text-anchor="middle">' + LABEL[k] + (hasAdd ? '<tspan class="add-star"> ★</tspan>' : '') + '</text>';
      if (isUp || isDown) {
        var col = isUp ? '#5fe08a' : '#ff6b6b', bg = isUp ? '#1e3a28' : '#3a1e22', ax = bx + 38, ay = by - 15;
        g += '<rect class="arrow-badge" x="' + (ax - 13) + '" y="' + (ay - 13) + '" width="26" height="26" rx="7" fill="' + bg + '" stroke="' + col + '"/>';
        g += '<text class="' + (isUp ? 'arrow-up' : 'arrow-down') + '" x="' + ax.toFixed(1) + '" y="' + (ay + 7).toFixed(1) + '" text-anchor="middle">' + (isUp ? '▲' : '▼') + '</text>';
      }
    });
    var nx = 20, ny = 396;
    /* 性格框：显示当前展示性格 + 排行名次；rank = {no, inList} */
    var rank = cfg._rank || {};
    var boxTitle = rank.no === 1 ? '最优性格' : (rank.no ? '备选性格' : (rank.list ? '配置性格' : '最优性格'));
    g += '<rect class="nature-box" x="' + nx + '" y="' + ny + '" width="225" height="50" rx="10" fill="#222" stroke="#ffc23d" stroke-width="1.2"/>';
    g += '<text class="nature-badge-title" x="' + (nx + 12) + '" y="' + (ny + 17) + '">' + boxTitle + '</text>';
    if (rank.no) g += '<text class="nature-badge-no" x="' + (nx + 213) + '" y="' + (ny + 17) + '" text-anchor="end">No.' + rank.no + '</text>';
    else g += '<text class="nature-badge-hint" x="' + (nx + 213) + '" y="' + (ny + 17) + '" text-anchor="end">点击筛选 ▾</text>';
    g += '<text class="nature-badge-val" x="' + (nx + 12) + '" y="' + (ny + 40) + '">' + esc(cfg.nature) + '</text>';
    g += '<text class="nature-badge-eff" x="' + (nx + 118) + '" y="' + (ny + 39) + '">▲' + LABEL[cfg.plus] + '　▼' + LABEL[cfg.minus] + '</text>';
    return '<svg class="radar" viewBox="0 0 520 470">' + g + '</svg>';
  }

  function pillList(adds) { return adds.map(function (k) { return '<span class="add-pill">★ ' + LABEL[k] + '</span>'; }).join(''); }

  /* 性格框筛选菜单：列出推荐排行 Top3，点选后按该名次的性格渲染面板图 */
  function natureMenuHtml(rankList) {
    var items = rankList.map(function (x, i) {
      var no = i + 1;
      return '<a class="nmi' + (rn === no ? ' cur' : '') + '" href="' + urlSelf(no) + '" title="查看该性格的面板图">' +
        '<span class="n">' + no + '</span><span class="nn">' + esc(x.nature) + '</span>' +
        '<span class="ne">▲' + LABEL[x.plus] + ' ▼' + LABEL[x.minus] + '</span></a>';
    }).join('');
    if (rn > 0) items += '<a class="nmi" href="' + urlSelf(0) + '"><span class="n">·</span><span class="nn">返回配置性格</span>' +
      '<span class="ne">本配置自身推荐</span></a>';
    return '<div class="nature-menu"><div class="nm-h">筛选性格 · 按推荐排行查看面板</div>' + items + '</div>';
  }

  function chartCard(cfg, title, sub, disp, elem) {
    var rank = cfg._rank || {};
    /* 性格框热区：点击弹出筛选菜单（排名 1 / 2 / 3 的性格），点选后查看对应面板图 */
    var ctl = rank.list ?
      '<a class="nature-hot" role="button" title="点击筛选：选择排行名次查看对应性格面板" aria-label="筛选性格排行"></a>' + natureMenuHtml(rank.list) : '';
    return '<div class="card"><h2><span>最优成长一览 · ' + esc(title) + '</span><span class="src">' + esc(sub) + '</span></h2>' +
      '<div class="spirit-line"><span class="nm">' + disp + '</span>' +
      '<span class="scene-chip ' + scene + '">' + (scene === 'pve' ? 'PVE 冒险挑战' : 'PVP 闪耀大赛') + '</span>' + elemBadges(elem, 'badge-elem') + '</div>' +
      '<div class="legend2">' +
      '<span><i style="background:#1e3a28;border:1.5px solid var(--up)"></i>绿框▲ 性格增益</span>' +
      '<span><i style="background:#3a1e22;border:1.5px solid var(--down)"></i>红框▼ 性格减益</span>' +
      '<span><i style="background:#3a3016;border:1.5px dashed var(--gold)"></i>黄框★ 随机加成落点</span>' +
      '</div><div class="radar-wrap">' + radarSvg(cfg) + ctl + '</div></div>';
  }

  function verdictCard(cfg, why, extra, ref) {
    return '<div class="verdict"><h3>培养结论</h3>' +
      '<div class="vbox"><div class="k">① 最优性格</div><div class="nature-name">' + cfg.nature + '</div>' +
      '<div class="nature-eff"><span class="up">▲ ' + LABEL[cfg.plus] + ' 提升</span>　<span class="down">▼ ' + LABEL[cfg.minus] + ' 降低</span></div>' +
      '<div class="why">' + esc(why) + '</div></div>' +
      '<div class="vbox"><div class="k">② 随机基础属性加成 · 应落在</div><div class="add-pills">' + pillList(cfg.adds) + '</div>' +
      '<div class="why"><b style="color:var(--gold)">随机加成最多 3 条</b>：1 条=一般般、2 条=还不错的天分、3 条且无重合=相当好的天分、' +
      '<b style="color:var(--gold)">3 条且其中 1 条与性格增益重合=了不起的天分（最优）</b>。' +
      '<a href="' + OFFICIAL_URL + '" target="_blank" rel="noopener">官方规则</a><br><span class="y">实际数值每只精灵随机</span>，落点可用适格之钥调整。</div></div>' +
      (extra || '') + (ref || '') + '</div>';
  }

  function refBox(skills, note) {
    return '<div class="vbox refbox"><div class="k">④ 技能搭配</div>' +
      '<div class="ref-line"><span class="ref-label">技能</span>' +
      skills.map(function (s) { return '<span class="skill"><b>' + esc(s) + '</b></span>'; }).join('') + '</div>' +
      '<details class="ref-details"><summary>拓展技能的官方途径（技能石 / 血脉秘药）</summary>' +
      '<div class="ref-note stone-note"><b>技能石</b>可让精灵主动学会对应技能，包括其他系别（官方示例：草系奇丽草学光系「闪光」），但每颗技能石有独立可学名单；<b>血脉秘药</b>可修改精灵血脉属性、解锁不同系别的血脉技能。具体以游戏内当前详情页为准。</div>' +
      '</details>' +
      '<div class="ref-note">' + esc(note) + '</div></div>';
  }

  /* 伙伴能力 · 战斗之外的个体差异
   * 数据来自 data/site/utility.json：官方《洛个明白》定机制，一手图鉴定逐精灵数值。
   * 社区结论按 A（可验证）/ B（机制核验后采纳）/ C（仅异说）三档处理。 */
  function utilItem(k, v) {
    return '<div class="u-item"><span class="k">' + esc(k) + '</span><span class="v">' + v + '</span></div>';
  }
  function pillTags(arr, cls) {
    return (arr || []).map(function (x) {
      return '<span class="' + (cls || 'u-pill') + '">' + esc(x) + '</span>';
    }).join('');
  }
  function utilityCard() {
    var U = P.utility || {};
    var u = P.utilityLine;
    var ride = (u && u.ride) || {};
    var speeds = ride.speeds || {};
    var speedHtml = Object.keys(speeds).map(function (m) {
      return '<span class="u-pill gold">' + esc(m) + ' ' + speeds[m] + '</span>';
    }).join('');
    var items = '';
    if (u && (u.height || u.weight))
      items += utilItem('体型', esc([u.height, u.weight].filter(Boolean).join(' · ')));
    if (u && u.trait) items += utilItem('特性', esc(u.trait));
    if (ride.modes && ride.modes.length)
      items += utilItem('骑乘方式', pillTags(ride.modes, 'u-pill ride'));
    if (speedHtml) items += utilItem('一手速度档', speedHtml);
    if (ride.stamina !== undefined) items += utilItem('体力消耗', '<span class="u-pill">' + ride.stamina + ' / 秒</span>');
    if (u && u.affinity && u.affinity.length) items += utilItem('亲和地形', pillTags(u.affinity, 'u-pill good'));
    if (u && u.aversion && u.aversion.length) items += utilItem('抵触地形', pillTags(u.aversion, 'u-pill bad'));
    if (u && u.blood) items += utilItem('血脉', esc(u.blood));
    if (u && u.altForms) items += utilItem('异地形态', esc(u.altForms));
    if (!items) items = '<div class="u-empty">本线暂未录入一手伙伴能力数据；以下为官方通用机制，具体数值以游戏内精灵详情与骑乘面板为准。</div>';

    var specialty = (U.specialties || []).map(function (s) {
      return '<div class="sp-row"><b>' + esc(s.name) + '</b><span class="rate">' + esc(s.rate) + '</span><span>' + esc(s.effect) + '</span></div>';
    }).join('');
    var mech = (U.officialMechanics || []).map(function (m) {
      return '<div class="mech-row"><span class="grade">' + esc(m.grade) + '</span><b>' + esc(m.title) + '</b><span>' + esc(m.text) + '</span></div>';
    }).join('');
    var rules = U.rideRules || {};

    return '<div class="card util-card">' +
      '<h2><span>伙伴能力 · 战斗之外的差异</span><span class="src">一手图鉴 + 官方机制</span></h2>' +
      '<div class="util-grid">' + items + '</div>' +
      (u && u.speedNote ? '<div class="u-note">速度说明：' + esc(u.speedNote) + '</div>' : '') +
      (u && u.highlightSpecialty ? '<div class="u-note gold-note">特长实例：' + esc(u.highlightSpecialty) + '</div>' : '') +
      (u && u.note ? '<div class="u-note">采纳判据：' + esc(u.note) + '</div>' : '') +
      '<div class="u-note warn-note"><b>个体差异：</b>特长、天分、血脉与异地形态属个体属性（特长「无」约 64%），具体以游戏内为准。</div>' +
      '<details class="util-details"><summary>展开通用机制：特长池 / 血脉 / 骑乘规则</summary>' +
      '<div class="mech-list">' + mech + '</div>' +
      '<div class="sp-title">特长池（个体随机）</div><div class="sp-list">' + specialty + '</div>' +
      '<div class="sp-title">骑乘规则</div><div class="mech-list">' +
      [['rideable', '可骑乘范围'], ['baseline', '速度与个体差异'], ['stamina', '体力消耗'], ['perception', '感知高亮']].map(function (pair) {
        return rules[pair[0]] ? '<div class="mech-row"><b>' + esc(pair[1]) + '</b><span>' + esc(rules[pair[0]]) + '</span></div>' : '';
      }).join('') + '</div></details>' +
      '</div>';
  }

  /* 性格推荐排行 Top3：第 1 名=培养结论最优；排序为本站分析推导，非官方排名、非使用率统计。
     整行可点击：跳转对应名次性格的面板图（与雷达图性格框筛选菜单同口径） */
  var STAT_ZH = { hp: '生命', atk: '物攻', def: '物防', spa: '魔攻', spd: '魔防', spe: '速度' };
  function rankRowsHtml(list) {
    return list.map(function (x, i) {
      return '<a class="nr-row' + (i === 0 ? ' top1' : '') + '" href="' + urlSelf(i + 1) +
        '" title="点击查看「' + esc(x.nature) + '」性格面板">' +
        '<span class="no">' + (i + 1) + '</span>' +
        '<span class="nm">' + esc(x.nature) + '</span>' +
        '<span class="up">↑' + STAT_ZH[x.plus] + '</span>' +
        '<span class="dn">↓' + STAT_ZH[x.minus] + '</span>' +
        '<span class="tag">' + (i === 0 ? '当前推荐' : '备选') + '</span>' +
        '<div class="nr-why">' + esc(x.why) + '</div></a>';
    }).join('');
  }
  function natureRankCard(scene) {
    var r = P.line.natureRank;
    if (!r) return '';
    var list = r[scene] || [];
    var notePvp = (scene === 'pvp' && r.notePvp) ? '<div class="nr-note warn">' + esc(r.notePvp) + '</div>' : '';
    return '<div class="nrank"><div class="nr-h">性格推荐排行 · Top3</div>' +
      '<div class="nr-note">第 1 名为最优，第 2 / 3 名为备选；<b>点击任一名次可查看该性格的面板图</b>。排序为本站分析推导，非官方排名。</div>' +
      notePvp + rankRowsHtml(list) + '</div>';
  }
  /* 形态页排行卡：按形态自己的 natureRank（pve/pvp 各 Top3）渲染，数据缺失时回落到单条最优 */
  function formNatureRankCard(fc, f, scene) {
    var r = f.natureRank;
    if (!r || !(r[scene] || []).length) return '';
    var notePvp = (scene === 'pvp' && r.notePvp) ? '<div class="nr-note warn">' + esc(r.notePvp) + '</div>' : '';
    return '<div class="nrank"><div class="nr-h">本形态推荐性格 · Top3</div>' +
      '<div class="nr-note">按「' + esc(f.name) + '」的种族值与专属技能池单独推导，不沿用本体结论；第 1 名为本形态最优，<b>点击任一名次可查看该性格的面板图</b>。</div>' +
      notePvp + rankRowsHtml(r[scene]) + '</div>';
  }

  /* 合并标题栏 + 导航条为一行 */
  function pageHeadNav(title, tagsHtml, sub, sp, curStage, curLeader) {
    var chain = sp.chain.map(function (c) {
      return '<a class="nmb' + (c.name === curStage ? ' cur' : '') + '" href="' + urlPet(sp.key, c.name, true) + '">' + esc(c.name) +
        '<span class="stage">' + c.no + '</span></a>';
    }).join('<span class="arrow">→</span>');
    (sp.leaders || []).forEach(function (l) {
      chain += '<span class="arrow">→</span>' +
        '<a class="ldb' + (l.key === curLeader ? ' cur' : '') + '" href="' + urlLeader(l.key) + '">' + esc(l.name) +
        '<span class="stg">首领化·' + esc(l.via) + '</span></a>';
    });
    /* 形态切换 */
    var formHtml = '';
    if (sp.forms && sp.forms.length) {
      var arr = sp.forms;
      function formHref(k) {
        var q = [];
        if (scene === 'pvp') q.push('scene=pvp');
        if (k) q.push('form=' + encodeURIComponent(k));
        if (rn > 0) q.push('rn=' + rn);
        return '?' + q.join('&');
      }
      formHtml = '<span class="nav-sep">|</span><span class="fb-lbl">形态：' +
        '<a class="' + (formKey ? '' : 'on') + '" href="' + formHref('') + '">本体</a>' +
        arr.map(function (f) {
          var short = f.formName || ((f.name.match(/（(.+)）/) || [])[1]) || f.name;
          return '<a class="' + (formKey === f.key ? 'on' : '') + '" href="' + formHref(f.key) + '">' + esc(short) + '</a>';
        }).join('') + '</span>';
    }
    /* 场景切换 */
    var sceneHtml = '<span class="nav-sep">|</span><span class="sc-lbl">场景：' +
      '<a data-scene="pve" class="' + (scene === 'pve' ? 'on' : '') + '" href="?scene=pve' + (scene === 'pvp' ? '&sel=' + sel : '') + (rn > 0 ? '&rn=' + rn : '') + '">PVE</a>' +
      '<a data-scene="pvp" class="' + (scene === 'pvp' ? 'on' : '') + '" href="?scene=pvp&sel=' + sel + (rn > 0 ? '&rn=' + rn : '') + '">PVP</a></span>';
    return '<div class="pagehead-nav">' +
      '<a class="back" href="' + urlHome() + '">← 返回</a>' +
      '<span class="ttl">' + esc(title) + '</span>' + (tagsHtml || '') +
      (sub ? '<span class="psub">' + esc(sub) + '</span>' : '') +
      '<span class="pn-sep"></span>' +
      chain + formHtml + sceneHtml +
      '</div>';
  }

  /* 培养结论 Hero 卡：置顶醒目 */
  function conclusionHero(cfg, why, extra) {
    return '<div class="hero-conclusion">' +
      '<div class="hc-left">' +
        '<div class="hc-nature">' + esc(cfg.nature) + '</div>' +
        '<div class="hc-eff"><span class="up">▲ ' + LABEL[cfg.plus] + ' 提升</span>　<span class="down">▼ ' + LABEL[cfg.minus] + ' 降低</span></div>' +
      '</div>' +
      '<div class="hc-right">' +
        '<div class="hc-adds-label">随机加成应落在</div>' +
        '<div class="add-pills">' + pillList(cfg.adds) + '</div>' +
        '<div class="hc-why">' + esc(why) + '</div>' +
        (extra ? '<div class="hc-extra">' + extra + '</div>' : '') +
      '</div>' +
      '</div>';
  }

  function stageNoOf(sp, name) {
    var n = '';
    sp.chain.forEach(function (c) { if (c[0] === name) n = c[1]; });
    return n ? '官方图鉴编号 ' + n : '';
  }

  function leadInfo(l) {
    return '<div class="leadinfo"><span class="li-ico">🗝️</span><div>' +
      '<b>首领化信物：' + esc(l.via) + '</b>' + (l.note ? '<span class="li-note">' + esc(l.note) + '</span>' : '') +
      '<div class="li-sub">' + esc(site.leaderRuleText) +
      (l.inherit ? '' : '⚠ ' + esc(l.name) + '例外：性格推荐与本体不同，须按主战形态二选一。') + '</div></div></div>';
  }

  /* 进化链条：本体各阶 + 末尾挂首领化，全部为真实链接；curLeader/curStage 高亮 */
  function chainHtml(curLeader, curStage) {
    var sp = P.line;
    var h = '<div class="chain">' + sp.chain.map(function (c) {
      return '<a class="nmb' + (c.name === curStage ? ' cur' : '') + '" href="' + urlPet(sp.key, c.name, true) + '">' + esc(c.name) +
        '<span class="stage">' + c.no + '</span></a>';
    }).join('<span class="arrow">→</span>');
    (sp.leaders || []).forEach(function (l) {
      h += '<span class="arrow">→</span>' +
        '<a class="ldb' + (l.key === curLeader ? ' cur' : '') + '" href="' + urlLeader(l.key) + '">' + esc(l.name) +
        '<span class="stg">首领化·' + esc(l.via) + '</span></a>';
      if (!l.inherit) h += '<span class="warn">⚠ 性格与本体不同</span>';
    });
    return h + '</div>';
  }

  function sceneBar() {
    var keepRn = rn > 0 ? '&rn=' + rn : '';
    return '<div class="scene"><span class="lbl">战斗场景：</span>' +
      '<a data-scene="pve" class="' + (scene === 'pve' ? 'on' : '') + '" href="?scene=pve' + (scene === 'pvp' ? '&sel=' + sel : '') + keepRn + '">PVE · 冒险挑战</a>' +
      '<a data-scene="pvp" class="' + (scene === 'pvp' ? 'on' : '') + '" href="?scene=pvp&sel=' + sel + keepRn + '">PVP · 闪耀大赛</a>' +
      '<span class="hint">' + esc(site.sceneHint) + '</span></div>';
  }

  function teamList(sp, activeSel) {
    /* 点队伍=查看该配置（rn 复位），与「性格筛选」两个入口互不干扰 */
    return '<div class="teams">' + sp.pvp.map(function (x, i) {
      return '<a class="team ' + (i === activeSel ? 'on' : '') + '" href="?scene=pvp&sel=' + i + '"><span class="tno">' + (i + 1) + '</span>' +
        '<div class="tmain"><div class="tline1"><span class="tname">' + esc(x.name) + '</span>' +
        '<span class="ttag">' + esc(x.tag) + ' · ' + esc(x.blood) + '</span>' +
        '<span class="tnv">' + x.nature + ' <span style="color:var(--up)">▲' + LABEL[x.plus] + '</span> <span style="color:var(--down)">▼' + LABEL[x.minus] + '</span></span>' +
        '<span class="tno2">' + (i === activeSel ? '当前查看' : '点击查看') + '</span></div>' +
        '<div class="tline2"><span>加成落点：' + x.adds.map(function (k) { return LABEL[k]; }).join(' / ') + '</span><span>' + esc(x.role) + '</span></div>' +
        '</div></a>';
    }).join('') + '</div>';
  }

  /* ============ 入口页 ============ */
  function renderIndex() {
    var dex = P.lines.map(function (s) {
      var ld = (s.leaders || []).map(function (l) { return l.name; }).join(' / ');
      return '<div class="dexbox"><div class="names">' + s.chain.map(function (c) {
        return '<a class="nm-btn" href="' + urlPet(s.key, c.name) + '">' + esc(c.name) + '<span class="stg">' + c.no + '</span></a>';
      }).join('<span class="arrow">→</span>') + '</div>' +
        '<div class="dexmeta">' + elemBadges(s.el, 'badge-elem') + '<span>首领化：<span class="ld">' + esc(ld || '无') + '</span></span></div></div>';
    }).join('');
    /* 编号跳转下拉：与详情页导航条同一交互（选项=全部进化阶段），数据用首页自带的 P.lines */
    var noOpts = ['<option value="">编号跳转 ▾</option>'];
    P.lines.forEach(function (s) {
      s.chain.forEach(function (c) {
        noOpts.push('<option value="' + esc(s.key) + '|' + esc(c.name) + '">' + esc(c.no) + ' ' + esc(c.name) + '</option>');
      });
    });
    document.getElementById('main').innerHTML =
      '<div class="searchwrap"><div class="search-ttl">🔍 精灵搜索</div>' +
      /* 与详情页导航条同款外观：复用 .petnav 容器/输入框/下拉样式 */
      '<div class="petnav idx-nav">' +
      '<div class="pn-search"><input id="dexq" type="text" placeholder="搜索精灵编号或名字，如 005 / 火花 / 圣光迪莫" autocomplete="off">' +
      '<div class="pn-sug" id="dexsug"></div></div>' +
      '<select id="dexNo" class="pn-select" aria-label="按图鉴编号跳转">' + noOpts.join('') + '</select>' +
      '</div></div>' +
      '<div class="sec"><h2>精灵培养</h2><span class="st">按官方世界图鉴编号排序 · 同框名字属同一条进化链 · 点击任意名字查看成长分析</span></div>' +
      '<div class="dexgrid">' + dex + '</div>' +
      '<div class="rule" style="margin-top:2px">首领化形态不单独列出：进入任一进化链后，点链条末尾的首领名字即可查看其成长分析。</div>';
    bindSearch();
    var selEl = document.getElementById('dexNo');
    if (selEl) selEl.onchange = function () {
      var v = selEl.value;
      if (!v) return;
      var k = v.split('|')[0], stg = v.split('|')[1];
      location.href = urlPet(k, stg);
    };
  }

  var SEARCH_DATA = [];
  (P.lines || []).forEach(function (s) {
    s.chain.forEach(function (c) { SEARCH_DATA.push({ type: 'stage', line: s.key, name: c.name, no: c.no }); });
    (s.leaders || []).forEach(function (l) { SEARCH_DATA.push({ type: 'leader', line: s.key, name: l.name, via: l.via, key: l.key }); });
  });
  function doSearch(q) {
    q = String(q || '').trim().toLowerCase();
    if (!q) return [];
    return SEARCH_DATA.filter(function (it) {
      var no = it.no ? it.no.toLowerCase() : '';
      var bare = no.replace(/^no\.?/, '');
      return it.name.toLowerCase().indexOf(q) >= 0 || no.indexOf(q) >= 0 || bare.indexOf(q) >= 0;
    });
  }
  function bindSearch() {
    var inp = document.getElementById('dexq'), sug = document.getElementById('dexsug');
    if (!inp || !sug) return;
    inp.oninput = function () {
      var q = inp.value.trim();
      if (!q) { sug.className = 'pn-sug'; sug.innerHTML = ''; return; }
      var res = doSearch(q);
      sug.className = 'pn-sug open';
      sug.innerHTML = res.length ? res.map(function (it) {
        var href = it.type === 'leader' ? urlLeader(it.key) : urlPet(it.line, it.name);
        return '<a class="si" href="' + href + '"><b>' + esc(it.name) + '</b>' +
          '<span class="no">' + (it.type === 'leader' ? '首领化 · ' + esc(it.via) : esc(it.no)) + '</span>' +
          '<span class="ln2">' + esc(lineName(it.line)) + '线 · 点击查看成长分析</span></a>';
      }).join('') : '<div class="empty">没有匹配的精灵（当前图鉴已收录：' + P.lines.map(function (s) { return s.name + '线'; }).join('、') + '）</div>';
    };
    inp.onkeydown = function (e) {
      if (e.key === 'Enter') {
        var res = doSearch(inp.value);
        if (res.length) {
          var it = res[0];
          location.href = it.type === 'leader' ? urlLeader(it.key) : urlPet(it.line, it.name);
        }
      }
    };
    inp.onblur = function () { setTimeout(function () { sug.className = 'pn-sug'; }, 150); };
  }
  function lineName(k) {
    var s = (P.lines || []).filter(function (x) { return x.key === k; })[0];
    return s ? s.name : k;
  }

  /* ============ 普通形态详情 ============ */
  function renderPet() {
    var sp = P.line;
    var f = curForm();
    if (sel >= (sp.pvp || []).length) sel = 0;
    /* 形态页 */
    if (f) {
      var fc = scene === 'pvp' ? f.pvp : f.pve;
      var fWhy = fc.why;
      var fRankList = (f.natureRank && (f.natureRank[scene] || []).length) ?
        f.natureRank[scene] :
        (fc.nature ? [{ nature: fc.nature, plus: fc.plus, minus: fc.minus, why: fWhy }] : null);
      var fNote = '<div class="ranknote"><b>形态差异：</b>' + esc(f.stats) + '。' +
        (scene === 'pvp' ? esc(sp.refNotePvp) : esc(sp.refNotePve)) + '</div>';
      var fExtra = '<div class="vbox"><div class="k">③ 本形态的面板与配招</div><div class="why">' +
        '本形态种族值与本体不同，性格与配招按本形态面板与专属技能池给出，不沿用本体结论。' + esc(f.trait) + '。</div></div>';
      document.getElementById('main').innerHTML =
        pageHeadNav(dispName(sp), elemBadges(sp.el, 'ftag elem'), '图鉴编号 ' + sp.chain[0].no, sp, stage, null) + fNote +
        conclusionHero(dispCfgOf(fc, fRankList), fWhy, '') +
        '<div class="hero-radar">' + chartCard(dispCfgOf(fc, fRankList), f.name + ' · ' + (scene === 'pvp' ? 'PVP' : 'PVE'),
          (scene === 'pvp' ? 'PVP 闪耀大赛' : 'PVE 冒险挑战'), f.name, sp.el) + '</div>' +
        '<div class="hero-ref">' + refBox(fc.skills, '技能按手游图鉴一手技能表（详见本线来源说明）') + '</div>' +
        (formNatureRankCard(fc, f, scene) ||
          (fRank ? '<div class="nrank"><div class="nr-h">本形态推荐性格</div><a class="nr-row top1" href="' + urlSelf(1) +
            '" title="点击查看该性格面板"><span class="no">1</span>' +
            '<span class="nm">' + esc(fc.nature) + '</span><span class="up">↑' + STAT_ZH[fc.plus] + '</span>' +
            '<span class="dn">↓' + STAT_ZH[fc.minus] + '</span><span class="tag">本形态最优</span>' +
            '<div class="nr-why">' + esc(fWhy) + '</div></a></div>' : ''));
      bindNatureMenu();
      return;
    }
    if (scene === 'pvp') {
      var ctx = pvpCtx(sp), t = ctx.t;
      var extra = '<div class="vbox"><div class="k">③ ' + esc(sp.final) + ' 在这套队伍里的角色</div>' +
        '<div class="why"><b>' + esc(t.name) + '</b>：' + esc(t.role) + '。<br>队友：' + t.team.map(esc).join(' / ') +
        (sp.pvp.length > 1 ? '<br>性格不同来自<b>队伍定位不同</b>，不是进化阶段不同。' : '') + '</div></div>';
      var note = sp.dex
        ? '<div class="ranknote"><b>关于排序：</b>配置没有官方排名，以下按图鉴列出顺序排列，共 ' + sp.pvp.length + ' 套阵容方案。</div>'
        : '<div class="ranknote"><b>关于来源：</b>' + esc(sp.sourceNotePvp) + '。</div>';
      document.getElementById('main').innerHTML =
        pageHeadNav(stage || sp.chain[0].name, elemBadges(sp.el, 'ftag elem'), stageNoOf(sp, stage || sp.chain[0].name), sp, stage, null) + note + ctx.warn + teamList(sp, ctx.tIdx) +
        conclusionHero(dispCfgOf(t, (sp.natureRank || {}).pvp), '在「' + t.name + '」中：' + t.role + '。', extra) +
        '<div class="hero-radar">' + chartCard(dispCfgOf(t, (sp.natureRank || {}).pvp), t.name, (sp.dex ? '第三方图鉴收录配置 · ' : '社区攻略归纳 · ') + t.tag,
          sp.chain.map(function (c) { return esc(c.name); }).join(' / '), sp.el) + '</div>' +
        '<div class="hero-ref">' + refBox(t.skills, sp.refNotePvp) + '</div>' +
        natureRankCard('pvp');
    } else {
      var c = sp.pve;
      var extra2 = '<div class="vbox"><div class="k">③ 为什么 PVE 不用 PVP 的性格与配招</div><div class="why">' +
        'PVE 的 BOSS 行为固定、无速度压制，重续航、机制应对与持续输出；PVP 讲究先手权、控制与驱散。同一只精灵在两个场景下性格可以不同，<b>技能配招同理</b>。</div></div>';
      document.getElementById('main').innerHTML =
        pageHeadNav(stage || sp.chain[0].name, elemBadges(sp.el, 'ftag elem'), stageNoOf(sp, stage || sp.chain[0].name), sp, stage, null) +
        '<div class="ranknote"><b>关于来源：</b>' + esc(sp.sourceNotePve) + '。</div>' +
        conclusionHero(dispCfgOf(c, (sp.natureRank || {}).pve), c.why, extra2) +
        '<div class="hero-radar">' + chartCard(dispCfgOf(c, (sp.natureRank || {}).pve), c.nature + ' · PVE 向', 'PVE 冒险挑战',
          sp.chain.map(function (c2) { return esc(c2.name); }).join(' / '), sp.el) + '</div>' +
        '<div class="hero-ref">' + refBox(c.skills, sp.refNotePve) + '</div>' +
        natureRankCard('pve');
    }
  }

  /* ============ 首领形态详情 ============ */
  function renderLeader() {
    var l = null;
    (P.line.leaders || []).forEach(function (x) { if (x.key === P.leaderKey) l = x; });
    var sp = P.line;
    if (sel >= (sp.pvp || []).length) sel = 0;
    if (l.inherit) {
      if (scene === 'pvp') {
        var ctx = pvpCtx(sp), t = ctx.t;
        var extra = '<div class="vbox"><div class="k">③ 沿用本体的原因</div><div class="why">' +
          esc(l.name) + ' 是 ' + esc(l.from) + ' 的首领形态，性格与资质落点与本体完全一致，以下即「' + esc(sp.final) + '」线培养结论。</div></div>';
        var note = sp.dex
          ? '<div class="ranknote"><b>关于排序：</b>配置没有官方排名，按图鉴列出顺序排列，共 ' + sp.pvp.length + ' 套阵容方案。</div>'
          : '<div class="ranknote"><b>关于来源：</b>' + esc(sp.sourceNotePvp) + '。</div>';
        document.getElementById('main').innerHTML =
          pageHeadNav(l.name, '<span class="ftag lead">首领形态</span>' + elemBadges(l.el, 'ftag elem'), '本体 ' + esc(l.from), sp, null, P.leaderKey) + note + ctx.warn + teamList(sp, ctx.tIdx) + leadInfo(l) +
          conclusionHero(dispCfgOf(t, (sp.natureRank || {}).pvp), '在「' + t.name + '」中：' + t.role + '。', extra) +
          '<div class="hero-radar">' + chartCard(dispCfgOf(t, (sp.natureRank || {}).pvp), t.name, (sp.dex ? '第三方图鉴收录配置 · ' : '社区攻略归纳 · ') + t.tag,
            esc(l.name) + '（本体 ' + esc(l.from) + '）', l.el) + '</div>' +
          '<div class="hero-ref">' + refBox(t.skills, sp.refNotePvp) + '</div>' +
          natureRankCard('pvp');
      } else {
        var c = sp.pve;
        var extra2 = '<div class="vbox"><div class="k">③ 沿用本体的原因</div><div class="why">' +
          esc(l.name) + ' 是 ' + esc(l.from) + ' 的首领形态，性格与资质落点与本体完全一致，以下即「' + esc(sp.final) + '」线培养结论。</div></div>';
        document.getElementById('main').innerHTML =
          pageHeadNav(l.name, '<span class="ftag lead">首领形态</span>' + elemBadges(l.el, 'ftag elem'), '本体 ' + esc(l.from), sp, null, P.leaderKey) +
          '<div class="ranknote"><b>关于来源：</b>' + esc(sp.sourceNotePve) + '。</div>' +
          leadInfo(l) +
          conclusionHero(dispCfgOf(c, (sp.natureRank || {}).pve), c.why, extra2) +
          '<div class="hero-radar">' + chartCard(dispCfgOf(c, (sp.natureRank || {}).pve), c.nature + ' · PVE 向', 'PVE 冒险挑战',
            esc(l.name) + '（本体 ' + esc(l.from) + '）', l.el) + '</div>' +
          '<div class="hero-ref">' + refBox(c.skills, sp.refNotePve) + '</div>' +
          natureRankCard('pve');
      }
    } else {
      /* 武斗酷猫：例外，独立配置（社区主流）。社区未分 PVE 专项，两场景共用同一套加速方案，如实标注。 */
      var cfg = l.cfg, isPve = scene === 'pve';
      var title = isPve ? cfg.pveTitle : cfg.tag;
      var sub = isPve ? cfg.pveSub : cfg.pvpSub;
      var refNote = isPve ? cfg.pveRefNote : cfg.note;
      var teamHtml = '<div class="vbox"><div class="k">③ 配队参考 · ' + esc(cfg.teamName) + (isPve ? '（社区实战阵容 · PVP 向，PVE 可参考）' : '（社区实战阵容）') + '</div><div class="why">' +
        '队伍六只：<b>' + cfg.team.map(esc).join(' / ') + '</b><br>' + esc(cfg.teamNote) + '</div></div>';
      var choice = '<div class="vbox"><div class="k">' + esc(l.choice.title) + '</div><div class="why">' +
        esc(l.choice.note) + '<b style="color:var(--gold)">' + esc(l.choice.main) + '</b>；' + esc(l.choice.alt) + '。</div></div>';
      document.getElementById('main').innerHTML =
        pageHeadNav(l.name, '<span class="ftag lead">首领形态</span>' + elemBadges(l.el, 'ftag elem'), '本体 ' + esc(l.from), sp, null, P.leaderKey) +
        (l.inherit ? '' : '<div class="chain-warn">⚠ 性格与本体不同</div>') +
        '<div class="ranknote">' + esc(l.pageNotice) + '<br><b>关于 PVE：</b>社区未单独分 PVE 性格——加速方案在 PVE 同样适用，故 PVE / PVP 共用一套，如实标注。</div>' +
        leadInfo(l) +
        conclusionHero(cfg, isPve ? cfg.pveWhy : cfg.role, teamHtml + choice) +
        '<div class="hero-radar">' + chartCard(cfg, title, sub, esc(l.name) + '（本体 ' + esc(l.from) + '）', l.el) + '</div>' +
        '<div class="hero-ref">' + refBox(cfg.skills, refNote) + '</div>';
    }
  }

  /* 性格框点击弹出 / 收起筛选菜单；点击菜单外自动收起 */
  function bindNatureMenu() {
    var main = document.getElementById('main');
    if (!main || !main.querySelectorAll) return;
    Array.prototype.forEach.call(main.querySelectorAll('.nature-hot'), function (hot) {
      hot.onclick = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        var menu = hot.nextElementSibling;
        if (menu) {
          var open = menu.className.indexOf('open') < 0;
          menu.className = open ? 'nature-menu open' : 'nature-menu';
          if (hot.parentNode) hot.parentNode.className = 'radar-wrap' + (open ? ' open' : '');
        }
      };
    });
    if (document.addEventListener && !bindNatureMenu._doc) {
      bindNatureMenu._doc = true;
      document.addEventListener('click', function (e) {
        if (!document.querySelectorAll) return;
        Array.prototype.forEach.call(document.querySelectorAll('.nature-menu.open'), function (m) {
          if (!m.parentNode.contains(e.target)) { m.className = 'nature-menu'; m.parentNode.className = 'radar-wrap'; }
        });
      });
    }
  }

  /* ============ 详情页导航条：搜索框 + 上一只/下一只 + 编号选择 ============
   * 数据来自 assets/nav.json（build-site.js 生成，全站唯一一份，fetch 加载）。
   * 首页已有搜索，本条只在 pet / leader 详情页挂载；file:// 等无 fetch 环境静默降级。 */
  function petNavSearchData(nav) {
    var out = [];
    (nav.lines || []).forEach(function (l) {
      (l.stages || []).forEach(function (st) { out.push({ type: 'stage', line: l.key, name: st[0], no: st[1] }); });
      (l.leaders || []).forEach(function (ld) { out.push({ type: 'leader', line: l.key, lkey: ld.key, name: ld.name, via: ld.via }); });
    });
    return out;
  }
  function petNavUrlPet(key, stgName) {
    var u = ROOT + 'pets/' + key + '/';
    return scene === 'pvp' ? u + '?scene=pvp' : u;
  }
  function mountPetNav() {
    if (IS_INDEX || !window.fetch) return;
    fetch(ROOT + 'assets/nav.json').then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (nav) {
      var anchor = document.querySelector('.pagehead-nav');
      var main = document.getElementById('main');
      if (!main) return;
      var lines = nav.lines || [];
      var curKey = (P.line && P.line.key) || '';
      var idx = -1;
      for (var i = 0; i < lines.length; i++) if (lines[i].key === curKey) idx = i;
      if (idx < 0) return; /* 首页兜底：找不到线就不渲染 */
      /* 上一只 / 下一只：按图鉴编号顺序循环 */
      var prev = lines[(idx - 1 + lines.length) % lines.length];
      var next = lines[(idx + 1) % lines.length];
      /* 编号选择下拉：每个进化阶段的图鉴编号一项 */
      var curStageName = stage || ((P.type === 'leader') ? '' : (P.line.chain[0] || {}).name);
      var opts = ['<option value="">编号跳转 ▾</option>'];
      lines.forEach(function (l) {
        (l.stages || []).forEach(function (st) {
          var selAttr = (l.key === curKey && st[0] === curStageName) ? ' selected' : '';
          opts.push('<option value="' + esc(l.key) + '|' + esc(st[0]) + '"' + selAttr + '>' +
            esc(st[1]) + ' ' + esc(st[0]) + '</option>');
        });
      });
      var box = document.createElement('div');
      box.className = 'petnav';
      box.innerHTML =
        '<a class="pn-btn" href="' + petNavUrlPet(prev.key) + '" title="' + esc(prev.name + '线 · ' + prev.final) + '">← 上一只</a>' +
        '<span class="pn-pos">' + esc(lines[idx].no) + ' · ' + (idx + 1) + '/' + lines.length + '</span>' +
        '<div class="pn-search"><input id="pnq" type="text" placeholder="搜索精灵编号或名字，如 272 / 唰唰鸟" autocomplete="off">' +
        '<div class="pn-sug" id="pnsug"></div></div>' +
        '<select id="pnNo" class="pn-select" aria-label="按图鉴编号跳转">' + opts.join('') + '</select>' +
        '<a class="pn-btn" href="' + petNavUrlPet(next.key) + '" title="' + esc(next.name + '线 · ' + next.final) + '">下一只 →</a>';
      if (anchor && anchor.parentNode === main) anchor.insertAdjacentHTML('beforebegin', box.outerHTML);
      else main.insertBefore(box, main.firstChild);

      var sdata = petNavSearchData(nav);
      var navLineNames = {};
      lines.forEach(function (l) { navLineNames[l.key] = l.name; });
      var inp = document.getElementById('pnq'), sug = document.getElementById('pnsug');
      var sel = document.getElementById('pnNo');
      function pnSearch(q) {
        q = String(q || '').trim().toLowerCase();
        if (!q) return [];
        return sdata.filter(function (it) {
          var no = it.no ? it.no.toLowerCase() : '';
          var bare = no.replace(/^no\.?/, '');
          return it.name.toLowerCase().indexOf(q) >= 0 || no.indexOf(q) >= 0 || bare.indexOf(q) >= 0;
        }).slice(0, 8);
      }
      if (inp && sug) {
        inp.oninput = function () {
          var res = pnSearch(inp.value);
          sug.className = res.length ? 'pn-sug open' : 'pn-sug';
          sug.innerHTML = res.map(function (it) {
            var href = it.type === 'leader' ? urlLeader(it.lkey) : petNavUrlPet(it.line, it.name);
            return '<a class="si" href="' + href + '"><b>' + esc(it.name) + '</b>' +
              '<span class="no">' + (it.type === 'leader' ? '首领化 · ' + esc(it.via) : esc(it.no)) + '</span>' +
              '<span class="ln2">' + esc(navLineNames[it.line] || it.line) + '线</span></a>';
          }).join('') || '';
        };
        inp.onkeydown = function (e) {
          if (e.key === 'Enter') {
            var res = pnSearch(inp.value);
            if (res.length) location.href = res[0].type === 'leader' ? urlLeader(res[0].lkey) : petNavUrlPet(res[0].line, res[0].name);
          }
        };
        inp.onblur = function () { setTimeout(function () { sug.className = 'pn-sug'; }, 150); };
      }
      if (sel) sel.onchange = function () {
        var v = sel.value;
        if (!v) return;
        var k = v.split('|')[0], stg = v.split('|')[1];
        location.href = petNavUrlPet(k, stg);
      };
    }).catch(function () { /* nav.json 缺失或 file:// 受限：静默降级，不影响正文 */ });
  }

  function render() {
    if (IS_INDEX) renderIndex();
    else if (P.type === 'pet') renderPet();
    else renderLeader();
    /* 伙伴能力卡：插入到性格排行卡之前（而非页面末尾），使其在雷达图附近 */
    if (!IS_INDEX) {
      var main = document.getElementById('main');
      if (main && main.querySelector) {
        var nrank = main.querySelector('.nrank');
        var utilHtml = utilityCard();
        if (nrank && nrank.parentNode === main) {
          nrank.insertAdjacentHTML('beforebegin', utilHtml);
        } else {
          main.insertAdjacentHTML('beforeend', utilHtml);
        }
      }
    }
    bindNatureMenu();
    mountPetNav();
  }
  render();
})();
