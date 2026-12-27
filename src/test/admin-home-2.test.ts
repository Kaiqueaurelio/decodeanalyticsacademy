import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildDailySeries, buildHeatmap, categoryDistribution, distinctUsersSince,
  rankByApostila, semesterDistribution,
} from '@/lib/admin-home-data';
import { ADMIN_NAV_GROUPS } from '@/config/adminNav';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('Home da Administração 2.0 — só dado real', () => {
  it('série diária conta registros reais e zera sem registro', () => {
    const now = new Date(2026, 11, 27, 12, 0, 0);
    const series = buildDailySeries(
      [new Date(2026, 11, 27, 9).toISOString()],
      [new Date(2026, 11, 26, 9).toISOString(), new Date(2026, 11, 26, 10).toISOString()],
      [],
      30,
      now,
    );
    expect(series).toHaveLength(30);
    expect(series[29].cadastros).toBe(1);
    expect(series[28].aberturas).toBe(2);
    expect(series.reduce((s, d) => s + d.conclusoes, 0)).toBe(0);
    expect(buildDailySeries([], [], [], 30, now).every((d) => d.cadastros + d.aberturas + d.conclusoes === 0)).toBe(true);
  });

  it('mapa de calor é dia×hora real, sem localização inventada', () => {
    // 2026-12-27 é domingo; 2026-12-28 é segunda.
    const grid = buildHeatmap([
      new Date(2026, 11, 27, 20, 15).toISOString(),
      new Date(2026, 11, 28, 8, 0).toISOString(),
      new Date(2026, 11, 28, 8, 30).toISOString(),
    ]);
    expect(grid).toHaveLength(7);
    expect(grid[6][20]).toBe(1); // domingo 20h
    expect(grid[0][8]).toBe(2); // segunda 8h
    expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('ranking, disciplinas e semestres vêm do acervo real', () => {
    const titles = new Map([['a', 'Redes'], ['b', 'SQL']]);
    expect(rankByApostila([{ apostila_id: 'a' }, { apostila_id: 'a' }, { apostila_id: 'b' }], titles)[0])
      .toEqual({ id: 'a', title: 'Redes', count: 2 });
    expect(categoryDistribution([{ category: 'Redes' }, { category: null }, { category: 'Redes' }]))
      .toEqual([{ name: 'Redes', value: 2 }, { name: 'Sem categoria', value: 1 }]);
    expect(semesterDistribution([{ semester: 2 }, { semester: 1 }, { semester: null }]).map((s) => s.name))
      .toEqual(['1º semestre', '2º semestre', 'Sem semestre']);
    expect(distinctUsersSince(
      [{ user_id: 'u1', viewed_at: new Date().toISOString() }, { user_id: 'u1', viewed_at: new Date().toISOString() }, { user_id: null, viewed_at: new Date().toISOString() }],
      Date.now() - 86400000,
    )).toBe(1);
  });

  it('menu tem as 7 seções e nenhuma aba existente some', () => {
    expect(ADMIN_NAV_GROUPS.map((g) => g.label)).toEqual([
      'Visão geral', 'Alunos', 'Conteúdo', 'Comunidade', 'Relatórios', 'Qualidade', 'Configurações',
    ]);
    const ids = ADMIN_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));
    for (const id of ['overview', 'relatorio', 'cc-apostilas', 'apostilas', 'enem-apostilas', 'exercises',
      'materials', 'courses', 'calendar', 'users', 'jobs', 'leads', 'announcements', 'testimonials',
      'community-reports', 'rss', 'sponsors', 'health-dashboard', 'performance', 'ella-audit',
      'apostila-validation', 'academic-audit', 'security-alerts', 'diagnostics', 'smoke',
      'cloning-dashboard', 'ai', 'ella-settings', 'mcp-settings', 'ads', 'ads-chat', 'photoroom',
      'tasks', 'changelog', 'apostila-history']) {
      expect(ids).toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('painel busca tabelas reais, respeita reduced motion e não inventa geografia', () => {
    const panel = read('src/components/admin/AdminHomePanel.tsx');
    for (const table of ['profiles', 'apostilas', 'apostila_views', 'apostila_completions', 'answers']) {
      expect(panel).toContain(`from('${table}')`);
    }
    expect(panel).toContain('useReducedMotion');
    expect(panel).not.toMatch(/latitude|longitude|geolocation|mapa-mundi/i);
    const page = read('src/pages/AdminPage.tsx');
    expect(page).toContain('<AdminHomePanel');
    // Tema claro/escuro continua no topo da Administração, persistido.
    expect(page).toContain('ThemeToggleButton');
    expect(read('src/hooks/useTheme.tsx')).toContain("readPreference('decode-theme')");
  });
});
