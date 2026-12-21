import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("sininho: controle de lembretes sempre alcançável", () => {
  const bell = source("src/components/NotificationBell.tsx");

  it("não esconde o controle quando Notification não é suportado", () => {
    // Safari sem o app instalado não expõe Notification; o controle sumia
    // do painel sem explicação. Ele deve renderizar sempre e explicar.
    expect(bell).not.toContain("notificationPermission() !== 'unsupported' && (");
    expect(bell).toContain("Lembrar de revisão vencendo e da liga (instale o app para ativar)");
  });

  it("permissão só é pedida no clique explícito", () => {
    expect(bell).toContain("onClick={handleToggleReminders}");
    expect(bell).not.toContain("requestLocalReminders(user.id);\n  }, [user])");
  });
});
