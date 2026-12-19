import { AppState, SubjectWorkspace } from "../types";
import { calculateMarksEstimation } from "./estimation";

const STORAGE_KEY = "prep_assistant_state_v1";

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createEmptyState(): AppState {
  return {
    studentName: "",
    subjects: [],
    activeSubjectId: null,
    streakDays: 0,
    lastActiveDate: "",
    studyDates: [],
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.subjects)) return createEmptyState();
    return {
      studentName: typeof parsed.studentName === "string" ? parsed.studentName : "",
      subjects: parsed.subjects,
      activeSubjectId: parsed.activeSubjectId ?? parsed.subjects[0]?.id ?? null,
      streakDays: typeof parsed.streakDays === "number" ? parsed.streakDays : 0,
      lastActiveDate: typeof parsed.lastActiveDate === "string" ? parsed.lastActiveDate : "",
      studyDates: Array.isArray(parsed.studyDates) ? parsed.studyDates : [],
    };
  } catch {
    return createEmptyState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function computeUpdatedStreak(state: AppState): Pick<AppState, "streakDays" | "lastActiveDate" | "studyDates"> {
  const today = todayIsoDate();
  const studyDatesSet = new Set(state.studyDates);
  studyDatesSet.add(today);
  const studyDates = Array.from(studyDatesSet).sort().slice(-30);

  if (state.lastActiveDate === today) {
    return { streakDays: Math.max(1, state.streakDays), lastActiveDate: today, studyDates };
  }

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const nextStreak = state.lastActiveDate === yesterday ? state.streakDays + 1 : 1;
  return { streakDays: nextStreak, lastActiveDate: today, studyDates };
}

export function appendProgressSnapshot(subject: SubjectWorkspace): SubjectWorkspace {
  const est = calculateMarksEstimation(subject);
  if (!est) return subject;

  const date = todayIsoDate();
  const entry = {
    date,
    preparationPercent: est.preparationPercent,
    estimatedMarks: est.expectedMarks,
    examTotalMarks: est.totalMarks,
    completedTopics: est.completedTopics,
    totalTopics: est.totalTopics,
  };

  const existing = subject.progressHistory ?? [];
  const filtered = existing.filter((s) => s.date !== date);
  return {
    ...subject,
    progressHistory: [...filtered, entry].slice(-21),
    updatedAt: new Date().toISOString(),
  };
}

export function createNewSubject(name: string, examTotalMarks = 100): SubjectWorkspace {
  const now = new Date().toISOString();
  return {
    id: `subj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    examTotalMarks,
    examDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
    hoursPerDay: 3,
    syllabusText: "",
    papers: [],
    analysis: null,
    chapterPrep: {},
    completedTopicIds: [],
    completedBlockIds: [],
    predictedPaper: null,
    studyPlan: null,
    practiceHistory: [],
    chatMessages: [],
    progressHistory: [],
    updatedAt: now,
  };
}
