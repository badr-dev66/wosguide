const HOSTS = new Set(["discord.com", "discordapp.com"]);

export function parseDiscordWebhook(raw) {
  let u;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  const host = u.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  if (u.search || u.hash) return null;
  const m = /^\/api\/webhooks\/(\d{5,30})\/([A-Za-z0-9_-]{20,200})\/?$/.exec(u.pathname);
  if (!m) return null;
  return `https://${host}/api/webhooks/${m[1]}/${m[2]}`;
}

export function maskWebhook(url) {
  const parsed = parseDiscordWebhook(url);
  if (!parsed) return "";
  const m = /\/api\/webhooks\/(\d+)\/(.+)$/.exec(parsed);
  const id = m[1];
  const token = m[2];
  const host = parsed.includes("discordapp.com") ? "discordapp.com" : "discord.com";
  return `https://${host}/api/webhooks/${id.slice(0, 4)}…/${token.slice(0, 2)}…`;
}

export async function postDiscord(fetchImpl, url, content) {
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content }),
    redirect: "manual"
  });
  return { ok: res.ok, status: res.status };
}
