/**
 * Pré-carrega o chunk do leitor de apostila.
 *
 * Sem isso, clicar num card do Dashboard mudava a URL mas a tela ficava
 * no Dashboard: a transição do React Router segura a UI anterior
 * enquanto o chunk lazy do leitor (pesado: fórmulas, renderizador)
 * baixa. Pré-carregar no idle do Dashboard e no hover/toque do card
 * faz a navegação trocar de tela na hora do clique.
 */
let preloadStarted = false;

export function preloadApostilaReader(): void {
  if (preloadStarted) return;
  preloadStarted = true;
  void import('@/pages/ApostilaReaderPage').catch(() => {
    // Falha de rede no pré-carregamento não quebra nada: o clique
    // tenta de novo pelo caminho normal do lazy().
    preloadStarted = false;
  });
}

/** Pré-carrega quando o navegador estiver ocioso (sem competir com a tela). */
export function preloadApostilaReaderWhenIdle(): void {
  const run = () => preloadApostilaReader();
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 3000 });
  } else {
    setTimeout(run, 1200);
  }
}
