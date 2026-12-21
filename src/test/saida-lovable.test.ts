import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';

/**
 * Guardas da saída da Lovable (21/12/2026, docs/saida-lovable.md):
 * nenhuma referência funcional nova à Lovable fora dos pontos legados
 * permitidos até a desconexão final (origens no CORS/main/ra-auth,
 * tolerâncias de asset e CSS do selo). Docs históricos e .lovable fora.
 */
const root = process.cwd();
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(resolve(root, dir))) {
    const full = join(dir, entry);
    if (statSync(resolve(root, full)).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css|json)$/.test(entry)) out.push(full);
  }
  return out;
}

const ALLOWED = new Set([
  'src/main.tsx',
  'src/index.css',
  'src/lib/ellaAvatar.ts',
  'src/lib/perf-monitor.ts',
  'supabase/functions/_shared/cors.ts',
  'supabase/functions/ra-auth/index.ts',
]);

describe('saída da Lovable', () => {
  it('package.json não depende de pacotes da Lovable', () => {
    expect(read('package.json').toLowerCase()).not.toContain('lovable');
  });

  it('build e testes não usam plugins/configuração da Lovable', () => {
    for (const file of ['vite.config.ts', 'playwright.config.ts', 'playwright-fixture.ts', 'capacitor.config.ts']) {
      expect(read(file).toLowerCase(), file).not.toContain('lovable');
    }
  });

  it('MCP é implementação própria com as 8 ferramentas', () => {
    const fn = read('supabase/functions/mcp/index.ts');
    expect(fn.toLowerCase()).not.toContain('lovable');
    for (const tool of [
      'list_apostilas', 'get_apostila', 'list_upcoming_exams',
      'list_announcements', 'list_free_courses', 'list_my_flashcards',
      'create_flashcard', 'my_progress',
    ]) {
      expect(fn, tool).toContain(`name: "${tool}"`);
    }
    expect(fn).toContain('auth.getUser');
  });

  it('domínio oficial está no CORS e nas origens confiáveis', () => {
    expect(read('supabase/functions/_shared/cors.ts'))
      .toContain('https://decodeanalyticsacademy.linkpc.net');
    expect(read('src/main.tsx'))
      .toContain('https://decodeanalyticsacademy.linkpc.net');
  });

  it('nenhuma referência funcional nova à Lovable no código', () => {
    const files = [...walk('src'), ...walk('supabase/functions')]
      .filter((f) => !f.startsWith('src/test/'))
      .filter((f) => !ALLOWED.has(relative(root, resolve(root, f)).replace(/\\/g, '/')));
    const functional = /@lovable\.|lovable-tagger|lovable-agent|LOVABLE_API_KEY|lovable\.app|lovableproject\.com/i;
    const offenders = files.filter((f) =>
      functional.test(readFileSync(resolve(root, f), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('textos não afirmam reserva Google/Lovable nem Lovable Cloud', () => {
    expect(read('AGENTS.md')).not.toContain('Google/Lovable only if');
    expect(read('src/components/AIProviderSettings.tsx'))
      .not.toContain('só entram se as chaves deles existirem');
    expect(read('src/components/admin/DeploymentStatusPanel.tsx'))
      .not.toContain('Lovable Cloud');
  });
});
