import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

/**
 * Cliente sem tipos gerados, para tabelas/RPCs que existem no banco de produção
 * mas ainda não aparecem nos tipos gerados deste ambiente (ex.: save_apostila,
 * notebook_page_contents, content_revision).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const untypedSupabase = supabase as unknown as SupabaseClient<any, 'public', any>;
