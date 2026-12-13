-- Materiais de revisão (resumo + glossário) para as 36 apostilas sem material.
-- Idempotente: material só entra se o file_url ainda não existir;
-- vínculo apostila_materials com on conflict do nothing.

-- Apostila de Cálculo Numérico
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Apostila de Cálculo Numérico', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/38deb8b2-4b6a-437d-a148-526cab61508e.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/38deb8b2-4b6a-437d-a148-526cab61508e.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '38deb8b2-4b6a-437d-a148-526cab61508e'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/38deb8b2-4b6a-437d-a148-526cab61508e.md'
on conflict do nothing;

-- Apostila de Redes de Computadores: Da Comutacao ao Roteamento
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Apostila de Redes de Computadores: Da Comutacao ao Roteamento', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/620da9c1-e8de-4292-9edd-89e2a9ca0eaf.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/620da9c1-e8de-4292-9edd-89e2a9ca0eaf.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '620da9c1-e8de-4292-9edd-89e2a9ca0eaf'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '620da9c1-e8de-4292-9edd-89e2a9ca0eaf'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/620da9c1-e8de-4292-9edd-89e2a9ca0eaf.md'
on conflict do nothing;

-- Artes e Cultura
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Artes e Cultura', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/69f66556-5a9a-4297-9751-c7a3a0b237b6.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/69f66556-5a9a-4297-9751-c7a3a0b237b6.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '69f66556-5a9a-4297-9751-c7a3a0b237b6'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '69f66556-5a9a-4297-9751-c7a3a0b237b6'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/69f66556-5a9a-4297-9751-c7a3a0b237b6.md'
on conflict do nothing;

-- Aspectos Teóricos da Computação
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Aspectos Teóricos da Computação', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/832561dd-ce84-4db6-b729-9740aed7749a.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/832561dd-ce84-4db6-b729-9740aed7749a.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '832561dd-ce84-4db6-b729-9740aed7749a'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '832561dd-ce84-4db6-b729-9740aed7749a'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/832561dd-ce84-4db6-b729-9740aed7749a.md'
on conflict do nothing;

-- Biologia
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Biologia', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/f8807367-3f5e-4009-aa07-c0affe64a0ac.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/f8807367-3f5e-4009-aa07-c0affe64a0ac.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'f8807367-3f5e-4009-aa07-c0affe64a0ac'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'f8807367-3f5e-4009-aa07-c0affe64a0ac'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/f8807367-3f5e-4009-aa07-c0affe64a0ac.md'
on conflict do nothing;

-- Busca A estrela 29/04/26
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Busca A estrela 29/04/26', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/849fd5d7-fcc0-4f78-876f-86428364add8.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/849fd5d7-fcc0-4f78-876f-86428364add8.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '849fd5d7-fcc0-4f78-876f-86428364add8'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/849fd5d7-fcc0-4f78-876f-86428364add8.md'
on conflict do nothing;

-- Canivete suíço do estudante
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Canivete suíço do estudante', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/80ae236b-c6ba-4eb9-a0b0-c16931c1ff56.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/80ae236b-c6ba-4eb9-a0b0-c16931c1ff56.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '80ae236b-c6ba-4eb9-a0b0-c16931c1ff56'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '80ae236b-c6ba-4eb9-a0b0-c16931c1ff56'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/80ae236b-c6ba-4eb9-a0b0-c16931c1ff56.md'
on conflict do nothing;

-- Computação Gráfica: Fundamentos, Pipeline e Tecnologias Modernas
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Computação Gráfica: Fundamentos, Pipeline e Tecnologias Modernas', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/2e8246b3-1cf1-4381-8794-717557e8b8c6.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/2e8246b3-1cf1-4381-8794-717557e8b8c6.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '2e8246b3-1cf1-4381-8794-717557e8b8c6'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '2e8246b3-1cf1-4381-8794-717557e8b8c6'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/2e8246b3-1cf1-4381-8794-717557e8b8c6.md'
on conflict do nothing;

-- Dicionário do programador
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Dicionário do programador', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/68da982d-e557-4aea-b12f-9ba828ce55a6.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/68da982d-e557-4aea-b12f-9ba828ce55a6.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '68da982d-e557-4aea-b12f-9ba828ce55a6'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '68da982d-e557-4aea-b12f-9ba828ce55a6'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/68da982d-e557-4aea-b12f-9ba828ce55a6.md'
on conflict do nothing;

-- Educação Física e Saúde
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Educação Física e Saúde', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/b18a056c-4439-4d62-b48b-3cfaaf7c909b.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b18a056c-4439-4d62-b48b-3cfaaf7c909b.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'b18a056c-4439-4d62-b48b-3cfaaf7c909b'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'b18a056c-4439-4d62-b48b-3cfaaf7c909b'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b18a056c-4439-4d62-b48b-3cfaaf7c909b.md'
on conflict do nothing;

-- Filosofia
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Filosofia', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/74317ba6-3a17-4315-913b-bc9d0d27c477.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/74317ba6-3a17-4315-913b-bc9d0d27c477.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '74317ba6-3a17-4315-913b-bc9d0d27c477'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '74317ba6-3a17-4315-913b-bc9d0d27c477'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/74317ba6-3a17-4315-913b-bc9d0d27c477.md'
on conflict do nothing;

-- Física
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Física', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/18865c93-6327-4188-a957-67820d39937f.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/18865c93-6327-4188-a957-67820d39937f.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '18865c93-6327-4188-a957-67820d39937f'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '18865c93-6327-4188-a957-67820d39937f'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/18865c93-6327-4188-a957-67820d39937f.md'
on conflict do nothing;

-- Fundamentos da Segurança da Informação: Teoria e Prática
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Fundamentos da Segurança da Informação: Teoria e Prática', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/397543ac-e5d5-47f5-bce0-b9b978380089.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/397543ac-e5d5-47f5-bce0-b9b978380089.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '397543ac-e5d5-47f5-bce0-b9b978380089'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '397543ac-e5d5-47f5-bce0-b9b978380089'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/397543ac-e5d5-47f5-bce0-b9b978380089.md'
on conflict do nothing;

-- Geografia Geral e do Brasil
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Geografia Geral e do Brasil', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/e417b4d9-723f-4131-9779-23b7670ef639.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/e417b4d9-723f-4131-9779-23b7670ef639.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'e417b4d9-723f-4131-9779-23b7670ef639'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'e417b4d9-723f-4131-9779-23b7670ef639'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/e417b4d9-723f-4131-9779-23b7670ef639.md'
on conflict do nothing;

-- gerencia de memoria android
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — gerencia de memoria android', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/7eba8063-874e-4abd-8b8f-112d9e990ec7.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/7eba8063-874e-4abd-8b8f-112d9e990ec7.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '7eba8063-874e-4abd-8b8f-112d9e990ec7'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/7eba8063-874e-4abd-8b8f-112d9e990ec7.md'
on conflict do nothing;

-- Gestão De Projetos Eleboração de Orçamentos
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Gestão De Projetos Eleboração de Orçamentos', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/1a0345e5-3649-42f9-957c-c7c613d2b5d9.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/1a0345e5-3649-42f9-957c-c7c613d2b5d9.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '1a0345e5-3649-42f9-957c-c7c613d2b5d9'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/1a0345e5-3649-42f9-957c-c7c613d2b5d9.md'
on conflict do nothing;

-- Gramaticas geram linguagens produzindo cadeias 23/04/26
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Gramaticas geram linguagens produzindo cadeias 23/04/26', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/97eeff51-f6db-4b51-a77a-0f40b6fa4bfd.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/97eeff51-f6db-4b51-a77a-0f40b6fa4bfd.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '97eeff51-f6db-4b51-a77a-0f40b6fa4bfd'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/97eeff51-f6db-4b51-a77a-0f40b6fa4bfd.md'
on conflict do nothing;

-- História do Brasil e Geral
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — História do Brasil e Geral', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/5bdb00da-9b24-4970-bc56-c4bf5cdb8f5c.md'
on conflict do nothing;

-- Língua Estrangeira (Inglês e Espanhol)
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Língua Estrangeira (Inglês e Espanhol)', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/dcafe222-62ce-4345-bdd1-c36559f462b5.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/dcafe222-62ce-4345-bdd1-c36559f462b5.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'dcafe222-62ce-4345-bdd1-c36559f462b5'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'dcafe222-62ce-4345-bdd1-c36559f462b5'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/dcafe222-62ce-4345-bdd1-c36559f462b5.md'
on conflict do nothing;

-- Língua Portuguesa e Literatura
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Língua Portuguesa e Literatura', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/9301b428-7560-4c00-9593-de1b7daa91e0.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/9301b428-7560-4c00-9593-de1b7daa91e0.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '9301b428-7560-4c00-9593-de1b7daa91e0'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '9301b428-7560-4c00-9593-de1b7daa91e0'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/9301b428-7560-4c00-9593-de1b7daa91e0.md'
on conflict do nothing;

-- Literatura Brasileira e Portuguesa
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Literatura Brasileira e Portuguesa', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/be86cb1b-85a4-4379-971f-94f6f87bd04a.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/be86cb1b-85a4-4379-971f-94f6f87bd04a.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'be86cb1b-85a4-4379-971f-94f6f87bd04a'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'be86cb1b-85a4-4379-971f-94f6f87bd04a'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/be86cb1b-85a4-4379-971f-94f6f87bd04a.md'
on conflict do nothing;

-- Matemática e suas Tecnologias
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Matemática e suas Tecnologias', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/2fd37616-ceb7-46a7-9fde-8e6032c47372.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/2fd37616-ceb7-46a7-9fde-8e6032c47372.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '2fd37616-ceb7-46a7-9fde-8e6032c47372'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '2fd37616-ceb7-46a7-9fde-8e6032c47372'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/2fd37616-ceb7-46a7-9fde-8e6032c47372.md'
on conflict do nothing;

-- Metodos de Pesquisa
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Metodos de Pesquisa', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/4ddd38b9-d151-494a-9cef-bd84c0e1e717.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/4ddd38b9-d151-494a-9cef-bd84c0e1e717.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '4ddd38b9-d151-494a-9cef-bd84c0e1e717'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '4ddd38b9-d151-494a-9cef-bd84c0e1e717'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/4ddd38b9-d151-494a-9cef-bd84c0e1e717.md'
on conflict do nothing;

-- NP2 Teoria dos Grafos: Conceitos, Representações e Algoritmos Clássicos
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — NP2 Teoria dos Grafos: Conceitos, Representações e Algoritmos Clássicos', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/d2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'd2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'd2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d2e0b021-a3a9-4e6e-a7f3-c9f31e7a0a0c.md'
on conflict do nothing;

-- Química
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Química', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/39c5f44d-74bc-4b45-8ed0-6d3c07f86669.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/39c5f44d-74bc-4b45-8ed0-6d3c07f86669.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '39c5f44d-74bc-4b45-8ed0-6d3c07f86669'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '39c5f44d-74bc-4b45-8ed0-6d3c07f86669'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/39c5f44d-74bc-4b45-8ed0-6d3c07f86669.md'
on conflict do nothing;

-- Redação: da estrutura à nota 1000
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Redação: da estrutura à nota 1000', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/d0133ac6-8d19-45cb-9b4e-4e0ea5eff568.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d0133ac6-8d19-45cb-9b4e-4e0ea5eff568.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'd0133ac6-8d19-45cb-9b4e-4e0ea5eff568'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'd0133ac6-8d19-45cb-9b4e-4e0ea5eff568'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d0133ac6-8d19-45cb-9b4e-4e0ea5eff568.md'
on conflict do nothing;

-- resumo para op exame Arquitetura de Redes de Computadores: Modelos, Protocolos e Funcionamento
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — resumo para op exame Arquitetura de Redes de Computadores: Modelos, Protocolos e Funcionamento', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/b40152e5-2606-4686-9306-9d592c805269.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b40152e5-2606-4686-9306-9d592c805269.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'b40152e5-2606-4686-9306-9d592c805269'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'b40152e5-2606-4686-9306-9d592c805269'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b40152e5-2606-4686-9306-9d592c805269.md'
on conflict do nothing;

-- Simulado ENEM — Ciências da Natureza
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Simulado ENEM — Ciências da Natureza', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/0ff15f7c-e70c-46ba-b58a-761a7ededd51.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/0ff15f7c-e70c-46ba-b58a-761a7ededd51.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '0ff15f7c-e70c-46ba-b58a-761a7ededd51'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '0ff15f7c-e70c-46ba-b58a-761a7ededd51'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/0ff15f7c-e70c-46ba-b58a-761a7ededd51.md'
on conflict do nothing;

-- Simulado ENEM — Ciências Humanas
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Simulado ENEM — Ciências Humanas', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/6190ea4c-5dac-4015-8503-7017d4879787.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/6190ea4c-5dac-4015-8503-7017d4879787.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '6190ea4c-5dac-4015-8503-7017d4879787'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '6190ea4c-5dac-4015-8503-7017d4879787'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/6190ea4c-5dac-4015-8503-7017d4879787.md'
on conflict do nothing;

-- Simulado ENEM — Linguagens, Códigos e suas Tecnologias
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Simulado ENEM — Linguagens, Códigos e suas Tecnologias', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/582ce7c6-b55b-4a37-86f1-46f62d642ad4.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/582ce7c6-b55b-4a37-86f1-46f62d642ad4.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '582ce7c6-b55b-4a37-86f1-46f62d642ad4'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '582ce7c6-b55b-4a37-86f1-46f62d642ad4'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/582ce7c6-b55b-4a37-86f1-46f62d642ad4.md'
on conflict do nothing;

-- Simulado ENEM — Matemática e suas Tecnologias
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Simulado ENEM — Matemática e suas Tecnologias', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/d41708e1-0763-469a-934b-d710efe7a84d.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d41708e1-0763-469a-934b-d710efe7a84d.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'd41708e1-0763-469a-934b-d710efe7a84d'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'd41708e1-0763-469a-934b-d710efe7a84d'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/d41708e1-0763-469a-934b-d710efe7a84d.md'
on conflict do nothing;

-- Simulado ENEM — Redação
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Simulado ENEM — Redação', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/9f2c85f9-bfd9-4b6b-a150-a1128d9f9996.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/9f2c85f9-bfd9-4b6b-a150-a1128d9f9996.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '9f2c85f9-bfd9-4b6b-a150-a1128d9f9996'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '9f2c85f9-bfd9-4b6b-a150-a1128d9f9996'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/9f2c85f9-bfd9-4b6b-a150-a1128d9f9996.md'
on conflict do nothing;

-- Sistemas Operacionais Abertos e Mobile
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Sistemas Operacionais Abertos e Mobile', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/955b811b-c633-474e-8322-4167e55dfed7.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/955b811b-c633-474e-8322-4167e55dfed7.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '955b811b-c633-474e-8322-4167e55dfed7'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '955b811b-c633-474e-8322-4167e55dfed7'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/955b811b-c633-474e-8322-4167e55dfed7.md'
on conflict do nothing;

-- Sociologia
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Sociologia', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/37df8c2b-ac7c-4e24-ab5d-c0883237d232.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/37df8c2b-ac7c-4e24-ab5d-c0883237d232.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '37df8c2b-ac7c-4e24-ab5d-c0883237d232'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '37df8c2b-ac7c-4e24-ab5d-c0883237d232'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/37df8c2b-ac7c-4e24-ab5d-c0883237d232.md'
on conflict do nothing;

-- Tecnologias da Informação e Comunicação
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Tecnologias da Informação e Comunicação', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/0a619145-2d2d-4a46-92d5-044f9d850966.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/0a619145-2d2d-4a46-92d5-044f9d850966.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select '0a619145-2d2d-4a46-92d5-044f9d850966'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = '0a619145-2d2d-4a46-92d5-044f9d850966'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/0a619145-2d2d-4a46-92d5-044f9d850966.md'
on conflict do nothing;

-- Variáveis e operadores
insert into public.materials (title, description, type, file_url, file_path, created_at)
select 'Resumo — Variáveis e operadores', 'Resumo de estudo e glossário para revisão', 'other', 'https://decodeanalyticsacademy.vercel.app/materiais/b3331340-8327-45d4-a990-85a86745156b.md', null, now()
where not exists (select 1 from public.materials where file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b3331340-8327-45d4-a990-85a86745156b.md');

insert into public.apostila_materials (apostila_id, material_id, sort_order)
select 'b3331340-8327-45d4-a990-85a86745156b'::uuid, m.id,
       coalesce((select max(sort_order) from public.apostila_materials where apostila_id = 'b3331340-8327-45d4-a990-85a86745156b'::uuid), 0) + 1
from public.materials m
where m.file_url = 'https://decodeanalyticsacademy.vercel.app/materiais/b3331340-8327-45d4-a990-85a86745156b.md'
on conflict do nothing;
