/* 极薄的 contextBridge：渲染进程只拿到白名单方法，拿不到 Node / ipcRenderer */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('petAPI', {
  isShell: true,
  getSettings: () => ipcRenderer.invoke('pet:get-settings'),
  saveSettings: (s) => ipcRenderer.invoke('pet:save-settings', s),
  readData: (name) => ipcRenderer.invoke('pet:read-data', name),
  voiceModelStatus: () => ipcRenderer.invoke('pet:voice-model-status'),
  voiceAsset: (rel) => ipcRenderer.invoke('pet:voice-asset', rel),
  voicePermission: () => ipcRenderer.invoke('pet:voice-permission'),
  visionCapture: (opts) => ipcRenderer.invoke('pet:vision-capture', opts),

  setHit: (hit) => ipcRenderer.send('pet:set-hit', hit),
  dragTo: (x, y) => ipcRenderer.send('pet:drag-to', x, y),
  setClickThrough: (v) => ipcRenderer.send('pet:set-click-through', v),
  setFocusable: (v) => ipcRenderer.send('pet:set-focusable', v),
  setMini: (v) => ipcRenderer.send('pet:set-mini', v),
  setCollapsed: (v) => ipcRenderer.send('pet:set-collapsed', v),
  setTopLevel: (v) => ipcRenderer.send('pet:set-top-level', v),
  setReportMode: (v) => ipcRenderer.send('pet:set-report-mode', v),
  resetPosition: () => ipcRenderer.send('pet:reset-position'),
  moveTop: () => ipcRenderer.send('pet:move-top'),
  quit: () => ipcRenderer.send('pet:quit'),

  onAction: (cb) => ipcRenderer.on('pet:action', (_, a) => cb(a))
});
