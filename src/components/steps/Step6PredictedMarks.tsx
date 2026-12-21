import { useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Printer,
  RefreshCw,
} from "lucide-react";
import { PredictedPaper, SubjectWorkspace } from "../../types";
import { formatNetworkError, readApiJson } from "../../utils/api";
import { calculateMarksEstimation } from "../../utils/estimation";
import { StepShell } from "./StepShell";

interface Step6PredictedMarksProps {
  subject: SubjectWorkspace;
  onSavePredictedPaper: (paper: PredictedPaper) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step6PredictedMarks({
  subject,
  onSavePredictedPaper,
  onBack,
  onNext,
}: Step6PredictedMarksProps) {
  const [focusMode, setFocusMode] = useState<"balanced" | "high-weightage" | "weak-chapters">(
    subject.predictedPaper?.focusMode ?? "balanced"
  );
  const [difficultyFilter, setDifficultyFilter] = useState<"All" | "Easy" | "Medium" | "Hard">("All");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});

  const estimation = calculateMarksEstimation(subject);
  const paper = subject.predictedPaper;

  const handleGenerate = async () => {
    if (!subject.analysis) return;
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/generate-predicted-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: subject.name,
          examTotalMarks: subject.examTotalMarks,
          focusMode,
          chapters: subject.analysis.chapters.map((ch) => ({
            unitNumber: ch.unitNumber,
            title: ch.title,
            weightagePercent: ch.weightagePercent,
            priority: ch.priority,
            preparation: subject.chapterPrep[ch.id] ?? "Average",
            keyTopics: ch.keyTopics.map((t) => t.title),
          })),
          repeatedQuestions: subject.analysis.repeatedQuestions.map((r) => ({
            question: r.question,
            chapterTitle: r.chapterTitle,
            typicalMarks: r.typicalMarks,
          })),
        }),
      });
      const data = await readApiJson<Partial<PredictedPaper>>(
        res,
        "Could not generate predicted paper. Please try again."
      );

      onSavePredictedPaper({
        title: data.title || `${subject.name} — Predicted Paper`,
        durationLabel: data.durationLabel || "3 Hours",
        totalMarks: data.totalMarks || subject.examTotalMarks,
        generalInstructions: Array.isArray(data.generalInstructions) ? data.generalInstructions : [],
        disclaimer:
          data.disclaimer ||
          "These predicted questions are practice suggestions, not guaranteed exam questions.",
        sections: Array.isArray(data.sections) ? data.sections : [],
        focusMode,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(formatNetworkError(err, "Failed to generate predicted paper."));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <StepShell
      stepNumber={6}
      title="Estimated marks and predicted questions"
      description="See your realistic score range based on your readiness, and generate probable 2-mark, 5-mark, and 10-mark questions."
      onBack={onBack}
      onNext={onNext}
      nextLabel="Next: Study Plan"
      maxWidth="max-w-4xl"
    >
      {/* Estimated Marks Summary */}
      {estimation && (
        <div className="bg-gradient-to-br from-[#231955] via-[#1B2458] to-[#0D325E] border border-[#8B5CF6]/40 text-white rounded-2xl p-6 space-y-4 shadow-[0_10px_36px_-10px_rgba(99,102,241,0.45)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <p className="text-xs text-[#C4B5FD] mb-1">Estimated Expected Score</p>
              <p className="font-display text-4xl font-semibold tabular-nums">
                {estimation.expectedMarks}
                <span className="text-base font-normal text-[#A6B1D6] ml-1">
                  / {estimation.totalMarks}
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-[#C4B5FD] mb-1">Realistic Range</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[#7DD3FC]">
                {estimation.lowMarks}–{estimation.highMarks} marks
              </p>
            </div>
            <div>
              <p className="text-xs text-[#C4B5FD] mb-1">Projected Percentage</p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[#DDD6FE]">
                {estimation.expectedPercent}%
              </p>
            </div>
          </div>
          <p className="text-xs text-[#CBD5F5] leading-relaxed border-t border-white/15 pt-3">
            {estimation.methodologyExplanation} {estimation.disclaimer}
          </p>
        </div>
      )}

      {/* Paper Generator Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 no-print">
        <div className="inline-flex items-center p-1 bg-[#0A0F26] border border-white/10 rounded-xl">
          {(
            [
              { id: "balanced", label: "Balanced" },
              { id: "high-weightage", label: "High Weightage" },
              { id: "weak-chapters", label: "Weak Chapters" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setFocusMode(mode.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                focusMode === mode.id
                  ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-[0_0_10px_rgba(139,92,246,0.4)]"
                  : "text-[#A6B1D6] hover:text-white"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {paper && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/6 border border-white/14 hover:bg-white/12 text-white rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          )}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#0EA5E9] to-[#6366F1] hover:brightness-110 disabled:opacity-55 text-white rounded-xl shadow-[0_0_16px_rgba(56,189,248,0.3)] transition-all cursor-pointer whitespace-nowrap"
          >
            {generating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {paper ? "Regenerate Questions" : "Generate Predicted Paper"}
          </button>
        </div>
      </div>

      {/* Clear disclaimer */}
      <div className="flex items-start gap-2.5 p-3.5 bg-[#38BDF8]/10 border border-[#38BDF8]/30 rounded-xl text-xs text-[#BAE6FD] leading-relaxed">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#38BDF8]" />
        <span>
          Predicted questions are AI-generated study suggestions based on your syllabus and past
          papers. They are <strong>not guaranteed</strong> actual exam questions.
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {generating && !paper && (
        <div className="py-12 text-center bg-[#0A0F26]/70 border border-[#8B5CF6]/35 rounded-2xl space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-[#38BDF8] mx-auto" />
          <p className="text-sm font-medium text-white">
            Generating 2-mark, 5-mark, and 10-mark questions…
          </p>
        </div>
      )}

      {!paper && !generating && (
        <div className="py-9 px-6 text-center bg-[#0A0F26]/65 border border-dashed border-[#8B5CF6]/40 rounded-2xl">
          <p className="text-sm font-medium text-white mb-1">No predicted paper generated yet</p>
          <p className="text-xs text-[#A6B1D6]">
            Click <strong className="text-[#7DD3FC]">Generate Predicted Paper</strong> above to
            preview probable exam questions.
          </p>
        </div>
      )}

      {/* Predicted Paper Content */}
      {paper && (
        <div className="space-y-6 border border-white/12 rounded-2xl p-5 sm:p-7 bg-[#0A0F26]/70">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div>
              <h3 className="font-display text-xl font-semibold text-white">{paper.title}</h3>
              <p className="text-xs text-[#A6B1D6] font-mono tabular-nums mt-0.5">
                {paper.durationLabel} · {paper.totalMarks} marks
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-[#121A3D] border border-white/10 rounded-lg no-print">
              {(["All", "Easy", "Medium", "Hard"] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setDifficultyFilter(diff)}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                    difficultyFilter === diff
                      ? "bg-[#8B5CF6]/30 text-white font-semibold"
                      : "text-[#A6B1D6] hover:text-white"
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {paper.sections.map((section) => {
            const visible =
              difficultyFilter === "All"
                ? section.questions
                : section.questions.filter((q) => q.difficulty === difficultyFilter);

            return (
              <div key={section.code} className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="font-display text-lg font-semibold text-white">
                    {section.code}: {section.title}
                  </h4>
                  <span className="font-mono text-xs font-medium text-[#C4B5FD]">
                    {section.marksPerQuestion} marks each
                  </span>
                </div>
                <div className="divide-y divide-white/8 border border-white/10 rounded-xl bg-[#111837]/85">
                  {visible.map((q) => {
                    const hintOpen = !!openHints[q.id];
                    return (
                      <div key={q.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span className="font-mono text-xs font-semibold text-[#38BDF8] mt-1 shrink-0">
                              {q.number}.
                            </span>
                            <div className="space-y-1">
                              <p className="text-sm text-[#F4F6FF] leading-relaxed">{q.question}</p>
                              <p className="text-xs text-[#98A3C7]">
                                Unit {q.unitNumber}: {q.chapterTitle} · {q.difficulty}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#C4B5FD] shrink-0">
                            [{q.marks}M]
                          </span>
                        </div>
                        <div className="pl-6 no-print">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                          >
                            {hintOpen ? (
                              <>
                                Hide outline <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                Show answer outline <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                          {hintOpen && (
                            <div className="mt-2 p-3 bg-[#0A0F26] border border-white/10 rounded-lg text-xs text-[#B7C0E0] space-y-1 leading-relaxed">
                              <p>
                                <strong className="text-white">Why predicted:</strong>{" "}
                                {q.rationale}
                              </p>
                              <p>
                                <strong className="text-white">Outline:</strong> {q.answerOutline}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </StepShell>
  );
}
