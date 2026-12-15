-- Sistema de indicação: código pessoal, registro de quem indicou quem e contagem.
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null unique references auth.users(id) on delete cascade,
  code text not null,
  created_at timestamptz not null default now(),
  check (referrer_id <> referred_id)
);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;

drop policy if exists "own referral code" on public.referral_codes;
create policy "own referral code" on public.referral_codes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "own referrals" on public.referrals;
create policy "own referrals" on public.referrals
  for select to authenticated using (referrer_id = auth.uid() or referred_id = auth.uid());

create or replace function public.get_or_create_my_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select code into v_code from public.referral_codes where user_id = auth.uid();
  if v_code is not null then return v_code; end if;
  loop
    v_code := upper(substr(md5(random()::text || auth.uid()::text), 1, 8));
    begin
      insert into public.referral_codes (user_id, code) values (auth.uid(), v_code);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.referral_codes where user_id = auth.uid();
      if v_code is not null then return v_code; end if;
    end;
  end loop;
end;
$$;

create or replace function public.register_referral(p_code text)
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
  insert into public.referrals (referrer_id, referred_id, code)
  values (v_referrer, auth.uid(), upper(trim(p_code)))
  on conflict (referred_id) do nothing;
  return found;
end;
$$;

create or replace function public.my_referral_stats()
returns table (code text, total bigint)
language sql
security definer
set search_path = public
as $$
  select c.code, count(r.id)
  from public.referral_codes c
  left join public.referrals r on r.referrer_id = c.user_id
  where c.user_id = auth.uid()
  group by c.code;
$$;

revoke all on function public.get_or_create_my_referral_code() from public, anon;
revoke all on function public.register_referral(text) from public, anon;
revoke all on function public.my_referral_stats() from public, anon;
grant execute on function public.get_or_create_my_referral_code() to authenticated;
grant execute on function public.register_referral(text) to authenticated;
grant execute on function public.my_referral_stats() to authenticated;
