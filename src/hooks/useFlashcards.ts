import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';
import { isTestFlashcard } from '@/lib/student-stats';
import { srsNextIntervalDays } from '@/lib/study-increments';
import { createTimeoutSignal } from '@/lib/modernizacao';

export type Flashcard = {
  id: string;
  question: string;
  answer: string;
  next_review: string | null;
  interval_days?: number | null;
  apostila_id: string | null;
  created_at: string;
};

type FlashcardRow = {
  id: string;
  front: string;
  back: string;
  next_review: string | null;
  interval_days?: number | null;
  apostila_id: string | null;
  created_at: string;
};

const mapRow = (row: FlashcardRow): Flashcard => ({
  id: row.id,
  question: row.front,
  answer: row.back,
  next_review: row.next_review,
  interval_days: row.interval_days ?? null,
  apostila_id: row.apostila_id,
  created_at: row.created_at,
});

const isDue = (card: Flashcard) => (
  !card.next_review || new Date(card.next_review).getTime() <= Date.now()
);

export const useFlashcards = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCards = useCallback(async () => {
    if (!userId) {
      setCards([]);
      setAllCards([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const requestTimeout = createTimeoutSignal(12_000);
    try {
      const { data, error } = await supabase
        .from('flashcards')
        .select('id, front, back, next_review, interval_days, apostila_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .abortSignal(requestTimeout.signal);

      if (error) throw error;
      // Cartões semeados de teste ([Teste SRS]) não são do aluno: fora da tela.
      const mapped = (data || []).map((row) => mapRow(row as FlashcardRow)).filter((c) => !isTestFlashcard(c.question));
      setAllCards(mapped);
      setCards(mapped.filter(isDue));
    } catch (error) {
      const wasAborted = requestTimeout.signal.aborted;
      if (!wasAborted) console.error('Erro ao buscar flashcards:', error);
      toast.error(wasAborted
        ? 'A busca de flashcards demorou demais. Tente novamente.'
        : 'Não foi possível carregar seus flashcards.');
      setCards([]);
      setAllCards([]);
    } finally {
      requestTimeout.cleanup();
      setLoading(false);
    }
  }, [userId]);

  const rateCard = async (cardId: string, difficulty: 'easy' | 'medium' | 'hard') => {
    if (!userId) return false;

    const current = allCards.find((c) => c.id === cardId)?.interval_days;
    const daysToAdd = srsNextIntervalDays(current, difficulty);
    const difficultyValue = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 1 : 0;
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + daysToAdd);
    const nextReviewIso = nextReview.toISOString();

    // Otimista: o cartão sai da fila na hora; se o servidor recusar,
    // volta exatamente como estava e o aluno é avisado.
    const previousCards = cards;
    const previousAllCards = allCards;
    setCards((previous) => previous.filter((card) => card.id !== cardId));
    setAllCards((previous) => previous.map((card) => (
      card.id === cardId ? { ...card, next_review: nextReviewIso, interval_days: daysToAdd } : card
    )));
    try {
      const { error } = await supabase
        .from('flashcards')
        .update({
          next_review: nextReviewIso,
          last_reviewed: new Date().toISOString(),
          interval_days: daysToAdd,
          difficulty: difficultyValue,
        })
        .eq('id', cardId)
        .eq('user_id', userId);

      if (error) throw error;
      toast.success(daysToAdd === 1 ? 'Card revisado! Volta amanhã.' : `Card revisado! Volta em ${daysToAdd} dias.`);
      return true;
    } catch (error) {
      console.error('Erro ao atualizar card:', error);
      setCards(previousCards);
      setAllCards(previousAllCards);
      toast.error('Não foi possível salvar a revisão. O cartão voltou para a fila.');
      return false;
    }
  };

  const updateCard = async (cardId: string, question: string, answer: string) => {
    if (!userId) return false;
    const nextQuestion = question.trim();
    const nextAnswer = answer.trim();
    if (!nextQuestion || !nextAnswer) {
      toast.error('Preencha a pergunta e a resposta.');
      return false;
    }

    try {
      const { data, error } = await supabase
        .from('flashcards')
        .update({ front: nextQuestion, back: nextAnswer })
        .eq('id', cardId)
        .eq('user_id', userId)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Flashcard não encontrado para este usuário.');

      const applyUpdate = (items: Flashcard[]) => items.map((card) => (
        card.id === cardId ? { ...card, question: nextQuestion, answer: nextAnswer } : card
      ));
      setCards(applyUpdate);
      setAllCards(applyUpdate);
      toast.success('Flashcard atualizado.');
      return true;
    } catch (error) {
      console.error('Erro ao editar flashcard:', error);
      toast.error('Não foi possível salvar o flashcard.');
      return false;
    }
  };

  useEffect(() => {
    void fetchCards();
  }, [fetchCards]);

  const createCard = async (question: string, answer: string) => {
    if (!userId) return false;
    const front = question.trim();
    const back = answer.trim();
    if (!front || !back) {
      toast.error('Preencha a pergunta e a resposta.');
      return false;
    }
    try {
      const { data, error } = await supabase
        .from('flashcards')
        .insert({ user_id: userId, front, back, next_review: new Date().toISOString() })
        .select('id, front, back, next_review, interval_days, apostila_id, created_at')
        .single();
      if (error) throw error;
      const created = mapRow(data as FlashcardRow);
      setAllCards((previous) => [...previous, created]);
      setCards((previous) => [...previous, created]);
      toast.success('Cartão criado.');
      return true;
    } catch (error) {
      console.error('Erro ao criar flashcard:', error);
      toast.error('Não foi possível criar o cartão.');
      return false;
    }
  };

  const deleteCard = async (cardId: string) => {
    if (!userId) return false;
    try {
      const { data, error } = await supabase
        .from('flashcards')
        .delete()
        .eq('id', cardId)
        .eq('user_id', userId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error('Flashcard não encontrado para este usuário.');
      setCards((previous) => previous.filter((card) => card.id !== cardId));
      setAllCards((previous) => previous.filter((card) => card.id !== cardId));
      toast.success('Cartão excluído.');
      return true;
    } catch (error) {
      console.error('Erro ao excluir flashcard:', error);
      toast.error('Não foi possível excluir o cartão.');
      return false;
    }
  };

  return { cards, allCards, loading, rateCard, updateCard, createCard, deleteCard, refresh: fetchCards };
};
