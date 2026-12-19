import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { dedupeByMaterialName, duplicateMaterialLinkIds, materialDedupeKey } from '@/lib/material-dedupe';
import {
  Plus, Trash2, FileText, Image, Video, Music, Presentation, File, Link as LinkIcon, FileSpreadsheet, Search, Paperclip, Wand2, Loader2, Headphones, FileUp
} from 'lucide-react';
import { autoLinkApostila } from '@/lib/auto-link-materials';
import { ManualLinkMaterialsDialog } from '@/components/ManualLinkMaterialsDialog';
import { toast } from 'sonner';

interface Props {
  apostilaId: string;
  apostilaTitle: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  triggerLabel?: string;
}

interface LinkedMaterial {
  id: string;
  sort_order: number;
  material: {
    id: string;
    title: string;
    type: string;
    file_url: string | null;
    description: string | null;
  };
}

const TYPE_ICONS: Record<string, any> = {
  pdf: FileText, image: Image, video: Video, audio: Music,
  powerpoint: Presentation, word: FileText, excel: FileSpreadsheet,
  link: LinkIcon, gif: Image, other: File, exam: FileText,
};

export function ApostilaMaterialsManager({ apostilaId, apostilaTitle, open: openProp, onOpenChange, hideTrigger, triggerLabel = 'Materiais' }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = (v: boolean) => {
    if (onOpenChange) onOpenChange(v);
    else setInternalOpen(v);
  };
  const [linked, setLinked] = useState<LinkedMaterial[]>([]);
  // Contagem do botão: null = ainda não consultou. Antes o botão mostrava
  // "Materiais (0)" sempre, porque a lista só carregava ao abrir o diálogo —
  // mesmo com arquivos vinculados (e 103 materiais no acervo).
  const [linkedCount, setLinkedCount] = useState<number | null>(null);
  const [allMaterials, setAllMaterials] = useState<{ id: string; title: string; type: string; file_url: string | null; description: string | null }[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [autoLinking, setAutoLinking] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [uploadingType, setUploadingType] = useState<'audio' | 'image' | 'document' | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const { user } = useAuth();

  const load = async () => {
    setLoading(true);
    const [{ data: links }, { data: mats }] = await Promise.all([
      supabase.from('apostila_materials').select('id, sort_order, material_id').eq('apostila_id', apostilaId).order('sort_order'),
      supabase.from('materials').select('id, title, type, file_url, description').order('created_at', { ascending: false }),
    ]);

    const matMap = new Map((mats || []).map(m => [m.id, m]));
    const linkedItems: LinkedMaterial[] = (links || [])
      .map(l => {
        const mat = matMap.get((l as any).material_id);
        if (!mat) return null;
        return { id: l.id, sort_order: l.sort_order, material: mat };
      })
      .filter(Boolean) as LinkedMaterial[];

    const duplicateLinkIds = duplicateMaterialLinkIds(linkedItems, (item) => item.material);
    if (duplicateLinkIds.length > 0) {
      await supabase.from('apostila_materials').delete().in('id', duplicateLinkIds);
      toast.success(`${duplicateLinkIds.length} material(is) duplicado(s) removido(s).`);
    }

    const cleanLinkedItems = dedupeByMaterialName(linkedItems, (item) => item.material);
    setLinked(cleanLinkedItems);
    setLinkedCount(cleanLinkedItems.length);
    setAllMaterials(dedupeByMaterialName(mats || [], (material) => material));
    setLoading(false);
  };

  useEffect(() => { if (open) load(); }, [open, apostilaId]);

  // Contagem leve ao montar (só vínculos desta apostila, deduplicada pelo
  // mesmo critério do diálogo) para o botão nunca exibir zero falso.
  useEffect(() => {
    if (hideTrigger) return;
    let cancelled = false;
    (async () => {
      const { data: links, error } = await supabase
        .from('apostila_materials').select('material_id').eq('apostila_id', apostilaId);
      if (cancelled || error) return;
      const ids = [...new Set((links || []).map((l: any) => l.material_id).filter(Boolean))];
      if (ids.length === 0) { setLinkedCount(0); return; }
      const { data: mats, error: matsError } = await supabase
        .from('materials').select('id, title').in('id', ids);
      if (cancelled || matsError) return;
      setLinkedCount(dedupeByMaterialName(mats || [], (m) => m).length);
    })();
    return () => { cancelled = true; };
  }, [apostilaId, hideTrigger]);

  const linkedKeys = new Set(linked.map(l => materialDedupeKey(l.material)));
  const available = allMaterials.filter(m => !linkedKeys.has(materialDedupeKey(m)) && (!search.trim() || m.title.toLowerCase().includes(search.toLowerCase())));

  const addMaterial = async (materialId: string) => {
    const material = allMaterials.find((m) => m.id === materialId);
    if (material && linkedKeys.has(materialDedupeKey(material))) {
      toast.info('Esse material já está vinculado nesta apostila.');
      return;
    }

    const maxOrder = linked.length > 0 ? Math.max(...linked.map(l => l.sort_order)) + 1 : 0;
    const { error } = await supabase.from('apostila_materials').insert({
      apostila_id: apostilaId, material_id: materialId, sort_order: maxOrder,
    });
    if (error) { toast.error('Erro ao vincular'); return; }
    toast.success('Material vinculado!');
    load();
  };

  const handleAutoLink = async () => {
    setAutoLinking(true);
    try {
      const result = await autoLinkApostila(apostilaId);
      if (result.linked > 0) {
        toast.success(`${result.linked} material(is) vinculado(s) automaticamente!`);
        load();
      } else {
        toast.info('Nenhum match automático. Abrindo seleção manual...');
        setManualOpen(true);
      }
    } catch {
      toast.error('Erro ao auto-vincular.');
    } finally {
      setAutoLinking(false);
    }
  };

  const removeMaterial = async (linkId: string) => {
    await supabase.from('apostila_materials').delete().eq('id', linkId);
    toast.success('Material removido');
    load();
  };

  const handleUpload = async (file: File, requestedType: 'audio' | 'image' | 'document') => {
    if (!user) { toast.error('Sessão expirada'); return; }
    if (file.size > 100 * 1024 * 1024) { toast.error('Arquivo acima de 100MB.'); return; }

    setUploadingType(requestedType);
    const tId = toast.loading(`Subindo ${file.name}...`);
    try {
      const title = file.name.replace(/\.[^.]+$/, '');
      const newKey = materialDedupeKey({ title });
      if (linkedKeys.has(newKey)) {
        toast.info(`"${title}" já está vinculado nesta apostila.`, { id: tId });
        return;
      }

      const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
      const type = requestedType === 'audio'
        ? 'audio'
        : requestedType === 'image'
          ? 'image'
          : ext === 'pdf'
            ? 'pdf'
            : ext === 'docx'
              ? 'word'
              : 'other';
      const path = `materials/${apostilaId}/${crypto.randomUUID()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('materials').upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;

      const { data: mat, error: insErr } = await supabase.from('materials').insert({
        title, type, file_path: path, created_by: user.id, created_at: new Date().toISOString(),
      } as any).select().single();
      if (insErr) throw insErr;

      const maxOrder = linked.length > 0 ? Math.max(...linked.map((l) => l.sort_order)) + 1 : 0;
      const { error: linkErr } = await supabase.from('apostila_materials').insert({
        apostila_id: apostilaId, material_id: (mat as any).id, sort_order: maxOrder,
      });
      if (linkErr) throw linkErr;

      toast.success(`Arquivo "${title}" vinculado à apostila!`, { id: tId });
      load();
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao subir arquivo', { id: tId });
    } finally {
      setUploadingType(null);
      if (audioInputRef.current) audioInputRef.current.value = '';
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (documentInputRef.current) documentInputRef.current.value = '';
    }
  };

  return (
    <>
      {!hideTrigger && (
        <Button size="sm" variant="outline" className="text-xs gap-1.5" onClick={() => setOpen(true)}>
          <Paperclip className="h-3 w-3" /> {triggerLabel} ({linkedCount === null ? '…' : linkedCount})
        </Button>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle className="text-base truncate">
              <Paperclip className="inline h-4 w-4 mr-1.5 text-primary" />
              Materiais: {apostilaTitle}
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-3 mb-4">
            <button
              type="button"
              onClick={() => audioInputRef.current?.click()}
              disabled={uploadingType !== null}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-all group disabled:opacity-50"
            >
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center transition-transform group-hover:scale-110">
                {uploadingType === 'audio' ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <Headphones className="h-5 w-5 text-primary" />}
              </div>
              <div className="text-center">
                <p className="text-[11px] font-bold text-foreground">Gravação</p>
                <p className="text-[9px] text-muted-foreground">Subir Áudio</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              disabled={uploadingType !== null}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-primary/20 bg-primary/5 hover:bg-primary/10 transition-all group disabled:opacity-50"
            >
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center transition-transform group-hover:scale-110">
                {uploadingType === 'image' ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : <Image className="h-5 w-5 text-primary" />}
              </div>
              <div className="text-center">
                <p className="text-[11px] font-bold text-foreground">Imagem</p>
                <p className="text-[9px] text-muted-foreground">Adicionar imagem</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => documentInputRef.current?.click()}
              disabled={uploadingType !== null}
              className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-accent/20 bg-accent/5 hover:bg-accent/10 transition-all group"
            >
              <div className="h-10 w-10 rounded-full bg-accent/10 flex items-center justify-center transition-transform group-hover:scale-110">
                <FileUp className="h-5 w-5 text-accent-foreground" />
              </div>
              <div className="text-center">
                <p className="text-[11px] font-bold text-foreground">Documento</p>
                <p className="text-[9px] text-muted-foreground">PDF, EPUB, DOCX</p>
              </div>
            </button>
          </div>
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f, 'audio'); }}
          />
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*,.png,.jpg,.jpeg,.webp,.gif"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f, 'image'); }}
          />
          <input
            ref={documentInputRef}
            type="file"
            accept="application/pdf,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f, 'document'); }}
          />

          <div className="grid grid-cols-2 gap-2 mb-2">
            <Button size="sm" variant="outline" className="text-xs gap-1.5" onClick={handleAutoLink} disabled={autoLinking}>
              {autoLinking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
              Auto-vincular
            </Button>
            <Button size="sm" variant="outline" className="text-xs gap-1.5" onClick={() => setManualOpen(true)}>
              <Search className="h-3 w-3" /> Escolher
            </Button>
          </div>

          <div className="space-y-2 mb-4">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Vinculados ({linked.length})</p>
            {loading ? (
              <div className="flex justify-center py-4"><Loader2 className="h-4 w-4 animate-spin text-primary" /></div>
            ) : linked.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3 text-center">Nenhum material vinculado.</p>
            ) : (
              <div className="space-y-1.5">
                {linked.map(l => {
                  const Icon = TYPE_ICONS[l.material.type] || File;
                  return (
                    <div key={l.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/50">
                      <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="text-xs flex-1 truncate">{l.material.title}</span>
                      <span className="text-[9px] text-muted-foreground uppercase">{l.material.type}</span>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive shrink-0" onClick={() => removeMaterial(l.id)}>
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2 flex-1 min-h-0">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Adicionar Material</p>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar materiais..." className="pl-8 h-8 text-xs" />
            </div>
            <ScrollArea className="flex-1 max-h-[40vh]">
              <div className="space-y-1">
                {available.map(m => {
                  const Icon = TYPE_ICONS[m.type] || File;
                  return (
                    <button
                      key={m.id}
                      onClick={() => addMaterial(m.id)}
                      className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors text-left"
                    >
                      <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-xs flex-1 truncate">{m.title}</span>
                      <span className="text-[9px] text-muted-foreground uppercase">{m.type}</span>
                      <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
                    </button>
                  );
                })}
                {available.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    {search ? 'Nenhum material encontrado.' : 'Todos os materiais já estão vinculados.'}
                  </p>
                )}
              </div>
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>

      <ManualLinkMaterialsDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        apostilaId={apostilaId}
        onLinked={load}
      />
    </>
  );
}
