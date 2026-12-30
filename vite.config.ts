import { execSync } from "node:child_process";
import { defineConfig } from "vitest/config";

// The commit this build is made from. The deploy script prints the same value as "Version ID",
// so the game can tell when a newer build than itself has been deployed.
function buildId(): string {
  if (process.env.GMG_BUILD_ID) return process.env.GMG_BUILD_ID;
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

export default defineConfig({
  // GameDuck serves a game under a sub-path, so every asset path must be relative.
  base: "./",
  define: { __BUILD_ID__: JSON.stringify(buildId()), __BUILT_AT__: String(Date.now()) },
  build: { sourcemap: false, target: "es2022" },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
