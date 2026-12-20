import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Share2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

type Props = {
  /** Texto inicial da conquista real; o aluno pode editar antes de publicar. */
  initialText: string;
  /** Rótulo acessível do botão. */
  label: string;
};

/**
 * Compartilhar conquista: nada é publicado automaticamente.
 * O aluno clica, vê/edita a prévia e confirma; só então posta na
 * Comunidade (canal geral). Também dá pra copiar o texto ou usar o
 * compartilhamento do aparelho, sem custo.
 */
export function ShareAchievementButton({ initialText, label }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(initialText);
  const [publishing, setPublishing] = useState(false);
  const [copied, setCopied] = useState(false);

  const openDialog = () => {
    setText(initialText);
    setCopied(false);
    setOpen(true);
  };

  const publishToCommunity = async () => {
    const content = text.trim();
    if (!user || !content) return;
    if (content.length > 2000) {
      toast.error('Máximo de 2000 caracteres');
      return;
    }
    setPublishing(true);
    try {
      const { data: channels, error: channelsError } = await supabase
        .from('community_channels' as never)
        .select('id, slug, sort_order')
        .order('sort_order');
      const list = (channels as Array<{ id: string; slug?: string }> | null) || [];
      const channel = list.find((c) => c.slug === 'geral') || list[0];
      if (channelsError || !channel) {
        toast.error('Não foi possível abrir a Comunidade agora. Tente de novo.');
        return;
      }
      const { error } = await supabase.from('community_posts' as never).insert({
        channel_id: channel.id,
        user_id: user.id,
        content,
      } as never);
      if (error) {
        toast.error('Erro ao publicar na Comunidade');
        return;
      }
      setOpen(false);
      toast.success('Conquista publicada na Comunidade!');
      navigate('/comunidade');
    } finally {
      setPublishing(false);
    }
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      toast.success('Texto copiado');
    } catch {
      toast.error('Não foi possível copiar neste aparelho');
    }
  };

  const shareOnDevice = async () => {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ text: text.trim() });
      } catch {
        /* aluno cancelou o compartilhamento do aparelho */
      }
    } else {
      await copyText();
    }
  };

  return (
    <>
      <Button size="sm" variant="outline" onClick={openDialog} aria-label={label}>
        <Share2 className="mr-1 h-3.5 w-3.5" /> Compartilhar
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Compartilhar conquista</DialogTitle>
            <DialogDescription>
              Confira o texto antes. Nada é publicado sem você confirmar.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 2000))}
            rows={4}
            aria-label="Texto da conquista"
          />
          <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
            <Button onClick={publishToCommunity} disabled={publishing || !text.trim()}>
              <Users className="mr-1.5 h-4 w-4" />
              {publishing ? 'Publicando…' : 'Publicar na Comunidade'}
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={copyText}>
                {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                Copiar texto
              </Button>
              <Button variant="outline" className="flex-1" onClick={shareOnDevice}>
                <Share2 className="mr-1.5 h-4 w-4" />
                Compartilhar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
