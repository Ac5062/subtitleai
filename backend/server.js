import express from "express";
import multer from "multer";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { exec } from "child_process";
import { promisify } from "util";
import OpenAI from "openai";
import { createReadStream } from "fs";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Directories ──────────────────────────────────────────────────────────────
const DIRS = ["uploads", "audio", "outputs"].map((d) => {
  const p = path.join(__dirname, d);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  return p;
});
const [UPLOADS_DIR, AUDIO_DIR, OUTPUTS_DIR] = DIRS;

// ─── Groq (OpenAI-compatible, free Whisper) ───────────────────────────────────
const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json());
app.use("/outputs", express.static(OUTPUTS_DIR));

// ─── Multer ────────────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_, file, cb) => {
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    cb(null, unique + path.extname(file.originalname));
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB
  fileFilter: (_, file, cb) => {
    const allowed = /mp4|mov|avi|mkv|webm|mpeg|mpg/i;
    cb(null, allowed.test(path.extname(file.originalname)));
  },
});

// ─── SRT → ASS conversion ─────────────────────────────────────────────────────
function srtToAss(srt) {
  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,52,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,3,2,0,2,20,20,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  function srtTime(t) {
    return t.replace(",", ".").trim();
  }

  const events = srt
    .trim()
    .split(/\n\n+/)
    .map((block) => {
      const lines = block.trim().split("\n");
      if (lines.length < 3) return null;
      const [, timeLine, ...textLines] = lines;
      const [start, end] = timeLine.split(" --> ").map(srtTime);
      const text = textLines.join("\\N").replace(/\{.*?\}/g, "");
      return `Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`;
    })
    .filter(Boolean)
    .join("\n");

  return header + events;
}

// ─── SRT parse helper ─────────────────────────────────────────────────────────
function parseSrtTimestamp(ts) {
  const [h, m, rest] = ts.split(":");
  const [s, ms] = rest.replace(",", ".").split(".");
  return (
    parseInt(h) * 3600 +
    parseInt(m) * 60 +
    parseInt(s) +
    parseInt(ms) / 1000
  );
}

// ─── Upload & Process ─────────────────────────────────────────────────────────
app.post("/upload", upload.single("video"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No video file received" });

  const id = path.basename(req.file.filename, path.extname(req.file.filename));
  const videoPath = req.file.path;
  const audioPath = path.join(AUDIO_DIR, `${id}.mp3`);
  const srtPath = path.join(OUTPUTS_DIR, `${id}.srt`);
  const assPath = path.join(OUTPUTS_DIR, `${id}.ass`);
  const outputPath = path.join(OUTPUTS_DIR, `${id}_subtitled.mp4`);

  try {
    // 1. Extract audio (32kbps keeps file under Groq's 25MB limit for ~100min videos)
    await execAsync(
      `ffmpeg -y -i "${videoPath}" -vn -ar 16000 -ac 1 -b:a 32k "${audioPath}"`
    );

    // 2. Whisper transcription via Groq (free, fast)
    const transcription = await groq.audio.transcriptions.create({
      file: createReadStream(audioPath),
      model: "whisper-large-v3-turbo",
      response_format: "srt",
    });

    const srtContent = typeof transcription === "string" ? transcription : transcription.text;
    fs.writeFileSync(srtPath, srtContent, "utf8");

    // 3. Convert SRT → ASS
    const assContent = srtToAss(srtContent);
    fs.writeFileSync(assPath, assContent, "utf8");

    // 4. Burn subtitles into video
    // Escape Windows-style backslashes in path for ffmpeg filter
    const assEscaped = assPath.replace(/\\/g, "/").replace(/:/g, "\\:");
    await execAsync(
      `ffmpeg -y -i "${videoPath}" -vf "ass='${assEscaped}'" -c:a copy "${outputPath}"`
    );

    // 5. Cleanup temp files
    [videoPath, audioPath].forEach((f) => fs.existsSync(f) && fs.unlinkSync(f));

    const baseUrl = `${req.protocol}://${req.get("host")}`;

    res.json({
      success: true,
      videoUrl: `${baseUrl}/outputs/${id}_subtitled.mp4`,
      srtUrl: `${baseUrl}/outputs/${id}.srt`,
      srtContent,
      id,
    });
  } catch (err) {
    console.error("Processing error:", err);
    // Cleanup on error
    [videoPath, audioPath, srtPath, assPath, outputPath].forEach(
      (f) => fs.existsSync(f) && fs.unlinkSync(f)
    );
    res.status(500).json({ error: err.message || "Processing failed" });
  }
});

// ─── Health check ──────────────────────────────────────────────────────────────
app.get("/health", (_, res) => res.json({ status: "ok" }));

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => console.log(`SubtitleAI backend running on port ${PORT}`));
