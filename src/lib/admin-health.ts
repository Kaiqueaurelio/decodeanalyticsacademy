/**
 * Fonte única da saúde/pendências exibidas na Central de Comando.
 *
 * Antes, a Central calculava a saúde só com categoria/conteúdo vazio e o
 * diagnóstico cronológico: uma apostila aguardando revisão (fila de
 * `get_review_queue`, a mesma da tela Revisão) ou incompleta na auditoria de
 * pendências (glossário/exercícios/materiais) não derrubava o score — a
 * Central dizia "100% / nenhuma pendência" com item pendente na Revisão.
 *
 * Aqui todas as fontes entram na mesma conta: uma apostila só está saudável
 * se não estiver em nenhuma lista de pendência conhecida. Fontes que ainda
 * não carregaram (null) NÃO contam como zero: `complete=false` e a UI deve
 * mostrar "—"/carregando em vez de 100%.
 */
export interface AdminHealthInput {
  /** IDs de todas as apostilas conhecidas. */
  apostilaIds: string[];
  /** IDs com problema estrutural local (sem categoria, publicada vazia...). */
  structuralIssueIds: Iterable<string>;
  /** Apostilas com alerta aberto no diagnóstico (contagem, sem IDs). */
  diagnosticAffected: number | null;
  /** IDs na fila de revisão (get_review_queue); null = ainda não consultado. */
  reviewPendingIds: string[] | null;
  /** IDs incompletas na auditoria de pendências; null = ainda não consultado. */
  incompleteIds: string[] | null;
}

export interface AdminHealth {
  /** 0–100, ou null quando alguma fonte ainda não respondeu. */
  score: number | null;
  /** true quando todas as fontes responderam. */
  complete: boolean;
  /** Apostilas afetadas por pelo menos uma pendência (união das fontes). */
  affected: number;
  reviewPending: number | null;
  incomplete: number | null;
  /** Total de pendências distintas para o cabeçalho "Precisa de atenção". */
  totalPending: number | null;
}

export function computeAdminHealth(input: AdminHealthInput): AdminHealth {
  const known = new Set(input.apostilaIds);
  const affectedIds = new Set<string>();
  for (const id of input.structuralIssueIds) if (known.has(id)) affectedIds.add(id);
  for (const id of input.reviewPendingIds ?? []) if (known.has(id)) affectedIds.add(id);
  for (const id of input.incompleteIds ?? []) if (known.has(id)) affectedIds.add(id);

  // O diagnóstico só expõe contagem (sem IDs): vale o maior entre a união
  // conhecida e essa contagem, nunca a soma (evita contar duas vezes).
  const affected = Math.max(affectedIds.size, input.diagnosticAffected ?? 0);
  const complete =
    input.diagnosticAffected !== null &&
    input.reviewPendingIds !== null &&
    input.incompleteIds !== null;

  const total = input.apostilaIds.length;
  const score = !complete
    ? null
    : total === 0
      ? 100
      : Math.round((Math.max(0, total - Math.min(affected, total)) / total) * 100);

  return {
    score,
    complete,
    affected,
    reviewPending: input.reviewPendingIds === null ? null : input.reviewPendingIds.length,
    incomplete: input.incompleteIds === null ? null : input.incompleteIds.length,
    totalPending: complete ? affected : null,
  };
}
