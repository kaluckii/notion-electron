const {
  app,
  BrowserWindow,
  WebContentsView,
  session,
  ipcMain,
  Menu,
  Tray,
  nativeImage,
} = require('electron');
const path = require('path');

let win;
let view;
let tray;

const EXT_PATH = app.isPackaged
  ? path.join(process.resourcesPath, 'extension')
  : path.join(__dirname, '../extension');
  const ICON_PATH = app.isPackaged
  ? path.join(process.resourcesPath, 'notion.ico')
  : path.join(__dirname, '../notion.ico');

// ——— 🔐 Prevent Multiple Instances ———
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  // ——— App Entry ———
  app.commandLine.appendSwitch('disable-site-isolation-trials');
  app.commandLine.appendSwitch('disable-features', 'OutOfBlinkCors');
  app.commandLine.appendSwitch('disable-web-security');

  app.whenReady().then(initApp).catch(console.error);
}

async function initApp() {
  await loadExtension();
  createMainWindow();
  await createEmbeddedView();
  setupTray();
  setupIpc();
}

// ——— Extensions ———

async function loadExtension() {
  try {
    console.log('Loading extension from:', EXT_PATH);
    const extension = await session.defaultSession.loadExtension(EXT_PATH, {
      allowFileAccess: true,
    });
    console.log(`Extension loaded: ${extension.name}`);
  } catch (err) {
    console.error('Failed to load extension:', err);
  }
}

// ——— Main Window ———

function createMainWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    frame: false,
    roundedCorners: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#080808',
    icon: ICON_PATH,
    webPreferences: {
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // remove default menus
  win.setMenu(null);
  Menu.setApplicationMenu(null);

  // load your UI chrome
  win.loadFile(path.join(__dirname, '../renderer.html'));
  win.maximize();

  // minimize to tray logic
  win.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      win.hide();
    }
  });
}

// ——— Embedded Notion (replaces deprecated BrowserView) ———

async function createEmbeddedView() {
  // 1) instantiate a WebContentsView instead of BrowserView
  view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
    },
  });

  // 2) add it into the window’s contentView (BrowserWindow inherits this from BaseWindow) :contentReference[oaicite:0]{index=0}
  win.contentView.addChildView(view);

  // 3) manage its bounds yourself (replaces view.setAutoResize) :contentReference[oaicite:1]{index=1}
  const resize = () => {
    const [w, h] = win.getContentSize();
    view.setBounds({ x: 0, y: 32, width: w, height: h - 32 });
  };
  resize();
  win.on('resize', resize);

  await view.webContents.loadURL('https://www.notion.so');
}

// ——— Tray Menu ———

function setupTray() {
  tray = new Tray(nativeImage.createFromPath(ICON_PATH));
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Show', click: () => win.show() },
    {
      label: 'Exit',
      click: () => {
        app.isQuiting = true;
        app.quit();
      },
    },
  ]);
  tray.setToolTip('Notion');
  tray.setContextMenu(contextMenu);
  tray.on('click', () => (win.isVisible() ? win.hide() : win.show()));
}

// ——— IPC ———

function setupIpc() {
  ipcMain.on('window:minimize', () => win.minimize());
  ipcMain.on('window:maximize', () =>
    win.isMaximized() ? win.unmaximize() : win.maximize()
  );
  ipcMain.on('window:close', () => win.close());
}
