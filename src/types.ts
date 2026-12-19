export type QuestionnaireStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type PageId =
  | "home"
  | "questionnaire"
  | "results"
  | "assistant";

export type PriorityLevel = "High" | "Medium" | "Low";
export type PrepLevel = "Poor" | "Average" | "Strong";

export interface UploadedPaper {
  id: string;
  label: string;
  year: string;
  text: string;
  sourceFileName?: string;
}

export interface KeyTopic {
  id: string;
  title: string;
  importance: PriorityLevel;
  repeatedCount: number;
  description: string;
  sampleQuestion: string;
}

export interface ImportantQuestion {
  question: string;
  marks: number;
  frequencyNote: string;
}

export interface ChapterAnalysis {
  id: string;
  unitNumber: number;
  title: string;
  summary: string;
  weightagePercent: number;
  estimatedMarks: number;
  priority: PriorityLevel;
  frequencyScore: number;
  keyTopics: KeyTopic[];
  importantQuestions: ImportantQuestion[];
}

export interface RepeatedQuestion {
  question: string;
  topic: string;
  chapterTitle: string;
  appearances: number;
  years: string[];
  typicalMarks: number;
  insight: string;
}

export interface ExamPatternSection {
  label: string;
  marksPerQuestion: number;
  count: number;
  description: string;
}

export interface ExamPattern {
  totalMarks: number;
  sections: ExamPatternSection[];
  recurringThemes: string[];
}

export interface AnalysisResult {
  overview: string;
  papersAnalyzedSummary: string;
  chapters: ChapterAnalysis[];
  repeatedQuestions: RepeatedQuestion[];
  examPattern: ExamPattern;
  analyzedAt: string;
}

export interface PredictedQuestion {
  id: string;
  number: string;
  unitNumber: number;
  chapterTitle: string;
  marks: number;
  difficulty: "Easy" | "Medium" | "Hard";
  question: string;
  rationale: string;
  answerOutline: string;
}

export interface PredictedSection {
  code: string;
  title: string;
  marksPerQuestion: number;
  instructions: string;
  questions: PredictedQuestion[];
}

export interface PredictedPaper {
  title: string;
  durationLabel: string;
  totalMarks: number;
  generalInstructions: string[];
  disclaimer: string;
  sections: PredictedSection[];
  focusMode: "balanced" | "high-weightage" | "weak-chapters";
  generatedAt: string;
}

export interface StudyBlock {
  id: string;
  durationLabel: string;
  chapterId: string;
  chapterTitle: string;
  topic: string;
  activity: "Learn" | "Practice" | "Revise" | "Mock Test";
  priority: PriorityLevel;
}

export interface DailyScheduleDay {
  day: string;
  focusTheme: string;
  blocks: StudyBlock[];
}

export interface WeeklyPlanItem {
  weekLabel: string;
  theme: string;
  focusChapters: string[];
  goals: string[];
  milestone: string;
}

export interface StudyPlan {
  strategySummary: string;
  recommendedNextSteps: Array<{
    title: string;
    chapterTitle: string;
    reason: string;
    impactLabel: "Highest Impact" | "High Impact" | "Maintenance";
  }>;
  dailySchedule: DailyScheduleDay[];
  weeklyPlan: WeeklyPlanItem[];
  revisionRecommendations: Array<{
    chapterTitle: string;
    method: string;
    cadence: string;
  }>;
  hoursPerDay: number;
  examDate: string;
  generatedAt: string;
}

export interface PracticeQuestion {
  id: string;
  question: string;
  difficulty: "Easy" | "Medium" | "Hard";
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PracticeTestResult {
  id: string;
  title: string;
  chapterTitle: string;
  score: number;
  total: number;
  completedAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
}

export interface ProgressSnapshot {
  date: string;
  preparationPercent: number;
  estimatedMarks: number;
  examTotalMarks: number;
  completedTopics: number;
  totalTopics: number;
}

export interface SubjectWorkspace {
  id: string;
  name: string;
  examTotalMarks: number;
  examDate: string;
  hoursPerDay: number;
  syllabusText: string;
  syllabusFileName?: string;
  papers: UploadedPaper[];
  analysis: AnalysisResult | null;
  chapterPrep: Record<string, PrepLevel>;
  completedTopicIds: string[];
  completedBlockIds: string[];
  predictedPaper: PredictedPaper | null;
  studyPlan: StudyPlan | null;
  practiceHistory: PracticeTestResult[];
  chatMessages: ChatMessage[];
  progressHistory: ProgressSnapshot[];
  updatedAt: string;
}

export interface AppState {
  studentName: string;
  subjects: SubjectWorkspace[];
  activeSubjectId: string | null;
  streakDays: number;
  lastActiveDate: string;
  studyDates: string[];
}
