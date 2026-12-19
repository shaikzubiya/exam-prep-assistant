import { useEffect, useMemo, useState } from "react";
import {
  AnalysisResult,
  AppState,
  ChatMessage,
  PageId,
  PracticeTestResult,
  PredictedPaper,
  PrepLevel,
  QuestionnaireStep,
  StudyPlan,
  SubjectWorkspace,
  UploadedPaper,
} from "./types";
import {
  appendProgressSnapshot,
  computeUpdatedStreak,
  createNewSubject,
  loadAppState,
  saveAppState,
} from "./utils/storage";
import { AppHeader } from "./components/AppHeader";
import { StepProgressBar } from "./components/StepProgressBar";
import { Step1Subject } from "./components/steps/Step1Subject";
import { Step2Syllabus } from "./components/steps/Step2Syllabus";
import { Step3Papers } from "./components/steps/Step3Papers";
import { Step4Analysis } from "./components/steps/Step4Analysis";
import { Step5Preparation } from "./components/steps/Step5Preparation";
import { Step6PredictedMarks } from "./components/steps/Step6PredictedMarks";
import { Step7StudyPlan } from "./components/steps/Step7StudyPlan";
import { HomePage } from "./pages/HomePage";
import { ResultsDashboardPage } from "./pages/ResultsDashboardPage";
import { AssistantPage } from "./pages/AssistantPage";

function ensureDraftSubject(state: AppState): SubjectWorkspace {
  const existing =
    state.subjects.find((s) => s.id === state.activeSubjectId) ?? state.subjects[0];
  if (existing) return existing;
  return createNewSubject("", 100);
}

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [activePage, setActivePage] = useState<PageId>("home");
  const [currentStep, setCurrentStep] = useState<QuestionnaireStep>(1);
  const [visitedStep5, setVisitedStep5] = useState(false);
  const [visitedStep6, setVisitedStep6] = useState(false);
  const [draftSubject, setDraftSubject] = useState<SubjectWorkspace | null>(null);

  useEffect(() => {
    saveAppState(appState);
  }, [appState]);

  const activeSubject =
    draftSubject ??
    appState.subjects.find((s) => s.id === appState.activeSubjectId) ??
    appState.subjects[0] ??
    null;

  const workingSubject: SubjectWorkspace = activeSubject ?? ensureDraftSubject(appState);

  const commitSubject = (
    updater: (subject: SubjectWorkspace) => SubjectWorkspace,
    recordActivity = false,
    snapshot = false
  ) => {
    const nextBase = activeSubject ?? createNewSubject("", 100);
    let updated = updater(nextBase);
    if (snapshot) updated = appendProgressSnapshot(updated);

    if (draftSubject && draftSubject.id === updated.id) {
      setDraftSubject(updated);
    }

    // Save into appState.subjects once the user names it or already saved it
    if (updated.name.trim().length > 0 || appState.subjects.some((s) => s.id === updated.id)) {
      setDraftSubject(null);
      setAppState((prev) => {
        const exists = prev.subjects.some((s) => s.id === updated.id);
        const streakPatch = recordActivity ? computeUpdatedStreak(prev) : {};
        return {
          ...prev,
          ...streakPatch,
          activeSubjectId: updated.id,
          subjects: exists
            ? prev.subjects.map((s) => (s.id === updated.id ? updated : s))
            : [...prev.subjects, updated],
        };
      });
    } else {
      setDraftSubject(updated);
    }
  };

  // Compute completed steps accurately for the horizontal progress bar
  const completedSteps = useMemo(() => {
    const set = new Set<QuestionnaireStep>();
    if (workingSubject.name.trim().length >= 2) set.add(1);
    if (workingSubject.syllabusText.trim().length >= 20) set.add(2);
    if (workingSubject.papers.length > 0 || currentStep > 3 || !!workingSubject.analysis) set.add(3);
    if (workingSubject.analysis && workingSubject.analysis.chapters.length > 0) set.add(4);
    if (workingSubject.analysis && (visitedStep5 || currentStep > 5)) set.add(5);
    if (workingSubject.analysis && (!!workingSubject.predictedPaper || visitedStep6 || currentStep > 6)) set.add(6);
    if (workingSubject.studyPlan) set.add(7);
    return set;
  }, [workingSubject, currentStep, visitedStep5, visitedStep6]);

  const maxReachableStep: QuestionnaireStep = useMemo(() => {
    if (workingSubject.analysis) return 7;
    if (workingSubject.syllabusText.trim().length >= 20) return 4;
    if (workingSubject.name.trim().length >= 2) return 2;
    return 1;
  }, [workingSubject]);

  const goToStep = (step: QuestionnaireStep) => {
    if (step === 5) setVisitedStep5(true);
    if (step === 6) setVisitedStep6(true);
    setCurrentStep(step);
    setActivePage("questionnaire");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartFresh = () => {
    const fresh = createNewSubject("", 100);
    setDraftSubject(fresh);
    setVisitedStep5(false);
    setVisitedStep6(false);
    setCurrentStep(1);
    setActivePage("questionnaire");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectExisting = (subj: SubjectWorkspace) => {
    setDraftSubject(null);
    setAppState((prev) => ({ ...prev, activeSubjectId: subj.id }));
    setVisitedStep5(!!subj.analysis);
    setVisitedStep6(!!subj.predictedPaper);
  };

  const handleDeleteSubject = (id: string) => {
    setAppState((prev) => {
      const remaining = prev.subjects.filter((s) => s.id !== id);
      const nextActive =
        prev.activeSubjectId === id ? remaining[0]?.id ?? null : prev.activeSubjectId;
      return { ...prev, subjects: remaining, activeSubjectId: nextActive };
    });
    if (draftSubject?.id === id) setDraftSubject(null);
  };

  const handleSaveAnalysis = (analysis: AnalysisResult) => {
    commitSubject(
      (s) => {
        const nextPrep: Record<string, PrepLevel> = {};
        for (const ch of analysis.chapters) {
          nextPrep[ch.id] = s.chapterPrep[ch.id] ?? "Average";
        }
        return {
          ...s,
          analysis,
          chapterPrep: nextPrep,
          predictedPaper: null,
          studyPlan: null,
          updatedAt: new Date().toISOString(),
        };
      },
      true,
      true
    );
  };

  const handleSetChapterPrep = (chapterId: string, level: PrepLevel) => {
    setVisitedStep5(true);
    commitSubject(
      (s) => ({
        ...s,
        chapterPrep: { ...s.chapterPrep, [chapterId]: level },
        updatedAt: new Date().toISOString(),
      }),
      true,
      true
    );
  };

  const handleToggleTopic = (topicId: string) => {
    commitSubject(
      (s) => {
        const set = new Set(s.completedTopicIds);
        if (set.has(topicId)) set.delete(topicId);
        else set.add(topicId);
        return { ...s, completedTopicIds: Array.from(set), updatedAt: new Date().toISOString() };
      },
      true,
      true
    );
  };

  const handleSavePredictedPaper = (paper: PredictedPaper) => {
    setVisitedStep6(true);
    commitSubject((s) => ({ ...s, predictedPaper: paper, updatedAt: new Date().toISOString() }), true);
  };

  const handleSaveStudyPlan = (plan: StudyPlan) => {
    commitSubject((s) => ({ ...s, studyPlan: plan, updatedAt: new Date().toISOString() }), true);
  };

  const handleToggleBlock = (blockId: string) => {
    commitSubject(
      (s) => {
        const set = new Set(s.completedBlockIds);
        if (set.has(blockId)) set.delete(blockId);
        else set.add(blockId);
        return { ...s, completedBlockIds: Array.from(set), updatedAt: new Date().toISOString() };
      },
      true
    );
  };

  const handleSavePracticeResult = (result: PracticeTestResult) => {
    commitSubject(
      (s) => ({
        ...s,
        practiceHistory: [result, ...s.practiceHistory].slice(0, 25),
        updatedAt: new Date().toISOString(),
      }),
      true
    );
  };

  const handleUpdateChat = (messages: ChatMessage[]) => {
    if (!activeSubject) {
      const created = createNewSubject("General Study", 100);
      created.chatMessages = messages;
      setAppState((prev) => ({
        ...prev,
        ...computeUpdatedStreak(prev),
        subjects: [...prev.subjects, created],
        activeSubjectId: created.id,
      }));
      return;
    }
    commitSubject((s) => ({ ...s, chatMessages: messages }), true);
  };

  const hasSavedAnalysis = !!workingSubject.analysis && workingSubject.analysis.chapters.length > 0;

  return (
    <div className="min-h-screen text-[#F4F6FF] flex flex-col">
      <AppHeader
        activePage={activePage}
        hasAnalysis={hasSavedAnalysis}
        onNavigate={(page) => {
          setActivePage(page);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onStartFresh={handleStartFresh}
      />

      <main className="flex-1">
        {activePage === "home" && (
          <HomePage
            hasAnalysis={hasSavedAnalysis}
            onStart={() => goToStep(hasSavedAnalysis ? currentStep : 1)}
            onViewResults={() => setActivePage("results")}
            onOpenStep={goToStep}
          />
        )}

        {activePage === "questionnaire" && (
          <div className="max-w-[1040px] mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-8 space-y-6">
            <StepProgressBar
              currentStep={currentStep}
              completedSteps={completedSteps}
              maxReachableStep={maxReachableStep}
              onSelectStep={goToStep}
            />

            {currentStep === 1 && (
              <Step1Subject
                subjects={appState.subjects}
                activeSubject={workingSubject}
                subjectName={workingSubject.name}
                examTotalMarks={workingSubject.examTotalMarks}
                examDate={workingSubject.examDate}
                hoursPerDay={workingSubject.hoursPerDay}
                onChangeName={(name) => commitSubject((s) => ({ ...s, name }))}
                onChangeMarks={(examTotalMarks) => commitSubject((s) => ({ ...s, examTotalMarks }))}
                onChangeExamDate={(examDate) => commitSubject((s) => ({ ...s, examDate }))}
                onChangeHours={(hoursPerDay) => commitSubject((s) => ({ ...s, hoursPerDay }))}
                onSelectExisting={handleSelectExisting}
                onDeleteSubject={handleDeleteSubject}
                onStartNew={handleStartFresh}
                onBack={() => setActivePage("home")}
                onNext={() => goToStep(2)}
              />
            )}

            {currentStep === 2 && (
              <Step2Syllabus
                subjectName={workingSubject.name}
                syllabusText={workingSubject.syllabusText}
                syllabusFileName={workingSubject.syllabusFileName ?? ""}
                onChangeSyllabus={(syllabusText, syllabusFileName) =>
                  commitSubject((s) => ({ ...s, syllabusText, syllabusFileName }))
                }
                onBack={() => goToStep(1)}
                onNext={() => goToStep(3)}
              />
            )}

            {currentStep === 3 && (
              <Step3Papers
                papers={workingSubject.papers}
                onAddPapers={(items: UploadedPaper[]) =>
                  commitSubject((s) => ({ ...s, papers: [...s.papers, ...items] }))
                }
                onRemovePaper={(id) =>
                  commitSubject((s) => ({ ...s, papers: s.papers.filter((p) => p.id !== id) }))
                }
                onBack={() => goToStep(2)}
                onNext={() => goToStep(4)}
              />
            )}

            {currentStep === 4 && (
              <Step4Analysis
                subjectName={workingSubject.name}
                examTotalMarks={workingSubject.examTotalMarks}
                syllabusText={workingSubject.syllabusText}
                papers={workingSubject.papers}
                analysis={workingSubject.analysis}
                onSaveAnalysis={handleSaveAnalysis}
                onBack={() => goToStep(3)}
                onNext={() => goToStep(5)}
              />
            )}

            {currentStep === 5 && (
              <Step5Preparation
                subject={workingSubject}
                onSetChapterPrep={handleSetChapterPrep}
                onToggleTopic={handleToggleTopic}
                onBack={() => goToStep(4)}
                onNext={() => goToStep(6)}
              />
            )}

            {currentStep === 6 && (
              <Step6PredictedMarks
                subject={workingSubject}
                onSavePredictedPaper={handleSavePredictedPaper}
                onBack={() => goToStep(5)}
                onNext={() => goToStep(7)}
              />
            )}

            {currentStep === 7 && (
              <Step7StudyPlan
                subject={workingSubject}
                onSaveStudyPlan={handleSaveStudyPlan}
                onToggleBlock={handleToggleBlock}
                onBack={() => goToStep(6)}
                onFinish={() => {
                  setActivePage("results");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
          </div>
        )}

        {activePage === "results" && (
          <ResultsDashboardPage
            subject={workingSubject}
            streakDays={appState.streakDays}
            onJumpToStep={goToStep}
            onSavePracticeResult={handleSavePracticeResult}
            onNavigate={setActivePage}
          />
        )}

        {activePage === "assistant" && (
          <AssistantPage subject={workingSubject} onUpdateChat={handleUpdateChat} />
        )}
      </main>
    </div>
  );
}
