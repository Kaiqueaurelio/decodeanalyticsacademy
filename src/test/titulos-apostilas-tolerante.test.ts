import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

// Segunda passada dos títulos (23/12/2026): a guarda exata da
// 20261223180000 casou 0 linhas para 'APOSTILA BUSCA HEURÍSTICA 22/04/26'
// na prova logada. A nova migration compara o título normalizado
// (espaços/caixa/acentos) por id exato, sem tocar título já correto.
describe('títulos das apostilas: guarda tolerante', () => {
  const migrationName = '20261223200000_corrigir_titulos_apostilas_tolerante.sql';
  const migration = read(`supabase/migrations/${migrationName}`);

  it('migration é única no timestamp', () => {
    const names = readdirSync('supabase/migrations').filter(name => name.endsWith('.sql'));
    const timestamps = names.map(name => name.split('_')[0]);
    expect(new Set(timestamps).size).toBe(timestamps.length);
    expect(names).toContain(migrationName);
  });

  it('corrige a Busca Heurística pelo id com guarda normalizada', () => {
    expect(migration).toContain("id = '5bece10e-76e8-4eac-ab30-27c8d6f856da'::uuid");
    expect(migration).toContain("set title = 'Apostila Busca Heurística'");
    expect(migration).toContain("'apostila busca heuristica 22/04/26'");
  });

  it('nenhuma guarda é title = exato; todas normalizam e excluem o destino', () => {
    expect(migration).not.toMatch(/and title = '/);
    const updates = migration.match(/update public\.apostilas/g) ?? [];
    expect(updates).toHaveLength(11);
    expect(migration.match(/translate\(lower\(btrim\(regexp_replace/g)).toHaveLength(11);
    expect(migration.match(/and title <> '/g)).toHaveLength(11);
  });
});
