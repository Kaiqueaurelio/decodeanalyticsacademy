import { useMemo, useState } from "react";
import { Check, Layers, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { extractGlossaryTerms } from "@/lib/glossary";

export interface QuickExercise {
  id: string;
  question: string;
  options: string[];
}

/** Leitura ativa: pergunta real da apostila, correção no servidor (RPC). */
export function QuickCheck({ exercise }: { exercise: QuickExercise }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<{ is_correct: boolean; correct_answer?: string; explanation?: string } | null>(null);
  const [checking, setChecking] = useState(false);

  async function answer(letter: string) {
    if (result || checking) return;
    setSelected(letter);
    setChecking(true);
    const { data, error } = await supabase.rpc("check_exercise_answer" as never, {
      _exercise_id: exercise.id,
      _selected_answer: letter,
    } as never);
    setChecking(false);
    if (error || !data) {
      toast.error("Não consegui corrigir agora. Tente de novo.");
      setSelected(null);
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    setResult(row as { is_correct: boolean; correct_answer?: string; explanation?: string });
  }

  return (
    <div className="mt-8 rounded-xl border border-border/70 bg-muted/20 px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">Fixação rápida</p>
      <p className="mt-2 text-sm font-medium leading-relaxed">{exercise.question}</p>
      <div className="mt-3 grid gap-2">
        {exercise.options.map((option, idx) => {
          const letter = String.fromCharCode(65 + idx);
          const isCorrect = result && result.correct_answer === letter;
          const isWrongPick = result && selected === letter && !result.is_correct;
          return (
            <button
              key={letter}
              type="button"
              disabled={!!result || checking}
              onClick={() => answer(letter)}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                isCorrect
                  ? "border-emerald-500/60 bg-emerald-500/10"
                  : isWrongPick
                    ? "border-red-500/60 bg-red-500/10"
                    : "border-border/70 hover:bg-accent"
              }`}
            >
              <span className="font-semibold">{letter})</span>
              <span className="flex-1">{option.replace(/^\s*[A-Ea-e]\s*[).:\-]\s*/, '')}</span>
              {isCorrect && <Check className="mt-0.5 h-4 w-4 text-emerald-500" />}
              {isWrongPick && <X className="mt-0.5 h-4 w-4 text-red-500" />}
            </button>
          );
        })}
      </div>
      {result && (
        <p className="mt-3 text-sm text-muted-foreground">
          {result.is_correct ? "Isso mesmo. " : "Não foi dessa vez. "}
          {result.explanation || ""}
        </p>
      )}
    </div>
  );
}

/** Flashcards a partir do glossário real desta parte (sem inventar termo). */
export function FlashcardsFromPart({
  content,
  apostilaId,
  userId,
}: {
  content: string;
  apostilaId: string;
  userId?: string;
}) {
  const terms = useMemo(() => extractGlossaryTerms(content), [content]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  if (terms.length === 0) return null;

  async function create() {
    if (!userId) {
      toast.info("Entre na sua conta para salvar flashcards.");
      return;
    }
    setSaving(true);
    const { data: existing } = await supabase
      .from("flashcards")
      .select("front")
      .eq("user_id", userId)
      .eq("apostila_id", apostilaId);
    const have = new Set((existing || []).map((r) => String(r.front).trim().toLowerCase()));
    const fresh = terms.filter((t) => !have.has(t.front.trim().toLowerCase()));
    if (fresh.length === 0) {
      setSaving(false);
      setDone(0);
      toast.info("Esses flashcards já estão na sua revisão.");
      return;
    }
    const { error } = await supabase.from("flashcards").insert(
      fresh.map((t) => ({ user_id: userId, front: t.front, back: t.back, apostila_id: apostilaId })),
    );
    setSaving(false);
    if (error) {
      toast.error("Não consegui salvar os flashcards agora.");
      return;
    }
    setDone(fresh.length);
    toast.success(`${fresh.length} flashcard(s) criado(s) do glossário.`);
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" size="sm" onClick={create} disabled={saving || done !== null}>
        <Layers className="mr-1.5 h-4 w-4" />
        {done !== null ? "Flashcards criados" : `Criar flashcards desta parte (${terms.length})`}
      </Button>
      <span className="text-xs text-muted-foreground">Do glossário real da apostila, direto para a sua revisão.</span>
    </div>
  );
}
