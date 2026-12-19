import express, { Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import multer from "multer";
import mammoth from "mammoth";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-helium";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const app = express();
app.use(express.json({ limit: "6mb" }));

// Safe in-memory file upload handler (max 10 MB per file)
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "text/markdown",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"];
    if (ALLOWED_MIME_TYPES.has(file.mimetype) || allowedExt.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error("Unsupported file type. Upload PDF, DOCX, TXT, PNG, JPG, or WEBP files."));
    }
  },
});

function requireApiKey(): string | null {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.trim() === "") {
    return "Gemini API key is not configured. Please check the Settings > Secrets panel.";
  }
  return null;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key is invalid or unauthorized. Please check Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 502,
      message: "The requested Gemini model is currently unavailable. Please try again later.",
    };
  }
  return {
    status: 500,
    message: raw.length > 0 && raw.length < 280 ? raw : "Failed to complete AI analysis. Please try again.",
  };
}

function parseJsonSafely<T>(rawText: string | undefined): T {
  if (!rawText || !rawText.trim()) {
    throw new Error("Empty response received from the AI model.");
  }
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  return JSON.parse(cleaned) as T;
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = msg.includes("503") || msg.includes("500") || msg.includes("overloaded") || msg.includes("ECONNRESET");
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

// Health check
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// 1. Document text extraction (PDF, DOCX, TXT, MD, Images)
app.post("/api/extract-document", upload.single("file"), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: "No file uploaded." });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype;

    // Plain text / Markdown
    if (ext === ".txt" || ext === ".md" || mime === "text/plain" || mime === "text/markdown") {
      const text = file.buffer.toString("utf-8").trim();
      res.json({
        fileName: file.originalname,
        mimeType: mime,
        charCount: text.length,
        extractedText: text,
      });
      return;
    }

    // DOCX extraction via mammoth
    if (
      ext === ".docx" ||
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const text = (result.value || "").trim();
      if (!text) {
        res.status(422).json({ error: "No readable text found in this DOCX file." });
        return;
      }
      res.json({
        fileName: file.originalname,
        mimeType: mime,
        charCount: text.length,
        extractedText: text,
      });
      return;
    }

    // PDF or Image -> Gemini multimodal extraction
    const keyErr = requireApiKey();
    if (keyErr) {
      res.status(503).json({ error: keyErr });
      return;
    }

    const isPdf = ext === ".pdf" || mime === "application/pdf";
    const resolvedMime = isPdf
      ? "application/pdf"
      : ext === ".png" || mime === "image/png"
      ? "image/png"
      : ext === ".webp" || mime === "image/webp"
      ? "image/webp"
      : "image/jpeg";

    const base64Data = file.buffer.toString("base64");

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You are an accurate academic document OCR and transcription engine. Extract ALL text verbatim from the uploaded university syllabus or question paper. Preserve unit/chapter numbers, section headings, question numbering, years, and marks annotations (e.g., [2M], [5M], [10M]). Do not summarize, comment, or invent missing text.",
        input: [
          {
            type: isPdf ? "document" : "image",
            mime_type: resolvedMime,
            data: base64Data,
          },
          {
            type: "text",
            text: "Extract the complete text from this academic document cleanly, preserving structure, unit numbers, and mark values.",
          },
        ],
        generation_config: { thinking_level: "low" },
        store: false,
      })
    );

    const extractedText = (interaction.output_text ?? "").trim();
    if (!extractedText) {
      res.status(422).json({ error: "Could not extract readable text from this file." });
      return;
    }

    res.json({
      fileName: file.originalname,
      mimeType: resolvedMime,
      charCount: extractedText.length,
      extractedText,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 2. Analyze syllabus & multiple previous-year question papers
const AnalyzeSchema = z.object({
  subjectName: z.string().min(2).max(160),
  examTotalMarks: z.number().int().min(10).max(200).default(100),
  syllabusText: z.string().min(20).max(120000),
  papers: z
    .array(
      z.object({
        label: z.string().min(1).max(100),
        year: z.string().max(20).optional().default(""),
        text: z.string().min(10).max(100000),
      })
    )
    .max(10)
    .default([]),
});

app.post("/api/analyze-subject", async (req: Request, res: Response) => {
  const keyErr = requireApiKey();
  if (keyErr) {
    res.status(503).json({ error: keyErr });
    return;
  }

  const parsed = AnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please provide a valid subject name and sufficient syllabus text (at least 20 characters).",
    });
    return;
  }

  const { subjectName, examTotalMarks, syllabusText, papers } = parsed.data;

  try {
    const papersBlock =
      papers.length > 0
        ? papers
            .map(
              (p, idx) =>
                `--- PREVIOUS PAPER ${idx + 1}: ${p.label}${p.year ? ` (${p.year})` : ""} ---\n${p.text.slice(0, 28000)}`
            )
            .join("\n\n")
        : "No previous-year papers provided. Base weightage estimates carefully on syllabus breadth, core foundational importance, and standard university examination structure, and explicitly note this in the overview.";

    const prompt = `Analyze the following college subject materials carefully.

Subject: ${subjectName}
Total Exam Marks: ${examTotalMarks}
Number of Previous Papers Provided: ${papers.length}

--- SYLLABUS ---
${syllabusText.slice(0, 35000)}

${papersBlock}

Requirements:
1. Extract and organize ALL actual units/chapters strictly from the syllabus (do not invent unrelated chapters).
2. Calculate realistic chapter-wise weightage percentages that sum to exactly 100%, and estimatedMarks proportional to ${examTotalMarks}.
3. Assign priority ("High", "Medium", or "Low") based on frequency in previous papers and syllabus importance.
4. For every chapter, list 3-6 specific keyTopics from the syllabus with importance ("High", "Medium", "Low"), repeatedCount (exact count grounded in the provided papers, or 0 if no papers were provided), concise description, and one focused sampleQuestion.
5. For every chapter, list 2-4 importantQuestions drawn directly from patterns in the papers and syllabus.
6. Identify genuinely repeated questions or recurring concepts across the provided papers in repeatedQuestions (empty array only if no papers were uploaded).
7. Summarize the examPattern (sections, mark distribution, recurringThemes).`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You are an expert university exam strategist and curriculum analyst. Analyze ONLY the supplied syllabus and previous-year question papers. Never fabricate paper appearances or fake years. Return strictly valid JSON matching the schema.",
        input: prompt,
        generation_config: { thinking_level: "medium" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              overview: { type: "string" },
              papersAnalyzedSummary: { type: "string" },
              chapters: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    unitNumber: { type: "integer" },
                    title: { type: "string" },
                    summary: { type: "string" },
                    weightagePercent: { type: "number" },
                    estimatedMarks: { type: "number" },
                    priority: { type: "string", enum: ["High", "Medium", "Low"] },
                    frequencyScore: { type: "number" },
                    keyTopics: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          title: { type: "string" },
                          importance: { type: "string", enum: ["High", "Medium", "Low"] },
                          repeatedCount: { type: "integer" },
                          description: { type: "string" },
                          sampleQuestion: { type: "string" },
                        },
                        required: ["id", "title", "importance", "repeatedCount", "description", "sampleQuestion"],
                      },
                    },
                    importantQuestions: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          question: { type: "string" },
                          marks: { type: "integer" },
                          frequencyNote: { type: "string" },
                        },
                        required: ["question", "marks", "frequencyNote"],
                      },
                    },
                  },
                  required: [
                    "id",
                    "unitNumber",
                    "title",
                    "summary",
                    "weightagePercent",
                    "estimatedMarks",
                    "priority",
                    "frequencyScore",
                    "keyTopics",
                    "importantQuestions",
                  ],
                },
              },
              repeatedQuestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    question: { type: "string" },
                    topic: { type: "string" },
                    chapterTitle: { type: "string" },
                    appearances: { type: "integer" },
                    years: { type: "array", items: { type: "string" } },
                    typicalMarks: { type: "integer" },
                    insight: { type: "string" },
                  },
                  required: ["question", "topic", "chapterTitle", "appearances", "years", "typicalMarks", "insight"],
                },
              },
              examPattern: {
                type: "object",
                properties: {
                  totalMarks: { type: "integer" },
                  sections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        label: { type: "string" },
                        marksPerQuestion: { type: "integer" },
                        count: { type: "integer" },
                        description: { type: "string" },
                      },
                      required: ["label", "marksPerQuestion", "count", "description"],
                    },
                  },
                  recurringThemes: { type: "array", items: { type: "string" } },
                },
                required: ["totalMarks", "sections", "recurringThemes"],
              },
            },
            required: ["overview", "papersAnalyzedSummary", "chapters", "repeatedQuestions", "examPattern"],
          },
        },
      })
    );

    const data = parseJsonSafely<Record<string, unknown>>(interaction.output_text);
    res.json(data);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 3. Generate Predicted Probable Question Paper
const PredictedPaperSchema = z.object({
  subjectName: z.string().min(2).max(160),
  examTotalMarks: z.number().int().min(10).max(200).default(100),
  focusMode: z.enum(["balanced", "high-weightage", "weak-chapters"]).default("balanced"),
  chapters: z.array(
    z.object({
      unitNumber: z.number(),
      title: z.string(),
      weightagePercent: z.number(),
      priority: z.string(),
      preparation: z.string().optional(),
      keyTopics: z.array(z.string()),
    })
  ).min(1),
  repeatedQuestions: z.array(
    z.object({
      question: z.string(),
      chapterTitle: z.string(),
      typicalMarks: z.number(),
    })
  ).default([]),
});

app.post("/api/generate-predicted-paper", async (req: Request, res: Response) => {
  const keyErr = requireApiKey();
  if (keyErr) {
    res.status(503).json({ error: keyErr });
    return;
  }

  const parsed = PredictedPaperSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid analysis data provided for paper generation." });
    return;
  }

  const { subjectName, examTotalMarks, focusMode, chapters, repeatedQuestions } = parsed.data;

  try {
    const focusInstruction =
      focusMode === "high-weightage"
        ? "Emphasize high-weightage units and frequently repeated concepts."
        : focusMode === "weak-chapters"
        ? "Include extra diagnostic questions from units where preparation is marked Poor or Average."
        : "Cover all syllabus units proportionally to their historical weightage.";

    const prompt = `Generate a realistic, unit-wise probable university examination question paper for "${subjectName}" (Total reference marks: ${examTotalMarks}).
Focus Mode: ${focusMode}. ${focusInstruction}

Units & Key Topics:
${chapters
  .map(
    (c) =>
      `Unit ${c.unitNumber}: ${c.title} (Weightage: ${c.weightagePercent}%, Priority: ${c.priority}, Student Prep: ${c.preparation || "Unrated"})\n  Topics: ${c.keyTopics.join(", ")}`
  )
  .join("\n")}

Recurring Historical Patterns:
${
  repeatedQuestions.length > 0
    ? repeatedQuestions.map((r) => `- [${r.chapterTitle}, ${r.typicalMarks}M] ${r.question}`).join("\n")
    : "No historical question overlaps uploaded — derive carefully from syllabus depth."
}

Structure the predicted paper clearly with THREE mark sections:
- Part A: 2-mark questions (short definitions, core formulas, crisp distinctions) — generate 8-10 questions covering the units.
- Part B: 5-mark questions (explanations, comparisons, derivations, short numericals) — generate 6-8 questions organized unit-wise.
- Part C: 10-mark questions (comprehensive analysis, full algorithms/proofs, essay-style or design problems) — generate 4-5 questions organized unit-wise.

Include unitNumber, chapterTitle, difficulty ("Easy", "Medium", "Hard"), rationale (why this question is probable), and concise answerOutline (bulleted key points to score full marks).`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You are a senior university professor drafting a probable model exam question paper based strictly on syllabus analysis and historical question patterns. Clearly frame outputs as predictions for strategic practice, never guaranteed actual exam questions. Return valid JSON.",
        input: prompt,
        generation_config: { thinking_level: "medium" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              durationLabel: { type: "string" },
              totalMarks: { type: "integer" },
              generalInstructions: { type: "array", items: { type: "string" } },
              disclaimer: { type: "string" },
              sections: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    code: { type: "string" },
                    title: { type: "string" },
                    marksPerQuestion: { type: "integer" },
                    instructions: { type: "string" },
                    questions: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          number: { type: "string" },
                          unitNumber: { type: "integer" },
                          chapterTitle: { type: "string" },
                          marks: { type: "integer" },
                          difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
                          question: { type: "string" },
                          rationale: { type: "string" },
                          answerOutline: { type: "string" },
                        },
                        required: [
                          "id",
                          "number",
                          "unitNumber",
                          "chapterTitle",
                          "marks",
                          "difficulty",
                          "question",
                          "rationale",
                          "answerOutline",
                        ],
                      },
                    },
                  },
                  required: ["code", "title", "marksPerQuestion", "instructions", "questions"],
                },
              },
            },
            required: ["title", "durationLabel", "totalMarks", "generalInstructions", "disclaimer", "sections"],
          },
        },
      })
    );

    const data = parseJsonSafely<Record<string, unknown>>(interaction.output_text);
    res.json(data);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 4. Generate Personalised Study Plan
const StudyPlanSchema = z.object({
  subjectName: z.string().min(2).max(160),
  examDate: z.string().max(40).optional().default(""),
  hoursPerDay: z.number().min(0.5).max(14).default(3),
  chapters: z.array(
    z.object({
      id: z.string(),
      unitNumber: z.number(),
      title: z.string(),
      weightagePercent: z.number(),
      priority: z.string(),
      preparation: z.enum(["Poor", "Average", "Strong"]),
      remainingTopics: z.array(z.string()),
    })
  ).min(1),
});

app.post("/api/generate-study-plan", async (req: Request, res: Response) => {
  const keyErr = requireApiKey();
  if (keyErr) {
    res.status(503).json({ error: keyErr });
    return;
  }

  const parsed = StudyPlanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid study plan parameters." });
    return;
  }

  const { subjectName, examDate, hoursPerDay, chapters } = parsed.data;

  try {
    const prompt = `Create a realistic, high-impact personalised study plan for "${subjectName}".
Target exam date: ${examDate || "Approximately 3 weeks from today"}
Available daily study time: ${hoursPerDay} hours/day

Current Chapter Status (prioritize Poor + High Weightage chapters first, then Average + High Weightage, then maintain Strong chapters via spaced revision):
${chapters
  .map(
    (c) =>
      `- Unit ${c.unitNumber}: ${c.title} | Weightage: ${c.weightagePercent}% | Priority: ${c.priority} | Preparation: ${c.preparation} | Remaining Topics: ${c.remainingTopics.length > 0 ? c.remainingTopics.join(", ") : "All covered — schedule revision"}`
  )
  .join("\n")}

Generate:
1. strategySummary: brief 2-3 sentence rationale explaining the order of focus.
2. recommendedNextSteps: 4-5 sharp, actionable next steps ranked by ROI.
3. dailySchedule: a concrete 7-day daily schedule (Day 1 through Day 7) with 2-3 focused study blocks per day fitting ${hoursPerDay} hours/day.
4. weeklyPlan: a 3-to-4 week roadmap with clear weekly goals, focus chapters, and milestone checks.
5. revisionRecommendations: tailored active-recall & revision cadence recommendations for each chapter.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You are an expert academic coach helping college students maximize exam marks in limited time. Always prioritize weak + high-weightage chapters first. Return strictly valid JSON.",
        input: prompt,
        generation_config: { thinking_level: "medium" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              strategySummary: { type: "string" },
              recommendedNextSteps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    chapterTitle: { type: "string" },
                    reason: { type: "string" },
                    impactLabel: { type: "string", enum: ["Highest Impact", "High Impact", "Maintenance"] },
                  },
                  required: ["title", "chapterTitle", "reason", "impactLabel"],
                },
              },
              dailySchedule: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    day: { type: "string" },
                    focusTheme: { type: "string" },
                    blocks: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          durationLabel: { type: "string" },
                          chapterId: { type: "string" },
                          chapterTitle: { type: "string" },
                          topic: { type: "string" },
                          activity: { type: "string", enum: ["Learn", "Practice", "Revise", "Mock Test"] },
                          priority: { type: "string", enum: ["High", "Medium", "Low"] },
                        },
                        required: ["id", "durationLabel", "chapterId", "chapterTitle", "topic", "activity", "priority"],
                      },
                    },
                  },
                  required: ["day", "focusTheme", "blocks"],
                },
              },
              weeklyPlan: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    weekLabel: { type: "string" },
                    theme: { type: "string" },
                    focusChapters: { type: "array", items: { type: "string" } },
                    goals: { type: "array", items: { type: "string" } },
                    milestone: { type: "string" },
                  },
                  required: ["weekLabel", "theme", "focusChapters", "goals", "milestone"],
                },
              },
              revisionRecommendations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    chapterTitle: { type: "string" },
                    method: { type: "string" },
                    cadence: { type: "string" },
                  },
                  required: ["chapterTitle", "method", "cadence"],
                },
              },
            },
            required: [
              "strategySummary",
              "recommendedNextSteps",
              "dailySchedule",
              "weeklyPlan",
              "revisionRecommendations",
            ],
          },
        },
      })
    );

    const data = parseJsonSafely<Record<string, unknown>>(interaction.output_text);
    res.json(data);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 5. Generate Custom Practice Test
const PracticeTestSchema = z.object({
  subjectName: z.string().min(2).max(160),
  chapterTitle: z.string().min(1).max(200),
  topics: z.array(z.string()).default([]),
  questionCount: z.number().int().min(3).max(12).default(5),
  difficulty: z.enum(["Easy", "Medium", "Hard", "Mixed"]).default("Mixed"),
});

app.post("/api/generate-practice-test", async (req: Request, res: Response) => {
  const keyErr = requireApiKey();
  if (keyErr) {
    res.status(503).json({ error: keyErr });
    return;
  }

  const parsed = PracticeTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid practice test configuration." });
    return;
  }

  const { subjectName, chapterTitle, topics, questionCount, difficulty } = parsed.data;

  try {
    const prompt = `Create a custom ${questionCount}-question multiple-choice practice test for college students.
Subject: ${subjectName}
Chapter/Scope: ${chapterTitle}
Key Topics: ${topics.length > 0 ? topics.join(", ") : "Core syllabus topics from this unit"}
Difficulty: ${difficulty}

Provide 4 distinct, realistic options per question, the zero-based correctIndex (0-3), and a clear, concise academic explanation of why the correct option is right.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You are a university professor writing rigorous, unambiguous multiple-choice exam practice questions. Return strictly valid JSON.",
        input: prompt,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              questions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    question: { type: "string" },
                    difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
                    options: { type: "array", items: { type: "string" } },
                    correctIndex: { type: "integer" },
                    explanation: { type: "string" },
                  },
                  required: ["id", "question", "difficulty", "options", "correctIndex", "explanation"],
                },
              },
            },
            required: ["title", "questions"],
          },
        },
      })
    );

    const data = parseJsonSafely<Record<string, unknown>>(interaction.output_text);
    res.json(data);
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// 6. Interactive AI Study Assistant (multi-turn stateless replay)
const AssistantSchema = z.object({
  subjectName: z.string().max(160).optional().default(""),
  contextSummary: z.string().max(12000).optional().default(""),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(8000),
      })
    )
    .max(24)
    .default([]),
  question: z.string().min(1).max(4000),
});

app.post("/api/assistant", async (req: Request, res: Response) => {
  const keyErr = requireApiKey();
  if (keyErr) {
    res.status(503).json({ error: keyErr });
    return;
  }

  const parsed = AssistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid question." });
    return;
  }

  const { subjectName, contextSummary, messages, question } = parsed.data;

  try {
    const conversationText = messages
      .slice(-10)
      .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.text}`)
      .join("\n\n");

    const prompt = `${conversationText ? `Previous conversation:\n${conversationText}\n\n` : ""}Student question: ${question}`;

    const systemInstruction = `You are Prep Assistant, a clear, encouraging, and academically rigorous college exam tutor.
${subjectName ? `Active Subject: ${subjectName}` : "No active subject selected yet."}
${contextSummary ? `Student Syllabus & Preparation Context:\n${contextSummary}` : ""}

Rules:
- Give structured, crystal-clear explanations suitable for university exams (use concise headings, numbered steps, short examples, or exam-writing tips).
- Reference the student's weak/high-weightage chapters when helpful.
- Never use raw HTML. Keep answers concise, scannable, and directly useful for scoring higher.`;

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: "low" },
        store: false,
      })
    );

    const reply = (interaction.output_text ?? "").trim();
    if (!reply) {
      res.status(502).json({ error: "The assistant did not return a response. Please try again." });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Express error handler (multer / body errors)
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: "File exceeds the 10 MB upload limit." });
      return;
    }
    res.status(400).json({ error: err.message });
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
