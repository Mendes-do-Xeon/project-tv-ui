const http = require('http');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { WebSocketServer, WebSocket } = require('ws');
const QRCode = require('qrcode');

const PORT = 3740;
const CDP_PORT = 9229;
const NO_LAUNCH = process.argv.includes('--no-launch');
const EMBEDDED = process.argv.includes('--embedded');
const DATA_DIR = path.join(process.env.LOCALAPPDATA || __dirname, 'ProjectTVUI');
fs.mkdirSync(DATA_DIR, { recursive: true });
const PROFILE_DIR = path.join(DATA_DIR, 'tv-profile');
const PUBLIC_DIR = path.join(__dirname, 'public');
const APPS_FILE = path.join(DATA_DIR, 'apps.json');
const TV_NAV_SCRIPT = fs.readFileSync(path.join(PUBLIC_DIR, 'tv-nav.js'), 'utf8');

const YOUTUBE_TV_UA =
  'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.0 TV Safari/537.36';

const DEFAULT_APPS = [
  {
    id: 'netflix',
    name: 'Netflix',
    subtitle: 'Séries, filmes e originais em 4K HDR',
    url: 'https://www.netflix.com/browse',
    mode: 'spatial',
    accent: '#E50914',
    circleBg: '#ffffff',
    logo: '/logos/netflix.svg'
  },
  {
    id: 'youtube',
    name: 'YouTube',
    subtitle: 'YouTube Smart TV Oficial',
    url: 'https://www.youtube.com/tv#',
    mode: 'youtube-tv',
    accent: '#FF0000',
    circleBg: '#ffffff',
    logo: '/logos/youtube.svg'
  },
  {
    id: 'disney',
    name: 'Disney+',
    subtitle: 'Disney, Pixar, Marvel, Star Wars e National Geographic',
    url: 'https://www.disneyplus.com/home',
    mode: 'spatial',
    accent: '#0063E5',
    circleBg: 'linear-gradient(135deg, #062863 0%, #0d5bb5 100%)',
    logo: '/logos/disney.svg',
    invertLogo: true
  },
  {
    id: 'prime',
    name: 'Prime Video',
    subtitle: 'Amazon Originals e Cinema',
    url: 'https://www.primevideo.com',
    mode: 'spatial',
    accent: '#00A8E1',
    circleBg: '#00A8E1',
    logo: '/logos/prime.svg',
    invertLogo: true
  },
  {
    id: 'max',
    name: 'Max',
    subtitle: 'HBO, Warner Bros. e Séries Aclamadas',
    url: 'https://play.max.com',
    mode: 'spatial',
    accent: '#5865F2',
    circleBg: '#0a0d18',
    logo: '/logos/max.svg'
  },
  {
    id: 'spotify',
    name: 'Spotify',
    subtitle: 'Músicas e Podcasts na TV',
    url: 'https://open.spotify.com',
    mode: 'spatial',
    accent: '#1DB954',
    circleBg: '#121212',
    logo: '/logos/spotify.svg'
  }
];

function loadApps() {
  try {
    if (fs.existsSync(APPS_FILE)) {
      const custom = JSON.parse(fs.readFileSync(APPS_FILE, 'utf8'));
      if (Array.isArray(custom) && custom.length) return custom;
    }
  } catch {}
  return DEFAULT_APPS.slice();
}

function saveApps(list) {
  fs.writeFileSync(APPS_FILE, JSON.stringify(list, null, 2), 'utf8');
}

let APPS = loadApps();

function getLocalIP() {
  const nets = os.networkInterfaces();
  const list = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        list.push({ name, address: net.address });
      }
    }
  }
  const wifi = list.find(x => /wi-?fi|wlan/i.test(x.name));
  if (wifi) return wifi.address;
  const lan = list.find(x => x.address.startsWith('192.168.'));
  if (lan) return lan.address;
  return (list[0] && list[0].address) || '127.0.0.1';
}

function findBrowser() {
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')
  ];
  return candidates.find(p => p && fs.existsSync(p)) || null;
}

// Persistent low-latency Windows input & audio bridge
let winBridge = null;
function startWinBridge() {
  if (winBridge) return;
  winBridge = spawn(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'win-input.ps1')],
    { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
  );
  winBridge.on('exit', () => { winBridge = null; });
}
function sendWinCmd(line) {
  if (!winBridge || !winBridge.stdin.writable) startWinBridge();
  try { winBridge.stdin.write(line + '\n'); } catch {}
}
startWinBridge();

// CDP Controller for Native WebView2 (ProjectTVUI.exe) or Edge fallback
let tvProc = null;
let cdpWs = null;
let cdpId = 1;
let defaultUA = '';
const state = {
  tvOpen: EMBEDDED,
  currentApp: 'home',
  currentAppName: 'Início',
  remoteCount: 0,
  localIP: getLocalIP(),
  port: PORT
};

function cdpSend(method, params = {}) {
  return new Promise((resolve) => {
    if (!cdpWs || cdpWs.readyState !== WebSocket.OPEN) return resolve(null);
    const id = cdpId++;
    const onMsg = (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.id === id) {
          cdpWs.off('message', onMsg);
          resolve(msg.result || null);
        }
      } catch {}
    };
    cdpWs.on('message', onMsg);
    cdpWs.send(JSON.stringify({ id, method, params }));
    setTimeout(() => {
      cdpWs && cdpWs.off('message', onMsg);
      resolve(null);
    }, 3000);
  });
}

async function connectCDP(retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        if (cdpWs) { try { cdpWs.close(); } catch {} }
        await new Promise((resolve, reject) => {
          const ws = new WebSocket(page.webSocketDebuggerUrl);
          ws.on('open', async () => {
            cdpWs = ws;
            state.tvOpen = true;
            await cdpSend('Page.enable');
            await cdpSend('Runtime.enable');
            const uaRes = await cdpSend('Runtime.evaluate', { expression: 'navigator.userAgent', returnByValue: true });
            if (uaRes && uaRes.result && uaRes.result.value && !defaultUA) {
              defaultUA = uaRes.result.value;
            }
            await cdpSend('Page.addScriptToEvaluateOnNewDocument', { source: TV_NAV_SCRIPT });
            broadcastState();
            resolve();
          });
          ws.on('close', () => {
            if (cdpWs === ws) {
              cdpWs = null;
              if (!EMBEDDED) {
                state.tvOpen = false;
                state.currentApp = 'closed';
                state.currentAppName = 'TV Fechada';
                broadcastState();
              } else {
                setTimeout(() => connectCDP(15), 1000);
              }
            }
          });
          ws.on('error', reject);
        });
        return true;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
  return false;
}

async function ensureCDP() {
  if (cdpWs && cdpWs.readyState === WebSocket.OPEN) return true;
  if (EMBEDDED) return connectCDP(15);
  return launchTVWindow();
}

async function launchTVWindow() {
  if (EMBEDDED) return connectCDP(20);
  if (cdpWs && cdpWs.readyState === WebSocket.OPEN) {
    await goHome();
    return true;
  }
  const exePath = path.join(__dirname, 'ProjectTVUI.exe');
  if (fs.existsSync(exePath)) {
    tvProc = spawn(exePath, [], { detached: true, stdio: 'ignore' });
    tvProc.unref();
    return connectCDP(30);
  }
  const browser = findBrowser();
  if (!browser) return false;
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
  const args = [
    `--app=http://127.0.0.1:${PORT}/tv`,
    '--start-fullscreen',
    `--user-data-dir=${PROFILE_DIR}`,
    `--remote-debugging-port=${CDP_PORT}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=msEdgeSidebarV2',
    '--autoplay-policy=no-user-gesture-required'
  ];
  tvProc = spawn(browser, args, { detached: false, stdio: 'ignore' });
  tvProc.on('exit', () => {
    tvProc = null;
    state.tvOpen = false;
    state.currentApp = 'closed';
    state.currentAppName = 'TV Fechada';
    broadcastState();
  });
  state.currentApp = 'home';
  state.currentAppName = 'Início';
  const ok = await connectCDP(30);
  broadcastState();
  return ok;
}

async function closeTVWindow() {
  if (EMBEDDED && cdpWs && cdpWs.readyState === WebSocket.OPEN) {
    await cdpSend('Runtime.evaluate', { expression: 'window.close()' });
    return;
  }
  if (cdpWs && cdpWs.readyState === WebSocket.OPEN) {
    await cdpSend('Browser.close');
  }
  if (tvProc) {
    try { tvProc.kill(); } catch {}
    tvProc = null;
  }
  state.tvOpen = false;
  state.currentApp = 'closed';
  state.currentAppName = 'TV Fechada';
  broadcastState();
}

async function goHome() {
  await ensureCDP();
  if (defaultUA) {
    await cdpSend('Emulation.setUserAgentOverride', { userAgent: defaultUA });
  }
  state.currentApp = 'home';
  state.currentAppName = 'Início';
  await cdpSend('Page.navigate', { url: `http://127.0.0.1:${PORT}/tv` });
  broadcastState();
}

async function openUrl(url, mode = 'spatial', label = 'App', appId = 'custom') {
  await ensureCDP();
  if (mode === 'youtube-tv') {
    await cdpSend('Emulation.setUserAgentOverride', {
      userAgent: YOUTUBE_TV_UA,
      platform: 'Linux'
    });
  } else if (defaultUA) {
    await cdpSend('Emulation.setUserAgentOverride', { userAgent: defaultUA });
  }
  state.currentApp = appId;
  state.currentAppName = label;
  await cdpSend('Page.navigate', { url });
  setTimeout(() => {
    cdpSend('Runtime.evaluate', { expression: TV_NAV_SCRIPT });
  }, 1600);
  broadcastState();
}

async function openApp(appId) {
  const app = APPS.find(a => a.id === appId);
  if (!app) return;
  await openUrl(app.url, app.mode, app.name, app.id);
}

const KEY_MAP = {
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  ok: { key: 'Enter', code: 'Enter', keyCode: 13 },
  back: { key: 'Escape', code: 'Escape', keyCode: 27 },
  play_pause: { key: ' ', code: 'Space', keyCode: 32 },
  rewind: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  forward: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }
};

async function dispatchCDPKey(action) {
  const k = KEY_MAP[action];
  if (!k) return;
  await cdpSend('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: k.key,
    code: k.code,
    windowsVirtualKeyCode: k.keyCode,
    nativeVirtualKeyCode: k.keyCode
  });
  await cdpSend('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: k.key,
    code: k.code,
    windowsVirtualKeyCode: k.keyCode,
    nativeVirtualKeyCode: k.keyCode
  });
}

async function handleVoiceCommand(rawText) {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!lower) return;

  if (lower.includes('aumentar volume') || lower.includes('sobe o volume') || lower.includes('mais volume')) return sendWinCmd('VOL_UP');
  if (lower.includes('diminuir volume') || lower.includes('abaixar volume') || lower.includes('menos volume')) return sendWinCmd('VOL_DOWN');
  if (lower.includes('mudo') || lower.includes('silenciar')) return sendWinCmd('VOL_MUTE');
  if (lower === 'home' || lower.includes('inicio') || lower.includes('tela inicial')) return goHome();
  if (lower === 'sair' || lower.includes('fechar tv')) return closeTVWindow();
  if (lower === 'pausar' || lower === 'pause' || lower === 'play' || lower.includes('continuar')) {
    return handleRemoteCommand({ cmd: 'play_pause' });
  }
  if (lower === 'voltar') return handleRemoteCommand({ cmd: 'back' });

  const ytMatch = lower.match(/youtube.*?(?:no canal d[oa]|canal d[oa]|pesquisar|buscar|coloca|ver|assistir)\s+(.+)/i)
    || lower.match(/(?:pesquisar|buscar|procurar)\s+(.+?)\s+no youtube/i);
  if (ytMatch && ytMatch[1]) {
    const q = ytMatch[1].trim();
    return openUrl(`https://www.youtube.com/tv#/search?q=${encodeURIComponent(q)}`, 'youtube-tv', `YouTube • ${q}`, 'youtube');
  }

  const nfMatch = lower.match(/netflix.*?(?:pesquisar|buscar|assistir|ver|coloca)\s+(.+)/i)
    || lower.match(/(?:pesquisar|buscar|assistir|ver)\s+(.+?)\s+na netflix/i);
  if (nfMatch && nfMatch[1]) {
    const q = nfMatch[1].trim();
    return openUrl(`https://www.netflix.com/search?q=${encodeURIComponent(q)}`, 'spatial', `Netflix • ${q}`, 'netflix');
  }

  const spMatch = lower.match(/spotify.*?(?:tocar|pesquisar|buscar|ouvir)\s+(.+)/i);
  if (spMatch && spMatch[1]) {
    const q = spMatch[1].trim();
    return openUrl(`https://open.spotify.com/search/${encodeURIComponent(q)}`, 'spatial', `Spotify • ${q}`, 'spotify');
  }

  for (const app of APPS) {
    if (lower.includes(app.id) || lower.includes(app.name.toLowerCase())) {
      return openApp(app.id);
    }
  }
  if (lower.includes('hbo')) return openApp('max');

  return openUrl(`https://www.youtube.com/tv#/search?q=${encodeURIComponent(text)}`, 'youtube-tv', `YouTube • ${text}`, 'youtube');
}

async function handleRemoteCommand(msg) {
  const { cmd, appId, url, mode, label, text, dx, dy } = msg;
  if (cmd === 'voice' && typeof text === 'string') return handleVoiceCommand(text);
  if (cmd === 'vol_up') return sendWinCmd('VOL_UP');
  if (cmd === 'vol_down') return sendWinCmd('VOL_DOWN');
  if (cmd === 'vol_mute') return sendWinCmd('VOL_MUTE');
  if (cmd === 'mouse_move') return sendWinCmd(`MOUSE_MOVE ${Math.round(dx || 0)} ${Math.round(dy || 0)}`);
  if (cmd === 'mouse_click') return sendWinCmd('MOUSE_CLICK');
  if (cmd === 'mouse_rclick') return sendWinCmd('MOUSE_RCLICK');
  if (cmd === 'mouse_scroll') return sendWinCmd(`MOUSE_SCROLL ${Math.round(dy || 0)}`);
  if (cmd === 'home') return goHome();
  if (cmd === 'exit') return closeTVWindow();
  if (cmd === 'reopen') return launchTVWindow();
  if (cmd === 'open_app' && appId) return openApp(appId);
  if (cmd === 'open_url' && url) return openUrl(url, mode || 'spatial', label || 'Streaming', appId || 'custom');

  if (cmd === 'type_text' && typeof text === 'string') {
    await ensureCDP();
    if (cdpWs && cdpWs.readyState === WebSocket.OPEN) {
      await cdpSend('Input.insertText', { text });
    }
    return;
  }

  if (state.currentApp === 'home') {
    broadcastToTV({ type: 'nav', cmd });
    return;
  }

  await ensureCDP();
  if (state.currentApp === 'youtube') {
    await dispatchCDPKey(cmd);
    return;
  }

  if (cdpWs && cdpWs.readyState === WebSocket.OPEN) {
    await cdpSend('Runtime.evaluate', {
      expression: `window.__PC_TVBOX_CMD__ && window.__PC_TVBOX_CMD__(${JSON.stringify(cmd)})`
    });
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
};

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/info') {
    state.localIP = getLocalIP();
    const remoteUrl = `http://${state.localIP}:${PORT}/remote`;
    const apkUrl = `http://${state.localIP}:${PORT}/download/tvbox-remote.apk`;
    const qrSvg = await QRCode.toString(remoteUrl, { type: 'svg', margin: 1, width: 180 });
    const wpFile = fs.readdirSync(DATA_DIR).find(f => f.startsWith('custom-wallpaper.'));
    const wallpaper = wpFile
      ? { url: '/user-wallpaper/' + wpFile + '?t=' + Date.now(), isVideo: /\.(mp4|webm|ogg)$/i.test(wpFile) }
      : null;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ ...state, remoteUrl, apkUrl, qrSvg, apps: APPS, wallpaper }));
  }

  if (urlPath === '/api/apps' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    let url = String(body.url || '').trim();
    if (!name || !url) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: 'Nome e URL obrigatórios' }));
    }
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '') + '_' + Date.now().toString(36).slice(-3);
    const newApp = {
      id,
      name,
      subtitle: 'Aplicativo personalizado',
      url,
      mode: 'spatial',
      accent: body.accent || '#3b82f6',
      circleBg: body.circleBg || '#1e293b',
      custom: true
    };
    APPS.push(newApp);
    saveApps(APPS);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, apps: APPS }));
  }

  if (urlPath.startsWith('/api/apps/') && req.method === 'DELETE') {
    const delId = urlPath.replace('/api/apps/', '');
    APPS = APPS.filter(a => a.id !== delId || !a.custom);
    saveApps(APPS);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, apps: APPS }));
  }

  if (urlPath === '/api/wallpaper' && req.method === 'DELETE') {
    for (const f of fs.readdirSync(DATA_DIR)) {
      if (f.startsWith('custom-wallpaper.')) fs.unlinkSync(path.join(DATA_DIR, f));
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true }));
  }

  if (urlPath === '/api/wallpaper' && req.method === 'POST') {
    const ext = (req.headers['x-file-ext'] || '.jpg').replace(/[^a-z0-9.]/gi, '') || '.jpg';
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      for (const f of fs.readdirSync(DATA_DIR)) {
        if (f.startsWith('custom-wallpaper.')) fs.unlinkSync(path.join(DATA_DIR, f));
      }
      const filename = 'custom-wallpaper' + (ext.startsWith('.') ? ext : '.' + ext);
      fs.writeFileSync(path.join(DATA_DIR, filename), Buffer.concat(chunks));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        url: '/user-wallpaper/' + filename + '?t=' + Date.now(),
        isVideo: /\.(mp4|webm|ogg)$/i.test(filename)
      }));
    });
    return;
  }

  if (urlPath.startsWith('/user-wallpaper/')) {
    const wpName = path.basename(urlPath);
    const wpPath = path.join(DATA_DIR, wpName);
    if (fs.existsSync(wpPath)) {
      const ext = path.extname(wpPath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      return fs.createReadStream(wpPath).pipe(res);
    }
  }

  if (urlPath === '/download/tvbox-remote.apk') {
    const apkPath = path.join(__dirname, 'android-remote', 'tvbox-remote.apk');
    if (fs.existsSync(apkPath)) {
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': 'attachment; filename="ProjectTV-Remote.apk"'
      });
      return fs.createReadStream(apkPath).pipe(res);
    }
  }

  let filePath = null;
  if (urlPath === '/' || urlPath === '/tv') filePath = path.join(PUBLIC_DIR, 'tv.html');
  else if (urlPath === '/remote') filePath = path.join(PUBLIC_DIR, 'remote.html');
  else {
    const candidate = path.join(PUBLIC_DIR, path.normalize(urlPath));
    if (candidate.startsWith(PUBLIC_DIR) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      filePath = candidate;
    }
  }

  if (!filePath) {
    res.writeHead(404);
    return res.end('Not Found');
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

const wss = new WebSocketServer({ server, path: '/ws' });
const tvClients = new Set();
const remoteClients = new Set();

function broadcastState() {
  state.remoteCount = remoteClients.size;
  const payload = JSON.stringify({ type: 'state', state });
  for (const ws of [...tvClients, ...remoteClients]) {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

function broadcastToTV(obj) {
  const payload = JSON.stringify(obj);
  for (const ws of tvClients) {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
}

wss.on('connection', (ws) => {
  let role = 'remote';
  ws.on('message', async (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'register') {
        role = msg.role === 'tv' ? 'tv' : 'remote';
        if (role === 'tv') tvClients.add(ws);
        else remoteClients.add(ws);
        broadcastState();
        return;
      }
      if (msg.type === 'cmd') {
        await handleRemoteCommand(msg);
      }
    } catch {}
  });
  ws.on('close', () => {
    tvClients.delete(ws);
    remoteClients.delete(ws);
    broadcastState();
  });
});

// UDP Auto-Discovery responder on port 3741 (works over Wi-Fi & USB Tethering)
const udpServer = dgram.createSocket('udp4');
udpServer.on('message', (msg, rinfo) => {
  if (msg.toString().trim() === 'PROJECT_TV_DISCOVER') {
    const reply = Buffer.from(`PROJECT_TV_HERE:${PORT}`);
    udpServer.send(reply, rinfo.port, rinfo.address);
  }
});
udpServer.on('error', () => {});
udpServer.bind(3741, '0.0.0.0');

server.listen(PORT, '0.0.0.0', async () => {
  const ip = getLocalIP();
  console.log(`Project TV UI ativo | TV: http://127.0.0.1:${PORT}/tv | Controle: http://${ip}:${PORT}/remote`);
  if (EMBEDDED) {
    setTimeout(() => connectCDP(40), 700);
  } else if (!NO_LAUNCH) {
    await launchTVWindow();
  }
});

process.on('SIGINT', async () => {
  await closeTVWindow();
  if (winBridge) try { winBridge.kill(); } catch {}
  process.exit(0);
});
