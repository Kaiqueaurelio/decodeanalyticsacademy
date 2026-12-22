import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { supabase } from "@/integrations/supabase/client";

/**
 * Comportamento exclusivo do app Android (Capacitor). No site/PWA tudo aqui
 * é no-op: nenhuma função muda o comportamento web.
 *
 * Atualizações fora da Play Store:
 * - Conteúdo e dados já vêm do Supabase: atualizam sozinhos.
 * - Interface (bundle web): OTA auto-hospedado. O app lê o manifesto
 *   público no domínio oficial; se houver bundle mais novo, baixa e aplica
 *   na próxima abertura. Se o bundle novo não confirmar que abriu
 *   (notifyAppReady), o plugin volta sozinho para o anterior (rollback).
 * - Parte nativa (permissão/plugin): não dá para atualizar silenciosamente
 *   fora da Play Store; o app avisa e oferece o botão para baixar o APK
 *   novo do link oficial. O Android sempre pede confirmação do usuário.
 */

export const NATIVE_OAUTH_REDIRECT = "com.decodeanalytics.academy://login-callback";
const UPDATE_MANIFEST_URL = "https://decodeanalyticsacademy.linkpc.net/app-version.json";

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

type UpdateManifest = {
  native?: { version?: string; apkUrl?: string };
  web?: { version?: string; bundleUrl?: string };
};

/** Compara versões "x.y.z". Retorna >0 se `a` for mais nova que `b`. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function showUpdateBanner(message: string, actionLabel?: string, onAction?: () => void) {
  if (typeof document === "undefined") return;
  document.getElementById("decode-update-banner")?.remove();
  const el = document.createElement("div");
  el.id = "decode-update-banner";
  el.setAttribute("role", "status");
  el.style.cssText =
    "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;background:#1f2937;color:#fff;padding:10px 14px;border-radius:16px;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:92vw;display:flex;gap:10px;align-items:center";
  const text = document.createElement("span");
  text.textContent = message;
  el.appendChild(text);
  if (actionLabel && onAction) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = actionLabel;
    btn.style.cssText =
      "background:#d7ff4f;color:#10150f;border:0;border-radius:999px;padding:6px 12px;font-weight:600;min-height:36px";
    btn.addEventListener("click", onAction);
    el.appendChild(btn);
  }
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Depois";
  close.setAttribute("aria-label", "Fechar aviso de atualização");
  close.style.cssText = "background:transparent;color:#fff;border:0;min-height:36px";
  close.addEventListener("click", () => el.remove());
  el.appendChild(close);
  document.body.appendChild(el);
}

let downloadedWebVersion: string | null = null;

async function checkForUpdates() {
  try {
    const res = await fetch(UPDATE_MANIFEST_URL, { cache: "no-store" });
    if (!res.ok) return;
    const manifest = (await res.json()) as UpdateManifest;

    // 1) Parte nativa nova: avisa e oferece o APK oficial (sem silêncio).
    const info = await App.getInfo();
    const nativeVersion = manifest.native?.version;
    const apkUrl = manifest.native?.apkUrl;
    if (nativeVersion && apkUrl && compareVersions(nativeVersion, info.version) > 0) {
      showUpdateBanner(
        `Nova versão do aplicativo (${nativeVersion}). Toque para baixar e atualizar.`,
        "Baixar",
        () => void Browser.open({ url: apkUrl }),
      );
      return;
    }

    // 2) Interface nova: baixa o bundle e aplica na próxima abertura.
    const webVersion = manifest.web?.version;
    const bundleUrl = manifest.web?.bundleUrl;
    if (!webVersion || !bundleUrl) return;
    const current = await CapacitorUpdater.current();
    const currentVersion = current.bundle?.version || info.version;
    if (compareVersions(webVersion, currentVersion) <= 0) return;
    // Já baixado nesta sessão: não baixar de novo a cada retorno ao
    // primeiro plano enquanto o app não reinicia para aplicar.
    if (downloadedWebVersion === webVersion) return;
    const bundle = await CapacitorUpdater.download({ url: bundleUrl, version: webVersion });
    downloadedWebVersion = webVersion;
    await CapacitorUpdater.next({ id: bundle.id });
    showUpdateBanner("Atualização baixada. Ela entra na próxima vez que você abrir o aplicativo.");
  } catch {
    // Sem rede ou manifesto indisponível: o app segue normal e tenta depois.
  }
}

/** Login Google no app: navegador do sistema + retorno por deep link. */
export async function signInWithGoogleNative(): Promise<{ error: string | null }> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: NATIVE_OAUTH_REDIRECT, skipBrowserRedirect: true },
  });
  if (error || !data?.url) return { error: "Não foi possível entrar com Google." };
  await Browser.open({ url: data.url });
  return { error: null };
}

let started = false;

export function initNativeApp() {
  if (!isNativeApp() || started) return;
  started = true;

  // Confirma que este bundle abriu bem; sem isso o OTA faz rollback.
  void CapacitorUpdater.notifyAppReady().catch(() => undefined);

  // Retorno do login Google (deep link com código PKCE). Dois caminhos:
  // app já aberto (appUrlOpen) e app morto pelo Android enquanto o
  // navegador estava aberto — aí o deep link abre o app do zero e o
  // código só aparece em getLaunchUrl; sem ler, o login se perdia.
  const handledCodes = new Set<string>();
  const handleOAuthReturn = async (url: string) => {
    try {
      const parsed = new URL(url);
      const code = parsed.searchParams.get("code");
      if (!code || handledCodes.has(code)) return;
      handledCodes.add(code);
      await Browser.close().catch(() => undefined);
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        window.location.assign("/dashboard");
      } else {
        showUpdateBanner("Não foi possível concluir o login com Google. Tente de novo.");
      }
    } catch {
      // Link inválido: ignora e mantém o app onde está.
    }
  };
  void App.addListener("appUrlOpen", ({ url }) => void handleOAuthReturn(url));
  void App.getLaunchUrl()
    .then((launch) => {
      if (launch?.url) void handleOAuthReturn(launch.url);
    })
    .catch(() => undefined);

  // Checa atualização ao abrir e ao voltar para o primeiro plano.
  void checkForUpdates();
  void App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) void checkForUpdates();
  });
}
