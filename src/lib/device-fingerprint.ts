/**
 * Identificador do aparelho via FingerprintJS (open source, sem cookies).
 * Usado só como sinal antifraude no sistema de indicação: impede que o mesmo
 * aparelho gere indicações repetidas para a mesma pessoa. Não é usado para
 * rastrear navegação nem publicidade.
 */
let cached: Promise<string | null> | null = null;

export function getDeviceFingerprint(): Promise<string | null> {
  if (!cached) {
    cached = (async () => {
      try {
        const FingerprintJS = (await import("@fingerprintjs/fingerprintjs")).default;
        const agent = await FingerprintJS.load();
        const result = await agent.get();
        return result.visitorId || null;
      } catch {
        return null;
      }
    })();
  }
  return cached;
}
