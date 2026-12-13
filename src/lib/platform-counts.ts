// Fonte única das definições de contadores da plataforma.
//
// Regra: um número, uma definição, em todas as telas.
// - apostilasTotal: todas as apostilas cadastradas (visão da Administração,
//   inclui rascunhos). É o número da Central de Comando.
// - apostilasPublicadas: só published=true (visão do aluno e da landing).
//   Nunca misturar com o total sem dizer "publicadas" no rótulo.
// - disciplinas: categorias distintas (trim, não vazias) das apostilas
//   publicadas — mesma conta da landing e da área do aluno.
// - exercicios: todas as questões cadastradas.
// - usuarios: perfis cadastrados. anuncios: anúncios cadastrados.
//
// Erro de consulta retorna null (a tela mostra "—"), nunca 0: zero falso
// durante o carregamento ou numa falha faz parecer que o acervo sumiu.

export interface PlatformCounts {
  apostilasTotal: number | null;
  apostilasPublicadas: number | null;
  exercicios: number | null;
  usuarios: number | null;
  anuncios: number | null;
}

type CountResult = { count: number | null; error: unknown };
type CountQuery = PromiseLike<CountResult>;

// Aceita o client tipado ou o `as any` usado em telas administrativas.
interface CountClient {
  from: (table: string) => {
    select: (
      columns: string,
      options: { count: 'exact'; head: true },
    ) => CountQuery & { eq: (column: string, value: boolean) => CountQuery };
  };
}

function valueOrNull(result: CountResult): number | null {
  return result.error ? null : (result.count ?? null);
}

export async function fetchPlatformCounts(client: unknown): Promise<PlatformCounts> {
  const supabase = client as CountClient;
  const [total, published, exercises, users, ads] = await Promise.all([
    supabase.from('apostilas').select('id', { count: 'exact', head: true }),
    supabase.from('apostilas').select('id', { count: 'exact', head: true }).eq('published', true),
    supabase.from('exercises').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('ads').select('id', { count: 'exact', head: true }),
  ]);
  return {
    apostilasTotal: valueOrNull(total),
    apostilasPublicadas: valueOrNull(published),
    exercicios: valueOrNull(exercises),
    usuarios: valueOrNull(users),
    anuncios: valueOrNull(ads),
  };
}

/** Disciplinas = categorias distintas não vazias (mesma regra em toda tela). */
export function countDistinctDisciplines(
  categories: Array<string | null | undefined>,
): number {
  return new Set(categories.map((c) => (c || '').trim()).filter(Boolean)).size;
}

/** Exibição honesta: sem dado ainda, mostra "—", não zero. */
export function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : String(value);
}
