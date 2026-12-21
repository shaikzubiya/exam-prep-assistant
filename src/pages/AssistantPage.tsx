import { FormEvent, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, MessageSquareText, Send, Trash2 } from "lucide-react";
import { ChatMessage, SubjectWorkspace } from "../types";
import { formatNetworkError, readApiJson } from "../utils/api";

interface AssistantPageProps {
  subject: SubjectWorkspace | null;
  onUpdateChat: (messages: ChatMessage[]) => void;
}

export function AssistantPage({ subject, onUpdateChat }: AssistantPageProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const messages = subject?.chatMessages ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const contextSummary = subject?.analysis
    ? subject.analysis.chapters
        .map(
          (ch) =>
            `Unit ${ch.unitNumber} (${ch.title}): Weightage ${ch.weightagePercent}%, Priority ${ch.priority}, Prep: ${subject.chapterPrep[ch.id] ?? "Average"}, Topics: ${ch.keyTopics.map((t) => t.title).join(", ")}`
        )
        .join("\n")
    : "";

  const suggestedPrompts = subject?.analysis
    ? [
        `Explain the key concept in Unit ${subject.analysis.chapters[0]?.unitNumber}: ${subject.analysis.chapters[0]?.title}`,
        "Which weak chapters should I study first?",
        "How should I write a high-scoring 10-mark answer?",
        "Quiz me with 3 quick revision questions.",
      ]
    : [
        "How should I plan my revision week before exams?",
        "Explain how to structure a 5-mark answer clearly.",
        "Give me tips to remember difficult formulas.",
      ];

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;
    setError("");
    setInput("");

    const userMsg: ChatMessage = {
      id: `m_${Date.now()}_u`,
      role: "user",
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    onUpdateChat(nextMessages);
    setSending(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectName: subject?.name ?? "",
          contextSummary,
          messages: nextMessages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
          question: trimmed,
        }),
      });
      const data = await readApiJson<{ reply?: string }>(
        res,
        "Could not get a response. Please try again."
      );
      if (!data.reply || !data.reply.trim()) {
        throw new Error("The assistant did not return a response. Please try again.");
      }

      onUpdateChat([
        ...nextMessages,
        {
          id: `m_${Date.now()}_a`,
          role: "assistant",
          text: data.reply,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(formatNetworkError(err, "Failed to reach AI study assistant."));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  return (
    <div className="max-w-3xl mx-auto px-5 md:px-8 py-8">
      <div className="gradient-border-frame">
        <div className="flex flex-col h-[calc(100vh-144px)] min-h-[520px] bg-[#111837]/92 backdrop-blur-xl rounded-[15px] overflow-hidden">
          {/* Header */}
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 bg-[#0A0F26]/65">
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold text-white truncate">
                AI Study Assistant
              </h1>
              <p className="text-xs text-[#C4B5FD] truncate">
                {subject?.name
                  ? `Helping you with ${subject.name}`
                  : "Ask any subject doubt or exam question"}
              </p>
            </div>
            {messages.length > 0 && (
              <button
                onClick={() => onUpdateChat([])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#A6B1D6] hover:text-[#FDA4AF] hover:bg-[#FB7185]/12 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8B5CF6]/25 to-[#38BDF8]/20 border border-[#8B5CF6]/40 text-[#38BDF8] flex items-center justify-center shadow-[0_0_24px_rgba(139,92,246,0.3)]">
                  <MessageSquareText className="w-6 h-6" strokeWidth={1.7} />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-semibold text-white">
                    How can I help you study today?
                  </h2>
                  <p className="text-sm text-[#A6B1D6]">
                    Ask for simple explanations, solved examples, or quick revision questions.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                  {suggestedPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => sendQuestion(prompt)}
                      className="p-3 bg-[#0A0F26]/70 hover:bg-[#8B5CF6]/18 border border-white/10 hover:border-[#38BDF8]/45 rounded-xl text-xs text-[#E2E8FF] leading-snug transition-all cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-gradient-to-r from-[#8B5CF6] to-[#6366F1] text-white shadow-[0_4px_18px_-4px_rgba(139,92,246,0.5)]"
                        : "bg-[#0A0F26]/85 border border-white/12 text-[#F4F6FF]"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-[#0A0F26]/85 border border-white/12 rounded-2xl px-4 py-3 text-sm text-[#C4B5FD] flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
                  Thinking…
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2.5 p-3.5 bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl text-xs text-[#FDA4AF]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-white/10 bg-[#0A0F26]/70 flex items-center gap-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                subject?.name ? `Ask about ${subject.name}…` : "Type your question here…"
              }
              disabled={sending}
              className="flex-1 bg-[#111837] border border-white/12 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-[#6D7AA6] focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#38BDF8]/20"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 btn-primary-ai disabled:opacity-45 text-sm font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
