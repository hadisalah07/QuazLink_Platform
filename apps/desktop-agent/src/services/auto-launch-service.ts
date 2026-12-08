import { app } from 'electron';
import { execFileSync } from 'child_process';

const WIN_RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
// Must match Electron's native Windows login-item registry value name (`electron.app.${app.name}`)
// so Electron's getLoginItemSettings() and Task Manager StartupApproved stay 100% in sync with NSIS!
const REG_VALUE_NAME = 'electron.app.quazlink-desktop-runner';
const LEGACY_REG_NAMES = ['quazlink-desktop-runner', 'QuazLink Runner', 'QuazLink Desktop Runner'];
const STARTUP_ARGS = ['--hidden'];

export interface AutoLaunchStatus {
  enabled: boolean;
  registeredInOs: boolean;
  disabledByTaskManager: boolean;
  command?: string;
}

type LogFn = (msg: string) => void;

function buildWindowsCommand(execPath: string): string {
  return `"${execPath}" ${STARTUP_ARGS.join(' ')}`;
}

function queryWindowsRunValue(valueName: string): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const output = execFileSync('reg', ['query', WIN_RUN_KEY, '/v', valueName], {
      encoding: 'utf-8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const match = output.match(/REG_SZ\s+(.+)/i);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function setWindowsRunValue(valueName: string, command: string): boolean {
  if (process.platform !== 'win32') return false;
  try {
    execFileSync('reg', ['add', WIN_RUN_KEY, '/v', valueName, '/t', 'REG_SZ', '/d', command, '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

function deleteWindowsRunValue(valueName: string): void {
  if (process.platform !== 'win32') return;
  try {
    execFileSync('reg', ['delete', WIN_RUN_KEY, '/v', valueName, '/f'], {
      windowsHide: true,
      stdio: 'ignore',
    });
  } catch {
    // Entry did not exist — ignore
  }
}

/**
 * Inspects OS auto-launch state using matching `path` and `args` (required by Electron on Windows
 * whenever startup args like `--hidden` are passed, otherwise getLoginItemSettings() returns false).
 */
export function getAutoLaunchStatus(log: LogFn = () => {}): AutoLaunchStatus {
  try {
    if (!app.isPackaged) {
      return {
        enabled: false,
        registeredInOs: false,
        disabledByTaskManager: false,
      };
    }

    const queryOptions = {
      path: process.execPath,
      args: STARTUP_ARGS,
    };
    const osSettings = app.getLoginItemSettings(queryOptions);

    let regCmd: string | null = null;
    if (process.platform === 'win32') {
      regCmd = queryWindowsRunValue(REG_VALUE_NAME);
    }

    const registeredInOs = Boolean(osSettings.openAtLogin || regCmd);
    const executableWillLaunch =
      typeof osSettings.executableWillLaunchAtLogin === 'boolean'
        ? osSettings.executableWillLaunchAtLogin
        : osSettings.openAtLogin;

    // Only flag Task Manager disable when Electron's own native entry is registered AND Windows blocked it
    const disabledByTaskManager =
      process.platform === 'win32' && Boolean(osSettings.openAtLogin) && !executableWillLaunch;

    return {
      enabled: registeredInOs && !disabledByTaskManager,
      registeredInOs,
      disabledByTaskManager,
      command: regCmd || buildWindowsCommand(process.execPath),
    };
  } catch (err: any) {
    log(`⚠️ [AutoLaunch] Status query error: ${err?.message || err}`);
    return {
      enabled: false,
      registeredInOs: false,
      disabledByTaskManager: false,
    };
  }
}

/**
 * Enables or disables OS startup registration cleanly (Electron LoginItem + Windows HKCU Run fallback).
 * Launches silently with `--hidden` so the runner boots straight into the System Tray.
 */
export function applyAutoLaunchSetting(enabled: boolean, log: LogFn = () => {}): AutoLaunchStatus {
  try {
    if (!app.isPackaged) {
      log(`ℹ️ [AutoLaunch] Skipping OS registry mutation in unpacked dev mode (desired=${enabled})`);
      return {
        enabled,
        registeredInOs: false,
        disabledByTaskManager: false,
      };
    }

    const settings: Electron.Settings = {
      openAtLogin: enabled,
      path: process.execPath,
      args: STARTUP_ARGS,
      enabled,
    };

    app.setLoginItemSettings(settings);

    // Clean up any legacy duplicate registry entries on Windows and ensure exact HKCU\Run consistency
    if (process.platform === 'win32') {
      for (const legacyName of LEGACY_REG_NAMES) {
        deleteWindowsRunValue(legacyName);
      }

      if (enabled) {
        const expectedCmd = buildWindowsCommand(process.execPath);
        const currentReg = queryWindowsRunValue(REG_VALUE_NAME);
        if (!currentReg || currentReg.toLowerCase() !== expectedCmd.toLowerCase()) {
          setWindowsRunValue(REG_VALUE_NAME, expectedCmd);
        }
      } else {
        deleteWindowsRunValue(REG_VALUE_NAME);
      }
    }

    const verified = getAutoLaunchStatus(log);
    log(
      `🚀 [AutoLaunch] Set openAtLogin=${enabled} | registeredInOs=${verified.registeredInOs} | disabledByTaskManager=${verified.disabledByTaskManager} | args=${JSON.stringify(STARTUP_ARGS)}`
    );
    return verified;
  } catch (err: any) {
    log(`❌ [AutoLaunch] Failed to apply auto-launch (${enabled}): ${err?.message || err}`);
    return {
      enabled: false,
      registeredInOs: false,
      disabledByTaskManager: false,
    };
  }
}
