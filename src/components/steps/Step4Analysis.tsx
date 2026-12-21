import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw } from "lucide-react";
import { AnalysisResult, PriorityLevel, UploadedPaper } from "../../types";
import { formatNetworkError, readApiJson } from "../../utils/api";
import { StepShell } from "./StepShell";

interface Step4AnalysisProps {
  subjectName: string;
  examTotalMarks: number;
  syllabusText: string;
  papers: UploadedPaper[];
  analysis: AnalysisResult | null;
  onSaveAnalysis: (analysis: AnalysisResult) => void;
  onBack: () => void;
  onNext: () => void;
}

const PRIORITY_COLORS: Record<PriorityLevel, string> = {
  High: "#8B5CF6",
  Medium: "#38BDF8",
  Low: "#6474A8",
};

export function Step4Analysis({
  subjectName,
  examTotalMarks,
  syllabusText,
  papers,
  analysis,
  onSaveAnalysis,
  onBack,
  onNext,
}: Step4AnalysisProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");

  const runAnalysis = async () => {
    setError("");
    setAnalyzing(true);
    if (syllabusText.trim().length < 20) {
      setError("Please go back to Step 2 and provide your syllabus text (at least 20 characters).");
      setAnalyzing(false);
      return;
    }

    try {
      const res = await fetch("/api/analyze-subject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: subjectName.trim(),
          examTotalMarks,
          syllabusText: syllabusText.trim(),
          papers: papers.map((p) => ({ label: p.label, year: p.year, text: p.text })),
        }),
      });
      const data = await readApiJson<Partial<AnalysisResult>>(
        res,
        "Analysis failed. Please verify your syllabus and try again."
      );

      if (!Array.isArray(data.chapters) || data.chapters.length === 0) {
        throw new Error(
          "The AI could not identify clear chapters from your syllabus. Please include unit or topic headings and try again."
        );
      }

      const parsed: AnalysisResult = {
        overview: data.overview || "",
        papersAnalyzedSummary: data.papersAnalyzedSummary || "",
        chapters: data.chapters,
        repeatedQuestions: Array.isArray(data.repeatedQuestions) ? data.repeatedQuestions : [],
        examPattern: data.examPattern || {
          totalMarks: examTotalMarks,
          sections: [],
          recurringThemes: [],
        },
        analyzedAt: new Date().toISOString(),
      };
      onSaveAnalysis(parsed);
    } catch (err) {
      setError(
        formatNetworkError(
          err,
          "Could not complete AI analysis right now. Please try again in a moment."
        )
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const chartData =
    analysis?.chapters.map((ch) => ({
      unit: `U${ch.unitNumber}`,
      title: ch.title,
      weightage: ch.weightagePercent,
      priority: ch.priority,
    })) ?? [];

  return (
    <StepShell
      stepNumber={4}
      title="AI analysis of your study materials"
      description="Let AI organize your syllabus into chapters, detect repeated questions, and calculate unit weightage."
      onBack={onBack}
      onNext={analysis ? onNext : runAnalysis}
      nextLabel={analysis ? "Next: Rate Preparation" : "Run AI Analysis"}
      nextLoading={analyzing}
      maxWidth="max-w-4xl"
    >
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Input Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#0A0F26]/75 border border-white/10 rounded-xl p-4">
          <p className="text-xs text-[#98A3C7] mb-0.5">Subject</p>
          <p className="text-sm font-semibold text-white truncate">{subjectName || "—"}</p>
        </div>
        <div className="bg-[#0A0F26]/75 border border-white/10 rounded-xl p-4">
          <p className="text-xs text-[#98A3C7] mb-0.5">Syllabus</p>
          <p className="text-sm font-mono tabular-nums font-semibold text-white">
            {syllabusText.trim().length.toLocaleString()} chars
          </p>
        </div>
        <div className="bg-[#0A0F26]/75 border border-white/10 rounded-xl p-4">
          <p className="text-xs text-[#98A3C7] mb-0.5">Past Papers</p>
          <p className="text-sm font-mono tabular-nums font-semibold text-white">
            {papers.length} {papers.length === 1 ? "paper" : "papers"}
          </p>
        </div>
      </div>

      {analyzing && (
        <div className="py-12 px-6 text-center bg-[#8B5CF6]/10 border border-[#8B5CF6]/35 rounded-2xl space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#38BDF8] mx-auto" />
          <p className="font-display text-lg font-semibold text-white">
            Analyzing syllabus and exam patterns…
          </p>
          <p className="text-xs text-[#C4B5FD] max-w-md mx-auto">
            Extracting chapters, calculating weightage percentages, and flagging recurring questions.
          </p>
        </div>
      )}

      {!analysis && !analyzing && (
        <div className="py-10 px-6 text-center bg-[#0A0F26]/65 border border-dashed border-[#8B5CF6]/40 rounded-2xl space-y-2">
          <p className="text-sm font-semibold text-white">Ready when you are</p>
          <p className="text-xs text-[#A6B1D6] max-w-md mx-auto">
            Click <strong className="text-[#C4B5FD]">Run AI Analysis</strong> below to generate your
            chapter breakdown and priority chart.
          </p>
        </div>
      )}

      {analysis && !analyzing && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 rounded-xl">
            <div className="flex items-center gap-2.5 text-sm text-[#5EEAD4] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Found {analysis.chapters.length} chapters and {analysis.repeatedQuestions.length}{" "}
                repeated questions
              </span>
            </div>
            <button
              type="button"
              onClick={runAnalysis}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD] hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-analyze
            </button>
          </div>

          {papers.length === 0 && (
            <div className="flex items-start gap-2.5 p-3.5 bg-[#38BDF8]/10 border border-[#38BDF8]/30 rounded-xl text-xs text-[#BAE6FD] leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#38BDF8]" />
              <span>
                {analysis.papersAnalyzedSummary ||
                  "Analyzed using your syllabus only (no previous-year papers uploaded). Weightage estimates are based on limited information—add past papers in Step 3 for repeat-question detection."}
              </span>
            </div>
          )}

          <p className="text-sm text-[#B7C0E0] leading-relaxed">{analysis.overview}</p>

          {/* Weightage Chart */}
          <div className="border border-white/10 rounded-xl p-5 bg-[#0A0F26]/70">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-display text-base font-semibold text-white">
                Chapter Weightage (%)
              </h3>
              <div className="flex items-center gap-3 text-xs text-[#A6B1D6]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#8B5CF6]" /> High
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#38BDF8]" /> Medium
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#6474A8]" /> Low
                </span>
              </div>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis
                    dataKey="unit"
                    tick={{ fill: "#E2E8FF", fontSize: 12, fontFamily: "IBM Plex Mono" }}
                    axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                    tickLine={false}
                  />
                  <YAxis
                    unit="%"
                    tick={{ fill: "#98A3C7", fontSize: 12, fontFamily: "IBM Plex Mono" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(139,92,246,0.12)" }}
                    contentStyle={{
                      backgroundColor: "#111837",
                      borderColor: "rgba(196,181,253,0.28)",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#FFFFFF",
                    }}
                    formatter={(val: unknown, _name: unknown, props: { payload?: { title?: string } }) => [
                      `${val}% weightage`,
                      props?.payload?.title ?? "",
                    ]}
                  />
                  <Bar dataKey="weightage" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {chartData.map((entry, idx) => (
                      <Cell key={idx} fill={PRIORITY_COLORS[entry.priority]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chapter list preview */}
          <div className="divide-y divide-white/8 border border-white/10 rounded-xl bg-[#0A0F26]/65">
            {analysis.chapters.map((ch) => (
              <div key={ch.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    Unit {ch.unitNumber}: {ch.title}
                  </p>
                  <p className="text-xs text-[#98A3C7]">
                    {ch.keyTopics.length} topics · {ch.priority} priority
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#38BDF8] shrink-0">
                  {ch.weightagePercent}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </StepShell>
  );
}
