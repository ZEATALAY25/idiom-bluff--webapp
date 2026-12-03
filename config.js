// Vercel Serverless Function: /api/config
// ส่งเฉพาะค่าสาธารณะให้หน้าเว็บ (ห้ามส่ง GEMINI_API_KEY ออกไปเด็ดขาด)

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  return res.status(200).json({
    aiReady: Boolean((process.env.GEMINI_API_KEY || "").trim()),
    model: (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim(),
    supabaseUrl: (process.env.SUPABASE_URL || "").trim(),
    supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || "").trim()
  });
};
