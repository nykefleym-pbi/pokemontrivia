import { useState } from "react";
import { toast } from "sonner";
import { NaIcon } from "@/components/na/icon";
import { NaButton } from "@/components/na/button";
import { NaSheet } from "@/components/na/sheet";
import { NaAnswerFace, NaCoachBubble, answerTileClass } from "@/components/na/battle";
import type { MissedAnswer } from "@/lib/trivia-core";
import { useBackLayer } from "@/lib/back-stack";
import { supabase } from "@/integrations/supabase/client";

const REASONS = [
  { id: "wrong_answer", label: "The answer is wrong" },
  { id: "confusing", label: "The question is confusing" },
  { id: "typo", label: "There's a typo" },
  { id: "other", label: "Something else" },
] as const;
type Reason = (typeof REASONS)[number]["id"];

/**
 * Figma 4.3 "Learn from the mistake": each missed question comes back with the
 * answer you chose, the right one and its explanation, and Professor Oak.
 * Several mistakes page through one at a time (Next, then Done on the last).
 * Each one can be reported as wrong or confusing (Paul 2026-12-06); reports are only saved.
 * shortcut: the "Practice more questions" round is a new mode (phase 2), not drawn here.
 */
export function MistakesReview({ missed, onClose }: { missed: MissedAnswer[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [reported, setReported] = useState<Set<number>>(new Set());
  useBackLayer(true, onClose);
  const m = missed[i];
  if (!m) return null;
  const last = i >= missed.length - 1;

  const closeReport = () => {
    setReportOpen(false);
    setReason(null);
    setNote("");
  };
  async function sendReport() {
    if (!reason) return;
    setSending(true);
    try {
      const { error } = await (
        supabase as unknown as {
          from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
        }
      )
        .from("question_reports")
        .insert({
          question: m.question.slice(0, 1000),
          correct_answer: m.correctAnswer.slice(0, 300),
          chosen_answer: m.chosenAnswer?.slice(0, 300) ?? null,
          reason,
          note: note.trim().slice(0, 500) || null,
        });
      if (error) {
        toast.error("Couldn't send right now. Please try again!");
        return;
      }
      setReported((s) => new Set(s).add(i));
      closeReport();
      toast.success("Thanks! We'll check this question.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Review your answer"
      className="na-bg-night fixed inset-0 z-[60] flex flex-col pt-[env(safe-area-inset-top)]"
    >
      <div className="flex h-[52px] shrink-0 items-center gap-3 px-4">
        <button
          type="button"
          aria-label="Back"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-white/10 text-foreground"
        >
          <NaIcon name="arrow-left" size={20} />
        </button>
        <h1 className="na-display-s flex-1 uppercase text-foreground">Review your answer</h1>
        {missed.length > 1 && (
          <span className="na-number-m text-text-secondary">
            {i + 1} of {missed.length}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-2 screen-bottom">
        <NaCoachBubble text="Let's see what you missed!" pointer="down" style={{ position: "relative" }} />
        <div className="na-glass flex flex-col gap-2.5 rounded-[20px] p-4">
          <p className="na-title text-foreground">{m.question}</p>
          {m.chosenAnswer && (
            <div className={answerTileClass("wrong")}>
              <NaAnswerFace index={m.chosenIndex ?? 0} text={m.chosenAnswer} state="wrong" />
            </div>
          )}
          <div className={answerTileClass("reveal")}>
            <NaAnswerFace index={m.correctIndex ?? 0} text={m.correctAnswer} state="reveal" />
          </div>
          {m.explanation && (
            <div className="flex items-start gap-2.5 rounded-[14px] bg-night-deep/60 p-3">
              <NaIcon name="review" size={20} className="shrink-0 text-foreground" />
              <p className="na-body text-foreground">{m.explanation}</p>
            </div>
          )}
          <button
            type="button"
            disabled={reported.has(i)}
            onClick={() => setReportOpen(true)}
            className="na-body-strong flex h-10 items-center justify-center gap-2 self-center rounded-full px-4 text-text-secondary disabled:text-text-muted"
          >
            <NaIcon name={reported.has(i) ? "check" : "info"} size={18} />
            {reported.has(i) ? "Reported. Thank you!" : "Report a problem with this question"}
          </button>
        </div>
        <div className="min-h-2 flex-1" />
        <NaButton block onClick={() => (last ? onClose() : setI(i + 1))}>
          {last ? "Done" : "Next"}
        </NaButton>
      </div>

      <NaSheet
        open={reportOpen}
        onOpenChange={(o) => !o && closeReport()}
        z={70}
        title="Report this question"
        body="Something wrong here? Tell us and we'll fix it!"
        primary={{ label: sending ? "Sending…" : "Send", disabled: sending || !reason, onClick: () => void sendReport() }}
        secondary={{ label: "Cancel", onClick: closeReport }}
      >
        <div role="radiogroup" aria-label="What's wrong?" className="flex flex-col gap-2">
          {REASONS.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={reason === r.id}
              onClick={() => setReason(r.id)}
              className={`na-body-strong flex h-[48px] items-center gap-3 rounded-[14px] border-2 px-3.5 text-left text-foreground ${
                reason === r.id ? "border-success bg-night-card-2" : "border-white/[0.16] bg-night-deep/60"
              }`}
            >
              <span className={`h-4 w-4 shrink-0 rounded-full border-2 ${reason === r.id ? "border-success bg-success" : "border-white/40"}`} />
              {r.label}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="na-label uppercase text-text-secondary">Tell us more (optional)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="What should the right answer be?"
            className="na-headline w-full resize-none rounded-[14px] border-2 border-white/[0.16] bg-night-deep/60 px-3.5 py-3 text-foreground outline-none placeholder:text-text-muted"
          />
        </label>
      </NaSheet>
    </div>
  );
}
