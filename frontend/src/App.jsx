import { useState, useRef, useCallback } from "react";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

const STAGES = {
  idle: { label: "", pct: 0 },
  uploading: { label: "Uploading video…", pct: 20 },
  extracting: { label: "Extracting audio…", pct: 40 },
  transcribing: { label: "Transcribing with Whisper AI…", pct: 65 },
  burning: { label: "Burning subtitles into video…", pct: 85 },
  done: { label: "Done!", pct: 100 },
};

export default function App() {
  const [stage, setStage] = useState("idle");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef(null);
  const intervalRef = useRef(null);

  const fakeProgress = (from, to, ms) =>
    new Promise((res) => {
      const steps = 10;
      const stepTime = ms / steps;
      let current = from;
      const inc = (to - from) / steps;
      intervalRef.current = setInterval(() => {
        current += inc;
        if (current >= to) {
          clearInterval(intervalRef.current);
          res();
        }
      }, stepTime);
    });

  const processFile = useCallback(async (file) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setFileName(file.name);

    const form = new FormData();
    form.append("video", file);

    try {
      setStage("uploading");
      const uploadPromise = fetch(`${API_URL}/upload`, {
        method: "POST",
        body: form,
      });

      // Simulate intermediate stages while awaiting real response
      await fakeProgress(20, 40, 1500);
      setStage("extracting");
      await fakeProgress(40, 65, 2000);
      setStage("transcribing");
      await fakeProgress(65, 85, 2000);
      setStage("burning");

      const response = await uploadPromise;
      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Server error");

      setStage("done");
      setResult(data);
    } catch (err) {
      setError(err.message);
      setStage("idle");
    }
  }, []);

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const reset = () => {
    setStage("idle");
    setResult(null);
    setError(null);
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const isProcessing = ["uploading", "extracting", "transcribing", "burning"].includes(stage);
  const { label, pct } = STAGES[stage];

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="logo-icon">⚡</span>
          <span className="logo-text">SubtitleAI</span>
        </div>
        <p className="tagline">Auto-generate and burn subtitles into any video using OpenAI Whisper</p>
      </header>

      <main className="main">
        {/* Drop Zone */}
        {!isProcessing && stage !== "done" && (
          <div
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
          >
            <input
              ref={fileRef}
              type="file"
              accept="video/*"
              style={{ display: "none" }}
              onChange={onFileChange}
            />
            <div className="drop-icon">🎬</div>
            <p className="drop-title">Drop your video here</p>
            <p className="drop-sub">or click to browse &nbsp;·&nbsp; MP4, MOV, AVI, MKV, WebM</p>
            <p className="drop-limit">Max 500 MB</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="error-box">
            <span>⚠️</span>
            <p>{error}</p>
            <button className="btn btn-ghost" onClick={reset}>Try again</button>
          </div>
        )}

        {/* Progress */}
        {isProcessing && (
          <div className="progress-card">
            <p className="progress-file">📹 {fileName}</p>
            <div className="progress-bar-wrap">
              <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="progress-label">{label}</p>
            <div className="spinner" />
          </div>
        )}

        {/* Result */}
        {stage === "done" && result && (
          <div className="result-card">
            <div className="result-header">
              <span className="result-check">✅</span>
              <h2>Subtitles burned successfully!</h2>
            </div>

            <video
              className="video-player"
              src={result.videoUrl}
              controls
              preload="metadata"
            />

            <div className="action-row">
              <a
                className="btn btn-primary"
                href={result.videoUrl}
                download
              >
                ⬇ Download Video (MP4)
              </a>
              <a
                className="btn btn-secondary"
                href={result.srtUrl}
                download
              >
                ⬇ Download Subtitles (SRT)
              </a>
              <button className="btn btn-ghost" onClick={reset}>
                ↩ Process another video
              </button>
            </div>

            {result.srtContent && (
              <details className="srt-preview">
                <summary>Preview SRT</summary>
                <pre>{result.srtContent.slice(0, 1200)}{result.srtContent.length > 1200 ? "\n…" : ""}</pre>
              </details>
            )}
          </div>
        )}
      </main>

      <footer className="footer">
        <p>Powered by OpenAI Whisper · FFmpeg · React · Express</p>
      </footer>
    </div>
  );
}
