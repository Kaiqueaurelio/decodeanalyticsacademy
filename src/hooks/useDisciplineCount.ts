import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { countDistinctDisciplines } from '@/lib/platform-counts';

/**
 * Fonte única do número de disciplinas exibido na landing/Apoie:
 * categorias distintas das apostilas publicadas (mesma definição de
 * platform-counts). Sem dado ainda ou em erro, retorna null e a tela
 * mostra "—" via formatCount, nunca um número inventado.
 */
export function useDisciplineCount(): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from('apostilas')
        .select('category')
        .eq('published', true);
      if (!alive || error || !data) return;
      setCount(countDistinctDisciplines(data.map((a) => a.category)));
    })();
    return () => { alive = false; };
  }, []);
  return count;
}
