import { createTimeoutSignal } from './modernizacao';

export class AuthRequestTimeout extends Error {
  constructor() {
    super('O serviço de autenticação demorou para responder. Aguarde um instante e tente novamente.');
    this.name = 'AuthRequestTimeout';
  }
}

/** Bound both the connection and response body; never retry a credential POST. */
export async function fetchAuthResponse(url: string, init: RequestInit, timeoutMs = 20000) {
  const timeout = createTimeoutSignal(timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: timeout.signal });
    const body = await response.json().catch((error: unknown) => {
      if (timeout.signal.aborted) throw error;
      return {};
    });
    return { response, body };
  } catch (error) {
    if (timeout.signal.aborted) throw new AuthRequestTimeout();
    throw error;
  } finally {
    timeout.cleanup();
  }
}
