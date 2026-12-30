// The game's picture on GameDuck, taken from the build that is being deployed (scripts/deploy.mjs), so
// it always shows the game as it is now. By hand: npm run build && npm run thumbnail
//
// A headless Chrome (or Edge) opens dist/ from a little local server, starts a round, plays a few
// seconds and is photographed with the title over it. It reaches nothing but that server: no prompt
// queue, no GameDuck. A small part of the picture is cut off where GameDuck shows it wide, so the
// title keeps to the middle 16:9.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const WIDTH = 1280;
const HEIGHT = 960;
const TIMEOUT = 40_000;
const SHOTS = 8;
/** An empty screen, without the title over it, packs smaller than this. */
const MIN_BYTES = 15_000;

const BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wasm": "application/wasm" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The same luck every time, so the picture changes when the game does. */
const SEEDED = `{ let s = 20261230; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }`;

const TITLE = `{
  document.querySelector("#ui")?.remove();
  // Closer to the middle of the field: the hero is seen well in a small picture, and the bars at the edges are not.
  document.querySelector("canvas").style.cssText += ";transform:scale(1.3);transform-origin:50% 60%;filter:brightness(1.3)";
  const over = document.createElement("div");
  over.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;text-align:center;font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;" +
    "background:linear-gradient(rgba(17,19,28,.88) 0,rgba(17,19,28,.72) 32%,transparent 45%,transparent 68%,rgba(17,19,28,.93) 79%,#11131c 86%)";
  const line = (text, css) => { const d = document.createElement("div"); d.textContent = text; d.style.cssText = "position:absolute;left:0;right:0;line-height:1;" + css; over.append(d); };
  // "게만게" big, what it is short for small beside each of its letters: 게(임) 만(들기) 게(임).
  const title = document.createElement("div");
  title.style.cssText = "position:absolute;left:0;right:0;top:128px;display:flex;justify-content:center;align-items:baseline;line-height:1;font-weight:800;color:#f4f1e8;text-shadow:0 4px 18px rgba(0,0,0,.7)";
  for (const [big, small] of [["게", "임"], ["만", "들기"], ["게", "임"]]) {
    const b = document.createElement("span");
    b.textContent = big;
    b.style.cssText = "font-size:216px";
    const s = document.createElement("span");
    s.textContent = small;
    s.style.cssText = "font-size:62px;margin:0 26px 0 4px;color:#ffd166";
    title.append(b, s);
  }
  title.lastChild.style.marginRight = "0";
  over.append(title);
  line("프롬프트를 보내면 게임이 바뀝니다", "top:758px;font-size:46px;font-weight:700;color:#ffd166;text-shadow:0 2px 10px rgba(0,0,0,.8)");
  document.body.append(over);
}`;

function serve(dir) {
  const server = createServer((req, res) => {
    const file = resolve(dir, `.${decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html")}`);
    if (!file.startsWith(resolve(dir) + sep) || !existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/** The address of the browser's control socket, which it writes when it is up. */
function controlAddress(browser) {
  return new Promise((ok, no) => {
    let log = "";
    browser.stderr.on("data", (d) => {
      log += d;
      const at = /DevTools listening on (ws:\S+)/.exec(log)?.[1];
      if (at) ok(at);
    });
    browser.on("error", no);
    browser.on("exit", (code) => no(new Error(`the browser ended (${code})`)));
  });
}

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((ok, no) => {
    socket.onopen = ok;
    socket.onerror = () => no(new Error("no connection to the browser"));
  });
  let last = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    const w = waiting.get(m.id);
    if (!w) return;
    waiting.delete(m.id);
    if (m.error) w.no(new Error(m.error.message));
    else w.ok(m.result);
  };
  return {
    send: (method, params = {}, sessionId) =>
      new Promise((ok, no) => {
        waiting.set(++last, { ok, no });
        socket.send(JSON.stringify({ id: last, method, params, sessionId }));
      }),
    close: () => socket.close(),
  };
}

async function photograph(control, url) {
  const { targetId } = await control.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await control.send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method, params) => control.send(method, params, sessionId);
  const run = async (expression) => {
    const { result, exceptionDetails } = await page("Runtime.evaluate", { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const shoot = async () => {
    const { data } = await page("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT, scale: 0.5 } });
    return Buffer.from(data, "base64");
  };
  const key = (type, code) => page("Input.dispatchKeyEvent", { type, code, key: code === "Space" ? " " : code });

  await page("Page.enable");
  await page("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 2, mobile: false });
  await page("Page.addScriptToEvaluateOnNewDocument", { source: SEEDED });
  await page("Page.navigate", { url });
  while (!(await run(`location.href !== "about:blank" && document.readyState === "complete" && !!document.querySelector("canvas")`))) await sleep(100);
  await sleep(700);

  // Start with a press, then walk about a little: the basic controls are protected (test/guard/).
  await key("keyDown", "Space");
  await key("keyUp", "Space");
  for (const [code, ms] of [["ArrowDown", 250], ["ArrowLeft", 400], ["ArrowRight", 450]]) {
    await key("keyDown", code);
    await sleep(ms);
    await key("keyUp", code);
  }
  await sleep(700);
  const bare = await shoot();
  if (bare.length < MIN_BYTES) throw new Error(`the game's screen looks empty (${bare.length} bytes)`);
  await run(TITLE);
  // The liveliest of a few moments: the more there is to see, the bigger the file.
  let best = Buffer.alloc(0);
  for (let i = 0; i < SHOTS; i++) {
    await sleep(350);
    const png = await shoot();
    if (png.length > best.length) best = png;
  }
  return best;
}

/** Takes the picture of the build in `dir` and writes it to `out`. Throws when that does not work. */
export async function takeThumbnail(out, dir = join(root, "dist")) {
  const program = BROWSERS.find((b) => b && existsSync(b));
  if (!program) throw new Error("no Chrome or Edge found (CHROME_PATH)");
  if (!existsSync(join(dir, "index.html"))) throw new Error(`${dir} has no build`);
  const server = await serve(dir);
  const profile = mkdtempSync(join(tmpdir(), "gmg-thumbnail-"));
  const browser = spawn(
    program,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--mute-audio", "--hide-scrollbars", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
  );
  const gone = new Promise((r) => browser.on("exit", r));
  let control;
  let timer;
  try {
    const work = (async () => {
      control = await connect(await controlAddress(browser));
      return photograph(control, `http://127.0.0.1:${server.address().port}/`);
    })();
    const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error(`not done in ${TIMEOUT / 1000} s`)), TIMEOUT)));
    const png = await Promise.race([work, late]);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, png);
    return png.length;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
    // Asked to close, it takes its helper processes with it; killed, it may leave them.
    await Promise.race([control?.send("Browser.close").catch(() => {}), sleep(2000)]);
    await Promise.race([gone, sleep(3000)]);
    browser.kill();
    control?.close();
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      // Left for the system to clean: it is in the temporary folder.
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = resolve(process.argv[2] ?? join(root, ".deploy", "thumbnail.png"));
  console.log(`${out} (${await takeThumbnail(out)} bytes)`);
  process.exit(0);
}
