const DEFAULT_ORIGINS = "https://wosguide.org";

export function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS)
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

export function originAllowed(req, env) {
  const origin = req.headers.get("origin");
  if (!origin) return { ok: true, origin: "" };
  const list = allowedOrigins(env);
  return { ok: list.includes(origin), origin };
}

export function corsHeaders(req, env) {
  const { ok, origin } = originAllowed(req, env);
  const headers = {
    "vary": "Origin",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "Content-Type, Authorization, X-Pass-Key, X-Edit-Token, Stripe-Signature",
    "access-control-max-age": "86400"
  };
  if (ok && origin) headers["access-control-allow-origin"] = origin;
  return headers;
}

export function withCors(req, env, res) {
  const extra = corsHeaders(req, env);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}
