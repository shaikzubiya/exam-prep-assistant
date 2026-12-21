import express, { type Request, type Response, type NextFunction } from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import {
  handleHealth,
  handleExtractDocument,
  handleAnalyzeSubject,
  handleGeneratePredictedPaper,
  handleGenerateStudyPlan,
  handleGeneratePracticeTest,
  handleAssistant,
} from "./api/_handlers.js";

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();

// Parse JSON for JSON API routes (leave multipart/form-data stream untouched for /api/extract-document)
app.use(express.json({ limit: "6mb" }));

// Mount the exact same handlers deployed as Vercel Serverless Functions under /api/*
app.all("/api/health", (req, res) => {
  handleHealth(req, res);
});
app.all("/api/extract-document", (req, res) => {
  void handleExtractDocument(req, res);
});
app.all("/api/analyze-subject", (req, res) => {
  void handleAnalyzeSubject(req, res);
});
app.all("/api/generate-predicted-paper", (req, res) => {
  void handleGeneratePredictedPaper(req, res);
});
app.all("/api/generate-study-plan", (req, res) => {
  void handleGenerateStudyPlan(req, res);
});
app.all("/api/generate-practice-test", (req, res) => {
  void handleGeneratePracticeTest(req, res);
});
app.all("/api/assistant", (req, res) => {
  void handleAssistant(req, res);
});

// Return JSON 404 for unknown /api/* routes so clients never receive empty/HTML responses
app.use("/api", (_req: Request, res: Response) => {
  res.status(404).json({ error: "Requested API endpoint was not found." });
});

// Express error handler (JSON body / unexpected errors)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err.name === "SyntaxError" && "status" in err && (err as { status?: number }).status === 400) {
    res.status(400).json({ error: "Invalid request data sent to the server. Please refresh and try again." });
    return;
  }
  if ("type" in err && (err as { type?: string }).type === "entity.too.large") {
    res.status(413).json({
      error: "The submitted study materials are too large to send at once. Try fewer papers or shorter text.",
    });
    return;
  }
  res.status(400).json({ error: err.message || "Unexpected request error." });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Prep Assistant server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
