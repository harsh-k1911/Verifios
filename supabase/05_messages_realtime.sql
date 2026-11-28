-- =====================================================================
-- VERIDEX — request message thread (student ↔ Institute Nodal Officer)
-- + Realtime publication for live updates. Run after 01–04. Safe to re-run.
-- =====================================================================

create table if not exists public.request_messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.verification_requests(id) on delete cascade,
  sender_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  -- Generated on the phone before sending. Retrying a failed send re-uses it,
  -- so a message that actually arrived can never be stored twice.
  client_id   uuid not null,
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now(),
  unique (sender_id, client_id)
);

create index if not exists request_messages_request_idx
  on public.request_messages (request_id, created_at);

alter table public.request_messages enable row level security;

-- Only the student who owns the request and the INO of that institution can see/send
drop policy if exists "participants read messages" on public.request_messages;
create policy "participants read messages" on public.request_messages for select to authenticated
  using (exists (
    select 1 from public.verification_requests vr
     where vr.id = request_id
       and (vr.student_id = auth.uid() or vr.institution_id = public.my_institution())));

drop policy if exists "participants send messages" on public.request_messages;
create policy "participants send messages" on public.request_messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.verification_requests vr
       where vr.id = request_id
         and (vr.student_id = auth.uid() or vr.institution_id = public.my_institution())));

grant select, insert on public.request_messages to authenticated;

-- ---------- Realtime: push row changes to subscribed phones (RLS still applies) ----------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['request_messages', 'verification_requests', 'attestations', 'documents'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then
        null; -- already published
      end;
    end loop;
  end if;
end $$;
