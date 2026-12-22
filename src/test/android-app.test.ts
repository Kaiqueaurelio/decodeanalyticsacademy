import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareVersions, NATIVE_OAUTH_REDIRECT } from "@/lib/native-app";

const read = (path: string) => readFileSync(path, "utf8");

describe("app Android (APK) e atualização fora da Play Store", () => {
  it("configuração Capacitor de produção empacota o build, sem site embutido", () => {
    const config = read("capacitor.config.ts");
    expect(config).toContain("appId: 'com.decodeanalytics.academy'");
    expect(config).toContain("appName: 'Decode Analytics Academy'");
    expect(config).toContain("webDir: 'dist'");
    // server.url só no dev; produção não carrega o domínio dentro do app.
    expect(config).toContain("CAPACITOR_ENV === 'dev'");
    // OTA manual auto-hospedado, sem serviço pago.
    expect(config).toContain("autoUpdate: 'off'");
  });

  it("login Google nativo usa navegador do sistema e deep link próprio", () => {
    expect(NATIVE_OAUTH_REDIRECT).toBe("com.decodeanalytics.academy://login-callback");
    const native = read("src/lib/native-app.ts");
    expect(native).toContain("skipBrowserRedirect: true");
    expect(native).toContain("Browser.open");
    expect(native).toContain("exchangeCodeForSession");
    // App morto durante o login: retorno frio vem por getLaunchUrl.
    expect(native).toContain("getLaunchUrl");
    expect(native).toContain("appUrlOpen");
    const login = read("src/pages/LoginPage.tsx");
    expect(login).toContain("isNativeApp()");
    expect(login).toContain("signInWithGoogleNative");
    // Fluxo web intacto.
    expect(login).toContain("redirectTo: window.location.origin + '/dashboard'");
  });

  it("OTA confirma abertura (rollback) e avisa APK novo sem silêncio", () => {
    const native = read("src/lib/native-app.ts");
    expect(native).toContain("notifyAppReady");
    expect(native).toContain("app-version.json");
    expect(native).toContain("CapacitorUpdater.download");
    expect(native).toContain("CapacitorUpdater.next");
    expect(native).toContain("apkUrl");
    const manifest = JSON.parse(read("public/app-version.json"));
    expect(manifest.native.version).toBeTruthy();
    expect(manifest.web.version).toBeTruthy();
  });

  it("compara versões corretamente", () => {
    expect(compareVersions("1.0.1", "1.0.0")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.9.9", "2.0.0")).toBeLessThan(0);
  });
});
