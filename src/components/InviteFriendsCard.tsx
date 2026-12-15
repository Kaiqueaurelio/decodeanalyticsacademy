import { useEffect, useState } from "react";
import { Check, Copy, Share2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Sistema de indicação: link pessoal de convite + contagem de amigos que entraram.
 * O código vem do banco (RPC), o registro de quem indicou acontece no cadastro
 * via ?ref=CODIGO guardado no aparelho.
 */
export function InviteFriendsCard() {
  const [code, setCode] = useState<string | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Registra indicação pendente (link ?ref= usado antes do login)
      try {
        const pending = window.localStorage.getItem("decode-ref-code");
        if (pending) {
          const { error } = await (supabase.rpc as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: unknown }>)("register_referral", { p_code: pending });
          if (!error) window.localStorage.removeItem("decode-ref-code");
        }
      } catch {
        // sem registro pendente, segue
      }
      const { data, error } = await (supabase.rpc as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: unknown }>)("get_or_create_my_referral_code");
      if (cancelled || error || !data) return;
      setCode(data as string);
      const stats = await (supabase.rpc as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: unknown }>)("my_referral_stats");
      if (!cancelled && stats.data?.[0]) setTotal(Number(stats.data[0].total ?? 0));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!code) return null;

  const link = `${window.location.origin}/login?ref=${code}`;
  const message = `Estou estudando na Decode Analytics Academy: apostilas completas, videoaulas, exercícios com explicação e a Ella pra tirar dúvida. Entra pelo meu convite: ${link}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não consegui copiar. Segure o link para copiar manualmente.");
    }
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Decode Analytics Academy", text: message, url: link });
        return;
      } catch {
        // usuário cancelou ou sem suporte: cai no WhatsApp
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <Card className="p-5 bg-card border border-border/50 mb-6 animate-content-show">
      <div className="flex items-start gap-3">
        <UserPlus className="h-5 w-5 mt-0.5 text-primary shrink-0" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Indique um amigo</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Compartilhe seu link pessoal. Quem entrar por ele fica registrado como sua indicação
            {total !== null && total > 0
              ? ` — você já indicou ${total} ${total === 1 ? "amigo" : "amigos"}.`
              : "."}
          </p>
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <code className="flex-1 truncate rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              {link}
            </code>
            <div className="flex gap-2">
              <Button variant="outline" onClick={copy}>
                {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                {copied ? "Copiado" : "Copiar"}
              </Button>
              <Button onClick={share}>
                <Share2 className="h-4 w-4 mr-2" />
                Compartilhar
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
