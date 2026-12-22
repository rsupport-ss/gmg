// The operators' way in: a page where a person signs in with Google (Firebase), and the dogfooding
// dashboard of this project shown under this server's own address.
//
//   GET  /                 the sign-in page; once signed in it goes on to the dashboard
//   POST /api/dogfooding   Firebase ID token → a one-time link into the dashboard (60 seconds)
//   ALL  /dogfooding/*     the dashboard itself, drawn by the dogfooding service (ondemandProxy)
//
// Who gets in: Google accounts whose address is in DASHBOARD_DOMAINS. What they may do there is the
// dogfooding service's to decide (project domains, project admins); players never come this way.

import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Env } from "./identity";
import { ondemandUrl, type Service } from "./ondemand";
import { ondemandProxy } from "./ondemandProxy";

export const DASHBOARD_PREFIX = "/dogfooding";

export interface Operator {
  email: string;
  name: string;
}

export type VerifyOperator = (token: string, env: Env) => Promise<Operator>;

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

/** Who a Firebase ID token is for. Throws unless it is this project's, signed by Google, and from a Google sign-in with a verified address. */
export const verifyFirebaseToken: VerifyOperator = async (token, env) => {
  const projectId = env.FIREBASE_PROJECT_ID ?? "";
  const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${projectId}`, audience: projectId, algorithms: ["RS256"] });
  const firebase = payload.firebase as { sign_in_provider?: string } | undefined;
  if (firebase?.sign_in_provider !== "google.com") throw new Error("google sign-in required");
  if (!payload.sub || typeof payload.email !== "string" || payload.email_verified !== true) throw new Error("no verified email");
  const email = payload.email.trim().toLowerCase();
  const name = typeof payload.name === "string" && payload.name.trim() ? payload.name.trim() : email.split("@")[0]!;
  return { email, name: name.replace(/[<>\r\n]/g, "").slice(0, 80) };
};

export function operatorAllowed(email: string, env: Env): boolean {
  const domains = (env.DASHBOARD_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  const at = email.lastIndexOf("@");
  return at > 0 && domains.includes(email.slice(at + 1));
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

async function link(request: Request, env: Env, verify: VerifyOperator): Promise<Response> {
  // Only this site's own page may ask (the token is a bearer token, but there is no reason to answer anyone else).
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "다른 사이트에서 온 요청은 받지 않습니다." }, 403);
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return json({ error: "로그인이 필요합니다." }, 401);
  let who: Operator;
  try {
    who = await verify(auth.slice(7).trim(), env);
  } catch {
    return json({ error: "로그인을 확인하지 못했습니다. 다시 로그인해 주세요." }, 401);
  }
  if (!operatorAllowed(who.email, env)) return json({ error: `${who.email} 계정은 이 대시보드를 쓸 수 없습니다.`, email: who.email }, 403);
  const url = await ondemandUrl({ secret: env.ONDEMENDEV_SECRET, project: env.PROJECT, email: who.email, name: who.name }, DASHBOARD_PREFIX);
  return json({ url });
}

function nonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

function page(env: Env): Response {
  const n = nonce();
  const config = JSON.stringify({
    apiKey: env.FIREBASE_API_KEY ?? "",
    authDomain: env.FIREBASE_AUTH_DOMAIN ?? "",
    projectId: env.FIREBASE_PROJECT_ID ?? "",
  }).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>게임 만들기 게임 · 프롬프트 관리</title>
<style>
  :root { color-scheme: dark; font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif; }
  html, body { height: 100%; margin: 0; background: #11131c; color: #f4f1e8; }
  main { min-height: 100%; display: grid; place-items: center; padding: 24px; box-sizing: border-box; }
  .card { width: min(400px, 100%); padding: 32px 28px; border: 1px solid #2e3450; border-radius: 18px; background: #1c2030; text-align: center; }
  .mark { width: 56px; height: 56px; margin: 0 auto 18px; border-radius: 15px; background: #ffd166; border: 3px solid #e0a93a; position: relative; box-sizing: border-box; }
  .mark::before, .mark::after { content: ""; position: absolute; top: 19px; width: 8px; height: 8px; border-radius: 50%; background: #11131c; }
  .mark::before { left: 16px; } .mark::after { right: 10px; }
  h1 { margin: 0; font-size: 22px; font-weight: 800; }
  p { margin: 10px 0 0; color: #9aa0b8; font-size: 14px; line-height: 1.6; }
  #status { min-height: 22px; margin-top: 22px; color: #f4f1e8; overflow-wrap: anywhere; }
  #status.bad { color: #ff7b6b; }
  button { margin-top: 16px; width: 100%; padding: 12px 16px; border: 0; border-radius: 10px; font: inherit; font-weight: 700; font-size: 15px; cursor: pointer; }
  #login { background: #ffd166; color: #1b1605; }
  #login:hover { background: #ffdc85; }
  #switch { background: transparent; color: #9aa0b8; border: 1px solid #2e3450; }
  #switch:hover { color: #f4f1e8; border-color: #9aa0b8; }
  button:focus-visible { outline: 3px solid #7ee0c3; outline-offset: 2px; }
  button:disabled { opacity: 0.6; cursor: default; }
  [hidden] { display: none; }
</style>
</head>
<body>
<main>
  <div class="card">
    <div class="mark" aria-hidden="true"></div>
    <h1>프롬프트 관리</h1>
    <p>게임 만들기 게임에 들어온 프롬프트의 대기열·진행·기록을 봅니다.</p>
    <p id="status" role="status">확인하는 중…</p>
    <button id="login" type="button" hidden>Google 계정으로 로그인</button>
    <button id="switch" type="button" hidden>다른 계정으로 로그인</button>
  </div>
</main>
<script type="module" nonce="${n}">
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
  import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";

  const auth = getAuth(initializeApp(${config}));
  const status = document.getElementById("status");
  const login = document.getElementById("login");
  const other = document.getElementById("switch");
  const say = (text, bad = false) => { status.textContent = text; status.className = bad ? "bad" : ""; };

  async function enter(user) {
    login.hidden = true;
    other.hidden = true;
    say("대시보드로 들어가는 중…");
    try {
      const res = await fetch("/api/dogfooding", { method: "POST", headers: { Authorization: "Bearer " + (await user.getIdToken()) } });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body.url === "string") return location.replace(body.url);
      say(body.error || "들어가지 못했습니다. 잠시 뒤에 다시 해 주세요.", true);
    } catch {
      say("서버에 닿지 않습니다. 잠시 뒤에 다시 해 주세요.", true);
    }
    other.hidden = false;
  }

  onAuthStateChanged(auth, (user) => {
    if (user) return void enter(user);
    say("");
    login.hidden = false;
    other.hidden = true;
  });

  login.addEventListener("click", async () => {
    login.disabled = true;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (e) {
      const code = e && e.code;
      if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request")
        say(code === "auth/popup-blocked" ? "팝업이 막혔습니다. 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요." : "로그인하지 못했습니다 (" + (code || "알 수 없는 오류") + ").", true);
    } finally {
      login.disabled = false;
    }
  });
  other.addEventListener("click", () => signOut(auth));
</script>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": [
        "default-src 'none'",
        `script-src 'nonce-${n}' https://www.gstatic.com https://apis.google.com`,
        "style-src 'unsafe-inline'",
        "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com",
        `frame-src https://${env.FIREBASE_AUTH_DOMAIN ?? ""}`,
        "img-src data:",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

/** Answers the operators' routes, or null when the request is for something else. */
export async function dashboard(request: Request, env: Env, service: () => Service, verify: VerifyOperator = verifyFirebaseToken): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
    if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_API_KEY || !env.FIREBASE_AUTH_DOMAIN) return json({ ok: true, service: "gmg-bridge" });
    return page(env);
  }
  if (pathname === "/api/dogfooding" && request.method === "POST") {
    if (!env.ONDEMENDEV_SECRET || !env.FIREBASE_PROJECT_ID) return json({ error: "대시보드 설정이 끝나지 않았습니다." }, 503);
    return link(request, env, verify);
  }
  if (pathname === DASHBOARD_PREFIX || pathname.startsWith(`${DASHBOARD_PREFIX}/`)) return ondemandProxy(request, service(), DASHBOARD_PREFIX);
  return null;
}
