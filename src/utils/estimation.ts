import { ChapterAnalysis, PrepLevel, SubjectWorkspace } from "../types";

export interface ChapterEstimate {
  chapterId: string;
  unitNumber: number;
  title: string;
  priority: "High" | "Medium" | "Low";
  prepLevel: PrepLevel;
  weightagePercent: number;
  maxMarks: number;
  topicCompletionRatio: number;
  effectiveMastery: number;
  expectedMarks: number;
  lowMarks: number;
  highMarks: number;
}

export interface MarksEstimation {
  totalMarks: number;
  expectedMarks: number;
  lowMarks: number;
  highMarks: number;
  expectedPercent: number;
  preparationPercent: number;
  syllabusCoveragePercent: number;
  completedTopics: number;
  totalTopics: number;
  strongChapters: ChapterAnalysis[];
  averageChapters: ChapterAnalysis[];
  weakChapters: ChapterAnalysis[];
  chapterBreakdown: ChapterEstimate[];
  methodologyExplanation: string;
  disclaimer: string;
}

const PREP_BASE_RANGE: Record<PrepLevel, { base: number; low: number; high: number }> = {
  Poor: { base: 0.28, low: 0.18, high: 0.40 },
  Average: { base: 0.60, low: 0.48, high: 0.72 },
  Strong: { base: 0.85, low: 0.76, high: 0.94 },
};

export function calculateMarksEstimation(subject: SubjectWorkspace | null): MarksEstimation | null {
  if (!subject || !subject.analysis || subject.analysis.chapters.length === 0) {
    return null;
  }

  const chapters = subject.analysis.chapters;
  const totalMarks = subject.examTotalMarks || subject.analysis.examPattern.totalMarks || 100;
  const totalWeightage = chapters.reduce((acc, c) => acc + Math.max(c.weightagePercent, 0), 0) || 100;
  const completedSet = new Set(subject.completedTopicIds);

  let totalTopics = 0;
  let completedTopics = 0;
  let expectedSum = 0;
  let lowSum = 0;
  let highSum = 0;
  let weightedPrepSum = 0;

  const strongChapters: ChapterAnalysis[] = [];
  const averageChapters: ChapterAnalysis[] = [];
  const weakChapters: ChapterAnalysis[] = [];

  const chapterBreakdown: ChapterEstimate[] = chapters.map((ch) => {
    const prepLevel: PrepLevel = subject.chapterPrep[ch.id] ?? "Average";
    if (prepLevel === "Strong") strongChapters.push(ch);
    else if (prepLevel === "Average") averageChapters.push(ch);
    else weakChapters.push(ch);

    const chTopics = ch.keyTopics.length;
    const chCompleted = ch.keyTopics.filter((t) => completedSet.has(t.id)).length;
    totalTopics += chTopics;
    completedTopics += chCompleted;

    const topicCompletionRatio = chTopics > 0 ? chCompleted / chTopics : 0;
    const normalizedWeight = Math.max(ch.weightagePercent, 0) / totalWeightage;
    const maxMarks = normalizedWeight * totalMarks;

    const range = PREP_BASE_RANGE[prepLevel];
    // Syllabus topic completion slightly boosts mastery within realistic bounds (up to +0.08)
    const coverageBoost = topicCompletionRatio * 0.08;
    const effectiveMastery = Math.min(0.95, range.base + coverageBoost);
    const lowMastery = Math.min(0.92, range.low + coverageBoost * 0.6);
    const highMastery = Math.min(0.98, range.high + coverageBoost * 0.8);

    const expectedMarks = maxMarks * effectiveMastery;
    const lowMarks = maxMarks * lowMastery;
    const highMarks = maxMarks * highMastery;

    expectedSum += expectedMarks;
    lowSum += lowMarks;
    highSum += highMarks;
    weightedPrepSum += normalizedWeight * (prepLevel === "Strong" ? 100 : prepLevel === "Average" ? 62 : 25);

    return {
      chapterId: ch.id,
      unitNumber: ch.unitNumber,
      title: ch.title,
      priority: ch.priority,
      prepLevel,
      weightagePercent: Math.round(normalizedWeight * 1000) / 10,
      maxMarks: Math.round(maxMarks * 10) / 10,
      topicCompletionRatio,
      effectiveMastery,
      expectedMarks: Math.round(expectedMarks * 10) / 10,
      lowMarks: Math.round(lowMarks * 10) / 10,
      highMarks: Math.round(highMarks * 10) / 10,
    };
  });

  const roundedExpected = Math.round(expectedSum);
  const roundedLow = Math.max(0, Math.round(lowSum));
  const roundedHigh = Math.min(totalMarks, Math.round(highSum));
  const syllabusCoveragePercent = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
  const preparationPercent = Math.round(
    weightedPrepSum * 0.82 + syllabusCoveragePercent * 0.18
  );
  const expectedPercent = Math.round((roundedExpected / totalMarks) * 100);

  return {
    totalMarks,
    expectedMarks: roundedExpected,
    lowMarks: roundedLow,
    highMarks: roundedHigh,
    expectedPercent,
    preparationPercent: Math.min(100, Math.max(0, preparationPercent)),
    syllabusCoveragePercent,
    completedTopics,
    totalTopics,
    strongChapters,
    averageChapters,
    weakChapters,
    chapterBreakdown,
    methodologyExplanation:
      "Each chapter's maximum marks are derived from its syllabus and previous-paper weightage. Your self-rated preparation level sets a realistic mastery band (Poor: 18–40%, Average: 48–72%, Strong: 76–94%), adjusted by up to +8% as you mark individual key topics completed.",
    disclaimer:
      "Estimated performance is a study-planning projection calculated from your self-assessment and document analysis. It is not a guarantee of actual examination marks.",
  };
}
