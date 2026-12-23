import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("login líquido (dois painéis)", () => {
  const login = source("src/pages/LoginPage.tsx");

  it("tem painel de boas-vindas com coruja real e os dois textos da Academy", () => {
    expect(login).toContain('aria-label="Boas-vindas à Decode Analytics Academy"');
    expect(login).toContain("owl-icon-144.webp");
    expect(login).toContain('alt="Coruja da Decode Analytics Academy"');
    expect(login).toContain("title: 'Bem-vindo de volta'");
    expect(login).toContain("title: 'Olá, novo aluno'");
    expect(login).toContain("Decode Analytics Academy");
  });

  it("painel desliza para o outro lado ao alternar Entrar/Criar conta (620ms)", () => {
    // Boas-vindas: direita no Entrar, esquerda no Criar conta, com a borda
    // interna curva que morfa junto (efeito líquido).
    expect(login).toContain("lg:translate-x-full lg:rounded-l-[7rem]");
    expect(login).toContain("lg:translate-x-0 lg:rounded-r-[7rem]");
    // Formulário desliza em sentido contrário, trocando de metade.
    expect(login).toContain("isSignUp && !isReset && !isForgotRa ? 'lg:translate-x-full' : 'lg:translate-x-0'");
    expect(login).toContain("duration-[620ms]");
    expect(login).toContain("transition-[transform,border-radius]");
  });

  it("botão do painel alterna o modo e o foco vai para o título do formulário", () => {
    expect(login).toContain("onClick={welcome.onAction}");
    expect(login).toContain("onAction: () => toggleAuthMode(true)");
    expect(login).toContain("onAction: () => toggleAuthMode(false)");
    expect(login).toContain("formTitleRef.current?.focus({ preventScroll: true })");
    expect(login).toContain('id="login-form-title" ref={formTitleRef} tabIndex={-1}');
    expect(login).toContain('aria-labelledby="login-form-title"');
  });

  it("celular empilha sem apertar os campos e sem vazar em 240px", () => {
    expect(login).toContain("flex flex-col overflow-hidden");
    expect(login).toContain("order-1 overflow-hidden rounded-b-[2.5rem]");
    expect(login).toContain("relative order-2 min-w-0");
    expect(login).toContain("min-[400px]:grid-cols-3");
    expect(login).toContain("max-w-[220px]");
  });

  it("prefers-reduced-motion troca direto, sem deslize", () => {
    expect(login).toContain("useReducedMotion");
    expect(login).toContain("motion-reduce:transition-none");
    expect(login).toContain("prefersReducedMotion ? { opacity: 0 }");
  });

  it("preserva os handlers: RA/e-mail, Google web+nativo, recuperação e bloqueio", () => {
    expect(login).toContain("onSubmit={handleSubmit}");
    expect(login).toContain("onSubmit={handleResetPassword}");
    expect(login).toContain("callRaAuth({ mode: 'signin'");
    expect(login).toContain("callRaAuth({ mode: 'signup'");
    expect(login).toContain("isNativeApp()");
    expect(login).toContain("signInWithGoogleNative");
    expect(login).toContain("redirectTo: window.location.origin + '/dashboard'");
    expect(login).toContain("setIsForgotRa(true)");
    expect(login).toContain("navigate('/esqueci-senha')");
    expect(login).toContain("const MAX_LOGIN_ATTEMPTS = 5;");
    expect(login).toContain("<LoginSlingshot status={submitStatus} pullLevel={filledLoginFields} />");
    expect(login).toContain("<LoginErrorDominoes />");
    expect(login).toContain("window.setTimeout(completeNavigation, 850)");
  });

  it("sem passkey falso nem lembrar-de-mim simulado: sessão permanente declarada", () => {
    expect(login).not.toMatch(/passkey|biometria|Face ID|impressão digital/i);
    expect(login).not.toContain("Permanecer conectado");
    expect(login).toContain("Você continua conectado neste aparelho.");
    // O checkbox que resta faz exatamente o que o rótulo diz: lembrar o identificador.
    expect(login).toContain("Lembrar meu RA/e-mail");
    expect(login).toContain("decode_remember_identifier");
  });

  it("identidade azul-marinho sólida, sem neon nem glass exagerado", () => {
    expect(login).toContain("bg-[#081426]");
    expect(login).toContain("bg-[#14335e]");
    expect(login).not.toContain("#d7ff4f");
    expect(login).not.toContain("backdrop-blur");
  });
});
