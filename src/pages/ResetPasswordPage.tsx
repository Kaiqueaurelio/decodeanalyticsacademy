import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import logoDark from '@/assets/owl-icon.png';
import { SECURITY_COPY } from '@/lib/security-copy';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const readRecoveryState = async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const query = new URLSearchParams(window.location.search);
      const authError = hash.get('error_description') || query.get('error_description');
      if (authError) {
        if (active) setRecoveryError(decodeURIComponent(authError.replace(/\\+/g, ' ')));
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error || !data.session) {
        setRecoveryError('Este link de recuperação expirou ou já foi utilizado. Solicite um novo link.');
        return;
      }
      setRecoveryReady(true);
    };

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' && session) {
        setRecoveryError(null);
        setRecoveryReady(true);
      }
    });

    void readRecoveryState();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }
    if (password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }
    if (!recoveryReady) {
      toast.error('O link de recuperação não está mais válido. Solicite um novo link.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(SECURITY_COPY.passwordResetError);
    } else {
      toast.success('Senha atualizada com sucesso!');
      navigate('/dashboard');
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background p-4">
      <div className="container pt-4">
        <button
          onClick={() => navigate('/login')}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao login
        </button>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-sm space-y-6 animate-scale-in">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-3">
              <img src={logoDark} alt="Logo da coruja" className="mx-auto h-20 w-20 object-contain drop-shadow-[0_0_18px_rgba(0,240,255,0.5)]" />
              <div>
                <h1 className="text-2xl font-bold">Nova Senha</h1>
                <p className="text-sm text-muted-foreground mt-1">Digite sua nova senha</p>
              </div>
            </div>

            {recoveryError ? (
              <div className="space-y-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                <p>{recoveryError}</p>
                <Button type="button" variant="outline" className="w-full" onClick={() => navigate('/login')}>
                  Solicitar novo link
                </Button>
              </div>
            ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="password">Nova Senha</Label>
                <div className="relative">
                  <Input
                    id="password" name="password"
                    autoComplete="new-password" enterKeyHint="next"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-12 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar Senha</Label>
                <Input
                  id="confirmPassword" name="confirmPassword"
                  autoComplete="new-password" enterKeyHint="go"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-12"
                />
              </div>
              <Button type="submit" className="w-full gradient-primary text-primary-foreground" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Atualizar Senha
              </Button>
            </form>
            )}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Decode Analytics Academy — por Kaique Aurelio
          </p>
        </div>
      </div>
    </div>
  );
}
