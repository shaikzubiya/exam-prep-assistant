import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, X, XCircle } from "lucide-react";
import { ChapterAnalysis, PracticeQuestion, PracticeTestResult } from "../types";
import { formatNetworkError, readApiJson } from "../utils/api";

interface PracticeTestModalProps {
  subjectName: string;
  chapter: ChapterAnalysis;
  onClose: () => void;
  onSaveResult: (result: PracticeTestResult) => void;
}

export function PracticeTestModal({
  subjectName,
  chapter,
  onClose,
  onSaveResult,
}: PracticeTestModalProps) {
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState<"Easy" | "Medium" | "Hard" | "Mixed">("Mixed");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    setError("");
    setQuestions([]);
    setAnswers({});
    setSubmitted(false);

    try {
      const res = await fetch("/api/generate-practice-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName,
          chapterTitle: `Unit ${chapter.unitNumber}: ${chapter.title}`,
          topics: chapter.keyTopics.map((t) => t.title),
          questionCount,
          difficulty,
        }),
      });
      const data = await readApiJson<{ title?: string; questions?: PracticeQuestion[] }>(
        res,
        "Could not generate practice test. Please try again."
      );
      setTitle(data.title || `${chapter.title} Practice Quiz`);
      setQuestions(Array.isArray(data.questions) ? data.questions : []);
    } catch (err) {
      setError(formatNetworkError(err, "Failed to generate practice test."));
    } finally {
      setLoading(false);
    }
  };

  const score = questions.reduce((acc, q) => (answers[q.id] === q.correctIndex ? acc + 1 : acc), 0);

  const handleSubmit = () => {
    setSubmitted(true);
    onSaveResult({
      id: `pt_${Date.now()}`,
      title: title || `${chapter.title} Quiz`,
      chapterTitle: `Unit ${chapter.unitNumber}: ${chapter.title}`,
      score,
      total: questions.length,
      completedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040714]/75 backdrop-blur-sm">
      <div className="gradient-border-frame w-full max-w-2xl max-h-[88vh] flex flex-col">
        <div className="bg-[#0F1636] rounded-[15px] flex flex-col max-h-[88vh] overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#0A0F26]/75">
            <div className="min-w-0">
              <p className="text-xs text-[#38BDF8] font-medium">Quick Practice Test</p>
              <h3 className="font-display text-lg font-semibold text-white truncate">
                Unit {chapter.unitNumber}: {chapter.title}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-[#A6B1D6] hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              aria-label="Close practice test"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {questions.length === 0 && !loading && (
              <div className="space-y-5">
                <p className="text-sm text-[#B7C0E0] leading-relaxed">
                  Practice multiple-choice questions from:{" "}
                  <span className="text-white font-medium">
                    {chapter.keyTopics.map((t) => t.title).join(", ")}
                  </span>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="quiz-count" className="block text-xs font-medium text-[#C4B5FD] mb-1.5">
                      Number of questions
                    </label>
                    <select
                      id="quiz-count"
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      className="w-full bg-[#0A0F26] border border-white/14 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value={3}>3 questions (Quick check)</option>
                      <option value={5}>5 questions (Standard)</option>
                      <option value={8}>8 questions (Deep review)</option>
                      <option value={10}>10 questions (Full unit test)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="quiz-difficulty" className="block text-xs font-medium text-[#C4B5FD] mb-1.5">
                      Difficulty
                    </label>
                    <select
                      id="quiz-difficulty"
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as "Easy" | "Medium" | "Hard" | "Mixed")}
                      className="w-full bg-[#0A0F26] border border-white/14 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#38BDF8]"
                    >
                      <option value="Mixed">Mixed</option>
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  onClick={handleGenerate}
                  className="w-full py-2.5 px-4 btn-primary-ai text-sm font-semibold rounded-xl cursor-pointer"
                >
                  Start Practice Test
                </button>
              </div>
            )}

            {loading && (
              <div className="py-14 text-center space-y-3">
                <Loader2 className="w-7 h-7 animate-spin text-[#38BDF8] mx-auto" />
                <p className="text-sm font-medium text-white">
                  Preparing questions for Unit {chapter.unitNumber}…
                </p>
              </div>
            )}

            {questions.length > 0 && (
              <div className="space-y-5">
                {submitted && (
                  <div className="bg-gradient-to-r from-[#8B5CF6]/20 to-[#38BDF8]/18 border border-[#8B5CF6]/40 rounded-xl p-5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#C4B5FD]">Your Score</p>
                      <p className="font-display text-2xl font-semibold text-white tabular-nums">
                        {score} / {questions.length} ({Math.round((score / questions.length) * 100)}%)
                      </p>
                    </div>
                    <button
                      onClick={handleGenerate}
                      className="px-4 py-2 text-xs font-semibold bg-[#0A0F26] hover:bg-white/10 border border-white/14 text-[#38BDF8] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Try Another
                    </button>
                  </div>
                )}

                {questions.map((q, idx) => {
                  const chosen = answers[q.id];
                  const isRight = chosen === q.correctIndex;
                  return (
                    <div key={q.id} className="bg-[#0A0F26]/75 border border-white/10 rounded-xl p-5 space-y-3">
                      <div className="flex items-center gap-2 text-xs text-[#98A3C7]">
                        <span className="font-mono tabular-nums font-semibold text-[#38BDF8]">
                          Q{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{q.difficulty}</span>
                      </div>
                      <p className="text-[15px] font-medium text-white leading-snug">{q.question}</p>

                      <div className="space-y-2 pt-1">
                        {q.options.map((opt, optIdx) => {
                          const selected = chosen === optIdx;
                          const isCorrectOpt = optIdx === q.correctIndex;
                          let cls = "bg-[#111837] border-white/10 text-[#E2E8FF] hover:border-[#8B5CF6]/55";
                          if (submitted) {
                            if (isCorrectOpt) cls = "bg-[#2DD4BF]/15 border-[#2DD4BF] text-white";
                            else if (selected) cls = "bg-[#FB7185]/15 border-[#FB7185] text-[#FDA4AF]";
                          } else if (selected) {
                            cls = "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white";
                          }
                          return (
                            <button
                              key={optIdx}
                              disabled={submitted}
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`w-full text-left px-4 py-2.5 border rounded-xl text-sm transition-colors flex items-center justify-between gap-3 ${cls} ${
                                submitted ? "cursor-default" : "cursor-pointer"
                              }`}
                            >
                              <span>
                                <span className="font-mono text-xs mr-2 opacity-75">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                {opt}
                              </span>
                              {submitted && isCorrectOpt && (
                                <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
                              )}
                              {submitted && selected && !isCorrectOpt && (
                                <XCircle className="w-4 h-4 text-[#FB7185] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {submitted && (
                        <div className="pt-2 border-t border-white/10 text-xs text-[#B7C0E0] leading-relaxed">
                          <span className="font-semibold text-white mr-1">
                            {isRight ? "Correct:" : "Explanation:"}
                          </span>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}

                {!submitted && (
                  <button
                    onClick={handleSubmit}
                    disabled={Object.keys(answers).length < questions.length}
                    className="w-full py-2.5 px-4 btn-primary-ai disabled:opacity-45 disabled:cursor-not-allowed text-sm font-semibold rounded-xl cursor-pointer"
                  >
                    Submit Test ({Object.keys(answers).length} / {questions.length} answered)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
