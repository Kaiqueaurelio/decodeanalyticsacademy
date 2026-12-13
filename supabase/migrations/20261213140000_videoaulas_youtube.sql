-- Videoaulas de upload antigas apontavam para arquivos do projeto antigo
-- (gynguskgysompgcajunc), inexistentes no bucket atual: o player montava a
-- URL e o arquivo nao carregava. Troca a fonte por videoaula do YouTube do
-- mesmo tema, incorporada de forma imersiva pelo player. Mantem id, titulo,
-- categoria e vinculos de cada aula. Idempotente.
update public.materials
set file_path = null,
    file_url = 'https://www.youtube.com/watch?v=tn8rlpFp6HY'
where id = '322d279c-38e9-40f9-a55d-ebcec996ba8e'
  and (file_url like '%gynguskgysompgcajunc%' or file_path is not null);

update public.materials
set file_path = null,
    file_url = 'https://www.youtube.com/watch?v=1_c_MA1F-vU'
where id = '17be8875-f0ef-4dff-b67d-3131162d6208'
  and (file_url like '%gynguskgysompgcajunc%' or file_path is not null);

update public.materials
set file_path = null,
    file_url = 'https://www.youtube.com/watch?v=s1V_AQ0PLAc',
    title = 'O Gerente Invisível'
where id = '7f18e6b4-a9c1-4c71-8e62-12bedfa85045'
  and (file_url like '%gynguskgysompgcajunc%' or file_path is not null);

update public.materials
set file_path = null,
    file_url = 'https://www.youtube.com/watch?v=Q24xhqlXzIM'
where id = '60298a94-74b7-40ea-888c-99d518ebbfd6'
  and (file_url like '%gynguskgysompgcajunc%' or file_path is not null);
