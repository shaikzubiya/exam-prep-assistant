import type { IncomingMessage, ServerResponse } from "http";
import path from "path";
import multer from "multer";
import mammoth from "mammoth";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";

const MODEL_NAME = "gemini-3.5-flash-lite";
const FALLBACK_MODEL_NAME = "gemini-helium";

let cachedAi: GoogleGenAI | null = null;
let cachedKey = "";

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || "").trim();
}

function requireApiKey(): string | null {
  if (!getApiKey()) {
    return "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables (or Settings > Secrets) and redeploy.";
  }
  return null;
}

function getAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AppApiError(
      503,
      "Gemini API key is not configured on the server. Add GEMINI_API_KEY in Vercel Project Settings > Environment Variables (or Settings > Secrets) and redeploy."
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

// Minimal request/response types compatible with both Express and Vercel Serverless Functions
export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  file?: Express.Multer.File;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  if (typeof res.status === "function" && typeof res.json === "function") {
    const withStatus = res.status(statusCode);
    if (typeof withStatus.json === "function") {
      withStatus.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function ensureMethod(req: ApiRequest, res: ApiResponse, allowed: string): boolean {
  const method = (req.method || "").toUpperCase();
  if (method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("Allow", `${allowed}, OPTIONS`);
    res.end();
    return false;
  }
  if (method !== allowed) {
    res.setHeader("Allow", `${allowed}, OPTIONS`);
    sendJson(res, 405, { error: `Method ${method || "UNKNOWN"} not allowed. Use ${allowed}.` });
    return false;
  }
  return true;
}

async function readJsonBody(req: ApiRequest): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      const trimmed = req.body.trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new AppApiError(400, "Invalid JSON request body sent to the server.");
      }
    }
    if (Buffer.isBuffer(req.body)) {
      const trimmed = req.body.toString("utf-8").trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new AppApiError(400, "Invalid JSON request body sent to the server.");
      }
    }
    return req.body;
  }

  // Fallback for raw Node IncomingMessage streams
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const MAX_BYTES = 6 * 1024 * 1024;

    req.on("data", (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BYTES) {
        reject(
          new AppApiError(
            413,
            "The submitted study materials are too large to send at once. Try fewer papers or shorter text."
          )
        );
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new AppApiError(400, "Invalid JSON request body sent to the server."));
      }
    });

    req.on("error", () => {
      reject(new AppApiError(400, "Could not read the request body. Please try again."));
    });
  });
}

// Safe in-memory file upload handler (max 10 MB locally; Vercel Hobby enforces ~4.5 MB body limit)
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

const uploadSingleFile = multer({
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
}).single("file");

function parseMultipartFile(req: ApiRequest, res: ApiResponse): Promise<Express.Multer.File | undefined> {
  if (req.file) {
    return Promise.resolve(req.file);
  }
  return new Promise((resolve, reject) => {
    uploadSingleFile(req as unknown as Parameters<typeof uploadSingleFile>[0], res as unknown as Parameters<typeof uploadSingleFile>[1], (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          reject(new AppApiError(413, "File exceeds the upload size limit (4.5 MB on Vercel Hobby / 10 MB locally)."));
          return;
        }
        if (err instanceof multer.MulterError) {
          reject(new AppApiError(400, "Could not process the uploaded file. Please try again."));
          return;
        }
        reject(new AppApiError(400, err instanceof Error ? err.message : "Could not process the uploaded file."));
        return;
      }
      resolve(req.file);
    });
  });
}

function isLikelyJsonSyntaxError(err: unknown): boolean {
  if (err instanceof SyntaxError) return true;
  const raw = err instanceof Error ? err.message : String(err);
  return /unexpected token|unexpected end of json|not valid json|json\.parse|expected property name/i.test(raw);
}

export class AppApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "AppApiError";
    this.status = status;
  }
}

export function formatGeminiError(err: unknown): { status: number; message: string } {
  if (err instanceof AppApiError) {
    return { status: err.status, message: err.message };
  }

  const raw = err instanceof Error ? err.message : String(err);

  if (isLikelyJsonSyntaxError(err)) {
    return {
      status: 502,
      message: "The AI returned an incomplete or improperly formatted response. Please try running the analysis again.",
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b/i.test(raw)) {
    return {
      status: 403,
      message: "Gemini API key is invalid or unauthorized. Please check GEMINI_API_KEY in your environment settings.",
    };
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|rate limit|quota/i.test(raw)) {
    return {
      status: 429,
      message: "Gemini API rate limit or quota reached. Please wait a moment and try again.",
    };
  }
  if (/MAX_TOKENS|token limit|too many tokens|context length|exceeds.*limit|request too large|\b413\b/i.test(raw)) {
    return {
      status: 413,
      message: "Your study materials exceeded the AI processing limit. Try shorter text or fewer question papers at once.",
    };
  }
  if (/timeout|timed out|ETIMEDOUT|DEADLINE_EXCEEDED|AbortError/i.test(raw)) {
    return {
      status: 504,
      message: "The AI request timed out while processing your materials. Please try again or analyze fewer papers at once.",
    };
  }
  if (/ECONNRESET|ENOTFOUND|ECONNREFUSED|fetch failed|network/i.test(raw)) {
    return {
      status: 503,
      message: "Could not reach the AI service due to a network issue. Please try again shortly.",
    };
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return {
      status: 502,
      message: "The requested Gemini model is currently unavailable. Please try again later.",
    };
  }
  if (/corrupt|end of central directory|not a valid zip|unsupported file/i.test(raw)) {
    return {
      status: 422,
      message: "This file appears to be corrupted or unreadable. Please try uploading a valid PDF, DOCX, TXT, or clear image.",
    };
  }
  return {
    status: 500,
    message: "Failed to complete the AI request. Please verify your materials and try again.",
  };
}

function parseInteractionJson(interaction: { status?: string; output_text?: string }): unknown {
  const status = (interaction.status || "").toLowerCase();
  if (status === "failed" || status === "cancelled") {
    throw new AppApiError(502, "The AI service could not finish analyzing your materials. Please try again.");
  }
  if (status === "incomplete" || status === "in_progress") {
    throw new AppApiError(
      502,
      "The AI response was cut off before finishing. Try analyzing with slightly shorter text or fewer papers."
    );
  }

  const rawText = interaction.output_text;
  if (!rawText || !rawText.trim()) {
    throw new AppApiError(
      502,
      "The AI returned an empty response. Please check that your syllabus text is clear and try again."
    );
  }

  let cleaned = rawText.trim();
  const fencedMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  }

  if (!cleaned.startsWith("{") && !cleaned.startsWith("[")) {
    throw new AppApiError(
      502,
      "The AI returned plain text instead of structured exam data. Please retry the analysis."
    );
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new AppApiError(
      502,
      "The AI response was incomplete or improperly formatted. Please try running the analysis again."
    );
  }
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable =
        (msg.includes("503") ||
          msg.includes("500") ||
          msg.includes("overloaded") ||
          msg.includes("ECONNRESET") ||
          msg.includes("UNAVAILABLE")) &&
        !/429|too_many_requests|RESOURCE_EXHAUSTED/i.test(msg);
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return /429|too_many_requests|RESOURCE_EXHAUSTED|rate limit/i.test(raw);
}

type InteractionInput = Parameters<GoogleGenAI["interactions"]["create"]>[0]["input"];

async function runInteractionWithFallback(params: {
  system_instruction: string;
  input: InteractionInput;
  jsonMode?: boolean;
  thinkingLevel?: "minimal" | "low";
}) {
  const ai = getAiClient();
  const execute = (model: string, thinkingLevel: "minimal" | "low") =>
    callWithRetry(
      () =>
        ai.interactions.create({
          model,
          system_instruction: params.system_instruction,
          input: params.input,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          ...(params.jsonMode
            ? { response_format: { type: "text" as const, mime_type: "application/json" } }
            : {}),
        }),
      1
    );

  try {
    return await execute(MODEL_NAME, "minimal");
  } catch (err) {
    if (isRateLimitError(err)) {
      return await execute(FALLBACK_MODEL_NAME, params.thinkingLevel ?? "low");
    }
    throw err;
  }
}

async function runValidatedJsonInteraction<T>(params: {
  system_instruction: string;
  input: InteractionInput;
  schema: z.ZodType<T>;
  incompleteMessage: string;
}): Promise<T> {
  const runOnce = async () => {
    const interaction = await runInteractionWithFallback({
      system_instruction: params.system_instruction,
      input: params.input,
      jsonMode: true,
      thinkingLevel: "low",
    });
    const rawData = parseInteractionJson(interaction);
    const validated = params.schema.safeParse(rawData);
    if (!validated.success) {
      throw new AppApiError(502, params.incompleteMessage);
    }
    return validated.data;
  };

  try {
    return await runOnce();
  } catch (err) {
    if (err instanceof AppApiError && err.status === 502) {
      return await runOnce();
    }
    throw err;
  }
}

// Output validation schemas matching src/types.ts
const PriorityEnum = z.enum(["High", "Medium", "Low"]);
const AnalysisOutputSchema = z.object({
  overview: z.string().default(""),
  papersAnalyzedSummary: z.string().default(""),
  chapters: z
    .array(
      z.object({
        id: z.string().default(""),
        unitNumber: z.number().int().positive(),
        title: z.string().min(1),
        summary: z.string().default(""),
        weightagePercent: z.number().min(0),
        estimatedMarks: z.number().min(0).default(0),
        priority: PriorityEnum.default("Medium"),
        frequencyScore: z.number().min(0).default(0),
        keyTopics: z
          .array(
            z.object({
              id: z.string().default(""),
              title: z.string().min(1),
              importance: PriorityEnum.default("Medium"),
              repeatedCount: z.number().int().min(0).default(0),
              description: z.string().default(""),
              sampleQuestion: z.string().default(""),
            })
          )
          .default([]),
        importantQuestions: z
          .array(
            z.object({
              question: z.string().min(1),
              marks: z.number().int().positive().default(5),
              frequencyNote: z.string().default(""),
            })
          )
          .default([]),
      })
    )
    .min(1),
  repeatedQuestions: z
    .array(
      z.object({
        question: z.string().min(1),
        topic: z.string().default(""),
        chapterTitle: z.string().default(""),
        appearances: z.number().int().min(1).default(1),
        years: z.array(z.string()).default([]),
        typicalMarks: z.number().int().positive().default(5),
        insight: z.string().default(""),
      })
    )
    .default([]),
  examPattern: z
    .object({
      totalMarks: z.number().int().positive(),
      sections: z
        .array(
          z.object({
            label: z.string(),
            marksPerQuestion: z.number().int().positive(),
            count: z.number().int().positive(),
            description: z.string().default(""),
          })
        )
        .default([]),
      recurringThemes: z.array(z.string()).default([]),
    })
    .optional(),
});

const PredictedPaperOutputSchema = z.object({
  title: z.string().default("Predicted Question Paper"),
  durationLabel: z.string().default("3 Hours"),
  totalMarks: z.number().int().positive().default(100),
  generalInstructions: z.array(z.string()).default([]),
  disclaimer: z
    .string()
    .default("These predicted questions are practice suggestions, not guaranteed exam questions."),
  sections: z
    .array(
      z.object({
        code: z.string(),
        title: z.string(),
        marksPerQuestion: z.number().int().positive(),
        instructions: z.string().default(""),
        questions: z
          .array(
            z.object({
              id: z.string(),
              number: z.string(),
              unitNumber: z.number().int().positive(),
              chapterTitle: z.string(),
              marks: z.number().int().positive(),
              difficulty: z.enum(["Easy", "Medium", "Hard"]).default("Medium"),
              question: z.string().min(1),
              rationale: z.string().default(""),
              answerOutline: z.string().default(""),
            })
          )
          .default([]),
      })
    )
    .min(1),
});

const StudyPlanOutputSchema = z.object({
  strategySummary: z.string().default(""),
  recommendedNextSteps: z
    .array(
      z.object({
        title: z.string(),
        chapterTitle: z.string(),
        reason: z.string(),
        impactLabel: z.enum(["Highest Impact", "High Impact", "Maintenance"]).default("High Impact"),
      })
    )
    .default([]),
  dailySchedule: z
    .array(
      z.object({
        day: z.string(),
        focusTheme: z.string(),
        blocks: z
          .array(
            z.object({
              id: z.string(),
              durationLabel: z.string(),
              chapterId: z.string(),
              chapterTitle: z.string(),
              topic: z.string(),
              activity: z.enum(["Learn", "Practice", "Revise", "Mock Test"]).default("Learn"),
              priority: PriorityEnum.default("Medium"),
            })
          )
          .default([]),
      })
    )
    .min(1),
  weeklyPlan: z
    .array(
      z.object({
        weekLabel: z.string(),
        theme: z.string(),
        focusChapters: z.array(z.string()).default([]),
        goals: z.array(z.string()).default([]),
        milestone: z.string().default(""),
      })
    )
    .default([]),
  revisionRecommendations: z
    .array(
      z.object({
        chapterTitle: z.string(),
        method: z.string(),
        cadence: z.string(),
      })
    )
    .default([]),
});

const PracticeTestOutputSchema = z.object({
  title: z.string().default("Practice Test"),
  questions: z
    .array(
      z.object({
        id: z.string(),
        question: z.string().min(1),
        difficulty: z.enum(["Easy", "Medium", "Hard"]).default("Medium"),
        options: z.array(z.string()).min(2),
        correctIndex: z.number().int().min(0),
        explanation: z.string().default(""),
      })
    )
    .min(1),
});

// Input schemas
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

const PredictedPaperSchema = z.object({
  subjectName: z.string().min(2).max(160),
  examTotalMarks: z.number().int().min(10).max(200).default(100),
  focusMode: z.enum(["balanced", "high-weightage", "weak-chapters"]).default("balanced"),
  chapters: z
    .array(
      z.object({
        unitNumber: z.number(),
        title: z.string(),
        weightagePercent: z.number(),
        priority: z.string(),
        preparation: z.string().optional(),
        keyTopics: z.array(z.string()),
      })
    )
    .min(1),
  repeatedQuestions: z
    .array(
      z.object({
        question: z.string(),
        chapterTitle: z.string(),
        typicalMarks: z.number(),
      })
    )
    .default([]),
});

const StudyPlanSchema = z.object({
  subjectName: z.string().min(2).max(160),
  examDate: z.string().max(40).optional().default(""),
  hoursPerDay: z.number().min(0.5).max(14).default(3),
  chapters: z
    .array(
      z.object({
        id: z.string(),
        unitNumber: z.number(),
        title: z.string(),
        weightagePercent: z.number(),
        priority: z.string(),
        preparation: z.enum(["Poor", "Average", "Strong"]),
        remainingTopics: z.array(z.string()),
      })
    )
    .min(1),
});

const PracticeTestSchema = z.object({
  subjectName: z.string().min(2).max(160),
  chapterTitle: z.string().min(1).max(200),
  topics: z.array(z.string()).default([]),
  questionCount: z.number().int().min(3).max(12).default(5),
  difficulty: z.enum(["Easy", "Medium", "Hard", "Mixed"]).default("Mixed"),
});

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

// 0. GET /api/health
export function handleHealth(req: ApiRequest, res: ApiResponse): void {
  if (!ensureMethod(req, res, "GET")) return;
  sendJson(res, 200, { ok: true, apiConfigured: Boolean(getApiKey()) });
}

// 1. POST /api/extract-document
export async function handleExtractDocument(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const file = await parseMultipartFile(req, res);
    if (!file) {
      sendJson(res, 400, { error: "No file uploaded." });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype;

    if (!file.buffer || file.buffer.length === 0) {
      sendJson(res, 422, { error: "This file is empty. Please upload a file containing readable text." });
      return;
    }

    if (ext === ".doc" && mime === "application/msword") {
      sendJson(res, 415, {
        error: "Legacy .doc format is not supported. Please save the file as .docx or PDF and upload it again.",
      });
      return;
    }

    if (ext === ".txt" || ext === ".md" || mime === "text/plain" || mime === "text/markdown") {
      const text = file.buffer.toString("utf-8").trim();
      if (!text) {
        sendJson(res, 422, { error: "No readable text found in this text file." });
        return;
      }
      sendJson(res, 200, {
        fileName: file.originalname,
        mimeType: mime,
        charCount: text.length,
        extractedText: text,
      });
      return;
    }

    if (
      ext === ".docx" ||
      mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const text = (result.value || "").trim();
      if (!text) {
        sendJson(res, 422, {
          error: "No readable text found in this DOCX file. If it contains scanned images, upload a PDF or photo instead.",
        });
        return;
      }
      sendJson(res, 200, {
        fileName: file.originalname,
        mimeType: mime,
        charCount: text.length,
        extractedText: text,
      });
      return;
    }

    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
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

    const interaction = await runInteractionWithFallback({
      system_instruction:
        "You are an accurate academic document OCR and transcription engine. Extract ALL text verbatim from the uploaded university syllabus or question paper. Preserve unit/chapter numbers, section headings, question numbering, years, and marks annotations (e.g., [2M], [5M], [10M]). Do not summarize, comment, or invent missing text. If the document is completely unreadable, blank, or corrupted, reply with exactly: UNREADABLE_DOCUMENT",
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
      jsonMode: false,
      thinkingLevel: "low",
    });

    const extractedText = (interaction.output_text ?? "").trim();
    if (!extractedText || extractedText === "UNREADABLE_DOCUMENT") {
      sendJson(res, 422, {
        error: "Could not extract readable text from this file. Please upload a clearer scan, PDF, DOCX, or paste the text directly.",
      });
      return;
    }

    sendJson(res, 200, {
      fileName: file.originalname,
      mimeType: resolvedMime,
      charCount: extractedText.length,
      extractedText,
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}

// 2. POST /api/analyze-subject
export async function handleAnalyzeSubject(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
      return;
    }

    const body = await readJsonBody(req);
    const parsed = AnalyzeSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, {
        error: "Please provide a valid subject name and sufficient syllabus text (at least 20 characters).",
      });
      return;
    }

    const { subjectName, examTotalMarks, syllabusText, papers } = parsed.data;

    const MAX_SYLLABUS_CHARS = 30000;
    const MAX_TOTAL_PAPER_CHARS = 70000;
    const trimmedSyllabus = syllabusText.trim().slice(0, MAX_SYLLABUS_CHARS);
    const syllabusWasTrimmed = syllabusText.trim().length > MAX_SYLLABUS_CHARS;

    const perPaperBudget =
      papers.length > 0 ? Math.max(6000, Math.floor(MAX_TOTAL_PAPER_CHARS / papers.length)) : 0;
    let papersTrimmed = false;

    const papersBlock =
      papers.length > 0
        ? papers
            .map((p, idx) => {
              const cleanText = p.text.trim();
              if (cleanText.length > perPaperBudget) papersTrimmed = true;
              return `--- PREVIOUS PAPER ${idx + 1}: ${p.label}${p.year ? ` (${p.year})` : ""} ---\n${cleanText.slice(0, perPaperBudget)}`;
            })
            .join("\n\n")
        : "No previous-year papers provided. Base weightage estimates carefully on syllabus breadth, core foundational importance, and standard university examination structure, and explicitly state in both overview and papersAnalyzedSummary that results are based on the syllabus only (limited information).";

    const prompt = `Analyze the following college subject materials carefully.

Subject: ${subjectName}
Total Exam Marks: ${examTotalMarks}
Number of Previous Papers Provided: ${papers.length}

--- SYLLABUS ---
${trimmedSyllabus}

${papersBlock}

Requirements:
1. Extract and organize ALL actual units/chapters strictly from the syllabus (do not invent unrelated chapters).
2. Calculate realistic chapter-wise weightage percentages that sum to exactly 100%, and estimatedMarks proportional to ${examTotalMarks}.
3. Assign priority ("High", "Medium", or "Low") based on frequency in previous papers and syllabus importance.
4. For every chapter, list 3-6 specific keyTopics from the syllabus with importance ("High", "Medium", "Low"), repeatedCount (exact count grounded in the provided papers, or 0 if no papers were provided), concise description (1 sentence), and one focused sampleQuestion.
5. For every chapter, list 2-4 importantQuestions drawn directly from patterns in the papers and syllabus.
6. Identify genuinely repeated questions or recurring concepts across the provided papers in repeatedQuestions (MUST be an empty array [] if no papers were uploaded).
7. Summarize the examPattern (sections, mark distribution, recurringThemes).

Return ONLY a single valid JSON object matching this exact structure (no markdown fences, no commentary):
{
  "overview": "concise 2-3 sentence summary",
  "papersAnalyzedSummary": "concise note stating how many papers were analyzed",
  "chapters": [
    {
      "id": "unit-1",
      "unitNumber": 1,
      "title": "Chapter title from syllabus",
      "summary": "1-2 sentence summary",
      "weightagePercent": 25,
      "estimatedMarks": 25,
      "priority": "High",
      "frequencyScore": 0,
      "keyTopics": [
        {
          "id": "u1-t1",
          "title": "Topic name",
          "importance": "High",
          "repeatedCount": 0,
          "description": "Concise 1-sentence description",
          "sampleQuestion": "Focused exam-style question"
        }
      ],
      "importantQuestions": [
        {
          "question": "Full exam question",
          "marks": 10,
          "frequencyNote": "Grounded reason"
        }
      ]
    }
  ],
  "repeatedQuestions": [
    {
      "question": "Repeated question text",
      "topic": "Topic name",
      "chapterTitle": "Chapter title",
      "appearances": 2,
      "years": ["2022", "2024"],
      "typicalMarks": 10,
      "insight": "Why it recurs"
    }
  ],
  "examPattern": {
    "totalMarks": ${examTotalMarks},
    "sections": [
      { "label": "Section A", "marksPerQuestion": 2, "count": 10, "description": "Short questions" }
    ],
    "recurringThemes": ["Theme 1", "Theme 2"]
  }
}
Important: priority and importance MUST be one of "High", "Medium", or "Low". ${papers.length === 0 ? "Set repeatedQuestions to [] and all repeatedCount values to 0." : "Only include genuinely repeated questions in repeatedQuestions."}`;

    const out = await runValidatedJsonInteraction({
      system_instruction:
        "You are an expert university exam strategist and curriculum analyst. Analyze ONLY the supplied syllabus and previous-year question papers. Never fabricate paper appearances or fake years. Keep descriptions concise and crisp. Return ONLY strictly valid JSON.",
      input: prompt,
      schema: AnalysisOutputSchema,
      incompleteMessage: "The AI returned incomplete chapter data. Please try running the analysis again.",
    });

    const weightSum = out.chapters.reduce((sum, ch) => sum + Math.max(ch.weightagePercent, 0), 0);
    const normalizedChapters = out.chapters.map((ch, idx) => {
      const normalizedWeight =
        weightSum > 0
          ? Math.round((Math.max(ch.weightagePercent, 0) / weightSum) * 1000) / 10
          : Math.round((100 / out.chapters.length) * 10) / 10;
      const estimatedMarks = Math.round((normalizedWeight / 100) * examTotalMarks * 10) / 10;
      const chapterId = ch.id || `unit-${ch.unitNumber || idx + 1}`;
      return {
        ...ch,
        id: chapterId,
        weightagePercent: normalizedWeight,
        estimatedMarks,
        keyTopics: ch.keyTopics.map((t, tIdx) => ({
          ...t,
          id: t.id || `${chapterId}-t${tIdx + 1}`,
          repeatedCount: papers.length === 0 ? 0 : t.repeatedCount,
        })),
      };
    });

    const papersSummaryBase =
      papers.length === 0
        ? "Analyzed using syllabus only (0 previous-year papers uploaded). Weightage estimates are based on syllabus breadth and standard university exam structure—upload past papers for repeat-question detection."
        : out.papersAnalyzedSummary ||
          `Analyzed syllabus along with ${papers.length} previous-year ${papers.length === 1 ? "paper" : "papers"}.`;

    const trimNote =
      syllabusWasTrimmed || papersTrimmed
        ? " (Note: Very long uploaded text was trimmed to fit AI analysis limits.)"
        : "";

    sendJson(res, 200, {
      overview: out.overview || `Structured exam breakdown for ${subjectName}.`,
      papersAnalyzedSummary: papersSummaryBase + trimNote,
      chapters: normalizedChapters,
      repeatedQuestions: papers.length === 0 ? [] : out.repeatedQuestions,
      examPattern: out.examPattern || {
        totalMarks: examTotalMarks,
        sections: [],
        recurringThemes: [],
      },
    });
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}

// 3. POST /api/generate-predicted-paper
export async function handleGeneratePredictedPaper(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
      return;
    }

    const body = await readJsonBody(req);
    const parsed = PredictedPaperSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: "Invalid analysis data provided for paper generation." });
      return;
    }

    const { subjectName, examTotalMarks, focusMode, chapters, repeatedQuestions } = parsed.data;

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

Include unitNumber, chapterTitle, difficulty ("Easy", "Medium", "Hard"), rationale (why this question is probable), and concise answerOutline (bulleted key points to score full marks).

Return ONLY a single valid JSON object matching this exact structure (no markdown fences, no commentary):
{
  "title": "${subjectName} — Probable Question Paper",
  "durationLabel": "3 Hours",
  "totalMarks": ${examTotalMarks},
  "generalInstructions": ["Instruction 1", "Instruction 2"],
  "disclaimer": "These predicted questions are AI-generated practice suggestions and are not guaranteed actual exam questions.",
  "sections": [
    {
      "code": "Part A",
      "title": "Short Answer Questions",
      "marksPerQuestion": 2,
      "instructions": "Answer all questions briefly.",
      "questions": [
        {
          "id": "qa-1",
          "number": "1",
          "unitNumber": 1,
          "chapterTitle": "Unit title",
          "marks": 2,
          "difficulty": "Easy",
          "question": "Question text",
          "rationale": "Why probable",
          "answerOutline": "Key points"
        }
      ]
    }
  ]
}`;

    const validatedData = await runValidatedJsonInteraction({
      system_instruction:
        "You are a senior university professor drafting a probable model exam question paper based strictly on syllabus analysis and historical question patterns. Clearly frame outputs as predictions for strategic practice, never guaranteed actual exam questions. Return ONLY valid JSON.",
      input: prompt,
      schema: PredictedPaperOutputSchema,
      incompleteMessage: "The AI returned an incomplete predicted paper. Please try regenerating.",
    });
    sendJson(res, 200, validatedData);
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}

// 4. POST /api/generate-study-plan
export async function handleGenerateStudyPlan(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
      return;
    }

    const body = await readJsonBody(req);
    const parsed = StudyPlanSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: "Invalid study plan parameters." });
      return;
    }

    const { subjectName, examDate, hoursPerDay, chapters } = parsed.data;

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
5. revisionRecommendations: tailored active-recall & revision cadence recommendations for each chapter.

Return ONLY a single valid JSON object matching this exact structure (no markdown fences, no commentary):
{
  "strategySummary": "2-3 sentence rationale",
  "recommendedNextSteps": [
    { "title": "Action title", "chapterTitle": "Unit title", "reason": "Why high ROI", "impactLabel": "Highest Impact" }
  ],
  "dailySchedule": [
    {
      "day": "Day 1",
      "focusTheme": "Theme",
      "blocks": [
        { "id": "d1-b1", "durationLabel": "60 min", "chapterId": "unit-1", "chapterTitle": "Unit title", "topic": "Topic", "activity": "Learn", "priority": "High" }
      ]
    }
  ],
  "weeklyPlan": [
    { "weekLabel": "Week 1", "theme": "Theme", "focusChapters": ["Unit 1"], "goals": ["Goal 1"], "milestone": "Milestone check" }
  ],
  "revisionRecommendations": [
    { "chapterTitle": "Unit title", "method": "Active recall method", "cadence": "Every 3 days" }
  ]
}
Note: impactLabel must be "Highest Impact", "High Impact", or "Maintenance"; activity must be "Learn", "Practice", "Revise", or "Mock Test"; priority must be "High", "Medium", or "Low".`;

    const validatedData = await runValidatedJsonInteraction({
      system_instruction:
        "You are an expert academic coach helping college students maximize exam marks in limited time. Always prioritize weak + high-weightage chapters first. Return ONLY strictly valid JSON.",
      input: prompt,
      schema: StudyPlanOutputSchema,
      incompleteMessage: "The AI returned an incomplete study plan. Please try regenerating.",
    });
    sendJson(res, 200, validatedData);
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}

// 5. POST /api/generate-practice-test
export async function handleGeneratePracticeTest(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
      return;
    }

    const body = await readJsonBody(req);
    const parsed = PracticeTestSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: "Invalid practice test configuration." });
      return;
    }

    const { subjectName, chapterTitle, topics, questionCount, difficulty } = parsed.data;

    const prompt = `Create a custom ${questionCount}-question multiple-choice practice test for college students.
Subject: ${subjectName}
Chapter/Scope: ${chapterTitle}
Key Topics: ${topics.length > 0 ? topics.join(", ") : "Core syllabus topics from this unit"}
Difficulty: ${difficulty}

Provide 4 distinct, realistic options per question, the zero-based correctIndex (0-3), and a clear, concise academic explanation of why the correct option is right.

Return ONLY a single valid JSON object matching this exact structure (no markdown fences, no commentary):
{
  "title": "${chapterTitle} Practice Test",
  "questions": [
    {
      "id": "q1",
      "question": "Question text",
      "difficulty": "Medium",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Concise explanation"
    }
  ]
}`;

    const validatedData = await runValidatedJsonInteraction({
      system_instruction:
        "You are a university professor writing rigorous, unambiguous multiple-choice exam practice questions. Return ONLY strictly valid JSON.",
      input: prompt,
      schema: PracticeTestOutputSchema,
      incompleteMessage: "The AI returned an incomplete practice test. Please try generating again.",
    });
    sendJson(res, 200, validatedData);
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}

// 6. POST /api/assistant
export async function handleAssistant(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!ensureMethod(req, res, "POST")) return;

  try {
    const keyErr = requireApiKey();
    if (keyErr) {
      sendJson(res, 503, { error: keyErr });
      return;
    }

    const body = await readJsonBody(req);
    const parsed = AssistantSchema.safeParse(body);
    if (!parsed.success) {
      sendJson(res, 400, { error: "Please enter a valid question." });
      return;
    }

    const { subjectName, contextSummary, messages, question } = parsed.data;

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

    const interaction = await runInteractionWithFallback({
      system_instruction: systemInstruction,
      input: prompt,
      jsonMode: false,
      thinkingLevel: "low",
    });

    const reply = (interaction.output_text ?? "").trim();
    if (!reply) {
      sendJson(res, 502, { error: "The assistant did not return a response. Please try again." });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (err) {
    const formatted = formatGeminiError(err);
    sendJson(res, formatted.status, { error: formatted.message });
  }
}
