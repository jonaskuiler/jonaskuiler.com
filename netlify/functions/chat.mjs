// Chat between a visitor of the site and Jonas, relayed through a Telegram bot.
//
//   visitor  ->  POST /api/chat          ->  Telegram message to Jonas
//   Jonas replies in Telegram (as a reply to that message)
//            ->  POST /api/chat/telegram ->  stored
//   visitor  <-  GET  /api/chat?id=…&after=…
//
// Needs two environment variables in Netlify:
//   TELEGRAM_BOT_TOKEN   token of the bot, from @BotFather
//   TELEGRAM_CHAT_ID     id of Jonas's own chat with that bot
// Without them GET /api/chat?status answers { ok: false } and the site keeps
// its old links, so no message can be sent into nothing.

import { createHash, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";

const MAX_TEXT = 2000;
const ID = /^[a-z0-9-]{8,40}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const env = (name) => (globalThis.Netlify ? Netlify.env.get(name) : process.env[name]) || "";

const telegram = async (method, payload) => {
  const res = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(`Telegram ${method}: ${data.description || res.status}`);
  return data.result;
};

// The webhook secret follows from the token, so there is no third variable.
const secret = () => createHash("sha256").update(`hook:${env("TELEGRAM_BOT_TOKEN")}`).digest("hex");

// The deploy context comes from the function's own context: the CONTEXT
// variable only exists while Netlify builds, not when a function runs.
const live = (context) =>
  Boolean(env("TELEGRAM_BOT_TOKEN") && env("TELEGRAM_CHAT_ID")) &&
  (context?.deploy?.context ?? globalThis.Netlify?.context?.deploy?.context) === "production";

// Points the bot at this site once. Only the live site does this, so a
// preview build never takes the replies away from it.
const ensureWebhook = async (origin) => {
  const store = getStore("chat");
  const url = `${origin}/api/chat/telegram`;
  if ((await store.get("meta/webhook")) === url) return;
  await telegram("setWebhook", { url, secret_token: secret(), allowed_updates: ["message"] });
  await store.set("meta/webhook", url);
};

const save = (store, id, from, text) => {
  const at = Date.now();
  return store.setJSON(`c/${id}/${String(at).padStart(15, "0")}-${randomUUID().slice(0, 8)}`, { from, text, at });
};

const read = async (store, id, after) => {
  const { blobs } = await store.list({ prefix: `c/${id}/` });
  const keys = blobs.map((b) => b.key).sort().filter((key) => Number(key.split("/")[2].split("-")[0]) > after);
  return Promise.all(keys.map((key) => store.get(key, { type: "json" })));
};

export default async (req, context) => {
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("status") && !live(context)) return json({ ok: false });
  const store = getStore("chat");

  // Jonas's replies, pushed by Telegram.
  if (url.pathname.endsWith("/telegram")) {
    if (req.method !== "POST" || req.headers.get("x-telegram-bot-api-secret-token") !== secret()) {
      return json({ ok: false }, 403);
    }
    const update = await req.json().catch(() => ({}));
    const message = update.message;
    if (!message || String(message.chat?.id) !== env("TELEGRAM_CHAT_ID") || !message.text) return json({ ok: true });

    const original = message.reply_to_message?.message_id;
    const id = original ? await store.get(`t/${original}`) : await store.get("meta/last");
    if (!id) {
      await telegram("sendMessage", {
        chat_id: env("TELEGRAM_CHAT_ID"),
        text: "Niet bezorgd: ik weet niet bij welk gesprek dit hoort. Antwoord op het bericht van de bezoeker.",
      });
      return json({ ok: true });
    }
    await save(store, id, "jonas", message.text.slice(0, MAX_TEXT));
    return json({ ok: true });
  }

  if (req.method === "GET") {
    if (url.searchParams.has("status")) {
      if (!live(context)) return json({ ok: false });
      try {
        await ensureWebhook(url.origin);
        return json({ ok: true });
      } catch (error) {
        console.error(error);
        return json({ ok: false });
      }
    }
    const id = url.searchParams.get("id") || "";
    if (!ID.test(id)) return json({ ok: false }, 400);
    return json({ ok: true, messages: await read(store, id, Number(url.searchParams.get("after")) || 0) });
  }

  if (req.method === "POST") {
    if (!live(context)) return json({ ok: false, reason: "offline" }, 503);
    const body = await req.json().catch(() => ({}));
    const id = String(body.id || "");
    const text = String(body.text || "").trim().slice(0, MAX_TEXT);
    const topic = String(body.topic || "").slice(0, 60);
    if (!ID.test(id) || !text) return json({ ok: false }, 400);

    // Telegram first: the visitor only sees "sent" when Jonas has it.
    try {
      const sent = await telegram("sendMessage", {
        chat_id: env("TELEGRAM_CHAT_ID"),
        text: `Site, gesprek ${id.slice(0, 6)}${topic ? ` (${topic})` : ""}\n\n${text}\n\nAntwoord op dit bericht om te reageren.`,
      });
      await store.set(`t/${sent.message_id}`, id);
      await store.set("meta/last", id);
      await save(store, id, "visitor", text);
      return json({ ok: true, at: Date.now() });
    } catch (error) {
      console.error(error);
      return json({ ok: false, reason: "failed" }, 502);
    }
  }

  return json({ ok: false }, 405);
};

export const config = { path: ["/api/chat", "/api/chat/telegram"] };
