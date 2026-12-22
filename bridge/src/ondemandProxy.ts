// The dogfooding dashboard under this server's own address. Copied from ondemendev's
// kit/snippets/ondemandProxy.ts.
//
// Everything under the prefix goes to the dogfooding Worker through the service binding, which
// answers with paths under the prefix. Only its own cookies (od_*) and plain request headers go
// through.

import type { Service } from "./ondemand";

const PASS = ["accept", "accept-language", "content-type", "content-length", "origin", "if-none-match", "if-modified-since", "range", "user-agent"];

export async function ondemandProxy(request: Request, service: Service, prefix = "/dogfooding"): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return new Response("Not found", { status: 404 });
  url.pathname = url.pathname.slice(prefix.length) || "/";

  const headers = new Headers();
  for (const name of PASS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const cookies = (request.headers.get("cookie") ?? "").split(/;\s*/).filter((c) => c.startsWith("od_"));
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  headers.set("x-ondemendev-base", prefix);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return service.fetch(new Request(url, { method: request.method, headers, body: hasBody ? request.body : null, redirect: "manual" }));
}
