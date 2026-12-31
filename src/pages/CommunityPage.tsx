const secureRandom = () => { const values = new Uint32Array(1); crypto.getRandomValues(values); return values[0] / 0x100000000; };

import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import {
  Send, Heart, MessageCircle, Trash2, Loader2, Users, Pin, Share2, Copy, Reply, Link2, Flag, PenLine,
} from 'lucide-react';
import { ActionSheet, type ActionItem } from '@/components/ActionSheet';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { MentionTextarea, MentionContent } from '@/components/MentionTextarea';
import { notifyMentions } from '@/lib/mentions';
import { useLongPress } from '@/hooks/useLongPress';
import { weeklyCommunityPrompt, communityChannelEmptyState } from '@/lib/agenda-estudos';
import { DesafioJaneiroCard } from '@/components/dashboard/DesafioJaneiroCard';
import { ConviteVoltaCard } from '@/components/ConviteVoltaCard';
import { getEllaAvatarUrl } from '@/lib/ellaAvatar';

interface Channel {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  is_general: boolean;
  sort_order: number;
}

interface Post {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  profile?: { full_name: string; email: string; avatar_url: string | null };
  likes_count?: number;
  user_liked?: boolean;
  replies_count?: number;
}

interface Reply {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: { full_name: string; email: string };
}

const getInitials = (name: string, email: string) => {
  if (name) return name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
  return email?.[0]?.toUpperCase() || '?';
};
const formatTime = (d: string) => {
  try { return formatDistanceToNow(new Date(d), { addSuffix: true, locale: ptBR }); }
  catch { return ''; }
};

export default function CommunityPage() {
  const { user } = useAuth();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [newPost, setNewPost] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [openReplies, setOpenReplies] = useState<Record<string, Reply[] | undefined>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [showChannels, setShowChannels] = useState(false); // mobile drawer (start on feed)
  const channelRef = useRef<any>(null);

  // Denúncias já confirmadas pelo banco nesta sessão e envios em andamento.
  // A leitura das denúncias é só da Administração (RLS), então o estado
  // "já denunciado" vem do insert confirmado ou do conflito de unicidade.
  const [reportedPostIds, setReportedPostIds] = useState<ReadonlySet<string>>(new Set());
  const [reportingPostIds, setReportingPostIds] = useState<ReadonlySet<string>>(new Set());
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [channelsError, setChannelsError] = useState(false);
  // Erro ao carregar posts nao pode virar "nenhuma publicacao" (vazio falso).
  const [postsError, setPostsError] = useState(false);

  // Load channels: somente canais reais do banco. Canal inventado no cliente
  // (id que nao e UUID) nao aceita post e deixava a comunidade vazia.
  const loadChannels = useCallback(async () => {
    setLoadingChannels(true);
    setChannelsError(false);
    try {
      const { data, error } = await supabase
        .from('community_channels' as any)
        .select('*')
        .order('sort_order');
      if (error) {
        setChannelsError(true);
        return;
      }
      const list = ((data as any[]) || []) as Channel[];
      setChannels(list);
      const searchParams = new URLSearchParams(window.location.search);
      const subjectParam = searchParams.get('subject');
      const target = subjectParam ? list.find(c => c.name === subjectParam || c.slug === subjectParam) : undefined;
      if (target) setActiveChannel(target);
      else if (list.length) setActiveChannel(prev => prev ?? list[0]);
    } catch {
      setChannelsError(true);
    } finally {
      setLoadingChannels(false);
    }
  }, []);

  useEffect(() => {
    void loadChannels();
  }, [loadChannels]);

  // Load posts whenever channel changes
  const loadPosts = useCallback(async (channelId: string) => {
    setLoadingPosts(true);
    const { data: postsData, error: postsLoadError } = await supabase
      .from('community_posts' as any)
      .select('*')
      .eq('channel_id', channelId)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100);
    if (postsLoadError) { setPostsError(true); setLoadingPosts(false); return; }
    setPostsError(false);

    const list = (postsData as any[]) || [];
    if (!list.length) { setPosts([]); setLoadingPosts(false); return; }

    const userIds = [...new Set(list.map(p => p.user_id))];
    const postIds = list.map(p => p.id);

    const [{ data: profiles }, { data: likes }, { data: replies }] = await Promise.all([
      supabase.from('profiles').select('user_id, full_name, email, avatar_url').in('user_id', userIds),
      supabase.from('community_post_likes' as any).select('post_id, user_id').in('post_id', postIds),
      supabase.from('community_replies' as any).select('post_id').in('post_id', postIds),
    ]);

    const profileMap = new Map((profiles || []).map(p => [p.user_id, p]));
    const likesMap = new Map<string, { count: number; mine: boolean }>();
    (likes as any[] || []).forEach(l => {
      const cur = likesMap.get(l.post_id) || { count: 0, mine: false };
      cur.count++;
      if (l.user_id === user?.id) cur.mine = true;
      likesMap.set(l.post_id, cur);
    });
    const repliesCount = new Map<string, number>();
    (replies as any[] || []).forEach(r => repliesCount.set(r.post_id, (repliesCount.get(r.post_id) || 0) + 1));

    setPosts(list.map(p => ({
      ...p,
      profile: profileMap.get(p.user_id) || { full_name: '', email: '', avatar_url: null },
      likes_count: likesMap.get(p.id)?.count || 0,
      user_liked: likesMap.get(p.id)?.mine || false,
      replies_count: repliesCount.get(p.id) || 0,
    })));
    setLoadingPosts(false);
  }, [user?.id]);

  useEffect(() => {
    if (!activeChannel) return;
    loadPosts(activeChannel.id);

    // Realtime subscription
    if (channelRef.current) supabase.removeChannel(channelRef.current);
    const refresh = () => { void loadPosts(activeChannel.id); };
    const ch = supabase.channel(`community-${activeChannel.id}-${secureRandom().toString(36).slice(2)}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'community_posts',
        filter: `channel_id=eq.${activeChannel.id}`,
      }, refresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'community_replies',
      }, refresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'community_post_likes',
      }, refresh)
      .subscribe();
    channelRef.current = ch;
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      supabase.removeChannel(ch);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [activeChannel, loadPosts]);

  // Convites (pergunta da semana, comecos de frase) so preenchem o
  // compositor para o aluno revisar — nada e publicado automaticamente,
  // e rascunho ja escrito nunca e apagado.
  const fillComposer = (starter: string) => {
    if (!newPost.trim()) setNewPost(starter);
    else toast.info('Seu texto foi mantido — é só completar e publicar.');
    document.getElementById('community-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.querySelector<HTMLTextAreaElement>('#community-composer textarea')?.focus();
  };

  const handleSubmit = async () => {
    if (!user || !activeChannel || !newPost.trim()) return;
    if (newPost.length > 2000) { toast.error('Máximo de 2000 caracteres'); return; }
    setSubmitting(true);
    const content = newPost.trim();
    const { data, error } = await supabase.from('community_posts' as any).insert({
      channel_id: activeChannel.id,
      user_id: user.id,
      content,
    } as any).select('id').maybeSingle();
    if (error) toast.error('Erro ao publicar');
    else {
      setNewPost('');
      loadPosts(activeChannel.id);
      toast.success('Publicado!');
      const postId = (data as any)?.id;
      if (postId) notifyMentions({ text: content, authorId: user.id, contextType: 'post', contextId: postId });
    }
    setSubmitting(false);
  };

  const handleDeletePost = async (id: string) => {
    const { error } = await supabase.from('community_posts' as any).delete().eq('id', id);
    if (error) return toast.error('Erro ao excluir');
    setPosts(prev => prev.filter(p => p.id !== id));
    toast.success('Post excluído');
  };

  // Denunciar grava de verdade em community_post_reports: o sucesso só é
  // anunciado depois do insert confirmado. Sem .select() no retorno,
  // porque a leitura da tabela é só da Administração (RLS).
  const handleReport = async (post: Post) => {
    if (!user) {
      toast.error('Faça login para denunciar esta publicação.');
      return;
    }
    if (reportedPostIds.has(post.id)) {
      toast.info('Você já denunciou esta publicação. A moderação vai analisar.');
      return;
    }
    if (reportingPostIds.has(post.id)) return;
    setReportingPostIds(prev => new Set(prev).add(post.id));
    const { error } = await supabase.from('community_post_reports' as any).insert({
      post_id: post.id,
      reporter_id: user.id,
    } as any);
    setReportingPostIds(prev => {
      const next = new Set(prev);
      next.delete(post.id);
      return next;
    });
    if (error) {
      // 23505 = já existe denúncia deste aluno nesta publicação (índice
      // único post+denunciante): estado real, não erro para tentar de novo.
      if ((error as any).code === '23505') {
        setReportedPostIds(prev => new Set(prev).add(post.id));
        toast.info('Você já denunciou esta publicação. A moderação vai analisar.');
        return;
      }
      toast.error('Não foi possível enviar a denúncia agora. Toque em Denunciar para tentar novamente.');
      return;
    }
    setReportedPostIds(prev => new Set(prev).add(post.id));
    toast.success('Denúncia enviada à moderação');
  };

  const handleLike = async (post: Post) => {
    if (!user) return;
    const previous = posts;
    // Otimista: coração responde na hora; erro do servidor desfaz e avisa.
    setPosts(prev => prev.map(p => p.id === post.id ? {
      ...p,
      user_liked: !post.user_liked,
      likes_count: Math.max(0, (post.likes_count || 0) + (post.user_liked ? -1 : 1)),
    } : p));
    const { error } = post.user_liked
      ? await supabase.from('community_post_likes' as any).delete()
          .eq('post_id', post.id).eq('user_id', user.id)
      : await supabase.from('community_post_likes' as any).insert({
          post_id: post.id, user_id: user.id,
        } as any);
    if (error) {
      setPosts(previous);
      toast.error('Não foi possível registrar a curtida agora.');
    }
  };

  const toggleReplies = async (postId: string) => {
    if (openReplies[postId] !== undefined) {
      setOpenReplies(prev => ({ ...prev, [postId]: undefined }));
      return;
    }
    const { data } = await supabase
      .from('community_replies' as any).select('*')
      .eq('post_id', postId).order('created_at', { ascending: true });
    const list = (data as any[]) || [];
    const userIds = [...new Set(list.map(r => r.user_id))];
    const { data: profiles } = await supabase.from('profiles')
      .select('user_id, full_name, email').in('user_id', userIds);
    const profileMap = new Map((profiles || []).map(p => [p.user_id, p]));
    setOpenReplies(prev => ({
      ...prev,
      [postId]: list.map(r => ({ ...r, profile: profileMap.get(r.user_id) || { full_name: '', email: '' } })),
    }));
  };

  const handleReply = async (postId: string) => {
    if (!user) return;
    const text = (replyText[postId] || '').trim();
    if (!text) return;
    if (text.length > 1000) { toast.error('Máximo de 1000 caracteres'); return; }
    const { data, error } = await supabase.from('community_replies' as any).insert({
      post_id: postId, user_id: user.id, content: text,
    } as any).select('id').maybeSingle();
    if (error) return toast.error('Erro ao responder');
    setReplyText(prev => ({ ...prev, [postId]: '' }));
    setPosts(prev => prev.map(p => p.id === postId ? { ...p, replies_count: (p.replies_count || 0) + 1 } : p));
    const replyId = (data as any)?.id;
    if (replyId) notifyMentions({ text, authorId: user.id, contextType: 'reply', contextId: replyId });
    toggleReplies(postId); // close
    setTimeout(() => toggleReplies(postId), 50); // reopen with fresh data
  };

  return (
    <div className="min-h-dvh bg-background">
      <div className="container mx-auto px-3 sm:px-4 py-4 max-w-7xl">
        <div className="mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h1 className="font-display text-2xl">Comunidade</h1>
          <span className="text-xs text-muted-foreground ml-auto hidden sm:inline">
            Converse com sua turma
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)] gap-4">
          {/* Channels sidebar */}
          <aside className={cn(
            "lg:block",
            showChannels ? "block" : "hidden",
          )}>
            <Card className="p-3 sticky top-20">
              <p className="text-[10px] font-mono-label uppercase text-muted-foreground tracking-wider mb-2 px-2">
                Canais
              </p>
              <div className="space-y-1">
                {loadingChannels && channels.length === 0 && (
                  <p className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    Carregando canais…
                  </p>
                )}
                {channels.map(ch => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={activeChannel?.id === ch.id}
                    aria-label={`Canal ${ch.name}`}
                    onClick={() => { setActiveChannel(ch); setShowChannels(false); }}
                    className={cn(
                      "w-full flex items-center gap-2 px-2 py-2 rounded-lg text-sm transition-colors text-left",
                      activeChannel?.id === ch.id
                        ? "bg-primary/15 text-primary font-semibold"
                        : "hover:bg-secondary/60 text-foreground/80"
                    )}
                  >
                    <span aria-hidden="true" className="text-base">{ch.icon}</span>
                    <span className="truncate">{ch.name}</span>
                    {ch.is_general && (
                      <span className="ml-auto text-[9px] bg-primary/20 text-primary px-1.5 rounded">GERAL</span>
                    )}
                  </button>
                ))}
              </div>
            </Card>
          </aside>

          {/* Feed */}
          <main className={cn(showChannels ? "hidden lg:block" : "block")}>
            {/* Mobile: chip bar de canais (sempre visível) */}
            <div className="lg:hidden mb-3 -mx-1 overflow-x-auto scrollbar-none">
              <div className="flex gap-1.5 px-1 pb-1 min-w-max">
                {loadingChannels && channels.length === 0 && (
                  <span className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground">
                    <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    Carregando canais…
                  </span>
                )}
                {channels.map(ch => (
                  <button
                    key={ch.id}
                    type="button"
                    aria-pressed={activeChannel?.id === ch.id}
                    aria-label={`Canal ${ch.name}`}
                    onClick={() => setActiveChannel(ch)}
                    className={cn(
                      "shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-colors border",
                      activeChannel?.id === ch.id
                        ? "bg-primary text-primary-foreground border-primary font-semibold"
                        : "bg-secondary/40 border-border/40 text-foreground/80 hover:bg-secondary"
                    )}
                  >
                    <span aria-hidden="true">{ch.icon}</span>
                    <span>{ch.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {activeChannel && (
              <Card className="p-4 mb-4">
                <div className="flex items-center gap-2 mb-1">
                  <span aria-hidden="true" className="text-xl">{activeChannel.icon}</span>
                  <h2 className="font-display text-lg">{activeChannel.name}</h2>
                </div>
                {activeChannel.description && (
                  <p className="text-xs text-muted-foreground">{activeChannel.description}</p>
                )}
              </Card>
            )}

            {!activeChannel && (
              <Card className="p-6 mb-4 text-center text-sm text-muted-foreground">
                {loadingChannels ? (
                  <p role="status" aria-live="polite" className="flex items-center justify-center gap-2">
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                    Carregando canais…
                  </p>
                ) : channelsError ? (
                  <>
                    <p>Não foi possível carregar os canais agora.</p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-4"
                      disabled={loadingChannels}
                      onClick={() => void loadChannels()}
                    >
                      Tentar novamente
                    </Button>
                  </>
                ) : (
                  <p>Nenhum canal de comunidade disponível no momento. Volte mais tarde para participar.</p>
                )}
              </Card>
            )}
            {/* Comunidade viva com dado real: desafio de janeiro com
                ranking só de participantes e convite pra quem está
                há dias sem estudar. Nada é postado em nome de
                ninguém; os botões só levam a ações reais. */}
            {user && (
              <div className="mb-4">
                <DesafioJaneiroCard variant="comunidade" />
              </div>
            )}
            {user && activeChannel && (
              <ConviteVoltaCard
                onAnswerWeekly={() => fillComposer(weeklyCommunityPrompt().starter)}
              />
            )}
            {/* Pergunta da semana da Ella: motivo semanal pra voltar.
                Nada é publicado automaticamente — o botão só preenche
                o compositor para o aluno revisar. */}
            {user && activeChannel && (
              <Card className="p-4 mb-4 border-primary/30">
                <div className="flex items-start gap-3">
                  <img
                    src={getEllaAvatarUrl()}
                    alt="Ella Ribeiro"
                    className="h-10 w-10 shrink-0 rounded-full object-cover"
                    loading="lazy"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-primary">Pergunta da semana da Ella</p>
                    <p className="mt-1 text-sm font-medium">{weeklyCommunityPrompt().question}</p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3 gap-1.5"
                      aria-label={`Responder à pergunta da semana: ${weeklyCommunityPrompt().question}`}
                      onClick={() => fillComposer(weeklyCommunityPrompt().starter)}
                    >
                      <PenLine className="h-3.5 w-3.5" /> Responder
                    </Button>
                  </div>
                </div>
              </Card>
            )}
            {/* New post */}
            {user && activeChannel && (
              <Card id="community-composer" className="p-3 mb-4 border-primary/30 bg-primary/5">
                <p className="text-[10px] font-mono-label uppercase text-primary mb-2 tracking-wider flex items-center gap-1.5">
                  <PenLine className="h-3 w-3" strokeWidth={1.75} />
                  Escreva sua mensagem
                </p>
                <MentionTextarea
                  value={newPost}
                  onChange={setNewPost}
                  placeholder={`Compartilhe algo, tire dúvidas em #${activeChannel.name}... use @ para mencionar`}
                  className="min-h-[80px] text-sm bg-background border border-border/50 resize-none"
                  maxLength={2000}
                />
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/30">
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {newPost.length}/2000 · use <span className="text-primary">@</span> para mencionar
                  </span>
                  <Button size="sm" disabled={!newPost.trim() || submitting} onClick={handleSubmit} className="gap-1.5">
                    {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                    Publicar
                  </Button>
                </div>
              </Card>
            )}
            {!user && activeChannel && (
              <Card className="p-4 mb-4 text-center text-xs text-muted-foreground">
                Faça login para participar da conversa.
              </Card>
            )}

            {/* Posts list */}
            {loadingPosts ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : postsError && activeChannel ? (
              <Card className="p-8 text-center">
                <MessageCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
                <p className="text-sm font-medium">Não foi possível carregar as publicações deste canal agora.</p>
                <p className="mt-1 text-sm text-muted-foreground">Isso não quer dizer que o canal esteja vazio — tente novamente.</p>
                <Button size="sm" variant="outline" className="mt-4" onClick={() => loadPosts(activeChannel.id)}>
                  Tentar novamente
                </Button>
              </Card>
            ) : posts.length === 0 && activeChannel ? (
              <Card className="p-8 text-center">
                <MessageCircle className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
                <p className="text-sm font-medium">
                  {communityChannelEmptyState(activeChannel.slug).title}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Nenhuma publicação ainda em {activeChannel.name}. A primeira pode ser a sua — escolha um começo ou escreva do seu jeito no compositor acima.
                </p>
                {user && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {communityChannelEmptyState(activeChannel.slug).starters.map((starter) => (
                      <Button
                        key={starter}
                        size="sm"
                        variant="outline"
                        className="gap-1.5"
                        aria-label={`Começar publicação com: ${starter.trim()}`}
                        onClick={() => fillComposer(starter)}
                      >
                        <PenLine className="h-3.5 w-3.5" /> {starter.trim()}…
                      </Button>
                    ))}
                  </div>
                )}
              </Card>
            ) : (
              <div className="space-y-3">
                {posts.map(post => (
                  <PostCard
                    key={post.id}
                    post={post}
                    isOwner={user?.id === post.user_id}
                    isAdmin={false}
                    onLike={() => handleLike(post)}
                    reported={reportedPostIds.has(post.id)}
                    reporting={reportingPostIds.has(post.id)}
                    onReport={() => handleReport(post)}
                    onToggleReplies={() => toggleReplies(post.id)}
                    onDelete={() => handleDeletePost(post.id)}
                    repliesOpen={openReplies[post.id] !== undefined}
                    repliesNode={
                      openReplies[post.id] !== undefined && (
                        <div className="mt-3 pt-3 border-t border-border/30 space-y-2">
                          {(openReplies[post.id]?.length ?? 0) === 0 && (
                            <p className="text-xs text-muted-foreground">
                              Nenhuma resposta ainda. Seja a primeira pessoa a responder e ajudar a turma.
                            </p>
                          )}
                          {openReplies[post.id]?.map(reply => (
                            <div key={reply.id} className="flex gap-2 p-2 rounded-lg bg-secondary/30">
                              <Avatar className="h-6 w-6 shrink-0">
                                <AvatarFallback className="text-[9px] bg-primary/10 text-primary">
                                  {getInitials(reply.profile?.full_name || '', reply.profile?.email || '')}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold truncate">
                                    {reply.profile?.full_name || reply.profile?.email?.split('@')[0] || 'Aluno'}
                                  </span>
                                  <span className="text-[9px] text-muted-foreground">{formatTime(reply.created_at)}</span>
                                </div>
                                <MentionContent className="text-xs text-foreground/80 whitespace-pre-line break-words block">{reply.content}</MentionContent>
                              </div>
                            </div>
                          ))}
                          {user && (
                            <div className="flex gap-2 items-end pt-1">
                              <div className="flex-1">
                                <MentionTextarea
                                  value={replyText[post.id] || ''}
                                  onChange={(v) => setReplyText(prev => ({ ...prev, [post.id]: v }))}
                                  placeholder="Responder... use @ para mencionar"
                                  className="min-h-[36px] text-xs resize-none"
                                  maxLength={1000}
                                  onSubmitShortcut={() => handleReply(post.id)}
                                />
                              </div>
                              <Button size="icon" className="h-9 w-9" aria-label="Enviar resposta" onClick={() => handleReply(post.id)}>
                                <Send className="h-3 w-3" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )
                    }
                  />
                ))}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// PostCard com long-press → bottom sheet
// ─────────────────────────────────────────────
interface PostCardProps {
  post: Post;
  isOwner: boolean;
  isAdmin: boolean;
  onLike: () => void;
  reported: boolean;
  reporting: boolean;
  onReport: () => void;
  onToggleReplies: () => void;
  onDelete: () => void;
  repliesOpen: boolean;
  repliesNode: React.ReactNode;
}

function PostCard({ post, isOwner, isAdmin, onLike, reported, reporting, onReport, onToggleReplies, onDelete, repliesOpen, repliesNode }: PostCardProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const longPress = useLongPress(() => setSheetOpen(true));

  const shareUrl = `${window.location.origin}/comunidade#post-${post.id}`;
  const authorLabel = post.profile?.full_name || post.profile?.email?.split('@')[0] || 'Post';

  const actions: ActionItem[] = [
    { id: 'reply', label: 'Responder', icon: Reply, variant: 'primary', onSelect: onToggleReplies },
    {
      id: 'like',
      label: post.user_liked ? 'Descurtir' : 'Curtir',
      icon: Heart,
      onSelect: onLike,
    },
    {
      id: 'share',
      label: 'Compartilhar',
      icon: Share2,
      onSelect: async () => {
        try {
          if (navigator.share) await navigator.share({ title: 'Post da comunidade', text: post.content.slice(0, 100), url: shareUrl });
          else { await navigator.clipboard.writeText(shareUrl); toast.success('Link copiado'); }
        } catch { /* cancelado */ }
      },
    },
    {
      id: 'copy-link',
      label: 'Copiar link',
      icon: Link2,
      onSelect: async () => {
        await navigator.clipboard.writeText(shareUrl);
        toast.success('Link copiado');
      },
    },
    {
      id: 'copy-text',
      label: 'Copiar texto',
      icon: Copy,
      onSelect: async () => {
        await navigator.clipboard.writeText(post.content);
        toast.success('Texto copiado');
      },
    },
    ...(!isOwner ? [{
      id: 'report',
      label: reported ? 'Denúncia enviada' : reporting ? 'Enviando denúncia…' : 'Denunciar',
      description: reported
        ? 'A moderação já recebeu sua denúncia'
        : 'Avisar moderação sobre conteúdo impróprio',
      icon: Flag,
      onSelect: onReport,
    } as ActionItem] : []),
    ...((isOwner || isAdmin) ? [{
      id: 'delete',
      label: 'Excluir post',
      icon: Trash2,
      variant: 'destructive' as const,
      onSelect: onDelete,
    } as ActionItem] : []),
  ];

  return (
    <ActionSheet
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      title="Ações do post"
      description={authorLabel}
      actions={actions}
      trigger={
        <Card
          className="p-4 cursor-pointer select-none"
          onTouchStart={longPress.onTouchStart}
          onTouchEnd={longPress.onTouchEnd}
          onTouchMove={longPress.onTouchMove}
          onTouchCancel={longPress.onTouchCancel}
          onContextMenu={longPress.onContextMenu}
        >
          {post.pinned && (
            <div className="flex items-center gap-1 mb-2 text-[10px] font-mono-label uppercase text-primary">
              <Pin className="h-3 w-3" /> Fixado
            </div>
          )}
          <div className="flex gap-3">
            <Avatar className="h-9 w-9 shrink-0">
              <AvatarFallback className="text-xs bg-primary/10 text-primary font-semibold">
                {getInitials(post.profile?.full_name || '', post.profile?.email || '')}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-sm font-semibold truncate">{authorLabel}</span>
                <span className="text-[10px] text-muted-foreground">{formatTime(post.created_at)}</span>
              </div>
              <MentionContent className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line break-words block">
                {post.content}
              </MentionContent>

              <div className="flex items-center gap-1 mt-3" onClick={(e) => e.stopPropagation()}>
                <Button
                  size="sm" variant="ghost" className="h-9 min-w-11 px-2.5 gap-1.5 text-xs"
                  aria-pressed={!!post.user_liked}
                  aria-label={`${post.user_liked ? 'Descurtir' : 'Curtir'} publicação de ${authorLabel} (${post.likes_count || 0} curtidas)`}
                  onClick={(e) => { e.stopPropagation(); if (longPress.wasLongPress()) return; onLike(); }}
                >
                  <Heart aria-hidden="true" className={cn("h-3.5 w-3.5", post.user_liked && "fill-destructive text-destructive")} />
                  {post.likes_count || 0}
                </Button>
                <Button
                  size="sm" variant="ghost" className="h-9 min-w-11 px-2.5 gap-1.5 text-xs"
                  aria-expanded={repliesOpen}
                  aria-label={`${repliesOpen ? 'Ocultar' : 'Ver'} respostas da publicação de ${authorLabel} (${post.replies_count || 0} respostas)`}
                  onClick={(e) => { e.stopPropagation(); if (longPress.wasLongPress()) return; onToggleReplies(); }}
                >
                  <MessageCircle aria-hidden="true" className="h-3.5 w-3.5" />
                  {post.replies_count || 0}
                </Button>
                <span className="ml-auto text-[10px] text-muted-foreground/60 hidden sm:inline">
                  Mantenha pressionado para mais
                </span>
              </div>

              {repliesNode}
            </div>
          </div>
        </Card>
      }
    />
  );
}

