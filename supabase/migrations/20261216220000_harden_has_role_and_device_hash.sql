-- Fecha o oráculo booleano de has_role para anon sem revogar EXECUTE
-- (policies RLS abertas a anon chamam has_role e precisam do EXECUTE;
-- para anon a resposta passa a ser sempre false, sem sondar UUID alheio).
-- Service role (auth.role() = 'service_role') continua podendo verificar,
-- o que as Edge Functions precisam.
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.role() = 'anon' then
    return false;
  end if;
  if _user_id is null or _role is null then
    return false;
  end if;
  if auth.uid() is not null and auth.uid() <> _user_id
     and not exists (
       select 1 from public.user_roles
       where user_id = auth.uid() and role = 'admin'::public.app_role
     ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
end;
$$;

-- device_hash passa a guardar SHA-256 do identificador do aparelho,
-- calculado no servidor (ponto único: cobre frontend e RPC direta).
-- Backfill idempotente: linhas já hasheadas (64 hex) não são tocadas,
-- então o índice único continua casando registros antigos e novos.
update public.referrals
set device_hash = encode(sha256(convert_to(device_hash, 'UTF8')), 'hex')
where device_hash is not null
  and device_hash !~ '^[0-9a-f]{64}$';

create or replace function public.register_referral(p_code text, p_device_hash text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referrer uuid;
  v_device text;
begin
  if auth.uid() is null or p_code is null then return false; end if;
  select user_id into v_referrer from public.referral_codes where code = upper(trim(p_code));
  if v_referrer is null or v_referrer = auth.uid() then return false; end if;
  v_device := nullif(trim(coalesce(p_device_hash, '')), '');
  if v_device is not null and v_device ~ '^[A-Za-z0-9_-]{8,128}$' then
    v_device := encode(sha256(convert_to(v_device, 'UTF8')), 'hex');
  else
    v_device := null;
  end if;
  insert into public.referrals (referrer_id, referred_id, code, device_hash)
  values (v_referrer, auth.uid(), upper(trim(p_code)), v_device)
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.register_referral(text, text) from public, anon;
grant execute on function public.register_referral(text, text) to authenticated;
