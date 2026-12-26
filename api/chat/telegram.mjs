// POST /api/chat/telegram: Telegram pushes Jonas's replies here.
import { telegramHook } from "../../lib/chat.mjs";

export default { fetch: telegramHook };
