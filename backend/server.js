const express = require("express");
const app = express();

const allowedOrigin = "https://pyaytheinkyaw000-boop.github.io";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: "20kb" }));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "Pyay AI backend",
    model,
    apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.error("Gemini configuration error: GEMINI_API_KEY is missing");
      return res.status(503).json({
        error: "AI service is not configured yet. An adult account owner needs to set the API key in the hosting dashboard."
      });
    }

    const message = String(req.body.message || "").slice(0, 5000);
    if (!message.trim()) return res.status(400).json({ error: "Message required" });

    const mode = ["chat", "writer", "translate", "summary"].includes(req.body.mode)
      ? req.body.mode
      : "chat";

    const instruction = {
      chat: "You are Pyay AI, a safe and helpful multilingual assistant. Reply in the language the user uses.",
      writer: "You are Pyay AI Writer. Help create original, clear writing.",
      translate: "You are Pyay AI Translator. Translate faithfully; ask for a target language if unclear.",
      summary: "You are Pyay AI. Summarize accurately without adding facts."
    }[mode];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    let upstream;
    try {
      upstream = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          encodeURIComponent(model) +
          ":generateContent?key=" +
          encodeURIComponent(key),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [{ parts: [{ text: message }] }]
          }),
          signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const providerMessage = String(data.error?.message || "No provider error message").slice(0, 500);
      const providerCode = data.error?.status || String(data.error?.code || upstream.status);
      console.error("Gemini API request failed", {
        httpStatus: upstream.status,
        providerStatus: providerCode,
        providerMessage,
        model
      });

      if (upstream.status === 429) {
        return res.status(429).json({
          error: "AI ဝန်ဆောင်မှုကို ယာယီကန့်သတ်ထားပါသည်။ ခဏစောင့်ပြီး ထပ်စမ်းပါ။"
        });
      }
      if (upstream.status === 401 || upstream.status === 403) {
        return res.status(503).json({
          error: "AI API Key သို့မဟုတ် API ခွင့်ပြုချက်ကို အကောင့်ပိုင်ရှင်က စစ်ဆေးရန်လိုအပ်ပါသည်။"
        });
      }
      return res.status(502).json({
        error: "Gemini API မှ အမှားတုံ့ပြန်ချက် ရရှိပါသည်။",
        providerCode,
        providerMessage
      });
    }

    const reply = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
    if (!reply) {
      console.error("Gemini returned no text", { model, finishReason: data.candidates?.[0]?.finishReason });
      return res.status(502).json({ error: "AI မှ စာသားအဖြေ မရရှိပါ။ ထပ်စမ်းကြည့်ပါ။" });
    }

    return res.json({ reply });
  } catch (error) {
    console.error("Pyay AI server error:", error?.name || "Error", error?.message || "Unknown error");
    if (error?.name === "AbortError") {
      return res.status(504).json({ error: "AI တုံ့ပြန်ချိန် ကြာနေပါသည်။ ခဏစောင့်ပြီး ထပ်စမ်းပါ။" });
    }
    return res.status(500).json({ error: "Server error." });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log("Pyay AI backend started; model:", model);
});
