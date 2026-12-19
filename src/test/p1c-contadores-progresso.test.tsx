import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { ApostilaContentRenderer } from '@/components/ApostilaContentRenderer';
import { fixKnownAccents } from '@/lib/content-formatting';
import {
  accuracyPercent,
  evaluateBadgeCriteria,
  isTestFlashcard,
  levelFromXp,
  readingProgressPercent,
} from '@/lib/student-stats';
import { searchReaderParts } from '@/lib/reader-search';

const render = (content: string) =>
  renderToStaticMarkup(<ApostilaContentRenderer content={content} />);
const src = (path: string) => readFileSync(`src/${path}`, 'utf8');

describe('P1-C contadores: fonte única', () => {
  it('aproveitamento é a mesma fórmula em dashboard, desempenho e perfil', () => {
    expect(accuracyPercent(10, 12)).toBe(83);
    expect(accuracyPercent(0, 0)).toBe(0);
    for (const page of ['pages/DashboardPage.tsx', 'pages/PerformancePage.tsx', 'pages/ProfilePage.tsx']) {
      const code = src(page);
      expect(code).toContain('accuracyPercent');
      expect(code).toContain('useDashboardStats');
    }
  });

  it('perfil não baixa answers sem filtro de usuário nem trunca em 1000', () => {
    const code = src('pages/ProfilePage.tsx');
    expect(code).not.toMatch(/from\('answers'\)/);
    const perf = src('pages/PerformancePage.tsx');
    // answers só na tendência de 7 dias filtrada; totais vêm da RPC
    expect(perf).toContain("gte('created_at'");
    expect(perf).not.toContain('streakData');
  });

  it('nível sempre derivado do XP, inclusive no ranking', () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(250)).toBe(3);
    expect(src('components/Leaderboard.tsx')).toContain('levelFromXp(entry.xp_points)');
    expect(src('components/HallOfFame.tsx')).toContain('levelFromXp(item.xp_points');
  });
});

describe('P1-C conquistas consistentes', () => {
  const base = {
    totalAnswers: 12,
    byApostila: { a1: { hits: 12, errors: 0 } },
    currentStreak: 3,
    longestStreak: 3,
    flashcards: 3,
    annotations: 0,
    pomodoro: 0,
    completions: 1,
    publishedApostilas: 56,
  };

  it('12 questões com 100% liberam Primeira Questão e Nota 10 (não 1/10)', () => {
    const met = evaluateBadgeCriteria(base);
    expect(met.first_login).toBe(true);
    expect(met.first_answer).toBe(true);
    expect(met.perfect_apostila).toBe(true);
    expect(met.answers_100).toBe(false);
    expect(met.all_apostilas).toBe(false);
  });

  it('Nota 10 exige apostila sem erro; Explorador exige todas concluídas', () => {
    expect(evaluateBadgeCriteria({ ...base, byApostila: { a1: { hits: 11, errors: 1 } } }).perfect_apostila).toBe(false);
    expect(evaluateBadgeCriteria({ ...base, completions: 56 }).all_apostilas).toBe(true);
  });

  it('streak usa o maior entre atual e recorde, como o servidor', () => {
    expect(evaluateBadgeCriteria({ ...base, currentStreak: 7, longestStreak: 2 }).streak_7).toBe(true);
  });

  it('hook busca respostas reais via RPC, não study_history', () => {
    const code = src('hooks/useGamification.tsx');
    expect(code).toContain("rpc('get_dashboard_stats'");
    expect(code).toContain('evaluateBadgeCriteria');
    expect(code).not.toContain('perfect_apostila: false');
  });
});

describe('P1-C progresso Continue = leitor', () => {
  it('partes vistas sobre o total, mínimo 1% ao começar', () => {
    expect(readingProgressPercent(0, 10)).toBe(0);
    expect(readingProgressPercent(1, 200)).toBe(1);
    expect(readingProgressPercent(5, 10)).toBe(50);
    expect(readingProgressPercent(12, 10)).toBe(100);
  });

  it('card recebe progresso de lições e páginas, estruturado ou não', () => {
    const code = src('hooks/useContinueWhereLeft.tsx');
    expect(code).toContain('readingProgressPercent');
    expect(code).toContain("from('apostila_pages')");
    expect(code.match(/\.\.\.progressFor\(/g)?.length).toBe(2);
    expect(src('hooks/useApostilaProgressMap.tsx')).toContain('readingProgressPercent(done + partial, total)');
  });
});

describe('P1-C títulos sem acento', () => {
  it('corrige Comutacao, Gerencia e disciplinas da grade', () => {
    expect(fixKnownAccents('Comutacao de Pacotes')).toBe('Comutação de Pacotes');
    expect(fixKnownAccents('Gerencia de Memoria')).toBe('Gerência de Memória');
    expect(fixKnownAccents('Logica de Programacao')).toBe('Lógica de Programação');
    expect(fixKnownAccents('Aspectos Teoricos da Computacao')).toBe('Aspectos Teóricos da Computação');
    expect(fixKnownAccents('COMUTACAO')).toBe('COMUTAÇÃO');
  });

  it('lista/dashboard/busca herdam da fonte e exibições aplicam também', () => {
    expect(src('hooks/queries/useDashboardData.ts')).toContain('title: fixKnownAccents(apostila.title');
    for (const f of [
      'components/dashboard/SubjectFolderGrid.tsx',
      'components/dashboard/DashboardSections.tsx',
      'components/dashboard/DashboardCarousels.tsx',
      'components/dashboard/DashboardTopbar.tsx',
      'hooks/useContinueWhereLeft.tsx',
      'pages/PerformancePage.tsx',
    ]) {
      expect(src(f)).toContain('fixKnownAccents');
    }
  });
});

describe('P1-C ** cru no corpo', () => {
  it.each([
    ['<p>**<span>Vértices</span>** conjunto de nós.</p>', 'Vértices'],
    ['<p><strong>**Vértices**</strong> conjunto.</p>', 'Vértices'],
    ['<p><span>**Disciplina:**</span> Redes</p>', 'Disciplina:'],
    ['<p>**<span>Comutação</span> de pacotes** divide a mensagem.</p>', 'Comutação de pacotes'],
    ['<p>*<span>*Vértices*</span>* conjunto.</p>', 'Vértices'],
    ['<p>*<em>*</em>Vértices<em>*</em>* conjunto.</p>', 'Vértices'],
    ['<p>**Vértices <span>do grafo</span>** são nós.</p>', 'Vértices do grafo'],
    ['<p>**Alternativa A)** um. **Alternativa B)** dois.</p>', 'Alternativa A)'],
  ])('negrito partido por tags não vaza: %s', (content, expected) => {
    const html = render(content);
    expect(html).not.toContain('*');
    expect(html).toContain(expected);
    expect(html).toContain('<strong>');
  });

  it('heading e item de lista com negrito não viram * solto', () => {
    const heading = render('<h2>**Grafos**</h2><p>Texto.</p>');
    expect(heading).not.toContain('*');
    expect(heading).toContain('Grafos');
    const list = render('<ul><li>**Item um** descrição</li><li>**Item dois** outra</li></ul>');
    expect(list).not.toContain('*');
    expect(list).toContain('<strong>Item um</strong>');
    const md = render('- **Item um** descrição\n- **Item dois** outra');
    expect(md).not.toContain('*');
  });

  it('multiplicação e negrito válido continuam', () => {
    const html = render('São 2 * 3 = 6 e **negrito** normal.');
    expect(html).toContain('2 * 3');
    expect(html).toContain('<strong>negrito</strong>');
  });

  it('duplicação NP1+NP2 com edição leve aparece uma vez', () => {
    const body = Array.from({ length: 40 }, (_, i) =>
      `conceito numero ${i} explicado com exemplo pratico detalhado da rede`).join(' ');
    const np2 = `## Redes NP2\n\n${body} revisao final da prova.`;
    const np1 = `## Fundamentos\n\n${body.replace('numero 10', 'numero dez')} resumo.`;
    const html = render(`${np2}\n\n${np1}`);
    expect(html.match(/conceito número 20/g)?.length).toBe(1);
  });

  it('blocos parecidos mas com conteúdo único ficam os dois', () => {
    const a = Array.from({ length: 40 }, (_, i) => `grafos vertices arestas caminho ${i} busca largura profundidade`).join(' ');
    const b = Array.from({ length: 40 }, (_, i) => `redes pacotes roteamento comutacao ${i} protocolo transporte aplicacao`).join(' ');
    const html = render(`${a}\n\n${b}`);
    expect(html).toContain('grafos vértices');
    expect(html).toContain('redes pacotes');
  });
});

describe('P1-C busca no leitor', () => {
  const parts = [
    { id: '1', title: 'Introdução', chapterTitle: 'Redes', moduleTitle: 'NP1', content: '<p>A <strong>Comutação</strong> de pacotes divide a mensagem em partes menores.</p>' },
    { id: '2', title: 'Grafos', chapterTitle: 'Teoria', moduleTitle: 'NP2', content: 'Vértices e arestas formam o grafo.' },
  ];

  it('acha termo do corpo sem acento, com trecho e destaque', () => {
    const hits = searchReaderParts(parts, 'comutacao');
    expect(hits).toHaveLength(1);
    expect(hits[0].part.id).toBe('1');
    expect(hits[0].snippet).toContain('Comutação');
    expect(hits[0].matchRange).not.toBeNull();
    const [a, b] = hits[0].matchRange!;
    expect(hits[0].snippet.slice(a, b)).toBe('Comutação');
  });

  it('sem resultado retorna vazio e a tela mostra o estado vazio', () => {
    expect(searchReaderParts(parts, 'xilofone')).toEqual([]);
    const code = src('pages/ApostilaReaderPage.tsx');
    expect(code).toContain('Nenhum resultado para');
    expect(code).toContain('reader-search-hit');
    expect(code).toContain('searchReaderParts');
  });
});

describe('P1-C flashcards', () => {
  it('cartão de teste é reconhecido e ocultado nas listas/contagens', () => {
    expect(isTestFlashcard('[Teste SRS] Qual algoritmo usamos?')).toBe(true);
    expect(isTestFlashcard('O que é um grafo?')).toBe(false);
    expect(src('hooks/useFlashcards.ts')).toContain('isTestFlashcard');
    for (const f of [
      'components/FlashcardSummaryWidget.tsx',
      'components/ReviewTodayCard.tsx',
      'pages/ReviewPage.tsx',
    ]) {
      expect(src(f)).toContain("[Teste%");
    }
    expect(src('components/FlashcardsWidget.tsx')).toContain('isTestFlashcard');
  });

  it('botão Novo cartão cria cartão do aluno', () => {
    expect(src('pages/FlashcardsPage.tsx')).toContain('Novo cartão');
    expect(src('hooks/useFlashcards.ts')).toContain('createCard');
  });
});

describe('P1-C skeleton em vez de 0 falso', () => {
  it('dashboard espera contagem de exercícios e progresso de leitura', () => {
    const code = src('pages/DashboardPage.tsx');
    expect(code).toContain('loadingExerciseCounts');
    expect(code).toContain('loadingReadingProgress');
    expect(src('components/OverallProgressCard.tsx')).toContain('animate-pulse');
  });

  it('desempenho, perfil e flashcards mostram skeleton carregando', () => {
    expect(src('pages/PerformancePage.tsx')).toContain('Carregando desempenho por apostila');
    expect(src('pages/ProfilePage.tsx')).toContain('Carregando conquistas');
    expect(src('pages/FlashcardsPage.tsx')).toContain('Carregando cartões');
  });
});
