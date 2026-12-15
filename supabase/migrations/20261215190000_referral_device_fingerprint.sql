-- Antifraude da indicação: mesmo aparelho não gera indicação repetida
-- para a mesma pessoa (FingerprintJS, identificador sem cookies).
alter table public.referrals add column if not exists device_hash text;

create unique index if not exists referrals_referrer_device_unique
  on public.referrals (referrer_id, device_hash)
  where device_hash is not null;

drop function if exists public.register_referral(text);

create or replace function public.register_referral(p_code text, p_device_hash text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_referrer uuid;
begin
  if auth.uid() is null or p_code is null then return false; end if;
  select user_id into v_referrer from public.referral_codes where code = upper(trim(p_code));
  if v_referrer is null or v_referrer = auth.uid() then return false; end if;
  insert into public.referrals (referrer_id, referred_id, code, device_hash)
  values (v_referrer, auth.uid(), upper(trim(p_code)), nullif(trim(coalesce(p_device_hash, '')), ''))
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.register_referral(text, text) from public, anon;
grant execute on function public.register_referral(text, text) to authenticated;
