// The site's own translator: an open model on this server behind the chat API the site speaks
// (lib/translate.ts). Set up by deploy/translator.sh. Listens on 127.0.0.1 only, translates one
// text at a time and gives its memory back when there is nothing to do.
import http from "node:http";
import { Gemma4ChatWrapper, getLlama, LlamaChatSession } from "node-llama-cpp";

const { MODEL_FILE, TRANSLATOR_KEY = "", PORT = "8089" } = process.env;
const THREADS = Number(process.env.THREADS) || 2;
const CONTEXT = Number(process.env.CONTEXT) || 4096;
const IDLE_MS = 5 * 60_000;

const llama = await getLlama({ gpu: false, build: "never", maxThreads: THREADS });
let loaded, idle;
let last = Promise.resolve();

async function session() {
  clearTimeout(idle);
  if (!loaded) {
    const model = await llama.loadModel({ modelPath: MODEL_FILE, useMmap: false });
    const context = await model.createContext({ contextSize: CONTEXT, threads: THREADS });
    loaded = { model, context, sequence: context.getSequence() };
  }
  return loaded;
}
function rest() {
  clearTimeout(idle);
  idle = setTimeout(() => {
    last = last.then(async () => {
      const m = loaded;
      loaded = undefined;
      await m?.model.dispose();
    });
  }, IDLE_MS);
}

async function answer(messages, signal) {
  const text = (role) => messages.filter((m) => m.role === role).map((m) => String(m.content)).join("\n\n");
  const { sequence } = await session();
  try {
    const chat = new LlamaChatSession({ contextSequence: sequence, systemPrompt: text("system"), chatWrapper: /gemma-4/i.test(MODEL_FILE) ? new Gemma4ChatWrapper({ reasoning: false }) : "auto", autoDisposeSequence: false });
    const r = await chat.promptWithMeta(text("user"), { temperature: 0, budgets: { thoughtTokens: 0 }, maxTokens: Math.floor(CONTEXT / 2), signal, stopOnAbortSignal: false });
    chat.dispose();
    return { choices: [{ index: 0, message: { role: "assistant", content: r.responseText }, finish_reason: r.stopReason === "maxTokens" ? "length" : "stop" }] };
  } finally {
    rest();
  }
}

http
  .createServer(async (req, res) => {
    const fail = (code, message) => res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify({ error: { message } }));
    if (req.url === "/health") return res.end("ok");
    if (req.method !== "POST" || !req.url.endsWith("/chat/completions")) return fail(404, "not found");
    if (!TRANSLATOR_KEY || req.headers.authorization !== `Bearer ${TRANSLATOR_KEY}`) return fail(401, "key");
    let body = "";
    for await (const c of req) if ((body += c).length > 200_000) return fail(413, "too long");
    let messages;
    try {
      messages = JSON.parse(body).messages;
      if (!Array.isArray(messages)) throw 0;
    } catch {
      return fail(400, "bad request");
    }
    const stop = new AbortController();
    res.on("close", () => stop.abort());
    // A long text takes minutes: spaces (allowed before JSON) keep the connection from timing out.
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write(" ");
    const alive = setInterval(() => res.write(" "), 15_000);
    const mine = last.then(() => (stop.signal.aborted ? undefined : answer(messages, stop.signal)));
    last = mine.catch(() => {});
    try {
      res.end(JSON.stringify((await mine) ?? {}));
    } catch (e) {
      if (!stop.signal.aborted) console.error(e);
      res.end(JSON.stringify({ error: { message: String(e?.message ?? e) } }));
    } finally {
      clearInterval(alive);
    }
  })
  .listen(Number(PORT), "127.0.0.1", () => console.log(`translator ready on ${PORT}`));
