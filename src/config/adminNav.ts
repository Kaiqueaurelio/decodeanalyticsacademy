import { type AdminNavGroup } from '@/types/admin';
import { SECURITY_COPY } from '@/lib/security-copy';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  ShieldCheck,
  AlertTriangle,
  History,
  Briefcase,
  Play,
  ListCheck,
  Paperclip,
  Megaphone,
  CalendarDays,
  Cpu,
  BarChart3,
  Flag,
  MessageSquareQuote,
  GraduationCap,
  Settings,
  Sparkles,
  Gauge,
  Stethoscope,
  FlaskConical,
  HeartPulse,
  Copy,
  Plug,
  Rss,
  Store,
  ClipboardList,
  Image,
  MessagesSquare,
  FileSearch,
} from 'lucide-react';

export type AdminTabId =
  | 'overview'
  | 'apostilas'
  | 'exercises'
  | 'materials'
  | 'users'
  | 'announcements'
  | 'calendar'
  | 'testimonials'
  | 'ai'
  | 'ella-settings'
  | 'performance'
  | 'smoke'
  | 'diagnostics'
  | 'ads'
  | 'ads-chat'
  | 'social'
  | 'rss'
  | 'courses'
  | 'changelog'
  | 'leads'
  | 'ella-audit'
  | 'security-alerts'
  | 'sponsors'
  | 'tasks'
  | 'photoroom'
  | 'edit'
  | 'review'
  | 'enem-apostilas'
  | 'cc-apostilas'
  | 'health-dashboard'
  | 'cloning-dashboard'
  | 'mcp-settings'
  | 'jobs'
  | 'academic-audit'
  | 'apostila-validation'
  | 'apostila-history'
  | 'relatorio'
  | 'community-reports';

/**
 * Sete seções no espírito da referência "Admin Dashboard 2.0"
 * (Home, Users, Finance, Products, Marketing, Reports, Orders),
 * mapeadas às nossas reais. Nenhuma função foi removida: toda aba que
 * existe no AdminPage está acessível daqui.
 */
export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview',
    label: 'Visão geral',
    items: [
      { id: 'overview', label: 'Início', icon: LayoutDashboard, desc: 'O que precisa de atenção hoje' },
    ]
  },
  {
    id: 'people',
    label: 'Alunos',
    items: [
      { id: 'users', label: 'Alunos e Acessos', icon: Users, desc: 'Cadastrar e ajustar contas', countKey: 'users' },
      { id: 'jobs', label: 'Vagas e Estágios', icon: Briefcase, desc: 'Oportunidades para os alunos' },
      { id: 'leads', label: 'Interessados', icon: Store, desc: 'Quem demonstrou interesse' },
    ]
  },
  {
    id: 'content',
    label: 'Conteúdo',
    items: [
      { id: 'cc-apostilas', label: 'Apostilas', icon: BookOpen, desc: 'Criar, editar e publicar', countKey: 'apostilas' },
      { id: 'apostilas', label: 'Central de Criação', icon: BookOpen, desc: 'Importar e criar apostilas' },
      { id: 'enem-apostilas', label: 'Apostilas ENEM', icon: BookOpen, desc: 'Acervo do ENEM' },
      { id: 'exercises', label: 'Exercícios', icon: ListCheck, desc: 'Questões vinculadas às apostilas', countKey: 'exercises' },
      { id: 'materials', label: 'Arquivos e Materiais', icon: Paperclip, desc: 'PDFs, vídeos, áudios e anexos', countKey: 'materials' },
      { id: 'courses', label: 'Cursos', icon: GraduationCap, desc: 'Cursos gratuitos indicados' },
      { id: 'calendar', label: 'Calendário', icon: CalendarDays, desc: 'Provas, trabalhos e eventos' },
    ]
  },
  {
    id: 'community',
    label: 'Comunidade',
    items: [
      { id: 'announcements', label: 'Avisos aos Alunos', icon: Megaphone, desc: 'Publicar comunicados' },
      { id: 'testimonials', label: 'Depoimentos', icon: MessageSquareQuote, desc: 'Aprovar relatos de alunos' },
      { id: 'community-reports', label: 'Denúncias da Comunidade', icon: Flag, desc: 'Publicações denunciadas pelos alunos' },
      { id: 'rss', label: 'Notícias (RSS)', icon: Rss, desc: 'Fontes de notícias do app' },
      { id: 'sponsors', label: 'Patrocinadores', icon: Store, desc: 'Apoiadores exibidos no app' },
    ]
  },
  {
    id: 'reports',
    label: 'Relatórios',
    items: [
      { id: 'relatorio', label: 'Relatório', icon: BarChart3, desc: 'Alunos ativos e onde param' },
      { id: 'health-dashboard', label: 'Saúde das Apostilas', icon: HeartPulse, desc: 'Estado geral do acervo' },
      { id: 'performance', label: 'Desempenho', icon: Gauge, desc: 'Velocidade e uso do app' },
      { id: 'ella-audit', label: 'Auditoria da Ella', icon: FileSearch, desc: 'Transparência das respostas da Ella' },
    ]
  },
  {
    id: 'quality',
    label: 'Qualidade',
    items: [
      { id: 'apostila-validation', label: 'Verificar Apostilas', icon: ShieldCheck, desc: 'Pendências e conteúdo inconsistente' },
      { id: 'academic-audit', label: 'Qualidade Acadêmica', icon: ListCheck, desc: SECURITY_COPY.academicAuditDescription },
      { id: 'security-alerts', label: 'Segurança e Alertas', icon: AlertTriangle, desc: SECURITY_COPY.navigationDescription, countKey: 'securityAlerts' },
      { id: 'diagnostics', label: 'Diagnóstico', icon: Stethoscope, desc: 'Checagens do sistema' },
      { id: 'smoke', label: 'Testes Rápidos', icon: FlaskConical, desc: 'Verificação das funções principais' },
      { id: 'cloning-dashboard', label: 'Clonagem de Apostilas', icon: Copy, desc: 'Cópias e reaproveitamento' },
    ]
  },
  {
    id: 'settings',
    label: 'Configurações',
    items: [
      { id: 'ai', label: 'Provedor de IA (NVIDIA)', icon: Cpu, desc: 'Ella e funções de IA do aplicativo' },
      { id: 'ella-settings', label: 'Ella', icon: Sparkles, desc: 'Comportamento da assistente' },
      { id: 'mcp-settings', label: 'Integrações (MCP)', icon: Plug, desc: 'Conexões externas do app' },
      { id: 'ads', label: 'Anúncios', icon: Play, desc: 'Publicidade exibida no aplicativo' },
      { id: 'ads-chat', label: 'Anúncios no Chat', icon: MessagesSquare, desc: 'Publicidade na conversa com a Ella' },
      { id: 'photoroom', label: 'Fotos de Produtos', icon: Image, desc: 'Tratamento de imagens' },
      { id: 'tasks', label: 'Tarefas', icon: ClipboardList, desc: 'Organização interna' },
      { id: 'changelog', label: 'Histórico de Alterações', icon: History, desc: 'Versões e mudanças do aplicativo' },
      { id: 'apostila-history', label: 'Histórico de Apostilas', icon: History, desc: 'Versões anteriores das apostilas' },
    ]
  }
];

export const ADMIN_NAV_BY_ID = Object.fromEntries(
  ADMIN_NAV_GROUPS.flatMap(g => g.items.map(i => [i.id, i]))
);

export function filterAdminNav(query: string): AdminNavGroup[] {
  if (!query) return ADMIN_NAV_GROUPS;
  const q = query.toLowerCase();
  return ADMIN_NAV_GROUPS.map(group => ({
    ...group,
    items: group.items.filter(item =>
      item.label.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      (item.desc && item.desc.toLowerCase().includes(q))
    )
  })).filter(group => group.items.length > 0);
}
