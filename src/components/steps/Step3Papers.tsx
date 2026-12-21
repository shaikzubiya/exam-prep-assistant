import { ChangeEvent, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { UploadedPaper } from "../../types";
import { formatNetworkError, readApiJson } from "../../utils/api";
import { StepShell } from "./StepShell";

interface Step3PapersProps {
  papers: UploadedPaper[];
  onAddPapers: (items: UploadedPaper[]) => void;
  onRemovePaper: (id: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step3Papers({
  papers,
  onAddPapers,
  onRemovePaper,
  onBack,
  onNext,
}: Step3PapersProps) {
  const [extracting, setExtracting] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [label, setLabel] = useState("");
  const [year, setYear] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const handleFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    setError("");
    setStatusMsg("");
    setExtracting(true);
    try {
      const added: UploadedPaper[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/extract-document", { method: "POST", body: formData });
        const data = await readApiJson<{ extractedText?: string; fileName?: string }>(
          res,
          `Failed to read ${file.name}. Please try a valid PDF, DOCX, TXT, or clear image.`
        );
        if (!data.extractedText || !data.extractedText.trim()) {
          throw new Error(`No readable text found in ${file.name}.`);
        }
        const fileName = data.fileName || file.name;
        const yearMatch = fileName.match(/20\d{2}/);
        added.push({
          id: `paper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: fileName.replace(/\.[^.]+$/, ""),
          year: yearMatch ? yearMatch[0] : "",
          text: data.extractedText,
          sourceFileName: fileName,
        });
      }
      onAddPapers(added);
      setStatusMsg(`Added ${added.length} question ${added.length === 1 ? "paper" : "papers"}.`);
    } catch (err) {
      setError(formatNetworkError(err, "Could not read one or more files."));
    } finally {
      setExtracting(false);
    }
  };

  const handleAddPaste = () => {
    if (text.trim().length < 15) {
      setError("Please paste at least 15 characters from the question paper.");
      return;
    }
    setError("");
    onAddPapers([
      {
        id: `paper_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: label.trim() || `Paper ${papers.length + 1}`,
        year: year.trim(),
        text: text.trim(),
      },
    ]);
    setLabel("");
    setYear("");
    setText("");
    setShowPasteBox(false);
    setStatusMsg("Added pasted question paper.");
  };

  return (
    <StepShell
      stepNumber={3}
      title="Upload previous year question papers"
      description="Add 3 to 5 years of past papers so AI can spot repeated questions and chapter weightage. You can also skip this step if you only have the syllabus."
      onBack={onBack}
      onNext={onNext}
      nextLabel={papers.length > 0 ? "Next: AI Analysis" : "Skip & Analyze Syllabus"}
      nextDisabled={extracting}
    >
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && !error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 rounded-xl text-sm text-[#5EEAD4]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Upload Dropzone */}
      <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#38BDF8]/40 hover:border-[#8B5CF6] bg-[#38BDF8]/7 hover:bg-[#8B5CF6]/10 rounded-2xl p-9 text-center transition-all cursor-pointer">
        <div className="w-12 h-12 rounded-xl bg-[#162350] border border-[#38BDF8]/35 flex items-center justify-center text-[#38BDF8] mb-3 shadow-[0_0_18px_rgba(56,189,248,0.22)]">
          {extracting ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Upload className="w-6 h-6" strokeWidth={1.7} />
          )}
        </div>
        <p className="text-sm font-semibold text-white mb-1">
          {extracting ? "Extracting text from papers…" : "Click to upload one or more past papers"}
        </p>
        <p className="text-xs text-[#A6B1D6]">PDF, DOCX, TXT, or clear photos (multiple files allowed)</p>
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
          onChange={handleFiles}
          disabled={extracting}
          className="hidden"
        />
      </label>

      {/* Paste option toggle */}
      <div>
        <button
          type="button"
          onClick={() => setShowPasteBox((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD] hover:text-[#38BDF8] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {showPasteBox ? "Hide paste box" : "Or paste a question paper as text"}
        </button>

        {showPasteBox && (
          <div className="mt-3 p-4 bg-[#0A0F26]/75 border border-white/10 rounded-xl space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Label (e.g., Semester Exam)"
                className="sm:col-span-2 bg-[#111837] border border-white/12 rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8]"
              />
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Year (e.g., 2024)"
                className="bg-[#111837] border border-white/12 rounded-lg px-3 py-2 text-xs font-mono text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Paste the exam questions here…"
              className="w-full bg-[#111837] border border-white/12 rounded-lg px-3 py-2 text-xs leading-relaxed text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8]"
            />
            <button
              type="button"
              onClick={handleAddPaste}
              className="px-4 py-2 text-xs font-semibold bg-[#8B5CF6] hover:bg-[#7C3AED] text-white rounded-lg cursor-pointer"
            >
              Add Paper
            </button>
          </div>
        )}
      </div>

      {/* Added papers list */}
      {papers.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#C4B5FD]">Added papers ({papers.length})</p>
          <div className="divide-y divide-white/8 border border-white/10 rounded-xl bg-[#0A0F26]/70 overflow-hidden">
            {papers.map((p) => (
              <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{p.label}</p>
                    <p className="text-xs text-[#98A3C7] font-mono tabular-nums">
                      {p.year ? `${p.year} · ` : ""}
                      {p.text.length.toLocaleString()} chars
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePaper(p.id)}
                  aria-label={`Remove ${p.label}`}
                  className="p-2 text-[#8D99C2] hover:text-[#FDA4AF] rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </StepShell>
  );
}
