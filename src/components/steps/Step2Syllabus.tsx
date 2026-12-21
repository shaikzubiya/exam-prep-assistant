import { ChangeEvent, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import { formatNetworkError, readApiJson } from "../../utils/api";
import { StepShell } from "./StepShell";

interface Step2SyllabusProps {
  subjectName: string;
  syllabusText: string;
  syllabusFileName: string;
  onChangeSyllabus: (text: string, fileName?: string) => void;
  onBack: () => void;
  onNext: () => void;
}

export function Step2Syllabus({
  subjectName,
  syllabusText,
  syllabusFileName,
  onChangeSyllabus,
  onBack,
  onNext,
}: Step2SyllabusProps) {
  const [mode, setMode] = useState<"upload" | "paste">(
    syllabusText && !syllabusFileName ? "paste" : "upload"
  );
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    setSuccessMsg("");
    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/extract-document", {
        method: "POST",
        body: formData,
      });
      const data = await readApiJson<{ extractedText?: string; fileName?: string }>(
        res,
        "Could not read syllabus file. Please try another PDF, DOCX, TXT, or clear image."
      );
      if (!data.extractedText || !data.extractedText.trim()) {
        throw new Error("No readable text was found in this file. Try uploading a clearer file or paste the syllabus text.");
      }
      onChangeSyllabus(data.extractedText, data.fileName || file.name);
      setSuccessMsg(`Extracted text from ${data.fileName || file.name}. You can review or edit it below.`);
    } catch (err) {
      setError(formatNetworkError(err, "Failed to extract text from file."));
    } finally {
      setExtracting(false);
    }
  };

  const handleContinue = () => {
    if (syllabusText.trim().length < 20) {
      setError("Please upload a file or paste your syllabus text (at least 20 characters).");
      return;
    }
    setError("");
    onNext();
  };

  return (
    <StepShell
      stepNumber={2}
      title={`Add your ${subjectName || "subject"} syllabus`}
      description="Upload a PDF, DOCX, or image of your syllabus, or simply paste the text."
      onBack={onBack}
      onNext={handleContinue}
      nextLabel="Next: Past Papers"
      nextDisabled={extracting}
    >
      {/* Segmented toggle */}
      <div className="inline-flex items-center p-1 bg-[#0A0F26] border border-white/10 rounded-xl">
        <button
          type="button"
          onClick={() => setMode("upload")}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            mode === "upload"
              ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-[0_0_12px_rgba(139,92,246,0.4)]"
              : "text-[#A6B1D6] hover:text-white"
          }`}
        >
          Upload File
        </button>
        <button
          type="button"
          onClick={() => setMode("paste")}
          className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
            mode === "paste"
              ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-[0_0_12px_rgba(139,92,246,0.4)]"
              : "text-[#A6B1D6] hover:text-white"
          }`}
        >
          Paste Text
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-sm text-[#FDA4AF]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && !error && (
        <div className="flex items-start gap-2.5 p-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 rounded-xl text-sm text-[#5EEAD4]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {mode === "upload" && (
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#8B5CF6]/45 hover:border-[#38BDF8] bg-[#8B5CF6]/8 hover:bg-[#38BDF8]/10 rounded-2xl p-10 text-center transition-all cursor-pointer">
          <div className="w-12 h-12 rounded-xl bg-[#1A2452] border border-[#8B5CF6]/35 flex items-center justify-center text-[#38BDF8] mb-3.5 shadow-[0_0_18px_rgba(56,189,248,0.2)]">
            {extracting ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <Upload className="w-6 h-6" strokeWidth={1.7} />
            )}
          </div>
          <p className="text-sm font-semibold text-white mb-1">
            {extracting ? "Reading your syllabus…" : "Click to choose your syllabus file"}
          </p>
          <p className="text-xs text-[#A6B1D6]">
            Supports PDF, DOCX, TXT, PNG, JPG, and WEBP (up to 10 MB)
          </p>
          <input
            type="file"
            accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
            onChange={handleFileChange}
            disabled={extracting}
            className="hidden"
          />
        </label>
      )}

      {(mode === "paste" || syllabusText.trim().length > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="q-syllabus-text" className="text-xs font-medium text-[#C4B5FD] flex items-center gap-1.5">
              {syllabusFileName ? (
                <>
                  <FileText className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Loaded from {syllabusFileName}</span>
                </>
              ) : (
                <span>Syllabus text</span>
              )}
            </label>
            <span className="font-mono tabular-nums text-xs text-[#8D99C2]">
              {syllabusText.trim().length.toLocaleString()} chars
            </span>
          </div>
          <textarea
            id="q-syllabus-text"
            value={syllabusText}
            onChange={(e) => {
              onChangeSyllabus(e.target.value, syllabusFileName);
              if (error) setError("");
            }}
            rows={8}
            placeholder="Unit 1: Introduction...&#10;Unit 2: Core concepts..."
            className="w-full bg-[#0A0F26]/80 border border-white/12 rounded-xl px-4 py-3 text-sm leading-relaxed text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/20"
          />
        </div>
      )}
    </StepShell>
  );
}
