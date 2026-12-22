// The one way this game is deployed to GameDuck (npm run deploy). Workers and people both go through here.
//
//   1. guard   the tree is clean and HEAD is exactly origin/main's tip, so a deploy never carries less
//              than what was pushed (dogfooding DESIGN.md §5 "배포 입구 검사")
//   2. build   with the commit as the build id
//   3. upload  gameduck deploy (GAMEDUCK_TOKEN, or the device token of `gameduck login`)
//   4. prints  "Version ID: <commit>", which the dogfooding kit records for the deployed request
//
// Escape hatches, for a person only (workers never set them):
//   GMG_DEPLOY_ANY_COMMIT=1   skip the guard
//   GMG_FIRST_DEPLOY=1        allow a deploy while gameduck.config.json has no gameId (it creates the game)

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
const run = (command, env = {}) => {
  const result = spawnSync(command, { cwd: root, shell: true, stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0) stop(`failed: ${command}`);
};
run("npm run typecheck");
run("npm test");
run("npm run build", { GMG_BUILD_ID: commit });

const html = readFileSync(join(root, "dist", "index.html"), "utf8");
if (/(src|href)="\/[^/]/.test(html)) stop("dist/index.html asks for an asset by absolute path. GameDuck serves the game under a sub-path (vite.config.ts base must stay './').");

// ── 3. upload ───────────────────────────────────────────────────────────────────────────────────
run("npx gameduck deploy --yes", {
  GAMEDUCK_API_URL: process.env.GAMEDUCK_API_URL ?? "https://gameduck.com",
  GAMEDUCK_WEB_URL: process.env.GAMEDUCK_WEB_URL ?? "https://gameduck.com",
});

// ── 4. the version the request is recorded with ─────────────────────────────────────────────────
console.log(`Version ID: ${commit}`);
