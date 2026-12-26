// Chat between a visitor of the site and Jonas, relayed through a Telegram bot.
//
//   visitor  ->  POST /api/chat          ->  Telegram message to Jonas
//   Jonas replies in Telegram (as a reply to that message)
//            ->  POST /api/chat/telegram ->  stored
//   visitor  <-  GET  /api/chat?id=…&after=…
//
// Runs as two Vercel Functions, api/chat.mjs and api/chat/telegram.mjs, and
// keeps its messages in a private Vercel Blob store connected to the project.
//
// Needs two environment variables in Vercel:
//   TELEGRAM_BOT_TOKEN   token of the bot, from @BotFather
//   TELEGRAM_CHAT_ID     id of Jonas's own chat with that bot
// Without them GET /api/chat?status answers { ok: false } and the site keeps
// its old links, so no message can be sent into nothing.
//
// Optional: ANTHROPIC_API_KEY turns on an assistant that answers simple
// questions from the text of the page while Jonas is away. It is labelled as
// an assistant, every answer is copied to Jonas, and it goes quiet for good in
// a conversation once Jonas has replied there himself.

import { createHash, randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { get, list, put } from "@vercel/blob";
import { waitUntil } from "@vercel/functions";

const MAX_TEXT = 2000;
const MAX_ANSWERS = 12; // per conversation
const MAX_ANSWERS_A_DAY = 200; // over all conversations, a ceiling on spend
const ID = /^[a-z0-9-]{8,40}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const env = (name) => process.env[name] || "";

// A small key-value layer over the private Blob store. Reads skip the cache,
// because a message must show up the moment it is stored.
const store = {
  async get(key, options) {
    const result = await get(key, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return null;
    const text = await new Response(result.stream).text();
    return options?.type === "json" ? JSON.parse(text) : text;
  },
  async set(key, value) {
    await put(key, value, { access: "private", allowOverwrite: true, contentType: "text/plain; charset=utf-8" });
  },
  setJSON(key, value) {
    return this.set(key, JSON.stringify(value));
  },
  async keys(prefix) {
    const found = [];
    let cursor;
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      found.push(...page.blobs.map((blob) => blob.pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return found;
  },
};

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

// Only the production deployment is live, so a preview never takes the
// replies away from it.
const live = () => Boolean(env("TELEGRAM_BOT_TOKEN") && env("TELEGRAM_CHAT_ID")) && env("VERCEL_ENV") === "production";

// Why the chat is off, in words that give nothing away: which of the two
// variables the function cannot see, or that this is not the live site.
const offline = () => {
  const missing = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"].filter((name) => !env(name));
  if (missing.length) return { ok: false, reason: "missing", missing };
  return { ok: false, reason: "context", context: env("VERCEL_ENV") || "none" };
};

// Points the bot at this site once. Only the live site does this, so a
// preview build never takes the replies away from it.
const ensureWebhook = async (origin) => {
  const url = `${origin}/api/chat/telegram`;
  if ((await store.get("meta/webhook")) === url) return;
  await telegram("setWebhook", { url, secret_token: secret(), allowed_updates: ["message"] });
  await store.set("meta/webhook", url);
};

const save = (id, from, text) => {
  const at = Date.now();
  return store.setJSON(`c/${id}/${String(at).padStart(15, "0")}-${randomUUID().slice(0, 8)}`, { from, text, at });
};

const read = async (id, after) => {
  const keys = (await store.keys(`c/${id}/`)).sort().filter((key) => Number(key.split("/")[2].split("-")[0]) > after);
  return Promise.all(keys.map((key) => store.get(key, { type: "json" })));
};

/* ---------- Assistant ---------- */

// What the assistant knows is the page itself, so it never drifts from the site.
const pages = new Map();
const pageText = async (origin) => {
  if (pages.has(origin)) return pages.get(origin);
  const res = await fetch(`${origin}/`);
  if (!res.ok) throw new Error(`Page ${res.status}`);
  const text = (await res.text())
    .replace(/<(script|style|svg|dialog|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|section|summary|details|div|header|footer)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
  pages.set(origin, text);
  return text;
};

const instructions = (page) => `You answer visitors in the chat window on jonaskuiler.com, the site of Jonas Kuiler, a freelance developer.

The window is a direct line to Jonas. Every message a visitor sends is delivered to his phone and he answers in the same window when he can, which may take hours. You cover the time in between, so that someone with a simple question is not left waiting. Your messages are shown with the label "AI-assistent", apart from Jonas's own. Jonas gets a copy of everything you say.

You are an AI assistant and not Jonas. Speak about him as "Jonas" or "hij", never as "ik", and say plainly that you are an assistant if someone asks who they are talking to.

Everything you know about Jonas and his work is the text of the page, below. When the answer is in that text, give it in one to three sentences. When it is not there, say that you don't know and that Jonas will answer here himself. That covers his availability, what a specific project would cost or how long it would take, anything personal, and anything about making an agreement. In that case you can ask for the one thing that helps Jonas answer well: what they want to make and for whom, or a phone number or mail address if they have to leave.

Do not guess and do not fill gaps from general knowledge about freelancers. Visitors take what is said in this window as Jonas's word, so a price, date or promise that is not on the page becomes his problem. Never agree to anything on his behalf and never offer a discount or a term.

When a visitor is not asking anything but telling Jonas about their idea or leaving contact details, a single short line that Jonas has received it is enough.

Write in the language of the visitor; the page is Dutch, so Dutch unless they write in another language. Use plain text without Markdown, because the window shows characters as typed. Keep it as short as a chat message.

<page>
${page}
</page>`;

const today = () => new Date().toISOString().slice(0, 10);

// Runs after the visitor already has their "sent": a failure here only means
// no assistant answer, never a lost message.
const assist = async (id, origin) => {
  const history = await read(id, 0);
  if (history.some((m) => m.from === "jonas")) return; // Jonas is in the conversation
  if (history.filter((m) => m.from === "assistent").length >= MAX_ANSWERS) return;
  const used = Number(await store.get(`meta/ai/${today()}`)) || 0;
  if (used >= MAX_ANSWERS_A_DAY) return;
  await store.set(`meta/ai/${today()}`, String(used + 1));

  const client = new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") });
  let response;
  try {
    response = await client.messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: [{ type: "text", text: instructions(await pageText(origin)), cache_control: { type: "ephemeral" } }],
      messages: history.map((m) => ({ role: m.from === "assistent" ? "assistant" : "user", content: m.text })),
    });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) console.error("Assistant: the API key is not accepted");
    else if (error instanceof Anthropic.RateLimitError) console.error("Assistant: rate limited");
    else if (error instanceof Anthropic.APIError) console.error(`Assistant: API error ${error.status}`, error.message);
    else console.error(error);
    return;
  }
  if (response.stop_reason !== "end_turn") {
    console.error(`Assistant: no answer, stop reason ${response.stop_reason}`);
    return;
  }
  const answer = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("")
    .trim()
    .slice(0, MAX_TEXT);
  if (!answer) return;

  // Something may have arrived while the answer was being written: a newer
  // visitor message gets its own answer, and Jonas's own reply wins.
  const now = await read(id, history.at(-1).at);
  if (now.length) return;

  await save(id, "assistent", answer);
  const sent = await telegram("sendMessage", {
    chat_id: env("TELEGRAM_CHAT_ID"),
    text: `Assistent in gesprek ${id.slice(0, 6)}\n\n${answer}\n\nAntwoord op dit bericht om het over te nemen.`,
  });
  await store.set(`t/${sent.message_id}`, id);
};

// Jonas's replies, pushed by Telegram.
export const telegramHook = async (req) => {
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
  await save(id, "jonas", message.text.slice(0, MAX_TEXT));
  return json({ ok: true });
};

export const chat = async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    if (url.searchParams.has("status")) {
      if (!live()) return json(offline());
      try {
        await ensureWebhook(url.origin);
        return json({ ok: true, assistant: Boolean(env("ANTHROPIC_API_KEY")) });
      } catch (error) {
        console.error(error);
        return json({ ok: false, reason: "telegram" });
      }
    }
    const id = url.searchParams.get("id") || "";
    if (!ID.test(id)) return json({ ok: false }, 400);
    return json({ ok: true, messages: await read(id, Number(url.searchParams.get("after")) || 0) });
  }

  if (req.method === "POST") {
    if (!live()) return json({ ok: false, reason: "offline" }, 503);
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
      await save(id, "visitor", text);
      if (env("ANTHROPIC_API_KEY")) waitUntil(assist(id, url.origin).catch((error) => console.error(error)));
      return json({ ok: true, at: Date.now() });
    } catch (error) {
      console.error(error);
      return json({ ok: false, reason: "failed" }, 502);
    }
  }

  return json({ ok: false }, 405);
};
