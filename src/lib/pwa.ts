/**
 * Desativação controlada do service worker de app-shell.
 *
 * Instalações antigas ainda podem manter o documento atual sob controle do
 * worker anterior mesmo depois de `unregister()`. Por isso, quando um worker
 * antigo é removido, fazemos uma única recarga controlada da página. A marca
 * em sessionStorage impede qualquer loop de recarga.
 */

const SERVICE_WORKER_RESET_KEY = 'decode_sw_reset_v2';

function isDecodeAppServiceWorker(registration: ServiceWorkerRegistration): boolean {
  const urls = [
    registration.active?.scriptURL,
    registration.waiting?.scriptURL,
    registration.installing?.scriptURL,
  ].filter(Boolean) as string[];

  return urls.some((scriptUrl) => {
    try {
      const url = new URL(scriptUrl);
      return url.origin === window.location.origin &&
        (url.pathname === '/sw.js' || url.pathname === '/service-worker.js');
    } catch {
      return false;
    }
  });
}

async function unregisterAppServiceWorkers(): Promise<boolean> {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const appRegistrations = registrations.filter(isDecodeAppServiceWorker);
    const unregisterResults = await Promise.all(
      appRegistrations.map((registration) => registration.unregister().catch(() => false)),
    );

    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => /^decode-(html|scripts|css|images)-v\d+$/.test(key))
          .map((key) => caches.delete(key).catch(() => false)),
      );
    }

    return unregisterResults.some(Boolean);
  } catch {
    /* Falhas em modo privado não podem impedir o app de montar. */
    return false;
  }
}

export async function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    /* Sem service worker o app continua normal, só sem offline. */
  }
  // Indicador offline/online simples e honesto.
  const show = (offline: boolean) => {
    let el = document.getElementById("decode-offline-banner");
    if (!offline) { el?.remove(); return; }
    if (el) return;
    el = document.createElement("div");
    el.id = "decode-offline-banner";
    el.textContent = "Você está offline. Apostilas já abertas neste aparelho continuam disponíveis.";
    el.setAttribute("role", "status");
    el.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;background:#1f2937;color:#fff;padding:8px 14px;border-radius:999px;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:92vw;text-align:center";
    document.body.appendChild(el);
  };
  window.addEventListener("offline", () => show(true));
  window.addEventListener("online", () => show(false));
  if (!navigator.onLine) show(true);
}
