import { describe, expect, it, vi, afterEach } from 'vitest';
import { honestReadingPercent } from '@/lib/student-stats';
import { resolveBookFileUrl, probeBookFile } from '@/modules/playbooks/api';
import { streamFunction } from '@/lib/stream-function';

describe('card Continue: progresso honesto', () => {
  it('1 parte vista de 1 com 0 concluídos não é 100%', () => {
    expect(honestReadingPercent({ viewed: 1, completed: 0, total: 1, fraction: 0 })).toBe(0);
  });
  it('fração rolada manda', () => {
    expect(honestReadingPercent({ viewed: 1, completed: 0, total: 1, fraction: 0.5 })).toBe(50);
  });
  it('perto do fim sem fim real trava em 99%', () => {
    expect(honestReadingPercent({ fraction: 0.99, completed: 0, total: 4, viewed: 4 })).toBe(99);
  });
  it('100% só com fim real', () => {
    expect(honestReadingPercent({ fraction: 0.999 })).toBe(100);
    expect(honestReadingPercent({ completed: 4, total: 4 })).toBe(100);
  });
  it('multipartes sem fração estima pelas vistas, sem fechar 100%', () => {
    expect(honestReadingPercent({ viewed: 2, completed: 0, total: 4 })).toBe(50);
    expect(honestReadingPercent({ viewed: 4, completed: 0, total: 4 })).toBe(99);
  });
});

describe('livros sem arquivo', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('URL do projeto antigo tenta o projeto atual', () => {
    expect(resolveBookFileUrl('https://gynguskgysompgcajunc.supabase.co/storage/v1/object/public/books/a.pdf'))
      .toBe('https://wxkkpjpqyrygglbuogsd.supabase.co/storage/v1/object/public/books/a.pdf');
  });
  it('sem URL é indisponível', async () => {
    await expect(probeBookFile('')).resolves.toBe(false);
    await expect(probeBookFile(null)).resolves.toBe(false);
  });
  it('404 na sondagem é indisponível', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    await expect(probeBookFile('https://wxkkpjpqyrygglbuogsd.supabase.co/storage/v1/object/public/books/x.pdf'))
      .resolves.toBe(false);
  });
});

describe('Ella: timeout no cliente', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sem nenhum trecho no prazo, erro honesto em vez de Pensando eterno', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        reject(e);
      });
    })));
    const promise = streamFunction('ella-chat', {}, {}, undefined, { firstDeltaMs: 5000, idleMs: 5000 });
    await vi.advanceTimersByTimeAsync(7000);
    const { error } = await promise;
    expect(error).toMatch(/demorou demais/i);
    vi.useRealTimers();
  });
});

describe('retomar com ?lesson= e Ella curta', () => {
  it('restauração não é pulada por lesson da própria apostila', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/pages/ApostilaReaderPage.tsx', 'utf8');
    expect(src).not.toContain("!searchParams.get('lesson')");
    expect(src).toContain("!searchParams.get('section')");
  });
  it('ella-chat: pergunta curta sem ferramentas e teto menor', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('supabase/functions/ella-chat/index.ts', 'utf8');
    expect(src).toContain('shortNoTools');
    expect(src).toContain('shortQuestion ? 12_000');
    expect(src).toContain('MODEL_HEDGE_MS = 2_500');
    expect(src).toContain('model.includes("glm") ? 8_000');
  });
});
