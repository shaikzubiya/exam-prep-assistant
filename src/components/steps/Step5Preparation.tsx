import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Circle } from "lucide-react";
import { PrepLevel, SubjectWorkspace } from "../../types";
import { calculateMarksEstimation } from "../../utils/estimation";
import { StepShell } from "./StepShell";

interface Step5PreparationProps {
  subject: SubjectWorkspace;
  onSetChapterPrep: (chapterId: string, level: PrepLevel) => void;
  onToggleTopic: (topicId: string) => void;
  onBack: () => void;
  onNext: () => void;
}

const LEVELS: Array<{
  level: PrepLevel;
  hint: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
  glow: string;
}> = [
  {
    level: "Poor",
    hint: "Needs full study",
    activeBg: "bg-[#FB7185]/16",
    activeBorder: "border-[#FB7185]",
    activeText: "text-[#FDA4AF]",
    glow: "shadow-[0_0_16px_rgba(251,113,133,0.22)]",
  },
  {
    level: "Average",
    hint: "Know basics",
    activeBg: "bg-[#FBBF24]/15",
    activeBorder: "border-[#FBBF24]",
    activeText: "text-[#FDE68A]",
    glow: "shadow-[0_0_16px_rgba(251,191,36,0.2)]",
  },
  {
    level: "Strong",
    hint: "Exam ready",
    activeBg: "bg-[#2DD4BF]/15",
    activeBorder: "border-[#2DD4BF]",
    activeText: "text-[#5EEAD4]",
    glow: "shadow-[0_0_16px_rgba(45,212,191,0.24)]",
  },
];

export function Step5Preparation({
  subject,
  onSetChapterPrep,
  onToggleTopic,
  onBack,
  onNext,
}: Step5PreparationProps) {
  const [openChapterId, setOpenChapterId] = useState<string | null>(null);
  const chapters = subject.analysis?.chapters ?? [];
  const completedSet = new Set(subject.completedTopicIds);
  const estimation = calculateMarksEstimation(subject);

  return (
    <StepShell
      stepNumber={5}
      title="How prepared are you for each chapter?"
      description="Choose Poor, Average, or Strong for every unit. Your marks estimate and study plan update automatically."
      onBack={onBack}
      onNext={onNext}
      nextLabel="Next: Marks & Questions"
      maxWidth="max-w-4xl"
    >
      {/* Live readiness bar */}
      {estimation && (
        <div className="bg-gradient-to-r from-[#8B5CF6]/18 via-[#6366F1]/14 to-[#38BDF8]/16 border border-[#8B5CF6]/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#C4B5FD]">Live preparation score</p>
            <p className="font-display text-2xl font-semibold text-white tabular-nums">
              {estimation.preparationPercent}%
            </p>
          </div>
          <div className="flex-1 max-w-sm">
            <div className="w-full h-2.5 bg-[#0A0F26] rounded-full overflow-hidden border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#38BDF8] rounded-full transition-all duration-300 shadow-[0_0_12px_rgba(56,189,248,0.5)]"
                style={{ width: `${estimation.preparationPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-[#C4B5FD] mt-1.5">
              {estimation.strongChapters.length} strong · {estimation.averageChapters.length} average ·{" "}
              {estimation.weakChapters.length} weak chapters
            </p>
          </div>
        </div>
      )}

      {/* Chapter-wise radio selection cards */}
      <div className="space-y-4">
        {chapters.map((ch) => {
          const currentLevel: PrepLevel = subject.chapterPrep[ch.id] ?? "Average";
          const isOpen = openChapterId === ch.id;
          const doneCount = ch.keyTopics.filter((t) => completedSet.has(t.id)).length;

          return (
            <div
              key={ch.id}
              className="border border-white/10 rounded-2xl bg-[#0A0F26]/65 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-[#38BDF8] mb-0.5">
                    Unit {ch.unitNumber} · {ch.weightagePercent}% weightage · {ch.priority} priority
                  </p>
                  <h3 className="font-display text-lg font-semibold text-white">{ch.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenChapterId(isOpen ? null : ch.id)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#C4B5FD] hover:text-white cursor-pointer whitespace-nowrap"
                >
                  {doneCount}/{ch.keyTopics.length} topics
                  {isOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* 3 Large Selection Cards */}
              <div
                className="grid grid-cols-3 gap-2.5 sm:gap-3"
                role="radiogroup"
                aria-label={`Readiness for ${ch.title}`}
              >
                {LEVELS.map(({ level, hint, activeBg, activeBorder, activeText, glow }) => {
                  const selected = currentLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onSetChapterPrep(ch.id, level)}
                      className={`p-3 rounded-xl border text-center transition-all cursor-pointer ${
                        selected
                          ? `${activeBg} ${activeBorder} ${activeText} ${glow}`
                          : "bg-[#121A3D]/80 border-white/10 text-[#D5DCF5] hover:border-[#8B5CF6]/55 hover:text-white"
                      }`}
                    >
                      <span className="block text-sm font-semibold">{level}</span>
                      <span className="hidden sm:block text-[11px] opacity-85 mt-0.5">{hint}</span>
                    </button>
                  );
                })}
              </div>

              {/* Expandable topic checklist */}
              {isOpen && (
                <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ch.keyTopics.map((topic) => {
                    const done = completedSet.has(topic.id);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onToggleTopic(topic.id)}
                        className="flex items-start gap-2 text-left text-xs p-2.5 rounded-lg bg-[#121A3D]/80 border border-white/10 hover:border-[#38BDF8]/40 cursor-pointer transition-colors"
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#6E7AA3] shrink-0" />
                        )}
                        <span className={done ? "line-through text-[#8D99C2]" : "text-white"}>
                          {topic.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </StepShell>
  );
}
