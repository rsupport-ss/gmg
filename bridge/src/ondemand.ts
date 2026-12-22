// Signing for the dogfooding request service (ondemendev). Copied from its kit/snippets/ondemand.ts
// (ondemandToken, ondemandApi); the dashboard link (ondemandUrl) is left out because a GameDuck game
// cannot open other pages.

export interface OndemandLink {
  /** The project's signing key (ONDEMENDEV_SECRET). */
  secret: string;
  /** The project id registered on ondemendev. */
  project: string;
  /** The person's email, as this app knows them. */
  email: string;
  name?: string;
  emoji?: string;
}

export interface Service {
  fetch(request: Request): Promise<Response>;
}

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** `<payload>.<sig>`: good for 60 seconds, once. */
export async function ondemandToken({ secret, project, email, name, emoji }: OndemandLink): Promise<string> {
  const enc = new TextEncoder();
  const claims: Record<string, unknown> = {
    e: email,
    exp: Math.floor(Date.now() / 1000) + 60,
    j: b64url(crypto.getRandomValues(new Uint8Array(16))),
  };
  if (name) claims.n = name;
  if (emoji) claims.m = emoji;
  const payload = b64url(enc.encode(JSON.stringify(claims)));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${project}.${payload}`))));
  return `${payload}.${sig}`;
}

/** The dashboard API for one person, from this server: `path` under /api/p/<project>/. */
export async function ondemandApi(service: Service, link: OndemandLink, path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("x-ondemendev-token", await ondemandToken(link));
  return service.fetch(new Request(`https://ondemendev/api/p/${encodeURIComponent(link.project)}/${path}`, { ...init, headers }));
}

/**
 * A link that signs one person in to the project's dashboard. `base` is where the dashboard is
 * shown: a path on this server's own host ("/dogfooding", proxied by ondemandProxy.ts).
 */
export async function ondemandUrl(link: OndemandLink, base: string): Promise<string> {
  return `${base.replace(/\/+$/, "")}/enter?p=${encodeURIComponent(link.project)}&t=${await ondemandToken(link)}`;
}
