# jonaskuiler.com

My personal site. One static page, no framework. The only dependencies are for the chat.

- `site/index.html` holds the story.
- `site/styles.css` holds the design.
- `site/main.js` holds the motion: the bands of light, the step counter and the entrances. The page is complete without it.
- `site/fonts/` holds Golos Text (SIL Open Font License), served from the site itself.

## Working on it

Open `site/index.html` in a browser, or run `npm start` for a local server.

## Deploying

The site runs on Vercel, project `jonaskuiler-com`. A push to `main` deploys
it: `npm run build` copies `site/` to `public/` (see `vercel.json`), and the
files in `api/` become Vercel Functions.

## Chat

Every contact button opens a chat window. `lib/chat.mjs` passes a visitor's
message to a Telegram bot and brings the reply back. It runs as two Vercel
Functions (`api/chat.mjs` and `api/chat/telegram.mjs`) and keeps messages in a
private Vercel Blob store connected to the project. It needs two environment
variables in Vercel, and only runs on the production deployment:

- `TELEGRAM_BOT_TOKEN`: the bot's token from @BotFather.
- `TELEGRAM_CHAT_ID`: the id of your own chat with that bot.

Without them the buttons keep their own links, and `/api/chat?status` names
which one is missing.

Each visitor gets a topic of their own in Telegram once topics are allowed:
switch on Threaded Mode for the bot in @BotFather (bot settings). You then
answer a visitor by typing in their topic. While topics are off, messages
arrive in the main chat and you answer with "reply" on the visitor's message.
What you type anywhere else (the main chat, a topic Telegram opened by itself)
is not sent: the bot asks whether it should go to the last conversation.

The window itself lives in `chat/window.jsx` (React, `useChat` from the AI SDK
and a Radix dialog). `npm run build` bundles it to `public/chat.js`, which the
page only fetches when someone opens the chat.

A third, optional variable turns on an assistant in the same window:

- `ANTHROPIC_API_KEY`: a key from the Claude Console.

The assistant answers simple questions from the text of the page while you are
away, under the label "AI-assistent". You get a copy of every answer in
Telegram, and it stops answering in a conversation as soon as you reply there.
It gives at most 12 answers per conversation and 200 per day. Set a spend limit
on the key in the Console as well.
