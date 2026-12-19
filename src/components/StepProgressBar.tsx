import { Check } from "lucide-react";
import { QuestionnaireStep } from "../types";

export const STEP_META: Array<{ step: QuestionnaireStep; shortLabel: string; title: string }> = [
  { step: 1, shortLabel: "Subject", title: "Enter Subject Details" },
  { step: 2, shortLabel: "Syllabus", title: "Upload or Paste Syllabus" },
  { step: 3, shortLabel: "Past Papers", title: "Previous Year Papers" },
  { step: 4, shortLabel: "AI Analysis", title: "AI Material Analysis" },
  { step: 5, shortLabel: "Readiness", title: "Chapter Preparation" },
  { step: 6, shortLabel: "Predictions", title: "Marks & Predicted Questions" },
  { step: 7, shortLabel: "Study Plan", title: "Personalised Study Plan" },
];

interface StepProgressBarProps {
  currentStep: QuestionnaireStep;
  completedSteps: Set<QuestionnaireStep>;
  maxReachableStep: QuestionnaireStep;
  onSelectStep: (step: QuestionnaireStep) => void;
}

export function StepProgressBar({
  currentStep,
  completedSteps,
  maxReachableStep,
  onSelectStep,
}: StepProgressBarProps) {
  const currentMeta = STEP_META.find((s) => s.step === currentStep) ?? STEP_META[0];
  const progressPercent = ((currentStep - 1) / (STEP_META.length - 1)) * 100;

  return (
    <div className="glass-card rounded-2xl p-5 md:p-6 no-print">
      {/* Top summary row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-mono tabular-nums font-semibold text-[#38BDF8]">
            Step {currentStep} of 7
          </span>
          <span className="text-white/25" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-white">{currentMeta.title}</span>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#C4B5FD]">
          {Math.round((currentStep / 7) * 100)}% through setup
        </span>
      </div>

      {/* Horizontal 7-step connected tracker */}
      <div className="relative">
        {/* Background connector line */}
        <div
          className="hidden sm:block absolute top-4 left-4 right-4 h-[2px] bg-white/12 rounded-full"
          aria-hidden="true"
        />
        {/* Active filled glowing connector line */}
        <div
          className="hidden sm:block absolute top-4 left-4 h-[2px] bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.65)] transition-all duration-300 rounded-full"
          style={{ width: `calc((100% - 2rem) * ${progressPercent / 100})` }}
          aria-hidden="true"
        />

        {/* Mobile simple bar */}
        <div className="sm:hidden mb-3 h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#38BDF8] rounded-full transition-all duration-300"
            style={{ width: `${(currentStep / 7) * 100}%` }}
          />
        </div>

        <ol className="relative flex items-start justify-between gap-1">
          {STEP_META.map((item) => {
            const isCurrent = item.step === currentStep;
            const isCompleted = completedSteps.has(item.step) && !isCurrent;
            const isClickable = item.step <= maxReachableStep || completedSteps.has(item.step);

            return (
              <li key={item.step} className="flex flex-col items-center flex-1 min-w-0">
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && onSelectStep(item.step)}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`Step ${item.step}: ${item.title}`}
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-semibold transition-all duration-200 ${
                    isCurrent
                      ? "bg-gradient-to-br from-[#8B5CF6] to-[#38BDF8] text-white glow-step-active cursor-default"
                      : isCompleted
                      ? "bg-gradient-to-br from-[#0EA5E9] to-[#2DD4BF] text-[#081024] glow-step-done hover:brightness-110 cursor-pointer"
                      : isClickable
                      ? "bg-[#1C2754] text-[#C4B5FD] border border-[#8B5CF6]/45 hover:border-[#38BDF8] hover:text-white cursor-pointer"
                      : "bg-[#101634] text-[#6E7AA3] border border-white/10 cursor-not-allowed"
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4" strokeWidth={3} /> : item.step}
                </button>
                <span
                  className={`hidden sm:block mt-2 text-[11px] md:text-xs text-center truncate max-w-full px-0.5 ${
                    isCurrent
                      ? "text-[#38BDF8] font-semibold"
                      : isCompleted
                      ? "text-[#F4F6FF] font-medium"
                      : "text-[#7A86AD]"
                  }`}
                >
                  {item.shortLabel}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
