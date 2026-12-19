import React, { useState } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui/button';
import { Coffee, Heart, Star, Share2, ArrowLeft, MessageSquare, ShieldCheck, Server, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import BuyMeCoffeeButton from '@/components/BuyMeCoffeeButton';

// Mesmo e-mail de suporte já usado no login/anuncie — sem inventar contato novo.
export const SUPPORT_FEEDBACK_EMAIL = 'decodeanalytics@outlook.com.br';
export const SUPPORT_FEEDBACK_MAILTO = `mailto:${SUPPORT_FEEDBACK_EMAIL}?subject=${encodeURIComponent('Feedback — Decode Analytics Academy')}&body=${encodeURIComponent('Oi! Meu feedback sobre a Academy:\n\n')}`;

export default function SupportProjectPage() {
  const navigate = useNavigate();
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const shareProject = async () => {
    const url = typeof window !== 'undefined' ? `${window.location.origin}/` : '';
    const shareData = {
      title: 'Decode Analytics Academy',
      text: 'Conheça a Decode Analytics Academy — apostilas, livros e ferramentas gratuitas para estudantes de tecnologia.',
      url,
    };
    try {
      const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & { share?: (data: ShareData) => Promise<void> })
        : null;
      if (nav?.share) {
        await nav.share(shareData);
        setShareFeedback('Obrigado por compartilhar!');
      } else if (nav?.clipboard) {
        await nav.clipboard.writeText(url);
        setShareFeedback('Link copiado — é só colar onde quiser.');
      } else {
        setShareFeedback(url);
      }
    } catch {
      // Usuário cancelou o compartilhamento: não é erro.
      setShareFeedback(null);
    }
  };

  const benefits = [
    { icon: Server, text: "Mantém os servidores ativos 24/7" },
    { icon: Zap, text: "Desenvolvimento de novas aulas e funções" },
    { icon: ShieldCheck, text: "Garante a segurança e privacidade dos dados" },
    { icon: Star, text: "Apoia futuros estudantes de tecnologia" }
  ];

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-cyan-500/30">
      <AppHeader />
      
      <main className="container mx-auto max-w-4xl px-4 pt-24 pb-20">
        <motion.section 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-16"
        >
          <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 mb-6">
            <Heart className="h-8 w-8 text-cyan-600 dark:text-cyan-400 fill-cyan-600/20 dark:fill-cyan-400/20" />
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold bg-gradient-to-r from-foreground via-cyan-600 dark:via-cyan-200 to-purple-600 dark:to-purple-400 bg-clip-text text-transparent mb-6">
            Apoie Nossa Missão
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Sua contribuição nos ajuda a manter este projeto vivo e melhorando constantemente. 
            O aplicativo é e sempre será gratuito para todos os alunos.
          </p>
        </motion.section>

        <div className="grid md:grid-cols-2 gap-8 mb-16">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="p-8 rounded-3xl bg-card border border-border backdrop-blur-sm"
          >
            <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
              Por Que Apoiar?
            </h2>
            <div className="space-y-6">
              <div className="reason group">
                <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                  🚀 Novos Recursos
                </h3>
                <p className="text-xs text-muted-foreground">Seu apoio financia novas funcionalidades e cursos.</p>
              </div>
              <div className="reason group">
                <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                  🔧 Manutenção
                </h3>
                <p className="text-xs text-muted-foreground">Mantém nossos servidores rodando 24/7.</p>
              </div>
              <div className="reason group">
                <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                  📚 Conteúdo
                </h3>
                <p className="text-xs text-muted-foreground">Ajuda a criar mais aulas e materiais de qualidade.</p>
              </div>
            </div>
            
            <div className="mt-8 pt-6 border-t border-border">
              <ul className="space-y-3">
                {benefits.map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-xs text-foreground/80">
                    <item.icon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                    {item.text}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="p-8 rounded-3xl bg-gradient-to-br from-cyan-500/10 to-purple-500/10 border border-cyan-500/20 flex flex-col items-center justify-center text-center"
          >
            <h2 className="text-2xl font-bold text-foreground mb-4 font-display">Comece Agora</h2>
            <p className="text-muted-foreground mb-8 text-sm">
              Escolha uma das formas abaixo para apoiar o projeto no Buy Me a Coffee.
            </p>
            
            <div className="flex flex-col items-center gap-6 w-full">
              <div className="hover:scale-105 transition-transform duration-300 flex justify-center">
                <BuyMeCoffeeButton variant="accent" size="large" text="Seja um apoiador" />
              </div>

              <div className="flex items-center gap-2 text-muted-foreground w-full">
                <span className="h-px flex-1 bg-border"></span>
                <span className="text-[10px] uppercase tracking-widest font-bold">Ou Link Direto</span>
                <span className="h-px flex-1 bg-border"></span>
              </div>

              <a 
                href="https://www.buymeacoffee.com/decodeanalyticsacademy" 
                target="_blank" 
                rel="noopener noreferrer"
                className="group relative flex w-full items-center justify-center gap-3 px-6 py-4 bg-[#5F7FFF] text-white font-bold rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 shadow-[0_0_20px_rgba(95,127,255,0.3)]"
              >
                <Coffee className="h-5 w-5 transition-transform group-hover:rotate-12" />
                <span>Compre-me um Café</span>
              </a>
            </div>
            
            <p className="mt-6 text-[10px] text-muted-foreground uppercase tracking-widest font-semibold">
              Pagamento Seguro via Buy Me a Coffee
            </p>
          </motion.div>
        </div>

        <motion.section 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-card border border-border rounded-3xl p-8 mb-16 text-center"
        >
          <h3 className="text-xl font-bold text-foreground mb-6">Seu Impacto</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col items-center">
              <span className="text-2xl font-black text-purple-600 dark:text-purple-400">48</span>
              <span className="text-[10px] uppercase text-muted-foreground font-bold">Disciplinas</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-black text-yellow-600 dark:text-yellow-400">100%</span>
              <span className="text-[10px] uppercase text-muted-foreground font-bold">Gratuito</span>
            </div>
          </div>
        </motion.section>

        <motion.section 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="grid sm:grid-cols-3 gap-6"
        >
          <button
            type="button"
            onClick={() => void shareProject()}
            className="p-6 rounded-2xl bg-card border border-border text-center hover:bg-muted hover:border-primary/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Share2 className="h-5 w-5 text-muted-foreground mx-auto mb-3" />
            <span className="block text-xs font-bold text-foreground mb-2 uppercase tracking-wider">Compartilhe</span>
            <span className="block text-[10px] text-muted-foreground">Ajude o conhecimento a chegar em mais pessoas.</span>
            {shareFeedback && (
              <span role="status" className="mt-2 block break-all text-[11px] font-medium text-primary">{shareFeedback}</span>
            )}
          </button>
          <a
            href={SUPPORT_FEEDBACK_MAILTO}
            className="p-6 rounded-2xl bg-card border border-border text-center hover:bg-muted hover:border-primary/40 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <MessageSquare className="h-5 w-5 text-muted-foreground mx-auto mb-3" />
            <span className="block text-xs font-bold text-foreground mb-2 uppercase tracking-wider">Feedback</span>
            <span className="block text-[10px] text-muted-foreground">Sua opinião é fundamental para nossa evolução. Toque para enviar por e-mail.</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="p-6 rounded-2xl bg-card border border-border text-center hover:bg-muted transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="h-5 w-5 text-muted-foreground mx-auto mb-3" />
            <span className="block text-xs font-bold text-foreground mb-2 uppercase tracking-wider">Voltar</span>
            <span className="block text-[10px] text-muted-foreground">O foco principal é o seu aprendizado.</span>
          </button>
        </motion.section>

        <footer className="mt-20 text-center opacity-40">
          <p className="text-[10px] text-muted-foreground uppercase tracking-widest font-black">
            Decode Analytics Academy © 2026 • Kaique Aurelio
          </p>
        </footer>
      </main>
    </div>
  );
}
