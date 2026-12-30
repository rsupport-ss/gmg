// Keeps players' prompts away from the files that protect the game (npm run guard). Workers run it before
// they merge (ondemendev.json "check"), and every deploy runs it again.
//
//   1. on a worker's branch (ondemand/…): nothing protected may differ from where it left origin/main
//   2. anywhere: the last commit of a protected file must not be authored by a player
//
// When 2. stops a deploy, a person looks at the file, puts it right and commits that.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const lines = (s) => s.split("\n").filter(Boolean);

const PROTECTED = ["test/guard", "scripts", "bridge", "shared", "ondemendev.json", ".env.production"];
/** Without these the protection would be gone without a trace. */
const REQUIRED = ["test/guard/controls.test.ts", "test/guard/button.test.ts", "test/guard/playable.test.ts"];
const PLAYER = /@players\.gmg\.invalid$/i;

const problems = REQUIRED.filter((f) => !existsSync(join(root, f))).map((f) => `${f}: missing`);

if (git("branch", "--show-current").startsWith("ondemand/")) {
  const base = git("merge-base", "HEAD", "origin/main");
  const changed = [...lines(git("diff", "--name-only", base, "--", ...PROTECTED)), ...lines(git("ls-files", "--others", "--exclude-standard", "--", ...PROTECTED))];
  problems.push(...changed.map((f) => `${f}: changed by this request`));
}
for (const file of lines(git("ls-files", "--", ...PROTECTED))) {
  const [commit, author] = git("log", "-1", "--no-merges", "--format=%h %ae", "--", file).split(" ");
  if (author && PLAYER.test(author)) problems.push(`${file}: last changed by a player's prompt (${commit})`);
}

if (problems.length) {
  console.error(`✗ protected files (README "게임을 망치려는 프롬프트 막기"):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("guard: ok");
