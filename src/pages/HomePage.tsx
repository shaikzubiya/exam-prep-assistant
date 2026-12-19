import { ArrowRight } from "lucide-react";
import { QuestionnaireStep } from "../types";
import { ResilientImage } from "../components/ResilientImage";
import { STEP_META } from "../components/StepProgressBar";

interface HomePageProps {
  hasAnalysis: boolean;
  onStart: () => void;
  onViewResults: () => void;
  onOpenStep: (step: QuestionnaireStep) => void;
}

export function HomePage({
  hasAnalysis,
  onStart,
  onViewResults,
  onOpenStep,
}: HomePageProps) {
  return (
    <div className="max-w-[1160px] mx-auto px-5 md:px-8 py-10 md:py-16 space-y-16">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <p className="text-sm font-medium text-[#38BDF8]">
            Study Smart. Prepare Better. Score Higher.
          </p>
          <h1 className="font-display text-[clamp(2.35rem,4.3vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-white">
            Simple, focused{" "}
            <span className="bg-gradient-to-r from-[#C4B5FD] via-[#8B5CF6] to-[#38BDF8] bg-clip-text text-transparent">
              exam prep
            </span>{" "}
            built around your syllabus.
          </h1>
          <p className="text-[16px] leading-[1.68] text-[#B7C0E0] max-w-[52ch]">
            Answer seven quick steps—upload your syllabus and past papers, rate your readiness,
            and get estimated marks, predicted questions, and a study plan made for you.
          </p>
          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              onClick={onStart}
              className="inline-flex items-center gap-2 px-6 py-3 btn-primary-ai text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
            {hasAnalysis && (
              <button
                onClick={onViewResults}
                className="inline-flex items-center gap-2 px-5 py-3 glass-card hover:border-[#38BDF8]/50 text-white text-sm font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap"
              >
                View Results Dashboard
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="gradient-border-frame h-full">
            <div className="h-full min-h-[290px] rounded-[15px] overflow-hidden bg-[#0D1330]">
              <ResilientImage
                src="/src/assets/images/midnight_ai_study_hero_1797674277438.jpg"
                alt="Modern midnight navy student workspace with electric purple and neon blue ambient lighting"
                className="w-full h-full object-cover"
                fallbackLabel="Prep Assistant"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Clean 7-Step Preview */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-white">Seven simple steps</h2>
          <p className="text-xs text-[#A6B1D6]">Takes about two minutes to set up</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {STEP_META.map((item) => (
            <button
              key={item.step}
              onClick={() => (hasAnalysis || item.step === 1 ? onOpenStep(item.step) : onStart())}
              className="text-left glass-card hover:border-[#8B5CF6]/60 hover:bg-[#1A2454]/80 rounded-xl p-4 transition-all cursor-pointer group"
            >
              <span className="font-mono text-xs font-semibold text-[#38BDF8] group-hover:text-[#C4B5FD] block mb-1.5 transition-colors">
                0{item.step}
              </span>
              <span className="text-sm font-semibold text-white block leading-snug">
                {item.shortLabel}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
