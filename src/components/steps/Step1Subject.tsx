import { useState } from "react";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { SubjectWorkspace } from "../../types";
import { StepShell } from "./StepShell";

interface Step1SubjectProps {
  subjects: SubjectWorkspace[];
  activeSubject: SubjectWorkspace | null;
  subjectName: string;
  examTotalMarks: number;
  examDate: string;
  hoursPerDay: number;
  onChangeName: (v: string) => void;
  onChangeMarks: (v: number) => void;
  onChangeExamDate: (v: string) => void;
  onChangeHours: (v: number) => void;
  onSelectExisting: (subject: SubjectWorkspace) => void;
  onDeleteSubject: (id: string) => void;
  onStartNew: () => void;
  onBack: () => void;
  onNext: () => void;
}

const MARK_PRESETS = [50, 70, 75, 100];

export function Step1Subject({
  subjects,
  activeSubject,
  subjectName,
  examTotalMarks,
  examDate,
  hoursPerDay,
  onChangeName,
  onChangeMarks,
  onChangeExamDate,
  onChangeHours,
  onSelectExisting,
  onDeleteSubject,
  onStartNew,
  onBack,
  onNext,
}: Step1SubjectProps) {
  const [error, setError] = useState("");

  const handleContinue = () => {
    if (subjectName.trim().length < 2) {
      setError("Please enter your subject name to continue.");
      return;
    }
    setError("");
    onNext();
  };

  return (
    <StepShell
      stepNumber={1}
      title="Enter your subject details"
      description="Tell us which subject you are preparing for and your exam details."
      onBack={onBack}
      backLabel="Home"
      onNext={handleContinue}
      nextLabel="Next: Syllabus"
    >
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Existing saved subjects switcher */}
      {subjects.length > 0 && (
        <div className="bg-[#0B1028]/75 border border-white/10 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#A6B1D6]">Saved subjects</span>
            <button
              type="button"
              onClick={onStartNew}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create new
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => {
              const active = activeSubject?.id === s.id && subjectName === s.name;
              return (
                <div
                  key={s.id}
                  className={`inline-flex items-center rounded-lg border text-xs overflow-hidden transition-colors ${
                    active
                      ? "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white"
                      : "bg-white/5 border-white/12 text-[#D5DCF5]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectExisting(s)}
                    className="px-3 py-1.5 font-medium cursor-pointer"
                  >
                    {s.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSubject(s.id)}
                    aria-label={`Delete ${s.name}`}
                    className="px-2 py-1.5 border-l border-white/12 opacity-65 hover:opacity-100 hover:text-[#FDA4AF] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Subject Name */}
      <div>
        <label htmlFor="q-subject-name" className="block text-sm font-medium text-[#F4F6FF] mb-2">
          Subject name
        </label>
        <input
          id="q-subject-name"
          type="text"
          value={subjectName}
          onChange={(e) => {
            onChangeName(e.target.value);
            if (error) setError("");
          }}
          placeholder="e.g., Data Structures, Organic Chemistry, Macroeconomics"
          className="w-full bg-[#0A0F26]/80 border border-white/12 rounded-xl px-4 py-3 text-[15px] text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/20 transition-all"
        />
      </div>

      {/* Total Exam Marks — Radio Selection Cards */}
      <div>
        <span className="block text-sm font-medium text-[#F4F6FF] mb-2.5">
          Total marks in the exam
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {MARK_PRESETS.map((preset) => {
            const selected = examTotalMarks === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeMarks(preset)}
                className={`py-3 px-3 rounded-xl border text-center font-mono tabular-nums text-sm font-semibold transition-all cursor-pointer ${
                  selected
                    ? "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white shadow-[0_0_16px_rgba(139,92,246,0.35)]"
                    : "bg-[#0A0F26]/65 border-white/12 text-[#C4B5FD] hover:border-[#38BDF8]/50 hover:text-white"
                }`}
              >
                {preset}
              </button>
            );
          })}
          <input
            type="number"
            min={10}
            max={200}
            aria-label="Custom total exam marks"
            value={examTotalMarks}
            onChange={(e) =>
              onChangeMarks(Math.max(10, Math.min(200, Number(e.target.value) || 100)))
            }
            placeholder="Custom"
            className="py-3 px-3 rounded-xl border border-white/12 bg-[#0A0F26]/80 text-center font-mono tabular-nums text-sm text-white focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/20"
          />
        </div>
      </div>

      {/* Exam Date & Daily Hours */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
        <div>
          <label htmlFor="q-exam-date" className="block text-sm font-medium text-[#F4F6FF] mb-2">
            Exam date (optional)
          </label>
          <input
            id="q-exam-date"
            type="date"
            value={examDate}
            onChange={(e) => onChangeExamDate(e.target.value)}
            className="w-full bg-[#0A0F26]/80 border border-white/12 rounded-xl px-4 py-3 text-sm font-mono text-white focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/20"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="q-hours" className="text-sm font-medium text-[#F4F6FF]">
              Daily study time
            </label>
            <span className="font-mono tabular-nums text-xs font-semibold text-[#38BDF8]">
              {hoursPerDay} hrs / day
            </span>
          </div>
          <div className="bg-[#0A0F26]/80 border border-white/12 rounded-xl px-4 py-3.5">
            <input
              id="q-hours"
              type="range"
              min={1}
              max={10}
              step={0.5}
              value={hoursPerDay}
              onChange={(e) => onChangeHours(Number(e.target.value))}
              className="w-full accent-[#8B5CF6] cursor-pointer"
            />
          </div>
        </div>
      </div>
    </StepShell>
  );
}
