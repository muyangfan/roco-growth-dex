# 洛克小助手 · 《洛克王国：世界》桌宠

> **演示数据 · 非官方 · 完全离线**
> 一个悬浮在游戏画面旁的桌宠：全图攻略、精灵成长分析、宝物分布三块能力互相联动，配一只能拖拽、会说话、有情绪的小精灵；支持**离线中文语音提问**（本地 Vosk 模型，音频不出本机）。
> 本项目是**独立的本地信息查询工具**，不是游戏插件，不读取也不修改游戏。

---

## 一、这是什么

| 能力 | 说明 |
|---|---|
| 🗺️ 全图攻略 | 10 个区域索引 + SVG 地图点位（精灵 / 宝箱 / 采集点 / NPC）+ 等级、解锁条件、攻略要点 |
| 📈 精灵成长分析 | **332 只精灵图鉴**，核心回答两件事：**最适合的性格**与**最优努力值 / 个体资质分配**。手游 30 性格全量适配排行（增减方向按游戏面板）、培养结论卡（性格理由 + PVP/PVE 努力值一键套用 + 天分资质筛选）、六维雷达（顶点排布与游戏内一致：生命→魔攻→魔防→速度→物防→物攻）、流派、技能搭配、属性克制、血脉、组队、进化捕捉；填等级 / 性格 / 个体值 / 努力值实时演算，一键「展开完整报告」放成大窗 |
| 💎 宝物分布 | 20 个点位，含「属性限定宝箱」开启条件、稀有度、刷新规则、采集勾选与收集进度环 |
| 交互 | 点击 / 拖拽 / 5 种表情 / 气泡对话 / 8 类意图问答（含「XX 什么性格好」「XX 怎么配技能」）/ 6 类主动播报 / 8 条快捷指令 |
| 语音提问 | 点一下麦克风说一句中文 → 停顿约 1 秒自动转成文字并提问；本地 WebAssembly 识别，零密钥、零联网、不保存录音 |
| 对战快照 | 按 `Ctrl+Alt+S` 抓当前屏幕 → 内置 OCR 识别精灵 / 血量 / 技能 → 给出属性克制建议；Python 与识别模型已随软件内置，开箱即用，仅悬浮窗模式 |

**三块能力是联动的，不是三个菜单**：选区域 → 该区精灵 → 点地图上的「灵」标记自动跳到成长分析 → 同屏仍显示该区的宝物数与收集进度；在对话框里说「彼得大道有什么宝箱」也会自动切到对应区域和面板。

---

## 二、三种打开方式

### 方式 A · 安装版（推荐，普通用户用这个）

双击 `洛克小助手-Setup-0.1.0-x64.exe` 安装：免管理员权限，装到 `%LOCALAPPDATA%\Programs\洛克小助手`，自动创建桌面和开始菜单快捷方式，可在「设置 → 应用」里正常卸载。

- 首次启动把一份**脱敏的默认配置**写入 `%APPDATA%\roco-world-pet-assistant\config\settings.json`，之后设置都保存在这里，卸载时清理。
- 托盘菜单有「开机自启」开关，**默认关闭**；打开后登录 Windows 会自动在托盘启动。
- 内置 Python + RapidOCR，对战快照开箱即用，运行时完全不联网。

### 方式 B · 绿色版（免安装）

运行 `洛克小助手-0.1.0-绿色版-x64.exe`：不写注册表，自解压到任意目录（支持中文和空格路径）双击即用；设置同样写在 `%APPDATA%\roco-world-pet-assistant\config\settings.json`。**绿色版不支持开机自启**（托盘项会置灰）。移动目录后仍可用。

### 方式 C · 浏览器预览（零安装，先看效果）

```bash
cd D:/WorkBuddyPro/洛克王国助手
python -m http.server 8080 --bind 127.0.0.1
```

浏览器打开 `http://127.0.0.1:8080/`。页面会显示一个模拟游戏画面，桌宠浮在上面，可点击、拖拽、切面板、算属性、聊天。

**也可以直接双击 `index.html`**：`file://` 下 `fetch` 本地 JSON 会被浏览器拦，此时会自动回落到 `index.html` 里内联的兜底数据，核心面板可用（面板底部「数据源」会显示「内置兜底」）。注意：**语音输入、点击穿透、全局快捷键、外部 JSON 替换**这几项只在悬浮窗模式生效。

> 浏览器模式没有真正的「置顶 / 点击穿透」能力，那是悬浮窗模式才有的。

### 方式 D · 源码开发 / 桌面悬浮窗（贴在游戏画面上）

```bash
cd D:/WorkBuddyPro/洛克王国助手
npm install --save-dev electron@latest     # 首次约 100–150 MB
npm start
```

国内网络慢时先设镜像：

```bash
# Git Bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install --save-dev electron@latest
# PowerShell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"; npm install --save-dev electron@latest
```

窗口为**透明、无边框、置顶**，可拖拽，空闲区域鼠标穿透到下层游戏，只有桌宠本体和面板接收点击。建议把游戏设为「无边框窗口化 / 窗口化」。

**开发机上更省事：双击桌面上的「洛克王国桌宠」**。等价于 `npm start`，不需要先开终端。这是开发入口，依赖系统 Node.js；正式用户请用上面的安装版或绿色版。

桌面入口由两个文件组成：

| 文件 | 作用 |
|---|---|
| `洛克王国桌宠.cmd` | **双击这个**。内容刻意保持纯 ASCII，只负责调用系统 `node` 去执行同目录的启动脚本 |
| `lkw-launch.js` | **隐藏的辅助脚本，不要删**。UTF-8 编码，保存中文项目路径，并以独立进程组拉起 `start.js` |

这样设计有两个原因：Windows 批处理按 OEM 代码页解析，把中文路径直接写进 `.cmd` 会乱码导致启动失败；而本机安全策略不允许用 COM（`WScript.Shell`）自动生成 `.lnk`，所以改用纯文本启动器。启动脚本以 `detached` 方式运行，**不会留下一个必须保持打开的最小化控制台窗口**；退出请点桌宠快捷条的红色「⏻ 退出」按钮，或托盘右键 → 彻底退出软件。

要求系统 PATH 里有 `node.exe`（本机为 `C:\Program Files\nodejs\`）。如果项目目录搬家，在记事本「文件 → 打开」里直接粘贴完整路径 `C:\Users\35120\Desktop\lkw-launch.js`（它是隐藏文件，资源管理器默认不显示），修改开头的 `ROOT` 常量即可。

窗口本身 `skipTaskbar:true`，不在任务栏，可用托盘图标或 `Ctrl+Alt+P` 呼出。重复双击不会开第二个窗口（单实例锁会把已有窗口呼到前面）。

调试参数：`npm start -- --devtools` 打开开发者工具；透明窗黑底时试 `npm start -- --no-gpu`（关闭硬件加速的兼容模式）；需要连渲染进程排查时加 `--remote-debugging-port=9223`。

> **`start.js` 是干什么的**：某些 Electron 宿主（例如 WorkBuddy 桌面端）会在环境里设 `ELECTRON_RUN_AS_NODE=1`，会让 `electron.exe` 退化成纯 Node 进程，主进程里 `require('electron')` 会返回可执行文件路径字符串，报 `Cannot read properties of undefined (reading 'requestSingleInstanceLock')`。`start.js` 在拉起 Electron 前显式清掉这个变量并透传参数，所以请用 `npm start` 启动，而不是直接 `electron .`。在普通终端里直接 `electron .` 也可以。

---

## 三、交互与快捷键

| 操作 | 效果 |
|---|---|
| 点桌宠脑袋 | 表情变开心 + 随机闲聊；小球 / 收起状态下可展开 |
| 拖桌宠 | 移动窗口；靠近屏幕边缘 24px 自动吸附 |
| ● 按钮 / `/小球` | 缩成 64×64 小球，几乎不占画面；再点一次还原 |
| — 按钮 | **收起面板**：窗口真的缩到 160×156，只留桌宠和两个按钮；按钮变成 ＋，点它或点桌宠展开 |
| `Ctrl+Alt+P` | 呼出 / 显示桌宠（防被游戏盖住） |
| `Ctrl+Alt+H` | 收起 / 展开面板（等效于 — 按钮，穿透态也能用） |
| `Ctrl+Alt+T` | **无条件解除点击穿透**（防自己被锁死） |
| `Ctrl+Alt+M` | 缩小球 / 还原 |
| `Ctrl+Alt+S` | **对战快照**：抓当前屏幕并用内置 OCR 识别（开箱即用，见下文） |
| 麦克风按钮（输入框左侧） | 点一下开始语音提问，说完停顿约 1 秒自动识别并发送；再点一下取消。仅悬浮窗模式可用 |
| 托盘右键 | 展开·收起面板、缩小球、对战快照、解除穿透、置顶层级四档、重置位置、打开数据目录、彻底退出软件 |
| ⏻ 退出键 | 桌宠快捷按钮条里的红色「⏻ 退出」按钮（小球 / 收起态也醒目显示），点击后先保存设置再**彻底退出软件**；与托盘「彻底退出软件」等价 |

**三态窗口尺寸**：展开 `440×700` → 收起 `160×156` → 小球 `64×64`。收起不是只隐藏 DOM，主进程会真正 `setBounds` 缩小窗口，把游戏区域让出来；展开时按记忆的位置还原。

**点击穿透默认关闭**。Electron 的 `setIgnoreMouseEvents(true)` 是整窗级生效的，开启后系统只转发 `mousemove`、不转发点击，一旦命中判定与主进程状态失步，桌宠和所有按钮都会点不动（曾有此问题）。现在默认走「窗口紧贴内容 + 可点击」，穿透作为可选项：开启后渲染进程每次移动 + 每 250ms 心跳幂等上报热区，主进程动态切换；若仍点不动，按 `Ctrl+Alt+T` 或托盘「解除点击穿透」即可立即恢复。

「设置·数据」面板里可调整体透明度（40–100%，拖动时实时生效）、桌宠缩放（60–140%，实时）、点击穿透开关、置顶层级。所有设置写入 `config/settings.json`，重启后恢复。

快捷指令：`/地图` `/精灵` `/宝物` `/成长` `/配招`（技能搭配）`/帮助` `/小球` `/穿透`（后两条仅悬浮窗模式生效）。

成长分析首屏是「培养结论」：最适合性格（含增减属性与理由）、PVP / PVE 最优努力值（一键套用）、天分资质筛选与换性格道具提示；随后是 30 性格适配排行、六维雷达等佐证分区。所有分区可折叠（状态会记住）；点顶部「📖 展开完整报告」放大成 900×720 大窗通读，再点「↩ 返回悬浮小窗」还原。也可以直接问「邪眼巨魔什么性格好」。

### 培养分析的术语口径（按《洛克王国：世界》手游）

| 手游内叫法 | 本助手中的含义 |
| --- | --- |
| 性格 | 30 种，每种增益一项、减益一项；增益随星级放大，减益固定 -10%。已按游戏面板整理，不再使用页游 25 性格 / 中性性格 |
| 努力值 | 单项 ≤252、总和 ≤510；给出 PVP / PVE 两套分配，可一键套用 |
| 个体值 / 天分 | 天分分「一般般 / 还不错 / 相当好 / 了不起」，取决于资质加成项与性格增益是否重合；助手给出优先资质 |
| 生命 / 物攻 / 物防 / 魔攻 / 魔防 / 速度 | 与游戏内能力面板一致，不再使用 HP / 攻击 / 特攻 / 特防叫法 |
| 残缺魔镜 / 镜面相框 / 适格之钥 / 能力砥石 | 换减益 / 换正负 / 改个体值种类 / 提升个体值 |

性格增减方向与上述道具按公开资料整理；具体评分、种族值、努力值方案仍是**演示推导**，不冒充官方数值。

托盘右键新增「开机自启」（安装版可用、默认关）和「打开设置目录 / 打开程序目录」。设置位置：安装版与绿色版在 `%APPDATA%\roco-world-pet-assistant\config\settings.json`；源码开发模式仍在项目内 `config/settings.json`，重启后恢复。

### 语音提问（离线 Vosk）

- **怎么用**：点输入框左侧的麦克风按钮 → 说一句中文（例如「彼得大道有什么宝箱」）→ 停顿约 1 秒自动结束 → 文字进入对话引擎，和手打字完全一样（会切区域、切面板、出气泡）。再点一下可取消。
- **开启**：「设置·数据」→「语音输入」→「开启语音输入」。模型 `assets/vosk/model.tar.gz` 已随项目附带，首次点麦克风时加载约 1–2 秒，之后常驻复用。
- **完全离线**：识别引擎 `@lichess-org/vosk-browser` + 中文小模型 `vosk-model-small-cn-0.22`（约 44MB，Apache-2.0）。音频只在本机 WebAssembly Worker 内处理，不出网、不上传、不落盘、不需要 API 密钥。来源、许可与 SHA256 见 `assets/vosk/LICENSE-MODEL.txt`。
- **准确率**：中文小模型官方字错率约 17–24%，安静近讲短句可用，远场 / 嘈杂会下降。识别结果会先去掉空格、标点、语气词（Vosk 中文输出形如「彼得 大道 有 什么 宝箱」），再交给对话引擎。
- **防误发**：中间结果只回填输入框、不自动发送；「自动发送」可关，关掉后识别文字留在输入框由你确认；过短、纯语气词、`[unk]` 一律不发。「限定词表」默认关闭，领域外问题交给兜底回复。
- **权限**：主进程只对本应用的 `media` 权限放行。若提示权限被拒，检查 Windows「设置 → 隐私和安全性 → 麦克风」里的总开关、允许应用访问、允许桌面应用访问三项。
- **模型缺失时**：按钮显示「模型未安装」，三大面板与打字对话完全不受影响，不会联网兜底；把 `model.tar.gz` 放回 `assets/vosk/` 并重启即可。

### 对战快照（离线 OCR · 仅悬浮窗）

- **怎么用**：对战中按 `Ctrl+Alt+S`，或切到「对战快照」标签点「立即识别当前屏幕」。桌宠抓取当前屏幕 → 本机 OCR → 识别精灵名 / 血量 / 技能 → 匹配本地图鉴 → 给出属性克制建议，并把结论写进对话区。**只在主动触发时抓屏，不做持续盯屏。**
- **开箱即用**：安装版和绿色版已内置 Python 3.11 运行时与 `rapidocr_onnxruntime`（含 onnxruntime / opencv，内置目录约 380MB），**无需自行安装 Python、无需联网下载依赖**，识别运行时完全离线。高级用户可在设置文件顶层用 `"vision":{"pythonPath":"你的python.exe完整路径"}` 覆盖。
- **源码开发模式**：`npm start` 下使用本功能仍需本机 Python 3 + `pip install rapidocr_onnxruntime`（约 100MB，联网安装一次）；运行时同样离线。内置组件缺失时会给出明确错误，不影响其他功能。
- **合规边界**：只读屏幕像素；不读游戏内存、不模拟键鼠、不联网、不注入进程。图像交给本机 OCR 后不上传、不落盘（除非显式开启调试存图）。
- **准确率**：OCR 识别率受画风、字体、特效、遮挡影响，本机合成对战图测试可正确识别「水泡壳 Lv.54 / HP 128/156 / 光能弹 / 彼得大道」；真实游戏画面不保证，结果标注「演示识别 · 仅供参考」。若识别不到，可看面板底部「原始识别文字」核对。
- **性能**：首次调用含引擎初始化约 3.5 秒，之后每次全屏识别约 2–7 秒（随屏幕文字量变化）；识别期间按钮禁用，防重复触发。

---

## 四、数据来源与替换（**请务必读**）

### 三重「非官方」声明

1. 四份 JSON 顶层都有 `disclaimer` 字段；
2. 界面右上角常驻 **「演示数据 · 非官方」** 徽标；
3. 本文件 + 界面「关于」面板再次声明。

**数据分三层**：

| 层 | 内容 | 准确度 |
|---|---|---|
| 名称骨架 | 区域名（彼得大道 / 王国城堡 / 魔法学院 / 农庄 / 商店西街 / 信仰者村落 / 魔法师之家 / 梦兽之森 / 骷髅森林 / 精灵皇城）、精灵进化链（火花→焰火→火神、水蓝蓝→波波拉→水灵、喵喵→喵呜→魔力猫、迪莫、雪绒鸟→岚鸟、矿晶虫→晶石蜗、治愈兔、板板壳→水泡壳）、「属性限定宝箱」机制与位置描述 | 参考公开资料整理 |
| 数值 | 种族值、成长系数、地图坐标、技能威力、稀有度、刷新时间、奖励 | **全部为演示示意值，不对应游戏内真实数值** |
| 成长公式 | `生命 ≈ (种族值×2 + 个体值 + 努力值/4) × 等级/100 + 等级 + 10`；其余 `≈ (种族值×2 + 个体值 + 努力值/4) × 性格修正 × 等级/100 + 5` | 演示用近似式，性格增益随星级放大、减益固定 -10% |

### 四份数据文件

| 文件 | 顶层字段 |
|---|---|
| `data/areas.json` | `areas[]`: `id / name / aliases / region / level / unlock / summary / map{w,h,bg,zones[]} / points[{type,ref,x,y,label}] / spiritIds[] / treasureIds[] / tips[]` |
| `data/spirits.json` | `elements[] / elementChart{} / natures[] / rules{} / spirits[]`（含 `baseStats / growth / skills[] / recommendBuild / catchAreas[]`） |
| `data/treasures.json` | `categories[] / rarities[] / items[]`（含 `areaId / x,y / requiredElement / contents[] / respawn / collectible`） |
| `data/dialogue.json` | `intents[{id,priority,keywords,reply}] / aliases / emotions / bubbles / proactive[] / commands[]` |

交叉引用（`points[].ref` → 精灵/宝物、`areas[].spiritIds`、`items[].areaId`、`spirits[].evolveTo`）在启动时自动校验，异常会在界面顶部黄条提示但不阻断使用。

### 换成你自己的资料

进入「设置·数据」面板：

- **导出合并包** → `lkw-data.json`（含 4 个 key），或**导出选中**单份文件；
- 直接改 `data/*.json` 后刷新页面（http / 悬浮窗模式立即生效）；
- 或点 **导入 JSON**（可多选）载入你的文件，导入数据优先于外部文件和内联兜底；
- 也可用面板里的**编辑框**直接改 JSON，「校验并应用」立即生效；
- **还原外部数据**清除导入覆盖。

> ⚠️ 用 `file://` 直接双击打开时，改外部 JSON 不会生效（浏览器拦截 fetch），请用本地静态服务或悬浮窗模式。

---

## 五、合规红线

本项目代码层面强制以下边界：

1. 不读游戏内存（不出现 `ReadProcessMemory` / `WriteProcessMemory`）
2. 不自动点击、不模拟键鼠（不出现 `SendInput` / `keybd_event` / `mouse_event`）
3. 不碰账号、不改客户端、不注入游戏进程
4. 不联网抓取、不接任何游戏接口
5. 不接大模型 / 不使用 API 密钥。**画面感知仅限「用户主动触发的屏幕快照 + 本机 OCR」**：用户按 `Ctrl+Alt+S` 或点按钮时才抓屏，图像只在本机 RapidOCR 识别，不上传、不落盘、不读内存、不模拟键鼠；不做持续自动盯屏。此前版本为「不做画面识别」，此项为有意的边界放宽
6. CSP 仅 `'self'` + 内联 + `'wasm-unsafe-eval'`（供本地 WebAssembly 识别使用），`connect-src 'self'` 零远程加载；`contextIsolation:true`、`nodeIntegration:false`
7. 语音音频只在本机处理，不上传、不保存录音文件

数据中不含任何游戏进程名或账号字段。它只是一本「会说话的、能算数的、放在屏幕角上的攻略本」。

---

## 六、已知限制

| 限制 | 说明 / 对策 |
|---|---|
| 全屏独占游戏可能盖住悬浮窗 | 已用 `'screen-saver'` 层级 + 每 5s 重插 + `Ctrl+Alt+P`；建议游戏改用「无边框窗口化」。独占全屏是系统级硬限制 |
| 远程桌面 / 部分显卡下透明失效 | 试 `npm start -- --no-gpu`；Win11 圆角白边已通过 `roundedCorners:false` 规避 |
| 点击穿透是整窗级的 | 默认关闭。开启后仅热区可点、依赖系统转发 mousemove；已加幂等上报 + 250ms 心跳兜底，但快速首击偶尔仍需移动一下鼠标，点不动就 `Ctrl+Alt+T` |
| 收起面板只留 160×156 | 桌宠缩放调到 140% 时立绘可能被裁掉一点，把缩放调回 100% 或展开面板即可 |
| 浏览器预览无穿透 / 置顶 | 属预期，见方式 D |
| 对战快照识别率不稳定 | 内置 Python + RapidOCR；游戏特效字 / 艺术字 / 遮挡会降准确率，仅供参考，原始文字可在面板核对。首次识别含引擎初始化，超时上限 30 秒 |
| 安装包体积较大 | 内置 Python 与 OCR 模型，安装版约 258MB、绿色版约 235MB，解压后约 790MB；这是「开箱即用」的代价 |
| 全屏独占游戏遮挡桌宠时无法快照 | 快照抓的是整个屏幕不受遮挡影响，但看不到识别结果；建议游戏改「无边框窗口化」 |
| 演示数据不是官方数值 | 见第四节，可随时替换 |
| 离线中文识别准确率有限 | 小模型 CER 约 17–24%；识别不准时关掉「自动发送」，手改后按发送；远场 / 嘈杂建议改用文字输入 |
| 语音仅在悬浮窗模式可用 | 浏览器预览不注入 Vosk（web 模式短路），麦克风按钮标注「仅悬浮窗可用」；这是为避开 `file://` 下 Worker / WASM 的 CORS 限制 |
| 首次加载模型约 1–2 秒 | 44MB 模型在 Web Worker 内加载并解压，不卡界面；之后常驻复用 |

---

## 七、故障排查（黑屏 / 白屏 / 找不到窗口）

1. 看启动终端有没有 `Uncaught Exception` 或 `Not allowed to load local resource`；
2. `npm start -- --devtools` 打开控制台，多数是 JSON 路径或解析失败；
3. 校验四份数据：`node -e "['areas','spirits','treasures','dialogue'].forEach(n=>JSON.parse(require('fs').readFileSync('data/'+n+'.json','utf8')))"`；
4. 确认 `main.js` 里 `transparent:true` 与 `backgroundColor:'#00000000'` 同时存在，且 `html / body / #pet-root` 均为透明（任一层白底即白屏）；
5. 黑底 → `--no-gpu` 兼容模式，检查显卡驱动 / 是否 RDP 会话；
6. 仅边缘白边 → 确认 `roundedCorners:false`；
7. 窗口完全不出现 → 检查 `showInactive()`、`skipTaskbar:true` 下去**托盘**找、坐标是否落在屏幕外 → 托盘「重置窗口位置」；
8. **按钮点不动 / 收不起来** → 十有八九是点击穿透开着：`Ctrl+Alt+T` 或托盘「解除点击穿透」；或在「设置·数据」关掉穿透。收起态按钮是 ＋，提示写「展开面板」，别再找「收起面板」；
8b. 想不点按钮就收起 → `Ctrl+Alt+H`（穿透态同样有效）或托盘「展开 / 收起面板」；
9. 启动即报 `Cannot read properties of undefined (reading 'requestSingleInstanceLock')` → 环境里残留了 `ELECTRON_RUN_AS_NODE`，用 `npm start`（走 `start.js`）即可，别直接 `electron .`；
10. `npm start` 卡在 `Downloading Electron binary...` → 二进制没下下来，用镜像显式安装：
    `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js`。
11. 麦克风按钮显示「模型未安装」 → 确认 `assets/vosk/model.tar.gz` 存在（约 44MB）；缺失时放回该文件并重启，其它功能不受影响；
12. 提示「麦克风权限被拒」 → Windows「隐私和安全性 → 麦克风」三项全开，并确认设备管理器里有录音设备；`NotFoundError` 表示没有麦克风；
13. 语音识别不准 / 发错指令 → 关掉「自动发送」，识别文字会留在输入框供修改；也可调低「静音阈值」或调长「断句静音」；
14. 控制台出现 `Refused to compile or instantiate WebAssembly module` → CSP 缺 `'wasm-unsafe-eval'`，检查 `index.html` 第 6 行；
15. 白屏并报 `Not allowed to load local resource` → 悬浮窗必须通过 `app://local/index.html` 加载（`main.js` 的 `protocol.handle`），不要改回 `loadFile` 后直接引用 wasm / 模型；
16. 对战快照提示「内置 OCR 组件不可用」→ 安装包缺少 `resources/python/`，请重新运行安装程序修复；源码模式请确认本机 Python 3 + RapidOCR 已安装；
17. 安装版设置没有保存 → 设置不在安装目录而在 `%APPDATA%\roco-world-pet-assistant\config\settings.json`；托盘「打开设置目录」可直接定位。

---

## 八、文件结构

```
洛克王国助手/
├── index.html          唯一前端（内联 CSS / SVG 桌宠 / JS + 内联兜底数据）→ 打包后 resources/index.html
├── main.js             Electron 主进程（app:// 本地协议 / 透明窗 / 三态尺寸 / 穿透 / 麦克风权限 / 托盘 / 快捷键 / 路径分层）
├── preload.js          contextBridge 白名单桥（含语音状态查询）
├── start.js            开发启动器（清除宿主 ELECTRON_RUN_AS_NODE，透传参数）
├── package.json        含 electron-builder 打包配置（build 字段）
├── README.md
├── build/              打包资源（不进 asar）
│   ├── icon.ico        多尺寸程序图标（make_icon.py 生成，原创非游戏素材）
│   ├── make_icon.py    图标生成脚本
│   ├── installer.nsh   NSIS 卸载清理（开机自启注册表项）
│   ├── requirements.txt 内置 OCR 依赖锁版本
│   └── python/         内置 Python 运行时 + RapidOCR（约 380MB，extraResources → resources/python）
├── assets/vosk/        离线语音资源（约 44MB，extraResources → resources/assets/vosk）
│   ├── model.tar.gz    中文小模型（Apache-2.0，来源见 LICENSE-MODEL.txt）
│   ├── vosk.wasm.js / vosk.worker.js / vosk.wasm   识别引擎（ESM + WebAssembly）
│   ├── voice-worklet.js   麦克风采集 AudioWorklet
│   └── LICENSE-MODEL.txt  来源、许可与 SHA256
├── data/               extraResources → resources/data
│   ├── areas.json      区域与地图点位
│   ├── spirits.json    精灵图鉴与成长
│   ├── treasures.json  宝物 / 采集点分布
│   └── dialogue.json   对话规则与主动播报
├── tools/              开发期脚本（非运行时必需）
│   ├── check-data.js        数据引用 / 坐标 / 克制表 / profile 结构校验
│   ├── gen-nature-scores.js 手游 30 性格 × 332 精灵 = 9960 条评分生成与 --check
│   ├── migrate-world-terms.js 页游术语 → 手游术语的一次性迁移（幂等）
│   ├── expand-spirits.js    把 build/spirits_research.json 的图鉴名录合并进 spirits.json（幂等去重）
│   ├── gen-growth-profiles.js 332 只精灵多维度攻略 profile 生成 / --check（s19 为精修样板）
│   ├── sync-fallback.js     把 data/*.json 同步进 index.html 内联兜底
│   └── vision/ocr_capture.py    对战快照：抓屏 + RapidOCR + 本地图鉴匹配（extraResources → resources/tools/vision）
├── config/
│   ├── settings.json       开发态唯一持久化
│   └── settings.seed.json  打包用脱敏初始配置（→ resources/config/settings.seed.json）
└── dist/               构建产物：安装版 / 绿色版 exe（不在源码管理内）
```

浏览器模式下不写 `config/settings.json`，改用 `localStorage` 的 `lkw.pet.settings.v1`（差异由前端 `DataStore` 屏蔽）。打包版写在 `%APPDATA%\roco-world-pet-assistant\config\settings.json`。

---

## 九、构建软件（开发者）

```bash
npm install                     # 首次安装 electron + electron-builder
npm run dist:win                # 一次产出 NSIS 安装版 + portable 绿色版，输出在 dist/
npm run dist:dir                # 只解包检查，不生成安装包
```

国内网络慢时设镜像：

```bash
# Git Bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ npm install

# PowerShell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
npm install
```

内置 OCR 运行时放在 `build/python/`（构建期联网准备一次，之后打包全程离线）：

```bash
# 解包 python-build-standalone cpython-3.11 x64 install_only 到 build/python/，
# 使其下直接有 python.exe，然后：
build/python/python.exe -m pip install -r build/requirements.txt
```

打包后 `resources/` 下应有 `index.html / assets/vosk / data / tools/vision / python / config/settings.seed.json`；`app.asar` 内只有 `main.js / preload.js / package.json`。程序图标运行 `python build/make_icon.py` 可重新生成。
