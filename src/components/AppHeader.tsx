import { PageId } from "../types";

interface AppHeaderProps {
  activePage: PageId;
  hasAnalysis: boolean;
  onNavigate: (page: PageId) => void;
  onStartFresh: () => void;
}

export function AppHeader({
  activePage,
  hasAnalysis,
  onNavigate,
  onStartFresh,
}: AppHeaderProps) {
  const isStepsActive = activePage === "questionnaire";
  const isResultsActive = activePage === "results";

  return (
    <header className="sticky top-0 z-40 bg-[#080C1F]/78 backdrop-blur-xl border-b border-white/10 no-print">
      <div className="max-w-[1160px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single wordmark */}
        <button
          onClick={() => onNavigate("home")}
          className="font-display text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
        >
          Prep <span className="text-[#C4B5FD]">Assistant</span>
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="flex items-center gap-5 md:gap-7 text-sm font-medium text-[#A6B1D6] overflow-x-auto">
          <button
            onClick={() => onNavigate("home")}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activePage === "home"
                ? "text-[#38BDF8] font-semibold"
                : "hover:text-white"
            }`}
          >
            Home
          </button>
          <button
            onClick={() => onNavigate("questionnaire")}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isStepsActive ? "text-[#38BDF8] font-semibold" : "hover:text-white"
            }`}
          >
            7-Step Setup
          </button>
          <button
            onClick={() => onNavigate("results")}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              isResultsActive ? "text-[#38BDF8] font-semibold" : "hover:text-white"
            }`}
          >
            Results
          </button>
          <button
            onClick={() => onNavigate("assistant")}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activePage === "assistant"
                ? "text-[#38BDF8] font-semibold"
                : "hover:text-white"
            }`}
          >
            Assistant
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <button
          onClick={hasAnalysis ? onStartFresh : () => onNavigate("questionnaire")}
          className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold btn-primary-ai rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          {hasAnalysis ? "New Subject" : "Get Started"}
        </button>
      </div>
    </header>
  );
}
