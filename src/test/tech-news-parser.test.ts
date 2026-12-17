import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

// Regressão: pick() casava a primeira tag do bloco (<item>) e retornava
// sempre '' para title/link, descartando 100% das notícias.
describe('parser RSS da tech-news', () => {
  it('busca a tag pedida, não a primeira do bloco', () => {
    const fn = source('supabase/functions/tech-news/index.ts');
    expect(fn).toContain('new RegExp(`<${wanted}(?:\\s[^>]*)?>([\\s\\S]*?)</${wanted}>`');
    expect(fn).not.toContain("m[1].toLowerCase() === wanted");
    const validate = source('supabase/functions/validate-rss/index.ts');
    expect(validate).toContain('new RegExp(`<${wanted}(?:\\s[^>]*)?>([\\s\\S]*?)</${wanted}>`');
  });

  it('propaga erros dos feeds em vez de errors vazio fixo', () => {
    const fn = source('supabase/functions/tech-news/index.ts');
    expect(fn).toContain('const errors = results.map((r) => r.error)');
    expect(fn).not.toContain('errors: [], fetchedAt');
  });

  it('resposta vazia não envenena o cache da página de notícias', () => {
    const page = source('src/pages/NewsPage.tsx');
    expect(page).toContain('decode_tech_news_cache_v2');
    expect(page).toContain('if (data.items.length > 0)');
  });
});
