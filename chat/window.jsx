// The chat window. Loaded only when a visitor opens it, so the page itself
// stays free of dependencies.
//
// Two libraries do the parts that are easy to get wrong by hand:
//   @ai-sdk/react            useChat keeps the conversation: messages, the
//                            sending state, errors and retry.
//   @radix-ui/react-dialog   the window itself: focus stays inside it, Escape
//                            closes it, and a screen reader hears it as a dialog.
//
// The relay at /api/chat is not a streaming model endpoint: a message goes to
// Jonas's phone, and answers come back later from him or within seconds from
// the assistant. The transport below fits that to what useChat expects.

import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useChat } from "@ai-sdk/react";
import * as Dialog from "@radix-ui/react-dialog";

const API = "/api/chat";
const ASSISTANT_WAIT = 20000; // how long "sending" waits for the assistant
const openers = {
  idee: "Hoi! Wat wil je maken, en voor wie?",
  dag: "Hoi! Vertel in een paar zinnen wat je wilt verkennen, dan plannen we de dag.",
  maand: "Hoi! Om welke website of app gaat het, en wat moet er beter?",
};
const AWAY =
  "Bezorgd. Ik antwoord hier zodra ik kan. Moet je weg? Zet je nummer of mail erbij, dan kom ik bij je terug.";

const conversation = () => {
  let id = localStorage.getItem("chat-id") || "";
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("chat-id", id);
  }
  return id;
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const textOf = (message) =>
  message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
const toMessage = (m) => ({
  id: `${m.from}-${m.at}`,
  role: m.from === "visitor" ? "user" : "assistant",
  metadata: { from: m.from, at: m.at },
  parts: [{ type: "text", text: m.text }],
});
const local = (text) => ({
  id: `local-${Date.now()}`,
  role: "assistant",
  metadata: { from: "jonas", local: true },
  parts: [{ type: "text", text }],
});

// One reader of the relay for the whole window. Every stored message is
// handed out once, whoever asks first.
const createInbox = (id) => {
  let last = 0;
  const seen = new Set();
  return {
    async fresh() {
      const res = await fetch(`${API}?id=${id}&after=${last}`);
      const data = await res.json();
      return (data.messages || []).filter((m) => {
        last = Math.max(last, m.at);
        // The page's own button for a running conversation reads these.
        localStorage.setItem("chat-seen", String(last));
        if (m.from === "visitor") localStorage.setItem("chat-started", "1");
        if (seen.has(m.at)) return false;
        seen.add(m.at);
        return true;
      });
    },
  };
};

function Chat({ kind, opened, opener }) {
  const id = useMemo(conversation, []);
  const inbox = useMemo(() => createInbox(id), [id]);
  const waiting = useRef([]); // answers that arrived while a send was running
  const topic = useRef(kind);
  const told = useRef(false);
  topic.current = kind;

  const transport = useMemo(
    () => ({
      async sendMessages({ messages, abortSignal }) {
        const text = textOf(messages.findLast((message) => message.role === "user"));
        const res = await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, text, topic: topic.current }),
          signal: abortSignal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error("not sent");
        localStorage.setItem("chat-started", "1");
        window.dispatchEvent(new Event("chat:started"));
        if (!data.answering && !told.current) waiting.current.push({ away: true });
        told.current = true;

        return new ReadableStream({
          async start(controller) {
            const until = Date.now() + (data.answering ? ASSISTANT_WAIT : 0);
            let answer;
            while (!answer && Date.now() < until && !abortSignal?.aborted) {
              await pause(1500);
              const fresh = await inbox.fresh().catch(() => []);
              for (const m of fresh) {
                if (m.from === "assistent" && !answer) answer = m;
                else if (m.from !== "visitor") waiting.current.push(m);
              }
            }
            if (answer) {
              controller.enqueue({ type: "start", messageMetadata: { from: "assistent", at: answer.at } });
              controller.enqueue({ type: "text-start", id: "text" });
              controller.enqueue({ type: "text-delta", id: "text", delta: answer.text });
              controller.enqueue({ type: "text-end", id: "text" });
              controller.enqueue({ type: "finish" });
            }
            controller.close();
          },
        });
      },
      async reconnectToStream() {
        return null;
      },
    }),
    [id, inbox],
  );

  const { messages, setMessages, sendMessage, regenerate, status, error, clearError } = useChat({ id, transport });
  const busy = status === "submitted" || status === "streaming";

  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState("");
  const [answered, setAnswered] = useState(false);
  const input = useRef(null);
  const end = useRef(null);

  useEffect(() => setOpen(true), [opened]);
  useEffect(() => {
    window.dispatchEvent(new Event(open ? "chat:open" : "chat:closed"));
  }, [open]);

  // What was said before, or else Jonas's opening line.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    inbox
      .fresh()
      .catch(() => [])
      .then((history) => {
        if (history.some((m) => m.from === "jonas")) setAnswered(true);
        if (history.length) told.current = true;
        setMessages(history.length ? history.map(toMessage) : [local(openers[kind] || openers.idee)]);
      });
  }, []);

  // Answers from Jonas arrive whenever he has time. They join the
  // conversation between sends, never in the middle of one.
  useEffect(() => {
    if (!open || busy) return undefined;
    const take = async (poll) => {
      const fresh = poll ? await inbox.fresh().catch(() => []) : [];
      const arrived = [...waiting.current.splice(0), ...fresh.filter((m) => m.from !== "visitor")];
      if (!arrived.length) return;
      if (arrived.some((m) => m.from === "jonas")) setAnswered(true);
      setMessages((current) => [...current, ...arrived.map((m) => (m.away ? local(AWAY) : toMessage(m)))]);
    };
    take(false);
    const timer = setInterval(() => take(true), 4000);
    return () => clearInterval(timer);
  }, [open, busy, inbox]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, status]);

  const submit = (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    if (error) clearError();
    setDraft("");
    sendMessage({ text });
  };

  const state = error
    ? "Je laatste bericht is niet verzonden"
    : answered
      ? "Jonas heeft geantwoord"
      : "Je bericht komt direct op mijn telefoon";

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="chat-veil" />
        <Dialog.Content
          className="chat"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            input.current?.focus();
          }}
          // Back to the button that opened it. Safari does not focus a button
          // on click, so the place is handed over instead of remembered.
          onCloseAutoFocus={(event) => {
            if (!opener?.isConnected || opener.hidden) return;
            event.preventDefault();
            opener.focus();
          }}
        >
          <header>
            <img src="jonas-480.jpg" alt="" width="40" height="40" />
            <div>
              <Dialog.Title>Jonas</Dialog.Title>
              <Dialog.Description>{state}</Dialog.Description>
            </div>
            <Dialog.Close className="chat-close" aria-label="Sluit de chat">
              <span aria-hidden="true">×</span>
            </Dialog.Close>
          </header>

          <ol className="log" role="log" aria-live="polite" aria-label="Berichten" tabIndex={0}>
            {messages.map((message, index) => {
              const text = textOf(message);
              if (!text) return null;
              const from = message.role === "user" ? "visitor" : message.metadata?.from || "assistent";
              const failed = error && message.role === "user" && index === messages.length - 1;
              const sending = busy && message.role === "user" && index === messages.length - 1;
              return (
                <li key={message.id} className={[from, failed ? "fail" : "", sending ? "wait" : ""].join(" ").trim()}>
                  <span className="who">
                    {from === "visitor" ? "Jij" : from === "assistent" ? "AI-assistent" : "Jonas"}
                  </span>
                  <span className="text">{text}</span>
                </li>
              );
            })}
            {error && (
              <li className="retry">
                <span role="alert">Niet verzonden.</span>{" "}
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    regenerate();
                  }}
                >
                  Probeer opnieuw
                </button>
              </li>
            )}
            <li ref={end} className="end" aria-hidden="true" />
          </ol>

          <form onSubmit={submit}>
            <label htmlFor="chat-input">Je bericht</label>
            <textarea
              id="chat-input"
              ref={input}
              rows={1}
              maxLength={2000}
              placeholder="Schrijf een bericht"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
              }}
            />
            <button type="submit" className="btn" aria-disabled={busy || !draft.trim()}>
              {busy ? "Bezig" : "Stuur"}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

let root;
let opened = 0;

// kind is the button that was used (idee, dag or maand). It sets the opening
// line and travels with every message, so each path can get its own behaviour.
export const open = (kind, opener) => {
  if (!root) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
  opened += 1;
  root.render(<Chat kind={kind} opened={opened} opener={opener} />);
};
