import { useState } from 'react';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Wand2, ShieldCheck, Cloud, PlayCircle, Rocket } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

// Estado real dos provedores (13/12/2026):
// - Ella (ella-chat): somente NVIDIA, chave no segredo NVIDIA_API_KEY do
//   Supabase. Não há chave Google/Lovable no caminho da Ella.
// - Demais funções de IA de texto: _shared/ai-provider.ts, NVIDIA primeiro;
//   Google/Lovable só entram se as chaves deles existirem nos segredos.
// A antiga preferência "chave própria (Google)" não é mais lida por nenhuma
// função, por isso não existe mais interruptor nesta tela: mostrar um
// controle que não muda nada seria enganar quem administra.
export function AIProviderSettings() {
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<string>('');
  const [usedProvider, setUsedProvider] = useState<string>('');
  const [testPrompt, setTestPrompt] = useState<string>('Diga olá em português e diga qual provedor respondeu.');

  const test = async () => {
    setTesting(true);
    setTestOutput('');
    setUsedProvider('');
    try {
      const { getCurrentAccessToken } = await import('@/lib/auth-session');
      const accessToken = getCurrentAccessToken();
      const url = `${SUPABASE_URL}/functions/v1/gemini-direct`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken || SUPABASE_PUBLISHABLE_KEY}`,
          apikey: SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({
          systemPrompt: 'Você é um assistente de teste. Responda de forma curta.',
          messages: [{ role: 'user', content: testPrompt || 'ping' }],
        }),
      });

      if (!resp.ok) {
        const t = await resp.text();
        toast.error('Falha no teste: ' + (t || resp.status));
        setTesting(false);
        return;
      }

      const ctype = resp.headers.get('Content-Type') || '';
      if (ctype.includes('application/json')) {
        const j = await resp.json().catch(() => null);
        if (j?.error) {
          toast.error(j.error);
          setTestOutput(j.error);
          setUsedProvider(resp.headers.get('X-AI-Provider') || 'erro');
          setTesting(false);
          return;
        }
      }

      setUsedProvider(resp.headers.get('X-AI-Provider') || 'desconhecido');

      const reader = resp.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';
      let done = false;
      while (!done) {
        const { done: d, value } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf('\n')) !== -1) {
          let line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.endsWith('\r')) line = line.slice(0, -1);
          if (!line.startsWith('data: ')) continue;
          const json = line.slice(6).trim();
          if (json === '[DONE]') { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              acc += delta;
              setTestOutput(acc);
            }
          } catch {
            buffer = line + '\n' + buffer;
            break;
          }
        }
      }
      toast.success('Teste concluído');
    } catch (e) {
      toast.error('Erro: ' + (e instanceof Error ? e.message : 'desconhecido'));
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-primary" />
            Provedor do Assistente
          </CardTitle>
          <CardDescription>
            A Ella responde pela NVIDIA. As demais funções de IA também usam a NVIDIA primeiro.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="p-3 rounded-lg border bg-card">
              <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                <Cloud className="h-3.5 w-3.5 text-primary" />
                Ella (chat)
              </div>
              <Badge>Somente NVIDIA</Badge>
              <p className="mt-2 text-xs text-muted-foreground">
                Modelos GLM 5.3 Flash e Nemotron 3.5 Lightning, nessa ordem.
              </p>
            </div>
            <div className="p-3 rounded-lg border bg-card">
              <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                Chave configurada no servidor
              </div>
              <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                NVIDIA_API_KEY
              </Badge>
              <p className="mt-2 text-xs text-muted-foreground">
                Fica nos segredos das Edge Functions do Supabase, nunca no navegador.
                Para trocar, atualize o segredo no painel do Supabase.
              </p>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Exercícios gerados, resumos, plano de estudos e demais funções de texto usam o
            provedor compartilhado: NVIDIA primeiro; Google ou Lovable só respondem se as
            chaves deles estiverem configuradas e a NVIDIA falhar.
          </p>

          <div className="space-y-3 p-4 rounded-lg border-2 border-primary/40 bg-primary/5">
            <div className="flex items-center gap-2">
              <Rocket className="h-4 w-4 text-primary" />
              <Label className="text-sm font-semibold">Testar a conexão de IA</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Envia uma requisição real pelo provedor compartilhado e mostra quem respondeu.
            </p>
            <Textarea
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              rows={2}
              placeholder="Digite um prompt de teste..."
              className="text-sm"
            />
            <Button onClick={test} disabled={testing || !testPrompt.trim()} className="gap-2 w-full sm:w-auto">
              <PlayCircle className="h-4 w-4" />
              {testing ? 'Testando...' : 'Testar agora'}
            </Button>
            {(testOutput || usedProvider) && (
              <div className="p-3 rounded-lg border bg-background text-xs space-y-2">
                {usedProvider && (
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Provedor usado:</span>
                    <Badge variant="secondary">{usedProvider}</Badge>
                  </div>
                )}
                {testOutput && (
                  <div>
                    <div className="font-semibold mb-1">Resposta:</div>
                    <div className="whitespace-pre-wrap text-foreground p-2 rounded bg-muted/40">{testOutput}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
