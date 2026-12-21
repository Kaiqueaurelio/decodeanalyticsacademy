import { untypedSupabase } from '@/lib/untyped-supabase';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, FileText, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type NotebookPageRow = { id: string; notebook_id: string; title: string; created_at?: string; updated_at?: string; [key: string]: unknown };
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { NotionBlockEditor, BlockData } from '@/components/notion/NotionBlockEditor';
import { toast } from 'sonner';
import { GlitchLoader } from '@/components/GlitchLoader';

export default function NotebookPage() {
  const { notebookId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [pages, setPages] = useState<NotebookPageRow[]>([]);
  const [currentPageId, setCurrentPageId] = useState<string | null>(null);
  const [pageBlocks, setPageBlocks] = useState<BlockData[]>([]);
  const [saving, setSaving] = useState(false);
  const [notebookTitle, setNotebookTitle] = useState('');

  useEffect(() => {
    if (!notebookId || !user) return;
    fetchNotebookData();
  }, [notebookId, user]);

  const fetchNotebookData = async () => {
    setLoading(true);
    const { data: notebook } = await untypedSupabase
      .from('notebooks')
      .select('title')
      .eq('id', notebookId)
      .single();
    
    if (notebook) setNotebookTitle(notebook.title);

    const { data: pagesData } = await untypedSupabase
      .from('notebook_pages')
      .select('*')
      .eq('notebook_id', notebookId)
      .order('position', { ascending: true });

    if (pagesData) {
      setPages(pagesData);
      if (pagesData.length > 0 && !currentPageId) {
        setCurrentPageId(pagesData[0].id);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    if (currentPageId) {
      fetchPageContent(currentPageId);
    }
  }, [currentPageId]);

  const fetchPageContent = async (pageId: string) => {
    const { data: contents } = await untypedSupabase
      .from('notebook_page_contents')
      .select('*')
      .eq('page_id', pageId)
      .order('position', { ascending: true });

    if (contents) {
      setPageBlocks(contents.map(c => ({
        id: c.id,
        type: c.type as BlockData['type'],
        content: c.content as BlockData['content']
      })));
    } else {
      setPageBlocks([]);
    }
  };

  const createPage = async () => {
    if (!notebookId) return;
    const { data: newPage, error } = await untypedSupabase
      .from('notebook_pages')
      .insert({
        notebook_id: notebookId,
        title: 'Nova Página',
        position: pages.length
      })
      .select()
      .single();

    if (error) {
      toast.error('Erro ao criar página');
      return;
    }
    if (newPage) {
      setPages([...pages, newPage]);
      setCurrentPageId(newPage.id);
      toast.success('Página criada');
    }
  };

  const saveContent = async () => {
    if (!currentPageId) return;
    setSaving(true);
    try {
      const { error: deleteError } = await untypedSupabase.from('notebook_page_contents').delete().eq('page_id', currentPageId);
      if (deleteError) throw deleteError;
      
      const toInsert = pageBlocks.map((b, idx) => ({
        page_id: currentPageId,
        type: b.type,
        content: b.content,
        position: idx
      }));

      if (toInsert.length > 0) {
        const { error: insertError } = await untypedSupabase.from('notebook_page_contents').insert(toInsert);
        if (insertError) throw insertError;
      }
      toast.success('Alterações salvas');
    } catch (e) {
      toast.error('Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="h-screen flex items-center justify-center"><GlitchLoader text="Abrindo Caderno..." /></div>;

  const activePage = pages.find(p => p.id === currentPageId);

  return (
    <div className="min-h-dvh bg-background pb-20">
      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-4 px-2 py-4 min-[400px]:px-4 sm:py-8 md:flex-row md:gap-6">
        {/* Sidebar */}
        <aside className="w-full min-w-0 space-y-4 md:w-64 md:shrink-0 md:space-y-6">
          <Button 
            variant="ghost" 
            className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Button>

          <div className="space-y-2">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60">Páginas</h3>
              <Button variant="ghost" size="icon" className="h-5 w-5" aria-label="Nova página" title="Nova página" onClick={createPage}><Plus className="h-3 w-3" /></Button>
            </div>
            <div className="space-y-1">
              {pages.map(page => (
                <button
                  key={page.id}
                  onClick={() => setCurrentPageId(page.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${
                    currentPageId === page.id ? 'bg-primary/10 text-primary border border-primary/20' : 'text-muted-foreground hover:bg-accent/5'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="truncate">{page.title}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Editor Area */}
        <main className="min-w-0 flex-1 overflow-hidden rounded-3xl border border-border/40 bg-card/20 backdrop-blur-md min-h-[70vh]">
          {activePage ? (
            <div className="space-y-6 p-4 min-[400px]:p-6 sm:p-12 sm:space-y-8">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/40 pb-6">
                <div className="space-y-2">
                  <h1 className="font-display text-2xl font-black tracking-tight min-[400px]:text-4xl">{activePage.title}</h1>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">Caderno: {notebookTitle}</p>
                </div>
                <div className="flex gap-2">
                  <Button onClick={saveContent} disabled={saving} className="gap-2 shadow-xl shadow-primary/20">
                    <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar'}
                  </Button>
                </div>
              </header>

              <div className="prose prose-invert min-w-0 max-w-none">
                <NotionBlockEditor 
                  blocks={pageBlocks} 
                  onChange={setPageBlocks} 
                />
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-12 text-center">
              <FileText className="h-12 w-12 mb-4 opacity-20" />
              <p className="font-semibold">Nenhuma página selecionada</p>
              <Button variant="outline" size="sm" onClick={createPage} className="mt-4">Criar primeira página</Button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
