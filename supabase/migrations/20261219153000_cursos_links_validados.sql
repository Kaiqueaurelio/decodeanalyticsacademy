-- Links reais validados em 19/12/2026 (HTTP 200 + título conferido).
-- Só atualiza quem ainda está sem link real ('#' ou vazio).
UPDATE public.free_courses SET provider='Microsoft Learn', link_url='https://learn.microsoft.com/pt-br/training/modules/explore-analyze-data-with-python/', workload='1h', status='available'
 WHERE title='Python para Análise de Dados' AND (link_url IS NULL OR link_url IN ('','#'));
UPDATE public.free_courses SET provider='Microsoft Learn', link_url='https://learn.microsoft.com/pt-br/training/paths/get-started-querying-with-transact-sql', workload='5h48', status='available'
 WHERE title='SQL e Banco de Dados Essencial' AND (link_url IS NULL OR link_url IN ('','#'));
UPDATE public.free_courses SET provider='Microsoft Learn', link_url='https://learn.microsoft.com/pt-br/training/modules/get-started-with-ai/', workload='confirmar no site', status='available'
 WHERE title='Fundamentos de Inteligência Artificial' AND (link_url IS NULL OR link_url IN ('','#'));
UPDATE public.free_courses SET provider='Microsoft Learn', link_url='https://learn.microsoft.com/pt-br/training/modules/get-started-with-web-development/', workload='confirmar no site', status='available'
 WHERE title='Programação Web com HTML, CSS e JavaScript' AND (link_url IS NULL OR link_url IN ('','#'));
UPDATE public.free_courses SET provider='Cisco Networking Academy', link_url='https://www.netacad.com/pt/courses/networking-basics?courseLang=pt-BR', workload='22h', status='available'
 WHERE title='Introdução a Redes de Computadores' AND (link_url IS NULL OR link_url IN ('','#'));
UPDATE public.free_courses SET provider='Cisco Networking Academy', link_url='https://www.netacad.com/pt/courses/introduction-to-cybersecurity?courseLang=pt-BR', workload='6h', status='available'
 WHERE title='Segurança Digital para Iniciantes' AND (link_url IS NULL OR link_url IN ('','#'));
