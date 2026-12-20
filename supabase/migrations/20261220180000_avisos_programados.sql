-- Avisos programados: publish_at futuro = aviso só aparece aos alunos a
-- partir dessa data/hora. O mural (AnnouncementsBoard) filtra por publish_at
-- e cai para o comportamento atual se a coluna ainda não existir.
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS publish_at timestamptz;

COMMENT ON COLUMN public.announcements.publish_at IS
  'Data/hora a partir da qual o aviso aparece aos alunos; NULL = aparece já.';
