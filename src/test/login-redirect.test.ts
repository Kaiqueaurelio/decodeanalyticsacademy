import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("redirect pós-login", () => {
  const login = source("src/pages/LoginPage.tsx");

  it("não espera roleChecked para sair da tela de login", () => {
    // Falha transitória na checagem de papel mantém roleChecked pendente
    // com retry; esperar por ele prendia o aluno autenticado no login.
    expect(login).not.toContain("!roleChecked");
    expect(login).toContain("status !== 'authenticated' || !user) return;");
  });

  it("mantém a animação de sucesso antes de navegar", () => {
    expect(login).toContain("window.setTimeout(completeNavigation, 850)");
  });
});
