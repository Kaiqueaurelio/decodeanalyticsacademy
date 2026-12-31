import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Componentes de Ano Novo com Supabase mockado: prova local do fluxo
// (entrar no desafio grava participação, ranking mostra quem entrou,
// convites aparecem/somem) sem tocar dado real de ninguém.
const fake = vi.hoisted(() => ({
  participation: null as { daily_goal_minutes: number; joined_at: string } | null,
  ranking: [] as Array<Record<string, unknown>>,
  rankingError: false,
  testimonialsCount: 0,
  lastStudy: null as string | null,
  inserts: [] as Array<{ table: string; row: Record<string, unknown> }>,
}));

const authState = vi.hoisted(() => ({ user: { id: 'aluno-teste' } }));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => authState,
}));

vi.mock('@/lib/push', () => ({
  isPushEnabled: async () => false,
  enablePushNotifications: async () => false,
  pushSupported: () => false,
}));

vi.mock('@/integrations/supabase/client', () => {
  const chain = (table: string) => {
    const c: Record<string, unknown> = {};
    for (const method of ['select', 'eq', 'gte', 'lte', 'order', 'limit', 'update', 'delete']) {
      c[method] = () => c;
    }
    c.maybeSingle = async () => {
      if (table === 'challenge_participants') return { data: fake.participation, error: null };
      if (table === 'study_history') {
        return { data: fake.lastStudy ? { date: fake.lastStudy } : null, error: null };
      }
      return { data: null, error: null };
    };
    c.insert = async (row: Record<string, unknown>) => {
      fake.inserts.push({ table, row });
      if (table === 'challenge_participants') {
        fake.participation = {
          daily_goal_minutes: Number(row.daily_goal_minutes),
          joined_at: '2026-12-31T00:00:00Z',
        };
        fake.ranking = [
          {
            user_id: 'aluno-teste',
            full_name: 'Aluno Teste',
            days_studied: 0,
            xp: 0,
            minutes: 0,
            exercises: 0,
          },
        ];
      }
      return { error: null };
    };
    c.then = (resolve: (value: unknown) => void) => {
      if (table === 'testimonials') resolve({ count: fake.testimonialsCount, error: null });
      else if (table === 'community_posts' || table === 'community_replies') {
        resolve({ count: 0, error: null });
      } else resolve({ data: [], error: null });
    };
    return c;
  };
  return {
    supabase: {
      from: (table: string) => chain(table),
      rpc: async () =>
        fake.rankingError
          ? { data: null, error: { message: 'migration pendente' } }
          : { data: fake.ranking, error: null },
    },
  };
});

import { DesafioJaneiroCard } from '@/components/dashboard/DesafioJaneiroCard';
import { StartHereCard } from '@/components/dashboard/StartHereCard';
import { TestimonialInviteCard } from '@/components/dashboard/TestimonialInviteCard';
import { ConviteVoltaCard } from '@/components/ConviteVoltaCard';

beforeEach(() => {
  fake.participation = null;
  fake.ranking = [];
  fake.rankingError = false;
  fake.testimonialsCount = 0;
  fake.lastStudy = null;
  fake.inserts = [];
  localStorage.clear();
});

describe('Desafio de janeiro (componente)', () => {
  it('entrar grava participação real e o ranking passa a mostrar o aluno', async () => {
    render(
      <MemoryRouter>
        <DesafioJaneiroCard />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Ninguém entrou ainda/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar no desafio' }));
    await waitFor(() => expect(fake.inserts).toHaveLength(1));
    expect(fake.inserts[0].table).toBe('challenge_participants');
    expect(String(fake.inserts[0].row.edition)).toMatch(/^janeiro-\d{4}$/);
    expect(fake.inserts[0].row.daily_goal_minutes).toBe(20);
    expect(await screen.findByText(/0 de 21 dias estudados/)).toBeTruthy();
    expect(screen.getByText(/Aluno Teste/)).toBeTruthy();
  });

  it('sem a migration aplicada, mostra ativação pendente sem inventar', async () => {
    fake.rankingError = true;
    render(
      <MemoryRouter>
        <DesafioJaneiroCard />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/está sendo ativado no servidor/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Entrar no desafio' })).toBeNull();
  });
});

describe('Primeira semana (componente)', () => {
  const apostilas = [
    { id: 'a1', title: 'Lógica — parte 1', category: 'Logica de Programacao', semester: 1 },
    { id: 'a2', title: 'Discreta — parte 1', category: 'Matematica Discreta', semester: 1 },
    { id: 'a3', title: 'Intro — parte 1', category: 'Introducao a Computacao', semester: 1 },
  ];

  it('sem semestre no perfil, aluno escolhe no cartão e o caminho monta', async () => {
    render(
      <MemoryRouter>
        <StartHereCard
          apostilasIniciadas={0}
          answeredExercises={0}
          apostilas={apostilas}
          readingProgress={{}}
          profileSemester={null}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/sua primeira semana/)).toBeTruthy();
    expect(screen.getByText('Dia 7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1º semestre' }));
    expect(await screen.findByText(/Ler Logica de Programacao/)).toBeTruthy();
    expect(screen.getByText(/Passar na Comunidade/)).toBeTruthy();
  });
});

describe('Convites (componente)', () => {
  it('depoimento: aparece após marco e "Agora não" adia sem insistir', async () => {
    render(
      <MemoryRouter>
        <TestimonialInviteCard completedApostilas={1} answeredExercises={10} level={1} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/concluiu sua primeira apostila/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }));
    await waitFor(() =>
      expect(screen.queryByText(/concluiu sua primeira apostila/)).toBeNull(),
    );
  });

  it('depoimento: quem já deixou não vê convite', async () => {
    fake.testimonialsCount = 1;
    render(
      <MemoryRouter>
        <TestimonialInviteCard completedApostilas={2} answeredExercises={80} level={4} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.queryByText(/Quer contar como foi/)).toBeNull());
  });

  it('volta: aparece com dias reais sem estudar e dispensa por hoje', async () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * 86_400_000)
      .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    fake.lastStudy = fiveDaysAgo;
    render(
      <MemoryRouter>
        <ConviteVoltaCard onAnswerWeekly={() => {}} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Faz 5 dias que você não estuda/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar convite por hoje' }));
    await waitFor(() => expect(screen.queryByText(/senti sua falta/)).toBeNull());
  });
});
