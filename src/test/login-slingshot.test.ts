import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PASSWORD_PULL_MAX,
  passwordPullOffset,
  passwordTrembleAmplitude,
} from "@/lib/login-slingshot-pull";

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
    expect(login).toContain("passwordLength={slingshotPasswordLength}");
  });

  it("usa imagem leve, sem avatar pesado no login", () => {
    expect(slingshot).toContain("owl-icon-144.webp");
    expect(slingshot).not.toContain("ella-avatar");
  });

  it("cada caractere da senha puxa mais, com teto visual", () => {
    expect(passwordPullOffset(0)).toBe(0);
    expect(passwordPullOffset(1)).toBeGreaterThan(3);
    expect(passwordPullOffset(4)).toBeGreaterThan(passwordPullOffset(1));
    expect(passwordPullOffset(8)).toBeGreaterThan(passwordPullOffset(4));
    expect(passwordPullOffset(12)).toBeGreaterThan(passwordPullOffset(8));
    // Senha longa não arrasta a coruja para fora do palco.
    expect(passwordPullOffset(64)).toBeLessThanOrEqual(PASSWORD_PULL_MAX);
    expect(passwordPullOffset(64)).toBeGreaterThan(PASSWORD_PULL_MAX * 0.95);
    // Apagar solta proporcionalmente: depende só do comprimento atual.
    expect(passwordPullOffset(3)).toBeLessThan(passwordPullOffset(9));
  });

  it("tremida só com o elástico esticado e cresce com a tensão", () => {
    expect(passwordTrembleAmplitude(0)).toBe(0);
    expect(passwordTrembleAmplitude(2)).toBe(0);
    expect(passwordTrembleAmplitude(8)).toBeGreaterThan(0);
    expect(passwordTrembleAmplitude(16)).toBeGreaterThan(passwordTrembleAmplitude(8));
  });

  it("senha puxa no Entrar e no Criar conta, sem simular sucesso", () => {
    expect(login).toContain("Math.max(password.length, confirmPassword.length)");
    expect(slingshot).toContain("passwordPullOffset(passwordLength)");
    expect(slingshot).toContain("data-password-length={passwordLength}");
    // Lançamento e selo só no sucesso real; foto/nome vêm da sessão.
    expect(slingshot).toContain('const showPhoto = isSuccess && Boolean(profilePhotoUrl)');
    expect(login).toContain("user?.user_metadata");
    expect(login).toContain("startsWith('https://')");
  });

  it("botão foge só enquanto faltar campo e assenta com o cartão aceso", () => {
    expect(login).toContain("const loginFieldsComplete = filledLoginFields === 2");
    expect(login).toContain("!loginFieldsComplete && !runawayReducedMotion");
    expect(login).toContain("data-login-complete={loginFieldsComplete}");
    expect(login).toContain("0_0_36px_rgba(95,182,217,0.22)");
  });

  it("palco em destaque: forquilha grande, abertura, cartão e trajetória", () => {
    expect(slingshot).toContain('viewBox="0 0 340 160"');
    expect(slingshot).toContain("FORK_TOP");
    expect(slingshot).toContain("Abertura: anel");
    expect(slingshot).toContain("Cartão de perfil do outro lado");
    expect(slingshot).toContain("Trajetória pontilhada em arco");
  });

  it("elástico em V deforma junto, com overshoot ao digitar e apagar", () => {
    expect(slingshot).toContain("bandTopD");
    expect(slingshot).toContain("bandBottomD");
    expect(slingshot).toContain("damping: 14");
    expect(slingshot).toContain("rotate");
  });

  it("sucesso tem rastro e selo com pop; erro racha o vidro e ricocheteia", () => {
    expect(slingshot).toContain("Rastro do lançamento");
    expect(slingshot).toContain("rachadura no impacto");
    expect(slingshot).toContain("delay: isSuccess && !prefersReducedMotion ? 0.58 : 0");
  });

  it("fuga nunca impede teclado/leitor de tela e no toque é curta", () => {
    expect(login).toContain('aria-describedby="login-fields-hint"');
    expect(login).toContain('id="login-fields-hint"');
    expect(login).toContain("onFocus={settleRunawayOnFocus}");
    expect(login).toContain("pointerType === 'touch' ? 64 : 118");
    expect(login).not.toContain("pointerType === 'touch') return");
  });
});
