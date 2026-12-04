/* 洛克小助手 · Electron 悬浮窗主进程
   职责：透明置顶窗 / 动态点击穿透 / 拖拽与边缘吸附 / 三态窗口尺寸 / 托盘与全局快捷键 /
        settings.json 读写 / 数据 JSON 读取。
   合规：不读游戏内存、不模拟键鼠、不联网、不注入任何进程。 */
'use strict';
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, globalShortcut,
        nativeImage, shell, protocol, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

/* 两条根：只读资源根 WEB_ROOT（app:// 协议映射）与可写用户目录 USER_DATA（设置）。
   开发态 WEB_ROOT 就是项目根，打包态指向 resources/；index.html 里的 app://local/... 路径保持不变。
   注意：app:// 是 secure + corsEnabled 的 Web origin，绝不能映射 USER_DATA，否则用户数据暴露给渲染进程。 */
const IS_PACKAGED = app.isPackaged === true;
const IS_PORTABLE = IS_PACKAGED && !!process.env.PORTABLE_EXECUTABLE_DIR;
const WEB_ROOT = IS_PACKAGED ? process.resourcesPath : __dirname;
const CODE_ROOT = __dirname;                         // main.js / preload.js 自身（asar 内）
const USER_DATA = app.getPath('userData');           // 可写设置目录
const DATA_DIR = path.join(WEB_ROOT, 'data');
const SEED_SETTINGS = path.join(WEB_ROOT, 'config', 'settings.seed.json');
const SETTINGS_PATH = IS_PACKAGED
  ? path.join(USER_DATA, 'config', 'settings.json')
  : path.join(CODE_ROOT, 'config', 'settings.json');
const NAMES = ['areas', 'spirits', 'treasures', 'dialogue'];
const TOP_LEVELS = ['normal', 'floating', 'screen-saver', 'pop-up-menu'];
/* ---------------- 本地资源协议 app://local/ ----------------
   给 Vosk 的 ESM 库 / module Worker / wasm / 40MB 模型一个同源且 secure 的 origin，
   绕开 file:// 下 fetch 与 new Worker() 的 CORS 限制，同时让 getUserMedia 有稳定安全上下文。
   只映射项目目录内的本地文件，不发起任何网络请求。 */
protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
}]);
const LOCAL_PREFIX = 'app://local/';
const VOSK_DIR = path.join(WEB_ROOT, 'assets', 'vosk');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.gz': 'application/gzip', '.tar': 'application/x-tar',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8'
};
function registerLocalProtocol() {
  protocol.handle('app', async (request) => {
    try {
      const url = String(request.url || '');
      if (!url.startsWith(LOCAL_PREFIX)) return new Response('Forbidden', { status: 403 });
      const rel = decodeURIComponent(url.slice(LOCAL_PREFIX.length).split('?')[0].split('#')[0]);
      const file = path.resolve(WEB_ROOT, rel || 'index.html');
      if (file !== WEB_ROOT && !file.startsWith(WEB_ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
      const data = fs.readFileSync(file);
      const ext = path.extname(file).toLowerCase();
      const type = ext === '.gz' ? 'application/gzip' : (MIME[ext] || 'application/octet-stream');
      return new Response(new Uint8Array(data), { status: 200, headers: { 'Content-Type': type } });
    } catch (e) {
      return new Response('Not Found', { status: 404 });
    }
  });
}
function setupMediaPermission() {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => {
    let url = '';
    try { url = wc.getURL(); } catch (e) { /* ignore */ }
    // Electron 45 里麦克风权限字符串仍为 media；其余权限一律拒绝，保持最小授权
    const allow = url.startsWith(LOCAL_PREFIX) && permission === 'media';
    console.info('[permission] ' + permission + ' -> ' + (allow ? 'allow' : 'deny') + ' (' + url + ')');
    callback(allow);
  });
}

/* 三态窗口尺寸：展开 / 收起（只留桌宠+快捷按钮）/ 小球 */
const MINI_W = 64, MINI_H = 64;
const COLLAPSE_W = 160, COLLAPSE_H = 156;
/* 第四态：完整攻略报告大窗（临时查看态，不持久化，启动回小窗） */
const REPORT_W = 900, REPORT_H = 720;

/* 32x32 程序图标（内联 PNG，非游戏素材） */
const TRAY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAgklEQVR4nO2XwQ2AMAwDuyHLsgHLsEX49gEiae2YoljKqw9fk0qNWysFZGa7tyjG23Gat2AgUeM7kLRbw7qBNB+CQJuHxsEyd0GwzV8hpABZ5o8QSwD0GjkvgPUB5I+wAP4NIP8LPgGQASFdSkIrmXQnRENMZQRZLpjtBjWipWdDpi6ytm/ybTYZ3gAAAABJRU5ErkJggg==';

/* 点击穿透默认关闭：window-wide 的 setIgnoreMouseEvents 会让所有按钮点不动，
   默认改为「窗口紧贴内容 + 可点击」，穿透改为用户主动开启的可选项。 */
const DEFAULT_WINDOW = {
  x: 1200, y: 80, width: 440, height: 700,
  alwaysOnTop: true, topLevel: 'screen-saver', clickThrough: false,
  snapEdge: 'right', miniBall: false, opacity: 0.94, scale: 1.0,
  panelCollapsed: false
};

let win = null, tray = null;
let clickEnabled = false, hoverHit = false, forceUnlocked = false;
let mini = false, collapsed = false;
let reportMode = false, smallBounds = null;  // 报告大窗态 + 进入时的小窗几何快照
let fullBounds = null;                 // 展开态几何（权威值，位置随拖拽更新）
let dragEndTimer = null, settings = null, settingsRaw = '';

/* ---------------- 设置：独占写入 + 失败沿用 ---------------- */
function readSettings() {
  try {
    const raw = fs.readFileSync(SETTINGS_PATH, 'utf8');
    const o = JSON.parse(raw);
    settingsRaw = raw;
    o.window = Object.assign({}, DEFAULT_WINDOW, o.window || {});
    o.system = Object.assign({ openAtLogin: false }, o.system || {});
    return o;
  } catch (e) {
    console.warn('[settings] 读取失败，使用默认值:', e.message);
    return { version: 1, window: Object.assign({}, DEFAULT_WINDOW), pet: {}, ui: {}, state: {}, system: { openAtLogin: false } };
  }
}
/* 打包版首次启动：从脱敏 seed 初始化用户配置；目标已存在则绝不覆盖。 */
function migrateSettingsOnce() {
  if (!IS_PACKAGED) return;                        // 开发态继续读写源码内 config/settings.json
  try { if (fs.existsSync(SETTINGS_PATH)) return; } catch (e) { /* 继续尝试初始化 */ }
  let source = null;
  for (const p of [SEED_SETTINGS, path.join(CODE_ROOT, 'config', 'settings.json')]) {
    try { if (fs.existsSync(p)) { source = p; break; } } catch (e) { /* 试下一个 */ }
  }
  try {
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
    if (source) fs.copyFileSync(source, SETTINGS_PATH);
    else fs.writeFileSync(SETTINGS_PATH, JSON.stringify({
      version: 1, window: Object.assign({}, DEFAULT_WINDOW), system: { openAtLogin: false }
    }, null, 2), 'utf8');
    console.info('[settings] 已初始化用户配置:', SETTINGS_PATH);
  } catch (e) { console.warn('[settings] 初始化失败:', e.message); }
}
/* 开机自启：仅安装版生效；绿色版靠 PORTABLE_EXECUTABLE_DIR 识别，不写注册表。 */
function applyAutoLogin() {
  if (!IS_PACKAGED || IS_PORTABLE || !settings) return;
  try { app.setLoginItemSettings({ openAtLogin: !!settings.system.openAtLogin }); }
  catch (e) { console.warn('[autologin] 设置失败:', e.message); }
}
function writeSettings() {
  try {
    const raw = JSON.stringify(settings, null, 2);
    if (raw === settingsRaw) return;          // 内容对比，避免无谓写盘
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
    fs.writeFileSync(SETTINGS_PATH, raw, 'utf8');
    settingsRaw = raw;
  } catch (e) { console.warn('[settings] 写入失败:', e.message); }
}

/* ---------------- 窗口 ---------------- */
function clampPosition(x, y, w, h) {
  try {
    const wa = screen.getDisplayNearestPoint({ x, y }).workArea;
    return {
      x: Math.round(Math.max(wa.x, Math.min(x, wa.x + wa.width - w))),
      y: Math.round(Math.max(wa.y, Math.min(y, wa.y + wa.height - h)))
    };
  } catch (e) { return { x: Math.round(x), y: Math.round(y) }; }
}
function applyIgnore() {
  if (!win || win.isDestroyed()) return;
  // forward:true 让渲染进程在穿透态仍收到 mousemove，用于命中判定
  const ignore = clickEnabled && !hoverHit && !forceUnlocked;
  win.setIgnoreMouseEvents(ignore, { forward: true });
}
function topLevel() { return TOP_LEVELS.includes(settings.window.topLevel) ? settings.window.topLevel : 'screen-saver'; }
function reassertTop() {
  if (!win || win.isDestroyed()) return;
  win.setAlwaysOnTop(true, topLevel());
  win.moveTop();
}
/* 三态 + 报告态统一尺寸：收起面板会真正把窗口缩小，而不是只隐藏 DOM。
   报告态是临时放大的查看态：进入时快照小窗几何，退出时按快照还原，且不改持久化的 width/height。 */
function applyShape() {
  if (!win || win.isDestroyed()) return;
  const b = win.getBounds();
  if (!fullBounds) {
    fullBounds = { x: b.x, y: b.y, width: Number(settings.window.width) || 440, height: Number(settings.window.height) || 700 };
  }
  if (reportMode) {
    if (!smallBounds) smallBounds = Object.assign({}, fullBounds);
    const cx = smallBounds.x + smallBounds.width / 2, cy = smallBounds.y + smallBounds.height / 2;
    const p = clampPosition(Math.round(cx - REPORT_W / 2), Math.round(cy - REPORT_H / 2), REPORT_W, REPORT_H);
    win.setBounds({ x: p.x, y: p.y, width: REPORT_W, height: REPORT_H });
    settings.window.x = p.x; settings.window.y = p.y;
    // width/height 保持小窗值写入，报告态不落盘
    settings.window.width = smallBounds.width; settings.window.height = smallBounds.height;
  } else {
    if (smallBounds) { fullBounds = Object.assign({}, smallBounds); smallBounds = null; }
    fullBounds.x = b.x; fullBounds.y = b.y;
    const w = mini ? MINI_W : (collapsed ? COLLAPSE_W : fullBounds.width);
    const h = mini ? MINI_H : (collapsed ? COLLAPSE_H : fullBounds.height);
    win.setBounds({ x: fullBounds.x, y: fullBounds.y, width: w, height: h });
    settings.window.x = fullBounds.x; settings.window.y = fullBounds.y;
    settings.window.width = fullBounds.width; settings.window.height = fullBounds.height;
  }
  settings.window.miniBall = mini; settings.window.panelCollapsed = collapsed;
  writeSettings();
  reassertTop();
}
function setReportMode(v) {
  const next = !!v;
  if (next === reportMode) return;
  reportMode = next;
  if (reportMode) { mini = false; collapsed = false; }  // 报告态与小球/收起互斥
  applyShape();
  sendAction(reportMode ? 'report-on' : 'report-off');
}
function createWindow() {
  const s = settings.window;
  const fullW = Number(s.width) || 440, fullH = Number(s.height) || 700;
  const p = clampPosition(Number(s.x) || 1200, Number(s.y) || 80, fullW, fullH);
  mini = !!s.miniBall;
  collapsed = !!s.panelCollapsed && !mini;
  reportMode = false; smallBounds = null;   // 报告态为临时查看态，启动一律回小窗
  fullBounds = { x: p.x, y: p.y, width: fullW, height: fullH };
  const w = mini ? MINI_W : (collapsed ? COLLAPSE_W : fullW);
  const h = mini ? MINI_H : (collapsed ? COLLAPSE_H : fullH);

  win = new BrowserWindow({
    x: p.x, y: p.y, width: w, height: h,
    transparent: true, frame: false, hasShadow: false,
    backgroundColor: '#00000000', roundedCorners: false,
    alwaysOnTop: true, resizable: false, movable: false, fullscreenable: false,
    skipTaskbar: true, show: false,
    webPreferences: {
      preload: path.join(CODE_ROOT, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      backgroundThrottling: false
    }
  });
  win.setAlwaysOnTop(true, topLevel());
  // 用 app://local/ 同源安全协议加载，Vosk 的 wasm / worker / 模型才能正常 fetch
  win.loadURL(LOCAL_PREFIX + 'index.html');
  win.showInactive();                       // 不抢游戏焦点
  applyIgnore();

  win.once('ready-to-show', () => { if (win && !win.isDestroyed()) win.showInactive(); });
  if (process.argv.includes('--devtools')) win.webContents.openDevTools({ mode: 'detach' });
  win.on('closed', () => { win = null; });

  // 窗口几何由主进程持有权威值，避免与渲染进程的 persist 互相覆盖
  settings.window.x = p.x; settings.window.y = p.y;
  settings.window.width = fullW; settings.window.height = fullH;
  settings.window.miniBall = mini; settings.window.panelCollapsed = collapsed;
  writeSettings();
}

/* ---------------- 拖拽与边缘吸附 ---------------- */
function snapToEdge() {
  if (!win || win.isDestroyed() || mini || reportMode) return;
  const b = win.getBounds();
  const wa = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea;
  const T = 24;
  let x = b.x, y = b.y, edge = 'none';
  if (b.x - wa.x < T) { x = wa.x; edge = 'left'; }
  else if (wa.x + wa.width - (b.x + b.width) < T) { x = wa.x + wa.width - b.width; edge = 'right'; }
  if (b.y - wa.y < T) { y = wa.y; if (edge === 'none') edge = 'top'; }
  if (edge !== 'none' || y !== b.y) {
    win.setPosition(x, y);
    if (fullBounds) { fullBounds.x = x; fullBounds.y = y; }
    settings.window.x = x; settings.window.y = y; settings.window.snapEdge = edge;
    writeSettings();
  }
}

/* ---------------- 托盘 / 快捷键 / 防死锁 ---------------- */
function sendAction(a) { if (win && !win.isDestroyed()) win.webContents.send('pet:action', a); }
function showWindow() {
  if (!win || win.isDestroyed()) return;
  win.showInactive(); win.moveTop(); win.setFocusable(true);
  sendAction('show');
}
function forceUnlock() {
  forceUnlocked = true; clickEnabled = false; hoverHit = true;
  settings.window.clickThrough = false; writeSettings();
  applyIgnore();
  if (win && !win.isDestroyed()) { win.setFocusable(true); win.showInactive(); win.moveTop(); }
  sendAction('click-through-off');
}
function toggleMiniFromTray() { sendAction('toggle-mini'); }
function toggleCollapseFromTray() { sendAction('toggle-collapse'); }
function resetPosition() {
  if (!win || win.isDestroyed()) return;
  if (reportMode) { reportMode = false; smallBounds = null; }  // 复位时退出报告态
  const wa = screen.getPrimaryDisplay().workArea;
  const w = fullBounds ? fullBounds.width : 440, h = fullBounds ? fullBounds.height : 700;
  const x = wa.x + wa.width - w - 20, y = wa.y + 60;
  if (fullBounds) { fullBounds.x = x; fullBounds.y = y; }
  mini = false; collapsed = false;
  settings.window.miniBall = false; settings.window.panelCollapsed = false;
  win.setBounds({ x, y, width: w, height: h });
  settings.window.x = x; settings.window.y = y; settings.window.snapEdge = 'right';
  writeSettings(); sendAction('show');
}
function createTray() {
  try {
    tray = new Tray(nativeImage.createFromBuffer(Buffer.from(TRAY_PNG, 'base64')));
    tray.setToolTip('洛克小助手 · 桌宠（演示数据）');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '显示 / 呼出   Ctrl+Alt+P', click: showWindow },
      { label: '展开 / 收起面板   Ctrl+Alt+H', click: toggleCollapseFromTray },
      { label: '缩小球 / 还原   Ctrl+Alt+M', click: toggleMiniFromTray },
      { label: '解除点击穿透   Ctrl+Alt+T', click: forceUnlock },
      { label: '对战快照识别   Ctrl+Alt+S', click: () => sendAction('vision-capture') },
      { type: 'separator' },
      { label: '置顶层级', submenu: TOP_LEVELS.map(v => ({
          label: v, type: 'radio', checked: v === topLevel(),
          click: () => { settings.window.topLevel = v; writeSettings(); reassertTop(); }
        })) },
      { label: '重置窗口位置', click: resetPosition },
      { label: '开机自启', type: 'checkbox', checked: !!settings.system.openAtLogin,
        enabled: IS_PACKAGED && !IS_PORTABLE,
        click: item => { settings.system.openAtLogin = !!item.checked; writeSettings(); applyAutoLogin(); } },
      { label: IS_PACKAGED ? '打开设置目录' : '打开数据目录',
        click: () => shell.openPath(IS_PACKAGED ? USER_DATA : DATA_DIR) },
      ...(IS_PACKAGED ? [{ label: '打开程序目录', click: () => shell.openPath(WEB_ROOT) }] : []),
      { type: 'separator' },
      { label: '彻底退出软件', click: () => { try { if (settings) writeSettings(); } catch (e) {} app.quit(); } }
    ]));
    tray.on('click', showWindow);
  } catch (e) { console.warn('[tray] 创建失败:', e.message); }
}
function registerShortcuts() {
  const reg = (acc, fn) => { try { globalShortcut.register(acc, fn); } catch (e) { console.warn('[shortcut]', acc, e.message); } };
  reg('CommandOrControl+Alt+P', showWindow);
  reg('CommandOrControl+Alt+T', forceUnlock);
  reg('CommandOrControl+Alt+M', toggleMiniFromTray);
  reg('CommandOrControl+Alt+H', toggleCollapseFromTray);
  reg('CommandOrControl+Alt+S', () => sendAction('vision-capture'));
}

/* ---------------- 对战快照识别（只读屏幕像素 + 本机 OCR） ----------------
   合规：只抓屏幕图像交本机 RapidOCR，不读内存 / 不模拟键鼠 / 不联网 / 不注入进程。
   进程策略：每次识别 spawn 一次性 Python 子进程，完成即退出；防重入 + 超时兜底。 */
const VISION_SCRIPT = path.join(WEB_ROOT, 'tools', 'vision', 'ocr_capture.py');
let visionBusy = false;

function findPython() {
  const custom = settings.vision && settings.vision.pythonPath;   // 高级手动覆盖
  const bundled = path.join(WEB_ROOT, 'python', 'python.exe');    // 安装包内置，首选
  const candidates = [custom, bundled, 'python', 'py'].filter(Boolean);
  for (const c of candidates) {
    try {
      const r = require('child_process').spawnSync(c, ['--version'], { encoding: 'utf8', timeout: 3000 });
      if (r && !r.error && r.status === 0 && /Python\s+3\./.test(String(r.stdout || ''))) return c;
    } catch (e) { /* 试下一个 */ }
  }
  return null;
}

function captureVision(opts) {
  return new Promise(resolve => {
    if (visionBusy) return resolve({ ok: false, error: '上一次识别尚未结束' });
    const py = findPython();
    if (!py) return resolve({ ok: false, error: '内置 OCR 组件不可用，请重新运行安装程序修复（或在设置里指定 pythonPath）' });
    if (!fs.existsSync(VISION_SCRIPT)) return resolve({ ok: false, error: '识别组件缺失：tools/vision/ocr_capture.py，请重新安装本软件' });

    visionBusy = true;
    const started = Date.now();
    let child;
    try {
      child = spawn(py, [VISION_SCRIPT], {
        cwd: WEB_ROOT, windowsHide: true,
        env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' })
      });
    } catch (e) {
      visionBusy = false;
      return resolve({ ok: false, error: '启动识别进程失败：' + e.message });
    }

    let out = '', err = '', done = false;
    const finish = result => {
      if (done) return; done = true; visionBusy = false;
      clearTimeout(timer); resolve(result);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch (e) {}
      finish({ ok: false, error: '识别超时（30 秒）' });
    }, 30000);

    child.stdout.on('data', d => { out += String(d); });
    child.stderr.on('data', d => { err += String(d); });
    child.on('error', e => finish({ ok: false, error: '识别进程异常：' + e.message }));
    child.on('close', code => {
      let parsed;
      try { parsed = JSON.parse(out.trim().split('\n').pop()); }
      catch (e) { return finish({ ok: false, error: '识别结果解析失败：' + (err.slice(-200) || e.message) }); }
      if (!parsed.ok) return finish({ ok: false, error: parsed.error || '识别失败' });
      parsed.wallMs = Date.now() - started;
      finish(parsed);
    });
    // 传配置（region 可空）；空行表示用默认全屏
    try { child.stdin.write(JSON.stringify(opts || {}) + '\n'); child.stdin.end(); }
    catch (e) { /* close 事件会兜底 */ }
  });
}

/* ---------------- IPC ---------------- */
// 深合并普通对象：渲染进程只会送全量 SET，主进程侧新增键不被整对象替换悄悄丢掉；
// 数组与 null 视为整体赋值（chatLog / importedData 清空语义）。
function deepMerge(base, patch) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = (base && typeof base === 'object' && !Array.isArray(base)) ? base : {};
  Object.keys(patch).forEach(k => {
    const pv = patch[k];
    if (pv !== null && typeof pv === 'object' && !Array.isArray(pv)) out[k] = deepMerge(out[k], pv);
    else out[k] = pv;
  });
  return out;
}
function registerIpc() {
  ipcMain.handle('pet:get-settings', () => settings);
  ipcMain.handle('pet:save-settings', (_, s) => {
    if (s && typeof s === 'object') {
      const geo = settings.window;
      const oldAutoLogin = settings.system && settings.system.openAtLogin;
      settings = deepMerge(settings, s);
      // 几何与三态由主进程持有权威值，避免渲染进程里过期的旧值把窗口状态写回去
      settings.window = Object.assign({}, s.window || {}, {
        x: geo.x, y: geo.y, width: geo.width, height: geo.height,
        snapEdge: geo.snapEdge, miniBall: mini, panelCollapsed: collapsed
      });
      settings.system = Object.assign({ openAtLogin: false }, settings.system || {});
      writeSettings();
      if (settings.system.openAtLogin !== oldAutoLogin) applyAutoLogin();
    }
    return true;
  });
  ipcMain.handle('pet:read-data', (_, name) => {
    if (!NAMES.includes(name)) throw new Error('invalid data name: ' + name);
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name + '.json'), 'utf8'));
  });
  ipcMain.handle('pet:vision-capture', (_, opts) => captureVision(opts || {}));

  /* 语音输入：仅做本地文件探测与状态查询，40MB 模型不经 IPC 传输 */
  ipcMain.handle('pet:voice-model-status', () => {
    const p = path.join(VOSK_DIR, 'model.tar.gz');
    try {
      const st = fs.statSync(p);
      return { present: st.isFile() && st.size > 1024 * 1024, bytes: st.size, path: p };
    } catch (e) { return { present: false, bytes: 0, path: p }; }
  });
  ipcMain.handle('pet:voice-asset', (_, rel) => {
    const name = String(rel || '').replace(/[^A-Za-z0-9._-]/g, '');
    if (!name) return new Uint8Array(0);
    const file = path.join(VOSK_DIR, name);
    if (!file.startsWith(VOSK_DIR + path.sep)) return new Uint8Array(0);
    try { return new Uint8Array(fs.readFileSync(file)); }
    catch (e) { return new Uint8Array(0); }
  });
  ipcMain.handle('pet:voice-permission', () => {
    let osStatus = 'unknown';
    try {
      const sp = require('electron').systemPreferences;
      if (sp && typeof sp.getMediaAccessStatus === 'function') osStatus = sp.getMediaAccessStatus('microphone');
    } catch (e) { /* Windows 部分版本不提供该 API，由 getUserMedia 的实际结果判定 */ }
    return { granted: osStatus !== 'denied' && osStatus !== 'restricted', osStatus };
  });

  // 幂等上报：渲染进程每次 mousemove + 250ms 心跳都发，主进程只在变化时切穿透
  ipcMain.on('pet:set-hit', (_, hit) => {
    const v = !!hit;
    if (v !== hoverHit) { hoverHit = v; applyIgnore(); }
  });
  ipcMain.on('pet:set-click-through', (_, v) => {
    clickEnabled = !!v; forceUnlocked = false; hoverHit = false;
    settings.window.clickThrough = clickEnabled; writeSettings();   // 运行态与持久化保持一致
    applyIgnore();
  });
  ipcMain.on('pet:set-focusable', (_, v) => {
    if (win && !win.isDestroyed()) win.setFocusable(!!v);
  });
  ipcMain.on('pet:drag-to', (_, x, y) => {
    if (!win || win.isDestroyed() || mini) return;
    const nx = Math.round(x), ny = Math.round(y);
    win.setPosition(nx, ny);
    // 报告态拖动只更新小窗快照位置，不污染 fullBounds；退出报告态后小窗回到此处
    if (reportMode) { if (smallBounds) { smallBounds.x = nx; smallBounds.y = ny; } }
    else if (fullBounds) { fullBounds.x = nx; fullBounds.y = ny; }
    settings.window.x = nx; settings.window.y = ny;
    clearTimeout(dragEndTimer);
    dragEndTimer = setTimeout(() => { snapToEdge(); writeSettings(); }, 180);
  });
  ipcMain.on('pet:set-mini', (_, v) => {
    const next = !!v;
    if (next && reportMode) setReportMode(false);
    mini = next; if (mini) collapsed = false;
    applyShape();
  });
  ipcMain.on('pet:set-collapsed', (_, v) => {
    const next = !!v;
    if (next && reportMode) setReportMode(false);
    collapsed = next; if (collapsed) mini = false;
    applyShape();
  });
  ipcMain.on('pet:set-report-mode', (_, v) => setReportMode(v));
  ipcMain.on('pet:set-top-level', (_, v) => {
    if (TOP_LEVELS.includes(v)) { settings.window.topLevel = v; writeSettings(); reassertTop(); }
  });
  ipcMain.on('pet:reset-position', resetPosition);
  ipcMain.on('pet:move-top', () => reassertTop());
  // 彻底退出：渲染进程退出键 / 托盘「退出」统一走这里，先落盘设置再退出
  ipcMain.on('pet:quit', () => {
    try { if (settings) writeSettings(); } catch (e) { /* 退出时忽略落盘异常 */ }
    app.quit();
  });
}

/* ---------------- 生命周期 ---------------- */
if (process.argv.includes('--no-gpu')) app.disableHardwareAcceleration();
if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on('second-instance', showWindow);
  app.whenReady().then(() => {
    migrateSettingsOnce();
    settings = readSettings();
    applyAutoLogin();
    clickEnabled = settings.window.clickThrough === true;
    registerLocalProtocol();      // app://local/ 必须在 loadURL 之前注册
    setupMediaPermission();       // 仅对本应用的 media 权限放行
    registerIpc();
    createWindow();
    createTray();
    registerShortcuts();
    // 每 5s 重新插入置顶带，防止被游戏窗口盖住
    setInterval(reassertTop, 5000);
    console.info('[洛克小助手] 悬浮窗已启动 · 端口无关 · 完全离线');
  });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); });
  app.on('window-all-closed', () => { app.quit(); });
}
