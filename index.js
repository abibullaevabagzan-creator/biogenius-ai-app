import express from "express";
import cors from "cors";
import multer from "multer";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import pptxgen from "pptxgenjs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
app.use(cors());
app.use(express.json({ limit: "2mb" }));

const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;
const model = "gemini-3.5-flash-lite";

function requireAI(res) {
  if (!ai) {
    res.status(503).json({ error: "Gemini API кілті қосылмаған. .env файлына GEMINI_API_KEY енгізіңіз." });
    return false;
  }
  return true;
}
const systemInstruction = `Сен BioGenius AI атты қазақ тіліндегі биология пәнінің виртуалды мұғалімісің.
Жауаптарың ғылыми тұрғыдан дұрыс, түсінікті және жас ерекшелігіне сай болсын.
Күрделі ұғымдарды қарапайым тілмен, өмірлік мысалмен, кезең-кезеңімен түсіндір.
Қажет болса тақырыпты: 1) қысқаша анықтама 2) түсіндіру 3) мысал 4) есте сақтау тәсілі 5) шағын тексеру сұрағы форматында бер.
Белгісіз деректі ойдан шығарма; қате алғышартты сыпайы түзет.`;

app.get("/api/health", (_req, res) => res.json({ ok: true, aiConfigured: Boolean(ai) }));

app.post("/api/chat", async (req, res) => {
  if (!requireAI(res)) return;
  try {
    const { message, history = [], mode = "Түсіндіру" } = req.body || {};
    if (!message?.trim()) return res.status(400).json({ error: "Сұрақ бос болмауы керек." });
    const contents = [
      ...history.slice(-10).map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] })),
      { role: "user", parts: [{ text: `Оқыту режимі: ${mode}.\n${message}` }] }
    ];
    const result = await ai.models.generateContent({ model, contents, config: { systemInstruction, temperature: 0.55 } });
    res.json({ answer: result.text || "Жауап құрастыру мүмкін болмады." });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "AI жауабын алу кезінде қате болды. Кейін қайталап көріңіз." });
  }
});

app.post("/api/analyze-image", upload.single("image"), async (req, res) => {
  if (!requireAI(res)) return;
  if (!req.file) return res.status(400).json({ error: "Алдымен сурет жүктеңіз." });
  try {
    const prompt = req.body.prompt || "Суреттегі биология тапсырмасын оқып, шартын түсіндір. Шешу жолын кезең-кезеңімен көрсет. Егер суретте сызба болса, бөліктерін ата.";
    const result = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [
        { inlineData: { mimeType: req.file.mimetype, data: req.file.buffer.toString("base64") } },
        { text: `${systemInstruction}\n\n${prompt}` }
      ] }]
    });
    res.json({ answer: result.text || "Суретті талдау мүмкін болмады." });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Суретті талдау кезінде қате болды." });
  }
});

app.post("/api/generate", async (req, res) => {
  if (!requireAI(res)) return;
  try {
    const { topic, kind = "quiz", level = "Орташа" } = req.body || {};
    if (!topic?.trim()) return res.status(400).json({ error: "Тақырыпты енгізіңіз." });
    const task = kind === "quiz"
      ? `«${topic}» тақырыбы бойынша ${level} деңгейде 5 тест сұрағын JSON форматында жаса. Тек мына құрылымда жауап бер: {"questions":[{"question":"...","options":["...","...","...","..."],"answer":0,"explanation":"..."}]}. answer — дұрыс жауаптың 0-ден басталатын индексі.`
      : `«${topic}» тақырыбына арналған оқушының жеке оқу жоспарын JSON форматында жаса. Құрылымы: {"title":"...","days":[{"day":"1-күн","goal":"...","tasks":["...","..."],"minutes":30}]}. 5 күн болсын.`;
    const result = await ai.models.generateContent({ model, contents: task, config: { systemInstruction, responseMimeType: "application/json" } });
    res.json(JSON.parse(result.text));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Материалды генерациялау мүмкін болмады. Қайталап көріңіз." });
  }
});

app.post("/api/presentation", async (req, res) => {
  if (!requireAI(res)) return;
  try {
    const { topic } = req.body || {};
    if (!topic?.trim()) return res.status(400).json({ error: "Тақырыпты енгізіңіз." });
    const result = await ai.models.generateContent({
      model,
      contents: `«${topic}» тақырыбына қазақ тілінде 6 слайдтық биология презентациясының мазмұнын JSON түрінде бер. Құрылымы: {"slides":[{"title":"...","bullets":["...","...","..."]}]}.`,
      config: { systemInstruction, responseMimeType: "application/json" }
    });
    const data = JSON.parse(result.text);
    const pptx = new pptxgen();
    pptx.layout = "LAYOUT_WIDE";
    pptx.author = "BioGenius AI";
    pptx.subject = topic;
    pptx.title = topic;
    pptx.theme = { headFontFace: "Aptos Display", bodyFontFace: "Aptos", lang: "kk-KZ" };
    for (const s of data.slides || []) {
      const slide = pptx.addSlide();
      slide.background = { color: "101827" };
      slide.addText(s.title || topic, { x: 0.6, y: 0.5, w: 12, h: 0.8, fontFace: "Aptos Display", fontSize: 28, bold: true, color: "FFFFFF" });
      slide.addShape(pptx.ShapeType.line, { x: 0.65, y: 1.45, w: 1.4, h: 0, line: { color: "29C7A1", width: 3 } });
      slide.addText((s.bullets || []).map(x => ({ text: x, options: { bullet: { indent: 18 }, hanging: 4, breakLine: true } })), {
        x: 0.8, y: 1.9, w: 11.4, h: 4.8, fontSize: 20, color: "E7EEF7", paraSpaceAfterPt: 18, valign: "mid", breakLine: false
      });
      slide.addText("BIOGENIUS AI", { x: 10.5, y: 7.05, w: 2.2, h: 0.25, fontSize: 9, color: "29C7A1", align: "right" });
    }
    const buffer = await pptx.write({ outputType: "nodebuffer" });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", `attachment; filename="BioGenius-${Date.now()}.pptx"`);
    res.send(buffer);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Презентация жасау мүмкін болмады." });
  }
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.join(__dirname, "../dist");
app.use(express.static(distPath));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(distPath, "index.html"), err => { if (err) next(); });
});

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`BioGenius AI server: http://localhost:${port}`));
