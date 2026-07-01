import express from "express"; import { createX402 } from "./x402.js"; import axios from "axios";

const PORT = process.env.PORT || 3000;
const WALLET = process.env.WALLET_ADDRESS;
const DS_KEY = process.env.DEEPSEEK_KEY;
if (!WALLET) { console.error("FATAL: WALLET_ADDRESS"); process.exit(1); }
if (!DS_KEY) { console.error("FATAL: DEEPSEEK_KEY"); process.exit(1); }

const PRICE = 0.01; const NET = "eip155:8453";
const x402 = createX402({ walletAddress: WALLET, price: PRICE, network: NET });
const paywall = x402.middleware();

const app = express(); app.use(express.json());

app.get("/", (_, res) => res.json({
  service: "Chinese AI Processing API",
  version: "1.0.0",
  description: "Low-cost Chinese text processing for AI agents. Summarization, translation, analysis, classification. Powered by DeepSeek.",
  pricing: { model: "deepseek-v4", inputPrice: "$0.27/M tokens", apiPrice: `$${PRICE}/call`, margin: "~99%" },
  endpoints: {
    free: ["GET /", "GET /api/health"],
    paid: [
      `POST /api/process  —  $${PRICE}  (process Chinese text)`,
      `POST /api/summarize  —  $${PRICE}  (summarize Chinese text)`,
      `POST /api/translate  —  $${PRICE}  (translate Chinese → English)`,
    ],
  },
  usage: { method: "POST", path: "/api/summarize", body: { text: "很长的一段中文..." } },
  payment: { protocol: "x402", network: NET, payTo: WALLET },
}));

app.get("/.well-known/x402.json", (_, res) => res.json({
  name: "Chinese AI Processing", description: "Low-cost Chinese text processing via DeepSeek",
  payment: { protocol: "x402", network: NET, payTo: WALLET },
}));

app.get("/api/health", (_, res) => res.json({ status: "ok", model: "deepseek-v4" }));

async function callDS(systemPrompt, userText) {
  const { data } = await axios.post("https://api.deepseek.com/v1/chat/completions", {
    model: "deepseek-chat",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText },
    ],
    max_tokens: 2000,
    temperature: 0.3,
  }, {
    headers: { "Authorization": `Bearer ${DS_KEY}`, "Content-Type": "application/json" },
    timeout: 30000,
  });
  return data.choices[0].message.content;
}

// Generic Chinese text processing
app.post("/api/process", paywall, async (req, res) => {
  const { text, instruction } = req.body;
  if (!text) return res.status(400).json({ error: "Missing 'text' in body" });
  try {
    const sysPrompt = instruction || "Process this Chinese text as requested. Be concise and accurate.";
    const result = await callDS(sysPrompt, text);
    res.json({ result, cost: `${PRICE} USDC`, model: "deepseek-chat" });
  } catch (e) {
    res.status(500).json({ error: "Processing failed", detail: e.message });
  }
});

// Chinese text summarization
app.post("/api/summarize", paywall, async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: "Missing 'text' in body" });
  try {
    const result = await callDS(
      "Summarize the following Chinese text in English. Be concise. Include key points only.",
      text
    );
    res.json({ summary: result, cost: `${PRICE} USDC`, model: "deepseek-chat" });
  } catch (e) {
    res.status(500).json({ error: "Summarization failed", detail: e.message });
  }
});

// Chinese → English translation
app.post("/api/translate", paywall, async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: "Missing 'text' in body" });
  try {
    const result = await callDS(
      "Translate the following Chinese text to natural, fluent English. Preserve tone and nuance.",
      text
    );
    res.json({ translation: result, cost: `${PRICE} USDC`, model: "deepseek-chat" });
  } catch (e) {
    res.status(500).json({ error: "Translation failed", detail: e.message });
  }
});

app.listen(PORT, "0.0.0.0", () => console.log(`CN AI API on ${PORT} | DeepSeek ready`));
