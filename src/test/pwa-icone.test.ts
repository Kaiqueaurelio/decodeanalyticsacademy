import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("public/manifest.json", "utf8"));
const index = readFileSync("index.html", "utf8");
const install = readFileSync("src/components/InstallAppButton.tsx", "utf8");

describe("PWA: ícone vivo e instalação", () => {
  it("manifest tem ícone maskable próprio e cores do ícone novo", () => {
    const maskable = manifest.icons.find(
      (i: { purpose: string }) => i.purpose === "maskable",
    );
    expect(maskable.src).toContain("icon-maskable-512");
    expect(manifest.theme_color).toBe("#0a0e2e");
    expect(manifest.short_name).toBe("Academy");
  });

  it("index tem metas Apple e splash do iOS", () => {
    expect(index).toContain("apple-mobile-web-app-title");
    expect(index).toContain("apple-touch-startup-image");
    expect(index).toContain("apple-touch-icon.png?v=11");
  });

  it("convite de instalação nunca aparece no app nativo nem instalado", () => {
    expect(install).toContain("isNativeApp()");
    expect(install).toContain("isStandalone()");
    expect(install).toContain("Adicionar à Tela de Início");
  });
});
