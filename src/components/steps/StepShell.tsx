import { ReactNode } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";

interface StepShellProps {
  stepNumber: number;
  title: string;
  description: string;
  onBack?: () => void;
  backLabel?: string;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  children: ReactNode;
  maxWidth?: string;
}

export function StepShell({
  stepNumber,
  title,
  description,
  onBack,
  backLabel = "Back",
  onNext,
  nextLabel = "Next",
  nextDisabled = false,
  nextLoading = false,
  children,
  maxWidth = "max-w-3xl",
}: StepShellProps) {
  return (
    <div className={`${maxWidth} mx-auto animate-step-in`}>
      <div className="gradient-border-frame">
        <div className="bg-[#111837]/92 backdrop-blur-xl rounded-[15px] p-6 sm:p-8 md:p-10">
          {/* Step Heading */}
          <div className="mb-7">
            <p className="font-mono text-xs font-medium text-[#38BDF8] mb-2">
              Step {stepNumber} of 7
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white leading-tight mb-2">
              {title}
            </h1>
            <p className="text-[15px] text-[#B7C0E0] leading-relaxed max-w-2xl">
              {description}
            </p>
          </div>

          {/* Step Content */}
          <div className="space-y-6">{children}</div>

          {/* Footer Back / Next Navigation */}
          <div className="mt-9 pt-6 border-t border-white/10 flex items-center justify-between gap-4 no-print">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#C4B5FD] hover:text-white hover:bg-white/8 rounded-xl border border-transparent hover:border-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                {backLabel}
              </button>
            ) : (
              <div />
            )}

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                disabled={nextDisabled || nextLoading}
                className="inline-flex items-center gap-2 px-6 py-2.5 btn-primary-ai disabled:opacity-45 disabled:cursor-not-allowed text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                {nextLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {nextLabel}
                {!nextLoading && <ArrowRight className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
