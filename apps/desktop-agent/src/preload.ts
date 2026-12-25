const { contextBridge, ipcRenderer } = require('electron');

// Secure bridge between the (isolated, node-integration-off) renderer and the main process.
// The renderer can only touch exactly what we expose here as `window.quazlink` — it can no
// longer `require('electron')` or reach Node/`shell` directly. Keep this surface minimal.
contextBridge.exposeInMainWorld('quazlink', {
  // ── fire-and-forget commands ──────────────────────────────────────────────
  closeWindow: () => ipcRenderer.send('close-window'),
  toggleKeepAwake: (enabled: boolean) => ipcRenderer.send('toggle-keep-awake', Boolean(enabled)),
  toggleShowBrowser: (enabled: boolean) => ipcRenderer.send('toggle-show-browser', Boolean(enabled)),
  toggleKeepSession: (enabled: boolean) => ipcRenderer.send('toggle-keep-session', Boolean(enabled)),
  toggleAutoLaunch: (enabled: boolean) => ipcRenderer.send('toggle-auto-launch', Boolean(enabled)),
  toggleAutoUpdate: (enabled: boolean) => ipcRenderer.send('toggle-auto-update', Boolean(enabled)),
  pairDevice: (code: string) => ipcRenderer.send('pair-device', code),
  unpairDevice: () => ipcRenderer.send('unpair-device'),
  getState: () => ipcRenderer.send('get-state'),
  // `shell` is not reachable from a bridged renderer, so route external opens through main,
  // where the URL is validated against an https + known-host allowlist before opening.
  openExternal: (url: string) => ipcRenderer.send('open-external', url),

  // ── main → renderer events ────────────────────────────────────────────────
  // Delivers { status, info, config }. We wrap the listener so the raw IpcRendererEvent
  // (which can carry sender internals) never leaks into page scripts.
  onStatusUpdated: (cb: (data: any) => void) =>
    ipcRenderer.on('status-updated', (_event: any, data: any) => cb(data)),
  onTerminalLog: (cb: (data: { message: string; type?: string }) => void) =>
    ipcRenderer.on('terminal-log', (_event: any, data: any) => cb(data)),

  // ── in-app updater APIs ──────────────────────────────────────────────────
  checkUpdate: () => ipcRenderer.invoke('check-update'),
  startUpdate: () => ipcRenderer.send('start-update'),
  onUpdateProgress: (cb: (data: { percent: number; downloadedMB: string; totalMB: string }) => void) =>
    ipcRenderer.on('update-progress', (_event: any, data: any) => cb(data)),
  onUpdateAvailable: (cb: (data: any) => void) =>
    ipcRenderer.on('update-available', (_event: any, data: any) => cb(data)),
  onUpdateError: (cb: (data: { error: string }) => void) =>
    ipcRenderer.on('update-error', (_event: any, data: any) => cb(data)),
});
