/* 启动器
   某些 Electron 宿主（如 WorkBuddy 桌面端）会在环境里设置 ELECTRON_RUN_AS_NODE=1，
   这会让 electron.exe 退化成纯 Node 进程，导致主进程中 require('electron') 返回
   可执行文件路径字符串而非模块对象（app / BrowserWindow 均为 undefined）。
   这里显式清除该变量后再拉起真正的 Electron，同时透传 --devtools / --no-gpu 等参数。 */
'use strict';
const { spawn } = require('child_process');
const electron = require('electron');

const env = Object.assign({}, process.env);
delete env.ELECTRON_RUN_AS_NODE;

const args = ['.'].concat(process.argv.slice(2));
const child = spawn(electron, args, { env, stdio: 'inherit', windowsHide: false });
child.on('close', code => process.exit(code == null ? 1 : code));
child.on('error', err => { console.error('启动 Electron 失败:', err.message); process.exit(1); });
