import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  ClipboardCheck,
  Flame,
  Info,
  MessageSquareText,
  Printer,
  SlidersHorizontal,
} from "lucide-react";
import {
  ChapterAnalysis,
  PageId,
  PracticeTestResult,
  PriorityLevel,
  QuestionnaireStep,
  SubjectWorkspace,
} from "../types";
import { calculateMarksEstimation } from "../utils/estimation";
import { PracticeTestModal } from "../components/PracticeTestModal";

interface ResultsDashboardPageProps {
  subject: SubjectWorkspace | null;
  streakDays: number;
  onJumpToStep: (step: QuestionnaireStep) => void;
  onSavePracticeResult: (result: PracticeTestResult) => void;
  onNavigate: (page: PageId) => void;
}

const PRIORITY_COLORS: Record<PriorityLevel, string> = {
  High: "#8B5CF6",
  Medium: "#38BDF8",
  Low: "#6474A8",
};

export function ResultsDashboardPage({
  subject,
  streakDays,
  onJumpToStep,
  onSavePracticeResult,
  onNavigate,
}: ResultsDashboardPageProps) {
  const [quizChapter, setQuizChapter] = useState<ChapterAnalysis | null>(null);
  const estimation = calculateMarksEstimation(subject);

  if (!subject || !subject.analysis || !estimation) {
    return (
      <div className="max-w-xl mx-auto px-5 py-16">
        <div className="glass-card rounded-2xl p-10 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-white">
            Complete the 7-step setup first
          </h1>
          <p className="text-sm text-[#B7C0E0] leading-relaxed">
            Once you add your syllabus, run AI analysis, and rate your chapter preparation, your
            results dashboard will appear here.
          </p>
          <button
            onClick={() => onJumpToStep(1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 btn-primary-ai text-sm font-semibold rounded-xl cursor-pointer"
          >
            Start 7-Step Setup
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  const { analysis } = subject;

  const weightageData = analysis.chapters.map((ch) => ({
    unit: `U${ch.unitNumber}`,
    title: ch.title,
    weightage: ch.weightagePercent,
    priority: ch.priority,
  }));

  const highWeightageTopics = analysis.chapters
    .flatMap((ch) =>
      ch.keyTopics
        .filter((t) => t.importance === "High" || t.repeatedCount > 0)
        .map((t) => ({ ...t, unitNumber: ch.unitNumber, chapterTitle: ch.title }))
    )
    .sort((a, b) => b.repeatedCount - a.repeatedCount)
    .slice(0, 8);

  const importantQuestions =
    analysis.repeatedQuestions.length > 0
      ? analysis.repeatedQuestions.map((r) => ({
          question: r.question,
          meta: `${r.chapterTitle} · Appeared ${r.appearances}×`,
          marks: r.typicalMarks,
        }))
      : analysis.chapters
          .flatMap((ch) =>
            ch.importantQuestions.map((iq) => ({
              question: iq.question,
              meta: `Unit ${ch.unitNumber}: ${ch.title}`,
              marks: iq.marks,
            }))
          )
          .slice(0, 8);

  const recommendations =
    subject.studyPlan?.recommendedNextSteps && subject.studyPlan.recommendedNextSteps.length > 0
      ? subject.studyPlan.recommendedNextSteps.map((s) => ({
          title: s.title,
          detail: s.reason,
          tag: s.impactLabel,
        }))
      : [...analysis.chapters]
          .map((ch) => {
            const prep = subject.chapterPrep[ch.id] ?? "Average";
            const weight = prep === "Poor" ? 3 : prep === "Average" ? 2 : 0.7;
            return { ch, prep, score: ch.weightagePercent * weight };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 4)
          .map(({ ch, prep }) => ({
            title: `Focus on Unit ${ch.unitNumber}: ${ch.title}`,
            detail: `Rated ${prep} with ${ch.weightagePercent}% exam weightage.`,
            tag: prep === "Poor" ? "Highest Impact" : "Recommended",
          }));

  const progressData = subject.progressHistory.map((p) => ({
    date: p.date.slice(5),
    preparation: p.preparationPercent,
  }));

  return (
    <div className="max-w-[1160px] mx-auto px-5 md:px-8 py-8 md:py-10 space-y-8 animate-step-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#38BDF8] mb-1">
            Final Results · {subject.name}
          </p>
          <h1 className="font-display text-3xl font-semibold text-white">
            Your Exam Preparation Summary
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            onClick={() => onJumpToStep(5)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold glass-card hover:border-[#8B5CF6]/60 text-white rounded-xl cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#C4B5FD]" />
            Edit Steps
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold glass-card hover:border-[#38BDF8]/60 text-white rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            onClick={() => onNavigate("assistant")}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold btn-primary-ai rounded-xl cursor-pointer whitespace-nowrap"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Ask AI Assistant
          </button>
        </div>
      </div>

      {/* Key Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-6">
          <p className="text-xs text-[#C4B5FD] mb-1.5">Preparation Percentage</p>
          <p className="font-display text-3xl font-semibold tabular-nums text-white">
            {estimation.preparationPercent}%
          </p>
          <div className="w-full h-2 bg-[#0A0F26] rounded-full overflow-hidden mt-3 border border-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#6366F1] via-[#8B5CF6] to-[#38BDF8] rounded-full transition-all duration-300 shadow-[0_0_12px_rgba(56,189,248,0.5)]"
              style={{ width: `${estimation.preparationPercent}%` }}
            />
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#2E1E6B] via-[#212A6B] to-[#0E3A6E] border border-[#8B5CF6]/45 text-white rounded-2xl p-6 shadow-[0_10px_30px_-10px_rgba(139,92,246,0.45)]">
          <p className="text-xs text-[#DDD6FE] mb-1.5">Estimated Marks</p>
          <p className="font-display text-3xl font-semibold tabular-nums">
            {estimation.lowMarks}–{estimation.highMarks}
            <span className="text-sm font-normal text-[#C4B5FD] ml-1">/ {estimation.totalMarks}</span>
          </p>
          <p className="text-xs font-mono tabular-nums text-[#7DD3FC] mt-2">
            Midpoint ~{estimation.expectedMarks} ({estimation.expectedPercent}%)
          </p>
        </div>

        <div className="glass-card rounded-2xl p-6">
          <p className="text-xs text-[#C4B5FD] mb-1.5">Topics Completed</p>
          <p className="font-display text-3xl font-semibold tabular-nums text-white">
            {estimation.completedTopics}
            <span className="text-sm font-normal text-[#98A3C7] ml-1">
              / {estimation.totalTopics}
            </span>
          </p>
          <p className="text-xs text-[#98A3C7] mt-2">
            {estimation.syllabusCoveragePercent}% syllabus coverage
          </p>
        </div>

        <div className="glass-card rounded-2xl p-6">
          <p className="text-xs text-[#C4B5FD] mb-1.5">Study Streak</p>
          <p className="font-display text-3xl font-semibold tabular-nums text-white flex items-center gap-2">
            {streakDays} {streakDays === 1 ? "day" : "days"}
            <Flame className="w-5 h-5 text-[#FBBF24]" />
          </p>
          <p className="text-xs text-[#98A3C7] mt-2">
            {subject.practiceHistory.length} practice{" "}
            {subject.practiceHistory.length === 1 ? "test" : "tests"} taken
          </p>
        </div>
      </section>

      {/* Weightage Chart & Strong/Weak Chapters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Chapter Weightage</h2>
              <p className="text-xs text-[#98A3C7]">Exam mark share per unit</p>
            </div>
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

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weightageData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
                  {weightageData.map((entry, i) => (
                    <Cell key={i} fill={PRIORITY_COLORS[entry.priority]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Strong & Weak Chapters */}
        <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Strong & Weak Chapters
            </h2>
            <button
              onClick={() => onJumpToStep(5)}
              className="text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
            >
              Update
            </button>
          </div>

          <div className="divide-y divide-white/8 text-sm">
            {analysis.chapters.map((ch) => {
              const lvl = subject.chapterPrep[ch.id] ?? "Average";
              const color =
                lvl === "Strong" ? "#5EEAD4" : lvl === "Average" ? "#FDE68A" : "#FDA4AF";
              return (
                <div key={ch.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">
                      U{ch.unitNumber}: {ch.title}
                    </p>
                    <p className="text-xs font-medium" style={{ color }}>
                      {lvl} · {ch.weightagePercent}%
                    </p>
                  </div>
                  <button
                    onClick={() => setQuizChapter(ch)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0A0F26]/80 hover:bg-[#8B5CF6]/20 border border-white/12 hover:border-[#8B5CF6]/50 text-white rounded-lg shrink-0 cursor-pointer transition-colors no-print"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Quiz
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* High-Weightage Topics & Important Questions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">High-Weightage Topics</h2>
          <div className="divide-y divide-white/8 text-sm">
            {highWeightageTopics.map((topic) => (
              <div key={topic.id} className="py-3 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium text-white">{topic.title}</p>
                  <p className="text-xs text-[#98A3C7] truncate">
                    Unit {topic.unitNumber}: {topic.chapterTitle}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#C4B5FD] shrink-0 whitespace-nowrap">
                  {topic.repeatedCount > 0 ? `${topic.repeatedCount}× asked` : "Key topic"}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Important Questions</h2>
            <button
              onClick={() => onJumpToStep(6)}
              className="text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
            >
              Predicted Paper
            </button>
          </div>
          <div className="divide-y divide-white/8 text-sm">
            {importantQuestions.map((iq, idx) => (
              <div key={idx} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <p className="text-[#F4F6FF] leading-snug">{iq.question}</p>
                  <p className="text-xs text-[#98A3C7] mt-0.5">{iq.meta}</p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#38BDF8] shrink-0 whitespace-nowrap">
                  {iq.marks}M
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recommendations & Progress Over Time */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">
              Personalised Study Recommendations
            </h2>
            <button
              onClick={() => onJumpToStep(7)}
              className="text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
            >
              Open Study Plan
            </button>
          </div>
          <div className="divide-y divide-white/8 text-sm">
            {recommendations.map((rec, i) => (
              <div key={i} className="py-3.5 space-y-0.5">
                <p className="text-xs font-mono text-[#38BDF8]">
                  0{i + 1} · {rec.tag}
                </p>
                <p className="font-semibold text-white">{rec.title}</p>
                <p className="text-xs text-[#A6B1D6]">{rec.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 glass-card rounded-2xl p-6 flex flex-col">
          <h2 className="font-display text-lg font-semibold text-white mb-1">
            Progress Over Time
          </h2>
          <p className="text-xs text-[#98A3C7] mb-4">Your saved daily preparation trend</p>

          {progressData.length < 2 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 rounded-xl bg-[#0A0F26]/70 border border-dashed border-[#8B5CF6]/40">
              <p className="font-mono text-xl font-semibold text-[#38BDF8] mb-1">
                {estimation.preparationPercent}% today
              </p>
              <p className="text-xs text-[#A6B1D6] max-w-[240px]">
                Update your progress across multiple days to see your improvement chart grow.
              </p>
            </div>
          ) : (
            <div className="h-[210px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={progressData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="prepGlowFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#98A3C7", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                    axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: "#98A3C7", fontSize: 11, fontFamily: "IBM Plex Mono" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111837",
                      borderColor: "rgba(196,181,253,0.28)",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#FFFFFF",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="preparation"
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    fill="url(#prepGlowFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Honest Disclaimer */}
      <div className="flex items-start gap-2.5 p-4 bg-[#38BDF8]/10 border border-[#38BDF8]/30 rounded-xl text-xs text-[#BAE6FD]">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#38BDF8]" />
        <span>
          {estimation.disclaimer} Predicted questions are practice aids and not guaranteed exam
          questions.
        </span>
      </div>

      {quizChapter && (
        <PracticeTestModal
          subjectName={subject.name}
          chapter={quizChapter}
          onClose={() => setQuizChapter(null)}
          onSaveResult={onSavePracticeResult}
        />
      )}
    </div>
  );
}
