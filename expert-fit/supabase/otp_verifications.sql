-- One-time signup OTPs. Run this once in the Supabase SQL Editor.
-- otp_code stores an HMAC-SHA-256 hash, never the plaintext six-digit code.
create table if not exists public.otp_verifications (
  email text primary key check (email = lower(email)),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  otp_code text,
  expires_at timestamptz not null,
  attempts smallint not null default 0 check (attempts between 0 and 5),
  last_sent_at timestamptz,
  window_started_at timestamptz not null default now(),
  send_count smallint not null default 0 check (send_count between 0 and 5),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint otp_verifications_hash_shape check (
    otp_code is null or otp_code ~ '^[0-9a-f]{64}$'
  )
);

create index if not exists idx_otp_verifications_expires_at
  on public.otp_verifications (expires_at);

alter table public.otp_verifications enable row level security;
alter table public.otp_verifications force row level security;
revoke all on public.otp_verifications from public, anon, authenticated;
grant all on public.otp_verifications to service_role;

-- Used only by the server to adopt unconfirmed Auth users from the previous signup flow.
create or replace function public.find_auth_user_by_email(p_email text)
returns table (user_id uuid, email_confirmed boolean)
language sql
security definer
set search_path = ''
as $$
  select u.id, u.email_confirmed_at is not null
  from auth.users as u
  where lower(u.email) = lower(p_email)
  limit 1;
$$;

revoke all on function public.find_auth_user_by_email(text) from public, anon, authenticated;
grant execute on function public.find_auth_user_by_email(text) to service_role;

-- Atomically reserve a send slot so parallel requests cannot bypass resend limits.
create or replace function public.reserve_otp_send(
  p_email text,
  p_user_id uuid,
  p_otp_hash text,
  p_expires_at timestamptz
)
returns table (allowed boolean, reason text, retry_after_seconds integer)
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_record public.otp_verifications%rowtype;
  v_now timestamptz := now();
  next_window_started_at timestamptz;
  next_send_count smallint;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_email, 0));
  select * into current_record
  from public.otp_verifications
  where email = p_email
  for update;

  if found then
    if current_record.verified_at is not null then
      return query select false, 'verified'::text, 0;
      return;
    end if;

    if current_record.last_sent_at is not null
       and current_record.last_sent_at > v_now - interval '60 seconds' then
      return query select
        false,
        'cooldown'::text,
        greatest(1, ceil(extract(epoch from (current_record.last_sent_at + interval '60 seconds' - v_now)))::integer);
      return;
    end if;

    if current_record.window_started_at > v_now - interval '24 hours' then
      if current_record.send_count >= 5 then
        return query select false, 'daily_limit'::text, 0;
        return;
      end if;
      next_window_started_at := current_record.window_started_at;
      next_send_count := current_record.send_count + 1;
    else
      next_window_started_at := v_now;
      next_send_count := 1;
    end if;

    update public.otp_verifications
    set otp_code = p_otp_hash,
        expires_at = p_expires_at,
        attempts = 0,
        last_sent_at = v_now,
        window_started_at = next_window_started_at,
        send_count = next_send_count,
        verified_at = null
    where email = p_email;
  else
    insert into public.otp_verifications (
      email, user_id, otp_code, expires_at, attempts, last_sent_at,
      window_started_at, send_count
    ) values (
      p_email, p_user_id, p_otp_hash, p_expires_at, 0, v_now,
      v_now, 1
    );
  end if;

  return query select true, null::text, 0;
end;
$$;

revoke all on function public.reserve_otp_send(text, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_otp_send(text, uuid, text, timestamptz) to service_role;

notify pgrst, 'reload schema';
