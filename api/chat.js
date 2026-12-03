// Vercel Serverless Function: /api/chat
// ตัวกลางเรียก Google Gemini API ฝั่งหลังบ้าน (ซ่อน API Key ของเจ้าของเว็บอย่างปลอดภัย)

const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 นาที
const RATE_LIMIT_MAX_REQ = 30;          // สูงสุด 30 ครั้ง/นาที ต่อ 1 IP
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.start > RATE_LIMIT_WINDOW_MS) {
    ipHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_REQ;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const model = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim().replace(/^models\//i, "");

  if (!apiKey) {
    return res.status(503).json({
      error: "เจ้าของเว็บยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Vercel Environment Variables"
    });
  }

  // Basic Rate Limiting
  const forwarded = req.headers["x-forwarded-for"];
  const clientIp = (Array.isArray(forwarded) ? forwarded[0] : (forwarded || "unknown")).split(",")[0].trim();
  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      error: "ส่งข้อความถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const { systemPrompt, contents } = body;

    if (!systemPrompt || typeof systemPrompt !== "string" || systemPrompt.length > 7000) {
      return res.status(400).json({ error: "Invalid systemPrompt" });
    }
    if (!Array.isArray(contents) || contents.length === 0 || contents.length > 30) {
      return res.status(400).json({ error: "Invalid conversation contents" });
    }

    // Sanitize contents to prevent oversized payloads
    const safeContents = contents.map((item) => ({
      role: item.role === "model" ? "model" : "user",
      parts: [
        {
          text: String(item?.parts?.[0]?.text || "").slice(0, 1500)
        }
      ]
    }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const geminiRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: safeContents,
        generationConfig: {
          temperature: 0.75,
          responseMimeType: "application/json"
        }
      })
    });

    const geminiData = await geminiRes.json();

    if (!geminiRes.ok) {
      const msg = geminiData?.error?.message || `Gemini HTTP ${geminiRes.status}`;
      return res.status(geminiRes.status).json({ error: msg });
    }

    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      return res.status(502).json({ error: "AI returned non-JSON output", raw: cleaned.slice(0, 300) });
    }

    return res.status(200).json(parsed);
  } catch (err) {
    console.error("API /api/chat error:", err);
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
};
