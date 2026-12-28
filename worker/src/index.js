import { createApp } from "./app.js";
import { memoryKV } from "./kv.js";

export { createApp } from "./app.js";
export { memoryKV } from "./kv.js";
export { verifyStripeSignature } from "./stripe.js";
export { parseDiscordWebhook, maskWebhook } from "./discord.js";
export { hmacSha256Hex, sha256Hex, timingSafeEqual } from "./crypto.js";

export default {
  async fetch(request, env) {
    const kv = env.WOS_KV || memoryKV();
    return createApp({ kv, env, fetchImpl: fetch }).handle(request);
  }
};
