const { app, BrowserWindow } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');
const { createAppIcon } = require('./electron/icon');

let mainWindow;
let serverProcess;
let appPort = 3000;

const checkServer = () => {
  return new Promise((resolve) => {
    const req = http.get('http://localhost:3000', (res) => {
      let body = '';

      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });

      res.on('end', () => {
        resolve(res.statusCode === 200 && body.includes('Alpaca Trading Dashboard'));
      });
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => { req.destroy(); resolve(false); });
  });
};

const getDashboardUrl = () => `http://localhost:${appPort}`;

const startServer = () => {
  return new Promise((resolve, reject) => {
    serverProcess = spawn('node', ['server.js'], {
      cwd: app.getAppPath(),
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let resolved = false;
    serverProcess.stdout.on('data', (data) => {
      const line = data.toString();
      process.stdout.write('[Electron] ' + line);
      const match = line.match(/Running on http:\/\/localhost:(\d+)/);
      if (match && !resolved) {
        resolved = true;
        appPort = Number.parseInt(match[1], 10);
        resolve(appPort);
      }
    });

    serverProcess.stderr.on('data', (data) => {
      process.stderr.write('[Electron Server Error] ' + data.toString());
    });

    serverProcess.on('exit', (code) => {
      if (!resolved && code !== 0) {
        reject(new Error(`Server exited with code ${code}`));
      }
    });

    setTimeout(() => {
      if (serverProcess && !serverProcess.killed && !resolved) reject(new Error('Server timeout'));
    }, 15000);
  });
};

const createWindow = async () => {
  const serverRunning = await checkServer();
  if (!serverRunning) {
    console.log('[Electron] Starting server...');
    await startServer();
  } else {
    console.log('[Electron] Server already running on port 3000');
    appPort = 3000;
  }

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#0f1419',
    icon: createAppIcon(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadURL(getDashboardUrl());
  mainWindow.setMenuBarVisibility(false);
  mainWindow.setTitle('Alpaca Trading Dashboard');
};

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (serverProcess) serverProcess.kill();
  app.quit();
});

app.on('before-quit', () => {
  if (serverProcess) serverProcess.kill();
});
