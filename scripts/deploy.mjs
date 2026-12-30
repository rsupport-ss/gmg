// The one way this game is deployed to GameDuck (npm run deploy). Workers and people both go through here.
//
//   1. guard   the tree is clean and HEAD is exactly origin/main's tip, so a deploy never carries less
//              than what was pushed (dogfooding DESIGN.md §5 "배포 입구 검사"), and no player's prompt
//              changed a protected file (scripts/guard.mjs)
//   2. build   with the commit as the build id, and the checks and the game's new picture
//              (scripts/thumbnail.mjs) next to it, all at the same time
//   3. upload  gameduck deploy (GAMEDUCK_TOKEN or GAMEDUCK_TOKEN_GMG, or the device token of `gameduck login`)
//   4. prints  "Version ID: <commit>", which the dogfooding kit records for the deployed request
//
// Escape hatches, for a person only (workers never set them):
//   GMG_DEPLOY_ANY_COMMIT=1   skip the guard
//   GMG_FIRST_DEPLOY=1        allow a deploy while gameduck.config.json has no gameId (it creates the game)

import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { takeThumbnail } from "./thumbnail.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const stop = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

// ── 1. guard ────────────────────────────────────────────────────────────────────────────────────
if (process.env.GMG_DEPLOY_ANY_COMMIT === "1") console.warn("⚠ GMG_DEPLOY_ANY_COMMIT=1: deploying without checking origin/main");
else {
  git("fetch", "origin", "main");
  if (git("status", "--porcelain")) stop("the working tree has changes. Commit or remove them, then deploy.");
  const head = git("rev-parse", "HEAD");
  const tip = git("rev-parse", "FETCH_HEAD");
  if (head !== tip) stop(`HEAD (${head.slice(0, 7)}) is not origin/main's tip (${tip.slice(0, 7)}). Deploy only what is pushed to main.`);
}
const commit = git("rev-parse", "HEAD");

const config = JSON.parse(readFileSync(join(root, "gameduck.config.json"), "utf8"));
if (!config.gameId && process.env.GMG_FIRST_DEPLOY !== "1")
  stop("gameduck.config.json has no gameId: this would create a new game. The first deploy is done by a person (GMG_FIRST_DEPLOY=1), who then commits the gameId.");

const envFile = join(root, ".env.production");
const bridge = existsSync(envFile) ? /^VITE_BRIDGE_URL=(\S+)/m.exec(readFileSync(envFile, "utf8"))?.[1] : undefined;
if (!bridge && !process.env.VITE_BRIDGE_URL) stop(".env.production has no VITE_BRIDGE_URL: the game would ship in practice mode, where prompts go nowhere.");

// ── 2. build ────────────────────────────────────────────────────────────────────────────────────
/** Runs a command and shows its output in one piece when it ends, so those running together do not mix. True: it went well. */
const run = (command, env = {}) =>
  new Promise((done) => {
    const child = spawn(command, { cwd: root, shell: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    const out = [];
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => out.push(d));
    child.on("error", (e) => out.push(Buffer.from(`${e.message}\n`)));
    child.on("close", (code) => {
      process.stdout.write(`\n$ ${command}\n${Buffer.concat(out).toString("utf8")}`);
      if (code !== 0) console.error(`✗ failed: ${command}`);
      done(code === 0);
    });
  });

/** The picture gameduck.config.json names. When a new one cannot be taken, the one in the repository goes up: a picture never stops a deploy. */
async function thumbnail() {
  const out = join(root, config.thumbnail);
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(join(root, "thumbnail.png"), out);
  try {
    console.log(`썸네일: 이번 빌드로 새로 찍음 (${Math.round((await takeThumbnail(out)) / 1024)} KB)`);
  } catch (e) {
    console.warn(`⚠ 썸네일을 새로 찍지 못해 저장소의 thumbnail.png 로 배포: ${e instanceof Error ? e.message : e}`);
  }
}

const passed = await Promise.all([
  run("node scripts/guard.mjs"),
  run("npm run typecheck"),
  run("npm test"),
  run("npm run build", { GMG_BUILD_ID: commit }).then(async (built) => {
    if (built) await thumbnail();
    return built;
  }),
]);
if (passed.includes(false)) stop("nothing was deployed.");

const html = readFileSync(join(root, "dist", "index.html"), "utf8");
if (/(src|href)="\/[^/]/.test(html)) stop("dist/index.html asks for an asset by absolute path. GameDuck serves the game under a sub-path (vite.config.ts base must stay './').");

// ── 3. upload ───────────────────────────────────────────────────────────────────────────────────
// The GameDuck API key: GAMEDUCK_TOKEN, else GAMEDUCK_TOKEN_GMG. A worker's terminal can be older than
// the variable (a terminal host that outlives the app keeps the environment it started with), so on
// Windows the user's stored variable is read as well. With none, the CLI uses `gameduck login`.
function gameduckToken() {
  const direct = process.env.GAMEDUCK_TOKEN || process.env.GAMEDUCK_TOKEN_GMG;
  if (direct) return direct.trim();
  if (process.platform !== "win32") return undefined;
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Environment", "/v", "GAMEDUCK_TOKEN_GMG"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return /GAMEDUCK_TOKEN_GMG\s+REG_(?:EXPAND_)?SZ\s+(\S+)/.exec(out)?.[1];
  } catch {
    return undefined;
  }
}
const token = gameduckToken();
console.log(token ? "GameDuck: API 키로 배포" : "GameDuck: API 키 없음 — gameduck login 자격으로 배포");
const uploaded = await run("npx gameduck deploy --yes", {
  ...(token ? { GAMEDUCK_TOKEN: token } : {}),
  GAMEDUCK_API_URL: process.env.GAMEDUCK_API_URL ?? "https://gameduck.com",
  GAMEDUCK_WEB_URL: process.env.GAMEDUCK_WEB_URL ?? "https://gameduck.com",
});
if (!uploaded) stop("the upload failed.");

// ── 4. the version the request is recorded with ─────────────────────────────────────────────────
console.log(`Version ID: ${commit}`);
