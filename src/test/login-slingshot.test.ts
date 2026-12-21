import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("login slingshot", () => {
  const slingshot = source("src/components/login/LoginSlingshot.tsx");
  const login = source("src/pages/LoginPage.tsx");

  it("puxa ao enviar, lança no sucesso e bate na barreira no erro", () => {
    expect(slingshot).toContain('status === "loading"');
    expect(slingshot).toContain('status === "success"');
    expect(slingshot).toContain('status === "error"');
    expect(slingshot).toContain("BARRIER_HIT_OFFSET");
    expect(slingshot).toContain("LAUNCH_OFFSET");
  });

  it("respeita prefers-reduced-motion mostrando o estado direto", () => {
    expect(slingshot).toContain("useReducedMotion");
    expect(slingshot).toContain("prefersReducedMotion");
  });

  it("não simula OTP nem verificação inexistente", () => {
    expect(slingshot).not.toMatch(/OTP|código de verificação|dois fatores/i);
    expect(login).not.toMatch(/OTP Slingshot/i);
  });

  it("sucesso não segura a sessão: navegação em 850ms e reset em 900ms", () => {
    expect(login).toContain("window.setTimeout(completeNavigation, 850)");
    expect(login).toContain("scheduleSubmitStatusReset(900)");
  });

  it("dominó do erro não é cortado: reset em 1600ms", () => {
    expect(login).toContain("scheduleSubmitStatusReset(1600)");
    expect(login).toContain("<LoginErrorDominoes />");
  });

  it("anuncia sucesso/erro para leitores de tela e mantém Google intacto", () => {
    expect(login).toContain('aria-live="polite"');
    expect(login).toContain("signInWithOAuth");
    expect(login).toContain("<LoginSlingshot status={submitStatus} pullLevel={filledLoginFields} />");
  });

  it("usa imagem leve, sem avatar pesado no login", () => {
    expect(slingshot).toContain("owl-icon-144.webp");
    expect(slingshot).not.toContain("ella-avatar");
  });
});
