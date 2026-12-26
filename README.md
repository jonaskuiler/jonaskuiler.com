# jonaskuiler.com

My personal site. One static page, no framework and no dependencies.

- `site/index.html` holds the story.
- `site/styles.css` holds the design.
- `site/main.js` holds the motion: the bands of light, the step counter and the entrances. The page is complete without it.
- `site/fonts/` holds Golos Text (SIL Open Font License), served from the site itself.

## Working on it

Open `site/index.html` in a browser, or run `npm start` for a local server.

## Deploying

Publish the `site/` folder as it is. Hosts that expect a build step can run
`npm run build`, which copies `site/` to `public/`.

## Chat

Every contact button opens a chat window. `netlify/functions/chat.mjs` passes a
visitor's message to a Telegram bot and brings the reply back. It needs two
environment variables in Netlify, and only runs on the live site:

- `TELEGRAM_BOT_TOKEN`: the bot's token from @BotFather.
- `TELEGRAM_CHAT_ID`: the id of your own chat with that bot.

Without them the buttons keep their own links. Reply to a visitor by replying
to their message in Telegram.

A third, optional variable turns on an assistant in the same window:

- `ANTHROPIC_API_KEY`: a key from the Claude Console.

The assistant answers simple questions from the text of the page while you are
away, under the label "AI-assistent". You get a copy of every answer in
Telegram, and it stops answering in a conversation as soon as you reply there.
It gives at most 12 answers per conversation and 200 per day. Set a spend limit
on the key in the Console as well.
