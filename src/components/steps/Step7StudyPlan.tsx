import { useState } from "react";
import { AlertCircle, CheckCircle2, Circle, Loader2, RefreshCw } from "lucide-react";
import { StudyPlan, SubjectWorkspace } from "../../types";
import { formatNetworkError, readApiJson } from "../../utils/api";
import { StepShell } from "./StepShell";

interface Step7StudyPlanProps {
  subject: SubjectWorkspace;
  onSaveStudyPlan: (plan: StudyPlan) => void;
  onToggleBlock: (blockId: string) => void;
  onBack: () => void;
  onFinish: () => void;
}

export function Step7StudyPlan({
  subject,
  onSaveStudyPlan,
  onToggleBlock,
  onBack,
  onFinish,
}: Step7StudyPlanProps) {
  const [viewMode, setViewMode] = useState<"daily" | "weekly">("daily");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const completedTopicSet = new Set(subject.completedTopicIds);
  const completedBlockSet = new Set(subject.completedBlockIds);
  const plan = subject.studyPlan;

  const generatePlan = async () => {
    if (!subject.analysis) return;
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/generate-study-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: subject.name,
          examDate: subject.examDate,
          hoursPerDay: subject.hoursPerDay,
          chapters: subject.analysis.chapters.map((ch) => ({
            id: ch.id,
            unitNumber: ch.unitNumber,
            title: ch.title,
            weightagePercent: ch.weightagePercent,
            priority: ch.priority,
            preparation: subject.chapterPrep[ch.id] ?? "Average",
            remainingTopics: ch.keyTopics
              .filter((t) => !completedTopicSet.has(t.id))
              .map((t) => t.title),
          })),
        }),
      });
      const data = await readApiJson<Partial<StudyPlan>>(
        res,
        "Could not create study plan. Please try again."
      );

      onSaveStudyPlan({
        strategySummary: data.strategySummary || "",
        recommendedNextSteps: Array.isArray(data.recommendedNextSteps)
          ? data.recommendedNextSteps
          : [],
        dailySchedule: Array.isArray(data.dailySchedule) ? data.dailySchedule : [],
        weeklyPlan: Array.isArray(data.weeklyPlan) ? data.weeklyPlan : [],
        revisionRecommendations: Array.isArray(data.revisionRecommendations)
          ? data.revisionRecommendations
          : [],
        hoursPerDay: subject.hoursPerDay,
        examDate: subject.examDate,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(formatNetworkError(err, "Failed to generate study plan."));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <StepShell
      stepNumber={7}
      title="Your personalised study plan"
      description={`Built around ${subject.hoursPerDay} hours/day, focusing on weak and high-weightage chapters first.`}
      onBack={onBack}
      onNext={onFinish}
      nextLabel="View Final Results"
      maxWidth="max-w-4xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-mono text-[#C4B5FD]">
          Target exam: {subject.examDate || "Flexible"} · {subject.hoursPerDay} hrs/day
        </p>
        <button
          type="button"
          onClick={generatePlan}
          disabled={generating}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#0EA5E9] to-[#6366F1] hover:brightness-110 disabled:opacity-55 text-white rounded-xl shadow-[0_0_16px_rgba(56,189,248,0.28)] transition-all cursor-pointer"
        >
          {generating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          {plan ? "Regenerate Plan" : "Generate Study Plan"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {generating && !plan && (
        <div className="py-12 text-center bg-[#8B5CF6]/10 border border-[#8B5CF6]/35 rounded-2xl space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-[#38BDF8] mx-auto" />
          <p className="text-sm font-medium text-white">
            Building your daily and weekly study schedule…
          </p>
        </div>
      )}

      {!plan && !generating && (
        <div className="py-10 px-6 text-center bg-[#0A0F26]/65 border border-dashed border-[#8B5CF6]/40 rounded-2xl space-y-1.5">
          <p className="text-sm font-semibold text-white">No study plan created yet</p>
          <p className="text-xs text-[#A6B1D6]">
            Click <strong className="text-[#7DD3FC]">Generate Study Plan</strong> to get a tailored
            schedule, or click <strong className="text-[#C4B5FD]">View Final Results</strong> to
            open your dashboard.
          </p>
        </div>
      )}

      {plan && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-[#8B5CF6]/16 to-[#38BDF8]/12 border border-[#8B5CF6]/35 rounded-xl p-5">
            <p className="text-xs font-semibold text-[#38BDF8] mb-1">Strategy</p>
            <p className="text-sm text-[#F4F6FF] leading-relaxed">{plan.strategySummary}</p>
          </div>

          {/* Toggle Daily / Weekly */}
          <div className="inline-flex items-center p-1 bg-[#0A0F26] border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                viewMode === "daily"
                  ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white"
                  : "text-[#A6B1D6] hover:text-white"
              }`}
            >
              Daily Schedule
            </button>
            <button
              type="button"
              onClick={() => setViewMode("weekly")}
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                viewMode === "weekly"
                  ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white"
                  : "text-[#A6B1D6] hover:text-white"
              }`}
            >
              Weekly Plan
            </button>
          </div>

          {viewMode === "daily" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plan.dailySchedule.map((day) => (
                <div
                  key={day.day}
                  className="bg-[#0A0F26]/70 border border-white/10 rounded-xl p-4 space-y-2.5"
                >
                  <div className="border-b border-white/10 pb-2">
                    <p className="font-display text-base font-semibold text-white">{day.day}</p>
                    <p className="text-xs text-[#A6B1D6]">{day.focusTheme}</p>
                  </div>
                  {day.blocks.map((block) => {
                    const done = completedBlockSet.has(block.id);
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={() => onToggleBlock(block.id)}
                        className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg bg-[#121A3D]/85 border border-white/8 hover:border-[#38BDF8]/45 cursor-pointer transition-colors"
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#6E7AA3] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[11px] font-mono text-[#38BDF8]">
                            {block.durationLabel} · {block.activity}
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              done ? "line-through text-[#8D99C2]" : "text-white"
                            }`}
                          >
                            {block.topic}
                          </p>
                          <p className="text-[11px] text-[#98A3C7]">{block.chapterTitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-white/8 border border-white/10 rounded-xl bg-[#0A0F26]/70">
              {plan.weeklyPlan.map((wk) => (
                <div key={wk.weekLabel} className="p-5 space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="font-display text-lg font-semibold text-white">
                      {wk.weekLabel}: {wk.theme}
                    </h4>
                    <span className="text-xs text-[#C4B5FD] font-medium">
                      {wk.focusChapters.join(", ")}
                    </span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-[#B7C0E0] space-y-1">
                    {wk.goals.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                  <p className="text-xs font-medium text-[#5EEAD4]">Milestone: {wk.milestone}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </StepShell>
  );
}
