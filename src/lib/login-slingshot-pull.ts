/**
 * Quanto o elástico do login puxa para trás conforme a senha é digitada.
 *
 * Cada caractere puxa um pouco mais, com retorno decrescente: os primeiros
 * caracteres puxam bastante e a curva achata num teto visual, para senhas
 * longas não arrastarem a coruja para fora do palco. Apagar solta na mesma
 * proporção, porque o deslocamento depende só do comprimento atual.
 */
export const PASSWORD_PULL_MAX = 34;

export function passwordPullOffset(passwordLength: number): number {
  const length = Math.max(0, Math.floor(passwordLength));
  if (length === 0) return 0;
  return PASSWORD_PULL_MAX * (1 - Math.exp(-length / 6));
}

/** Tremida leve enquanto o elástico está esticado; cresce com a tensão. */
export function passwordTrembleAmplitude(passwordLength: number): number {
  const pull = passwordPullOffset(passwordLength);
  if (pull < 12) return 0;
  return 0.4 + (pull / PASSWORD_PULL_MAX) * 1.1;
}
