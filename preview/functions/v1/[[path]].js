// Cloudflare Pages Function: forwards every /v1/* request on the preview domain to the API on
// Render, so the browser talks to one site only. Safari (iPad) blocks cookies set by a second
// site, which would drop the login session if the app called onrender.com directly.
//
// API_ORIGIN is a Pages environment variable, an https origin (https://almanarah-api.onrender.com),
// set by .github/workflows/preview.yml from the PREVIEW_API_URL repository variable.

/** @param {{ request: Request, env: { API_ORIGIN?: string } }} context */
export async function onRequest({ request, env }) {
  const origin = (env.API_ORIGIN ?? "").trim().replace(/\/+$/, "");
  // https only, so cookies and tokens between Cloudflare and Render are always encrypted.
  if (!/^https:\/\/[^/?#@]+$/.test(origin)) {
    return Response.json(
      { error: { code: "PREVIEW_PROXY_NOT_CONFIGURED", message: "الخادم غير مضبوط في المعاينة." } },
      { status: 502 },
    );
  }

  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, origin);

  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", incoming.protocol.replace(":", ""));

  // The visitor's address, for the API's per-address limits (apps/api/README.md, «عنوان الزائر»).
  // Forwarding headers sent by the visitor are dropped, so no one can claim another address; the
  // address comes only from CF-Connecting-IP, which Cloudflare sets itself on every request.
  for (const name of ["X-Forwarded-For", "X-Real-IP", "Forwarded", "True-Client-IP"]) {
    headers.delete(name);
  }
  const visitor = request.headers.get("CF-Connecting-IP");
  if (visitor !== null && /^[0-9A-Fa-f:.]{2,45}$/.test(visitor)) {
    headers.set("X-Forwarded-For", visitor);
  }

  // Method, body, cookies and other headers pass through unchanged; redirects are returned to
  // the browser as they are, and Set-Cookie headers come back on the preview domain.
  return fetch(target, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
}
