import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Loader2, BookPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SEMESTER_OPTIONS, guessSemesterFromCategory } from '@/lib/subject-semester-map';
import { confirmCreatedApostila } from '@/lib/apostila-persistence';
import { IMPORT_ACCEPT, readImportedApostila, type ImportedApostila } from '@/lib/apostila-import';

interface QuickCreateApostilaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
  initialCategory?: string;
  initialSemester?: string;
}


export function QuickCreateApostilaDialog({ 
  open, 
  onOpenChange, 
  onCreated,
  initialCategory,
  initialSemester
}: QuickCreateApostilaDialogProps) {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [semester, setSemester] = useState<string>(initialSemester || '1');
  const [category, setCategory] = useState(initialCategory || 'Computação');
  const [template, setTemplate] = useState<'blank' | 'template' | 'import'>('blank');
  const [imported, setImported] = useState<ImportedApostila | null>(null);
  const [importFileName, setImportFileName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = await readImportedApostila(file);
      setImported(parsed);
      setImportFileName(file.name);
      setTemplate('import');
      if (!title.trim()) setTitle(parsed.title);
      toast.success(`Conteúdo importado: ${parsed.content.length.toLocaleString('pt-BR')} caracteres.`);
    } catch (error: any) {
      setImported(null);
      setImportFileName('');
      toast.error(error?.message || 'Não foi possível importar o arquivo.');
    }
  };

  // Sincroniza estados iniciais quando o modal abre
  React.useEffect(() => {
    if (open) {
      if (initialCategory) setCategory(initialCategory);
      if (initialSemester) setSemester(initialSemester);
    }
  }, [open, initialCategory, initialSemester]);

  const reset = () => {
    setTitle('');
    setDescription('');
    setSemester(initialSemester || '1');
    setCategory(initialCategory || 'Computação');
    setTemplate('blank');
    setImported(null);
    setImportFileName('');
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      toast.error('Informe o nome do caderno.');
      return;
    }

    if (title.length > 100) {
      toast.error('O nome deve ter no máximo 100 caracteres.');
      return;
    }

    if (template === 'import' && !imported) {
      toast.error('Escolha um arquivo .md, .txt, .html ou .json para importar.');
      return;
    }

    setLoading(true);
    try {
      const initialContent = template === 'import' && imported
        ? imported.content
        : template === 'template'
          ? '# ' + title.trim() + '\n\nComece a escrever aqui...'
          : '';
      const { data, error } = await supabase
        .from('apostilas')
        .insert({
          title: title.trim(),
          category: category.trim(),
          // ENEM (0) e Grade Livre não têm semestre: o banco exige 1–12 ou nulo.
          semester: semester === 'none' || semester === '0' ? null : parseInt(semester),
          published: false,
          status: 'bloqueada',
          content: initialContent,
        })
        .select('id')
        .single();

      if (error) throw error;

      const confirmation = await confirmCreatedApostila({
        id: data.id,
        title: title.trim(),
        content: initialContent,
      });
      if (confirmation.error) throw confirmation.error;

      toast.success('✓ Caderno criado com sucesso');
      onOpenChange(false);
      reset();
      if (onCreated) onCreated();

      
      // Pequeno delay para o modal fechar suavemente
      setTimeout(() => {
        navigate(`/admin/apostilas/${data.id}`);
      }, 100);
      
    } catch (error: any) {
      console.error(error);
      toast.error('Erro ao criar caderno: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) reset(); }}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookPlus className="h-5 w-5 text-emerald-500" />
            Novo Caderno
          </DialogTitle>
          <DialogDescription>
            Crie um novo material acadêmico rapidamente para {category}.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="title" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Nome</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ex: Métodos Numéricos"
              className="bg-background/50 border-primary/20 focus:border-primary transition-all"
              autoFocus
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="desc" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Descrição (opcional)</Label>
            <Input
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Breve descrição do conteúdo"
              className="bg-background/50 border-primary/20 focus:border-primary transition-all"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Semestre</Label>
              <Select 
                value={semester === null ? 'none' : semester.toString()} 
                onValueChange={(v) => setSemester(v)}
              >
                <SelectTrigger className="bg-background/50 border-primary/20">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Grade Livre</SelectItem>
                  {SEMESTER_OPTIONS.map(s => (
                    <SelectItem key={s} value={s.toString()}>
                      {s === 0 ? 'ENEM' : `${s}º Semestre`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Categoria / Matéria</Label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="ex: Cálculo I"
                className="bg-background/50 border-primary/20 focus:border-primary transition-all h-10"
              />
            </div>
          </div>

          <div className="grid gap-2 pt-2">
            <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Template</Label>
            <RadioGroup value={template} onValueChange={(v: any) => setTemplate(v)} className="grid grid-cols-1 gap-2">
              <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => setTemplate('blank')}>
                <RadioGroupItem value="blank" id="blank" />
                <Label htmlFor="blank" className="flex-1 cursor-pointer text-sm font-medium">Em branco</Label>
              </div>
              <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => setTemplate('template')}>
                <RadioGroupItem value="template" id="template" />
                <Label htmlFor="template" className="flex-1 cursor-pointer text-sm font-medium">Usar template padrão</Label>
              </div>
              <div className="flex items-center space-x-2 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors cursor-pointer" onClick={() => setTemplate('import')}>
                <RadioGroupItem value="import" id="import" />
                <Label htmlFor="import" className="flex-1 cursor-pointer text-sm font-medium">Importar conteúdo</Label>
              </div>
            </RadioGroup>
            {template === 'import' && (
              <div className="grid gap-2 rounded-lg border border-dashed border-primary/40 p-3">
                <Label htmlFor="import-file" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Arquivo (.md, .txt, .html ou .json, até 2 MB)
                </Label>
                <Input
                  id="import-file"
                  type="file"
                  accept={IMPORT_ACCEPT}
                  onChange={(e) => void handleImportFile(e.target.files?.[0])}
                />
                {imported ? (
                  <p className="text-xs text-muted-foreground">
                    {importFileName} · {imported.content.length.toLocaleString('pt-BR')} caracteres prontos para criar o caderno.
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">O título vem do primeiro título do arquivo, se houver.</p>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancelar
          </Button>
          <Button onClick={handleCreate} disabled={loading} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-[0_0_15px_rgba(16,185,129,0.4)]">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <BookPlus className="h-4 w-4 mr-2" />}
            Criar Caderno
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
