const {app, BrowserWindow, shell, dialog} = require('electron');
const path = require('path');

// Default to the hosted HTTPS backend so server-side Gemini keys are never bundled in the .exe.
// Override with DIFFGUARD_APP_URL if you self-host or publish to a custom domain.
const APP_URL =
  process.env.DIFFGUARD_APP_URL ||
  'https://ais-pre-sbhlixc3calzuyf3snmril-719302806088.asia-east1.run.app';

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: 'DiffGuard',
    backgroundColor: '#090C12',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links safely in the user's default browser
  win.webContents.setWindowOpenHandler(({url}) => {
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return {action: 'deny'};
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const allowedOrigin = new URL(APP_URL).origin;
      if (new URL(targetUrl).origin !== allowedOrigin && isSafeExternalUrl(targetUrl)) {
        event.preventDefault();
        shell.openExternal(targetUrl);
      }
    } catch {
      event.preventDefault();
    }
  });

  win.loadURL(APP_URL).catch((err) => {
    dialog.showErrorBox(
      'Unable to load DiffGuard',
      `Please check your internet connection and try again.\n\n${err.message}`,
    );
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
