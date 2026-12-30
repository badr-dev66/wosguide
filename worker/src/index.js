import { createApp } from "./app.js";
import { runRedeem } from "./redeem.js";
import { memoryKV } from "./kv.js";

export { createApp } from "./app.js";
export { memoryKV } from "./kv.js";
export { verifyStripeSignature } from "./stripe.js";
export { parseDiscordWebhook, maskWebhook } from "./discord.js";
export { hmacSha256Hex, sha256Hex, timingSafeEqual } from "./crypto.js";

export default {
  async fetch(request, env) {
    if (!env?.WOS_KV) {
      return new Response(JSON.stringify({ error: "Storage binding WOS_KV is not configured" }), {
        status: 500,
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
      });
    }
    return createApp({ kv: env.WOS_KV, env, fetchImpl: fetch }).handle(request);
  },
  // Every 5 minutes (see wrangler.toml): the next slow batch of gift codes.
  async scheduled(event, env, ctx) {
    if (env?.WOS_KV) ctx.waitUntil(runRedeem({ kv: env.WOS_KV, env, fetchImpl: (...a) => fetch(...a) }));
  }
};
