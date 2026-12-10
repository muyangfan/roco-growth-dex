# 项目长期笔记 · 洛克王国助手

## 定位
《洛克王国：世界》**离线桌宠信息助手**：透明置顶悬浮窗 + 全图攻略 / 精灵成长分析 / 宝物分布 + 本地规则交互。
不是游戏插件，不读内存、不模拟键鼠、不联网、不接大模型；画面感知仅限用户主动触发的屏幕快照 + 本机 OCR。发行形态：NSIS 安装版 + portable 绿色版（见末节）。

## 已定技术栈（不要随意更换）
- 前端：单文件 `index.html`（原生 HTML/CSS/JS + 内联 SVG 桌宠 + 内联兜底数据），无前端框架、无图表库。
- 悬浮窗：Electron，`start.js` → `main.js`（透明 frameless 置顶窗 / 动态点击穿透 / 拖拽吸附 / 托盘 / 全局快捷键）+ `preload.js`（contextBridge 白名单）。
- 数据：4 份 `data/*.json`，UI 与数据严格解耦；`config/settings.json` 为唯一持久化（浏览器模式降级 localStorage `lkw.pet.settings.v1`）。
- 运行：`npm start`（务必走 start.js）或 `npm run preview` 后开 `http://127.0.0.1:8080/`。

## 必须遵守的约定
- 所有游戏内容只放 JSON，代码里不写死区域名 / 精灵名 / 数值。
- 演示数据三重标注「非官方」：JSON `disclaimer` + UI 徽标 + README/关于面板；数值示意、公式是演示近似式。
- 三大能力通过单一 `AppState` + `commit() → renderAll()` 联动，不要做成三个孤立菜单。
- 防遮挡优先：空闲区点击穿透（可选）、边缘吸附、小球态、面板收起、透明度/缩放可调。
- **四态窗口尺寸由 `main.js` 的 `applyShape()` 统一管理**：展开 440×700 / 收起 160×156 / 小球 64×64 / 报告大窗 900×720；`fullBounds` 是展开态权威几何，收起时真的 `setBounds` 缩小窗口，不能只隐藏 DOM。报告态为临时查看态：进时快照 `smallBounds`、退出还原，`settings.window.width/height` 始终存小窗值（大窗不落盘），与 mini/collapsed 互斥，drag/snap/resetPosition 都有报告态守护。API：`pet:set-report-mode` → preload `setReportMode` → 前端 `toggleReportMode`（已暴露到 `window.__lkw`）。
- **`clickThrough` 默认 false**。Electron 的 `setIgnoreMouseEvents(true)` 整窗生效，开启后系统不转发点击，极易让桌宠和按钮全部点不动；默认走「窗口紧贴内容 + 可点击」。若开启，渲染进程必须每次 mousemove 幂等上报 + 250ms 心跳，主进程 `pet:set-hit` 只在变化时切换；`Ctrl+Alt+T` 是强制解锁兜底。
- 快捷键：`Ctrl+Alt+P` 呼出 / `Ctrl+Alt+H` 收起·展开面板 / `Ctrl+Alt+M` 小球 / `Ctrl+Alt+T` 解除穿透；托盘同步提供。
- `config/settings.json` 由主进程与渲染进程双写：几何与 mini/collapsed 以主进程为准（`pet:save-settings` 合并），`clickThrough` 由 `pet:set-click-through` 同步落盘，避免互相覆盖。
- 改了 `data/*.json` 后，若用 `file://` 打开不生效（走内联兜底），需重新同步内联兜底块或用静态服务/Electron。
- **改数据后必须跑工具链**：`node tools/check-data.js`（引用/坐标/克制表/profile 自洽）、`node tools/gen-nature-scores.js --check`（30 手游性格 / **9960** 评分 = 332 精灵 × 30 / Top1=推荐）、`node tools/gen-growth-profiles.js --check`（332 只 profile 结构）、`node tools/sync-fallback.js`（同步 index.html 内联兜底，`--check` 校验）。改 `dialogue.json` 或 `data/*.json` 都必须重跑 sync-fallback，否则兜底 MISMATCH。新增精灵先跑 `node tools/expand-spirits.js`（读 `build/spirits_research.json`，按 name 去重幂等）。
- `index.html` 主体包在 IIFE，对外只暴露 `window.__lkw`（SET/DATA/AppState getter + sendChat 等函数）和 `window.__voiceDebug`；自动化验证走 CDP 时用它们。CDP evaluate 顶层 `const` 会留存在页面全局词法作用域，脚本要重复注入就用 `var` + 唯一变量名。
- **术语按《洛克王国：世界》手游，不要用页游术语**：30 种性格（全部一增一减、无中性；增益随星级放大，减益固定 -10%）；属性名「生命 / 物攻 / 物防 / 魔攻 / 魔防 / 速度」（不是 HP / 攻击 / 防御 / 特攻 / 特防 / 精力）；培养项叫「努力值」（单项 ≤252、总和 ≤510）与「个体值 / 天分」（天分四档，了不起 = 性格增益与资质加成重合）；换性格道具是残缺魔镜 / 镜面相框，改个体值用适格之钥、用能力砥石提升。性格增减参考 rocokingdomtools.dev 手游性格表，评分仍是演示推导。
- 性格体系：手游 30 种在 `data/spirits.json` `natures`，**332 只**精灵逐精灵评分（9960 条）在顶层 `natureScores`（由 `tools/gen-nature-scores.js` 生成，Top1 必须等于 `recommendBuild.nature`）；成长分析首屏「培养结论」卡给出最适合性格 + 最优努力值 + 天分资质，性格排行/努力值卡紧随其后并默认展开。旧页游 id 迁移用 `tools/migrate-world-terms.js`（幂等）。
- **精灵图鉴规模**：332 只（联网图鉴名录，来源 `build/spirits_research.json`，非官方）。扩充实录用 `tools/expand-spirits.js`：按 name 去重、保留 s19 精修、缺失种族值用同属性中位数+哈希扰动补全。绝大多数精灵是批量演示数据（profile/技能效果示意），只有 s19 邪眼巨魔与原始 18 只是精修/半精修；别宣称全部精灵数值都准确。
- **六维雷达顶点顺序与游戏对齐**：`RADAR_ORDER=['hp','spa','spd','spe','def','atk']`（正上起顺时针=生命→魔攻→魔防→速度→物防→物攻，来自游戏白金独角兽截图）。`buildRadar()` 用它绘制（含 `RADAR_ICON` 图标+实时数值），`STAT_KEYS` 仍用于计算/表单不要改。用户很在意这个"和游戏布置位置一样"。
- **退出键**：桌宠快捷条 `#pet-quick` 的红色「⏻ 退出」按钮（`#btn-quit`），preload `quit()` → 主进程 `ipcMain.on('pet:quit')` 先 writeSettings 再 `app.quit()`；托盘「彻底退出软件」同逻辑。用户要的"按下彻底退出"。
- 成长分析是豆包式多维攻略卡：`index.html` `updateGrowthOutput()` 拆成 13 个 `accSection` 折叠卡（定位/六维雷达/流派/EV/配招/技能解读/克制/血脉/组队/曲线/进化捕捉/性格排行/提醒），开合态存 `AppState.growthUI.open`；纯 SVG 雷达无图表库。332 只精灵的攻略数据在各自 `profile`（`tools/gen-growth-profiles.js` 生成，s19 邪眼巨魔为精修样板：恶/虫、jolly、「血亲工具人」）。skills[] 带 `effect/accuracy/pp/priority`。对话 build 意图（priority 29）+ `/配招` 指令问「XX怎么配招」。
- **对战快照边界**：原「不做画面识别」已放宽为「用户主动触发屏幕快照 + 本机 OCR」；四条红线（不读内存 / 不模拟键鼠 / 不联网 / 不注入）不变，不做持续盯屏。路线 A 手动快照 + RapidOCR，快捷键 `Ctrl+Alt+S`。

## 环境注意
- 本机 WorkBuddy 宿主会注入 `ELECTRON_RUN_AS_NODE=1`，直接 `electron .` 会崩，必须 `npm start`。
- Electron 二进制需国内镜像：`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js`。
- 全屏独占游戏可能盖住悬浮窗，建议用户把游戏设为「无边框窗口化」。
- 沙箱内 `SetCursorPos` 恒返回 0，无法程序化移动鼠标；窗口行为验证用 CDP `Input.dispatchMouseEvent` + Python `GetWindowRect` / `GetWindowLongW(WS_EX_TRANSPARENT)`。
- 自动化验证会写 `config/settings.json`，交付前务必把 `clickThrough / panelCollapsed / miniBall` 复位为 false，否则用户启动看到的是收起态。
- **Electron 退出时会把内存中的 settings 写回文件**：复位配置必须「先停全部实例 → 改 settings.json → 再启动」，否则会被旧实例覆盖。
- 宿主会回收命令启动的整棵进程树；沙箱里执行桌面 `.cmd` 拉起的 Electron 会被回收（用户从资源管理器双击不受影响），要留常驻实例须用后台任务跑 `npm start`。

## 离线语音输入（Vosk）
- `assets/vosk/`：ESM 引擎（`vosk.wasm.js` 导出 `createVoskClient`，不是 UMD 全局 `Vosk`）、`vosk.worker.js`、`vosk.wasm`、自建 `voice-worklet.js`、`model.tar.gz`（中文小模型 43,987,320 B，SHA256 `9b27fc6f...a249`，Apache-2.0，见 `LICENSE-MODEL.txt`）。
- `main.js` 注册 `app://` 特权 scheme（standard/secure/supportFetchAPI/stream/corsEnabled），`protocol.handle` 把 `app://local/<rel>` 映射到项目目录并防路径穿越；`win.loadURL('app://local/index.html')`；只对 `app://` 放行 `media` 权限。这是 Vosk 的 ESM / module Worker / wasm / 44MB 模型能被 fetch 的前提。
- CSP 必须含 `'wasm-unsafe-eval'`、`script-src 'self'`、`worker-src 'self' blob:`；`connect-src 'self'` 保持零外联。
- 链路：AudioWorklet 采 PCM → VAD（静音 900ms / 最短 500ms / 最长 10s）→ `acceptWaveformFloat` → `retrieveFinalResult` → `cleanVoiceText()` 去空格标点语气词 → `isSafeToSend()`（要求含中文或字母数字，**不能用 `\W` 判断**，它会把中文当非单词字符）→ `sendChat()`。
- Vosk 句内短停顿也会发中间 `result`，必须用 `expectFinal` / `segments` 区分最终与中间结果，否则提前结束、取消操作会反而开始录音。
- 音频仅本机 WASM Worker 内处理：不出网、不上传、不落盘、不保存录音。

## 桌面双击入口
- 桌面 `洛克王国桌宠.cmd`（**内容纯 ASCII + CRLF**）调用同目录隐藏的 `lkw-launch.js`（UTF-8，内含中文 `ROOT`），后者 `detached + windowsHide` 拉起 `start.js`，无常驻控制台窗口。
- 原因：cmd 批处理按 OEM 代码页解析，写中文路径会乱码；COM `WScript.Shell` 生成 `.lnk` 被安全策略拦截，不绕过，改用纯文本启动器。
- 项目搬家改 `lkw-launch.js` 的 `ROOT`；依赖系统 PATH 中的 `C:\Program Files\nodejs\`。

## 对战快照（离线 OCR）
- `tools/vision/ocr_capture.py`：按需一次性 Python 进程，stdin 收配置、stdout 出 JSON；`imagePath` 可传测试图。依赖 `python -m pip install rapidocr_onnxruntime`（本机 Python 3.14.3 已装），运行时离线。**新版 RapidOCR 的 score 是字符串，要 `float()` 转换**。
- `main.js` `captureVision()` spawn 子进程（防重入 + 15s 超时），IPC `pet:vision-capture`，渲染进程 `doVisionCapture()`。识别结果只 push chatLog，**不要走 `sendChat()`**——意图匹配会把标签切走，用户看不到识别面板。
- 游戏是 UE4，UI 不暴露无障碍文本，别走 UI Automation；屏幕像素 + 本机 OCR 是唯一合规感知路径。识别率受画风影响，标注「演示识别 · 仅供参考」。
- 发行版内置 Python 3.11 + 依赖（383MB），`findPython()` 首选 `WEB_ROOT/python/python.exe`；超时 30s；开发态也可用同一内置 Python。

## 独立软件打包（electron-builder）
- `package.json` 的 `build` 字段是唯一打包配置；electron-builder 锁 `^26.18.0`。**必须设 `electronDist: node_modules/electron/dist`**，否则 packaging 阶段会卡住下载。两个镜像环境变量都要设：`ELECTRON_MIRROR` + `ELECTRON_BUILDER_BINARIES_MIRROR`（npmmirror）。
- 路径铁律：`WEB_ROOT`（只读资源根 = resourcesPath）供 `app://` 协议与所有静态资源；`USER_DATA`（app.getPath('userData')）只放 settings；开发态 SETTINGS_PATH 仍回源码 config/settings.json。`index.html` 里 `app://local/...` 路径不要改，靠 extraResources 对齐相对结构。
- 打包产物与体积：`dist/洛克小助手-Setup-0.1.0-x64.exe`（258MB）、绿色版（235MB）、解压后 786MB。设置目录实际名是 `%APPDATA%\roco-world-pet-assistant\config\settings.json`（来自 package.json 的 name，不是中文 productName）。
- 构建前若旧 `dist/win-unpacked` 存在，必须先手动 `rm -rf`：宿主 safe-delete 守卫会拦 electron-builder 的批量清空（>50 文件）导致构建失败。
- 内置 OCR 环境在 `build/python/`（python-build-standalone 3.11 x64 + `requirements.txt`），`build/icon.ico` 由 `build/make_icon.py` 生成；`build/installer.nsh` 卸载清自启注册表，文件需 UTF-8 BOM。开机自启默认关，绿色版禁用。
- 端到端验证入口：打包 exe 加 `--remote-debugging-port`，用 CDP 调 `window.petAPI.visionCapture({imagePath})` / `voiceModelStatus()` / `getSettings()`；三态与配置复位规则同上。

## 精灵成长图鉴网站（site/ 子项目）
- 独立静态站，交接规范见 `HANDOVER.md`（已更新到最新状态）。已收录 12 条线 / 11 首领页 / 24 页（NO.001-010、012-029、203-204、224-225）；NO.011 鸭吉吉因单体多形态 + 属性记载矛盾暂缓。
- **用户确认的取值原则：以图鉴一手为准**（2026-12-03）。社区 / 百科与图鉴冲突时，数值、技能名、形态面板、属性一律取 rocokingdomworld.org 图鉴与 BiliWiki 手游 Wiki；异说只在 `refNote` 如实标注，不改主取值。已落实：碰瓷能量取图鉴 2（百科记 4）、刺肤反伤取图鉴 50（社区 50/60）、迷嶂布莱克种族值取图鉴 704（RK TB 747）、页游技能名按图鉴技能表替换、花影羚羊按手游 Wiki 幽+恶双系、幻影灵菇取幽+草、岚鸟按图鉴秋季形态面板、石冠王蜥取图鉴原始形态面板。
- 性格映射按增减查表而非名字：社区「慎重(+魔防 -魔攻)」→手游「害羞」、手游「慎重」是 +魔防 -速度；「狂妄(+魔防 -速度)」→「慎重」、「沉着(+物攻 -魔攻)」→「固执」。
- 改数据后必跑 `node tools/gen-blocks.js && node tools/build-site.js && node tools/check-site.js`（当前 **1126/1126** 全绿）+ `node tools/verify-configs.js`（504 套配置全绿）。**全量审计**：`node tools/audit-all-full.js`（五维：A 性格最终形态口径对照 / B 种族值三方 / C 技能存在性 / D 属性 / E 技能数，报告 `build/audit-full-report.json`）。2026-12-11 审计闭环：A0/C0/D0/E2(帅帅魔偶豁免)/B33 只记录——**B 类绝不照改**，`spirits_research.json` 与 wywyx 缓存均含过时值（菊花梨站点 572 联网复核正确、缓存 523），改值前必须逐条联网 rocokingdomworld 个体页复核。改数据技能名时先 grep check-site.js 硬编码断言。接手第一件事：项目仍无 git 仓库，需 `git init` + 首次提交后才能部署双平台。
