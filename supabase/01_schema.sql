-- =====================================================================
-- VERIDEX — Supabase schema (run once in Supabase → SQL Editor)
-- Order: 01_schema.sql → 02_seed.sql → (after sign-ups) 03_promote_test_users.sql
-- =====================================================================

-- ---------- Enums ----------
create type public.app_role as enum ('student', 'ino', 'officer', 'admin');
create type public.request_status as enum
  ('pending', 'under_review', 'verified', 'rejected', 'more_info_required');
create type public.attestation_status as enum ('active', 'revoked');

-- ---------- Reference data ----------
create table public.states (
  code text primary key,            -- e.g. 'RJ'
  name text not null
);

create table public.institutions (
  id          uuid primary key default gen_random_uuid(),
  aishe_code  text not null unique,  -- national registry anchor (sample codes in seed)
  name        text not null,
  state_code  text not null references public.states(code),
  district    text not null,
  city        text not null,
  created_at  timestamptz not null default now()
);

create table public.schemes (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  home_state_code  text not null references public.states(code),
  authority_name   text not null,
  description      text
);

-- ---------- Users ----------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text,
  role        public.app_role not null default 'student',
  apaar_id    text unique,           -- one person = one APAAR ID (blocks duplicate accounts)
  home_state_code text references public.states(code),
  created_at  timestamptz not null default now()
);

-- Institute Nodal Officer → exactly one institution
create table public.ino_assignments (
  user_id        uuid primary key references public.profiles(id) on delete cascade,
  institution_id uuid not null references public.institutions(id),
  authorized_at  timestamptz not null default now()
);

-- ---------- Core workflow ----------
create table public.verification_requests (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.profiles(id) on delete cascade,
  institution_id   uuid not null references public.institutions(id),
  scheme_id        uuid not null references public.schemes(id),
  home_state_code  text not null references public.states(code),
  enrollment_no    text not null,
  course           text not null,
  academic_year    text not null,     -- e.g. '2026-27'
  status           public.request_status not null default 'pending',
  remarks          text,              -- latest remark from INO
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- A student can have only one OPEN request per academic year
create unique index one_open_request_per_year
  on public.verification_requests (student_id, academic_year)
  where status in ('pending', 'under_review', 'more_info_required');

create table public.attestations (
  id               uuid primary key default gen_random_uuid(),
  request_id       uuid not null unique references public.verification_requests(id) on delete cascade,
  student_id       uuid not null references public.profiles(id) on delete cascade,
  institution_id   uuid not null references public.institutions(id),
  academic_year    text not null,
  course           text not null,
  year_of_study    int  not null check (year_of_study between 1 and 6),
  admission_date   date not null,
  study_mode       text not null check (study_mode in ('regular', 'distance')),
  fee_charged      numeric(10,2) not null check (fee_charged >= 0),
  attendance_pct   numeric(5,2)  not null check (attendance_pct between 0 and 100),
  is_hosteller     boolean not null default false,
  status           public.attestation_status not null default 'active',
  issued_by        uuid not null references public.profiles(id),
  issued_at        timestamptz not null default now(),
  revoked_at       timestamptz,
  revoke_reason    text
);

-- DUPLICATE DETECTION: one ACTIVE attestation per student per year, across ALL institutions/states
create unique index one_active_attestation_per_year
  on public.attestations (student_id, academic_year)
  where status = 'active';

create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.verification_requests(id) on delete cascade,
  doc_type      text not null,       -- 'id_card' | 'fee_receipt' | 'bonafide' | 'other'
  storage_path  text not null,       -- path inside private 'documents' bucket
  uploaded_at   timestamptz not null default now()
);

-- Append-only audit trail (written only by triggers / RPCs)
create table public.request_events (
  id          bigint generated always as identity primary key,
  request_id  uuid not null references public.verification_requests(id) on delete cascade,
  actor_id    uuid references public.profiles(id),
  event       text not null,         -- 'created' | 'status_changed' | 'attested' | 'revoked' | 'resubmitted'
  from_status public.request_status,
  to_status   public.request_status,
  note        text,
  created_at  timestamptz not null default now()
);

create index on public.verification_requests (institution_id, status);
create index on public.verification_requests (student_id);
create index on public.request_events (request_id, created_at);

-- =====================================================================
-- Helper functions
-- =====================================================================
create or replace function public.my_role()
returns public.app_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.my_institution()
returns uuid language sql stable security definer set search_path = public as $$
  select institution_id from public.ino_assignments where user_id = auth.uid()
$$;

-- New sign-up → profile. Role is ALWAYS 'student' (nobody can self-assign INO/officer).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Log request creation
create or replace function public.log_request_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.request_events (request_id, actor_id, event, to_status, note)
  values (new.id, auth.uid(), 'created', new.status, 'Verification request submitted');
  return new;
end $$;

create trigger trg_request_created
  after insert on public.verification_requests
  for each row execute function public.log_request_created();

-- =====================================================================
-- RPCs — the ONLY way statuses change (state machine enforced in DB)
-- =====================================================================

-- INO: move a request to under_review / rejected / more_info_required
create or replace function public.ino_set_status(
  p_request_id uuid, p_status public.request_status, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.verification_requests;
begin
  if public.my_role() <> 'ino' then raise exception 'Only an Institute Nodal Officer can do this'; end if;
  select * into r from public.verification_requests where id = p_request_id for update;
  if not found or r.institution_id is distinct from public.my_institution() then
    raise exception 'Request not found for your institution';
  end if;
  if p_status not in ('under_review', 'rejected', 'more_info_required') then
    raise exception 'Use ino_issue_attestation to verify';
  end if;
  if r.status in ('verified', 'rejected') then
    raise exception 'Request is already closed (%)', r.status;
  end if;
  if p_status in ('rejected', 'more_info_required') and coalesce(trim(p_note), '') = '' then
    raise exception 'A remark is required';
  end if;

  update public.verification_requests
     set status = p_status, remarks = coalesce(p_note, remarks), updated_at = now()
   where id = p_request_id;

  insert into public.request_events (request_id, actor_id, event, from_status, to_status, note)
  values (p_request_id, auth.uid(), 'status_changed', r.status, p_status, p_note);
end $$;

-- INO: verify + issue attestation (duplicate check happens here)
create or replace function public.ino_issue_attestation(
  p_request_id uuid,
  p_year_of_study int,
  p_admission_date date,
  p_study_mode text,
  p_fee_charged numeric,
  p_attendance_pct numeric,
  p_is_hosteller boolean,
  p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.verification_requests;
  dup record;
  new_id uuid;
begin
  if public.my_role() <> 'ino' then raise exception 'Only an Institute Nodal Officer can do this'; end if;
  select * into r from public.verification_requests where id = p_request_id for update;
  if not found or r.institution_id is distinct from public.my_institution() then
    raise exception 'Request not found for your institution';
  end if;
  if r.status not in ('pending', 'under_review') then
    raise exception 'Request cannot be verified from status %', r.status;
  end if;

  select a.id, i.name, i.state_code into dup
    from public.attestations a join public.institutions i on i.id = a.institution_id
   where a.student_id = r.student_id and a.academic_year = r.academic_year and a.status = 'active'
   limit 1;
  if found then
    raise exception 'DUPLICATE: student already has an active attestation for % at % (%)',
      r.academic_year, dup.name, dup.state_code;
  end if;

  insert into public.attestations (
    request_id, student_id, institution_id, academic_year, course, year_of_study,
    admission_date, study_mode, fee_charged, attendance_pct, is_hosteller, issued_by)
  values (
    r.id, r.student_id, r.institution_id, r.academic_year, r.course, p_year_of_study,
    p_admission_date, p_study_mode, p_fee_charged, p_attendance_pct, p_is_hosteller, auth.uid())
  returning id into new_id;

  update public.verification_requests
     set status = 'verified', remarks = coalesce(p_note, remarks), updated_at = now()
   where id = r.id;

  insert into public.request_events (request_id, actor_id, event, from_status, to_status, note)
  values (r.id, auth.uid(), 'attested', r.status, 'verified', coalesce(p_note, 'Enrollment verified'));

  return new_id;
end $$;

-- INO: revoke (e.g. student dropped out)
create or replace function public.ino_revoke_attestation(p_attestation_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare a public.attestations;
begin
  if public.my_role() <> 'ino' then raise exception 'Only an Institute Nodal Officer can do this'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required'; end if;
  select * into a from public.attestations where id = p_attestation_id for update;
  if not found or a.institution_id is distinct from public.my_institution() then
    raise exception 'Attestation not found for your institution';
  end if;
  if a.status = 'revoked' then raise exception 'Already revoked'; end if;

  update public.attestations
     set status = 'revoked', revoked_at = now(), revoke_reason = p_reason
   where id = a.id;

  insert into public.request_events (request_id, actor_id, event, note)
  values (a.request_id, auth.uid(), 'revoked', p_reason);
end $$;

-- Student: resubmit after "more information required"
create or replace function public.student_resubmit(p_request_id uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.verification_requests;
begin
  select * into r from public.verification_requests where id = p_request_id for update;
  if not found or r.student_id <> auth.uid() then raise exception 'Request not found'; end if;
  if r.status <> 'more_info_required' then raise exception 'Nothing to resubmit'; end if;

  update public.verification_requests set status = 'pending', updated_at = now() where id = r.id;
  insert into public.request_events (request_id, actor_id, event, from_status, to_status, note)
  values (r.id, auth.uid(), 'resubmitted', r.status, 'pending', p_note);
end $$;

-- Anyone holding the QR (even not logged in) can check validity — minimal fields only
create or replace function public.verify_attestation(p_attestation_id uuid)
returns table (
  attestation_id uuid, status public.attestation_status, student_name text,
  institution_name text, institution_aishe text, institution_state text,
  course text, academic_year text, year_of_study int, attendance_pct numeric,
  issued_at timestamptz, revoked_at timestamptz, revoke_reason text)
language sql stable security definer set search_path = public as $$
  select a.id, a.status, p.full_name, i.name, i.aishe_code, s.name,
         a.course, a.academic_year, a.year_of_study, a.attendance_pct,
         a.issued_at, a.revoked_at, a.revoke_reason
    from public.attestations a
    join public.profiles p on p.id = a.student_id
    join public.institutions i on i.id = a.institution_id
    join public.states s on s.code = i.state_code
   where a.id = p_attestation_id
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.my_role(), public.my_institution() to authenticated;
grant execute on function public.ino_set_status(uuid, public.request_status, text) to authenticated;
grant execute on function public.ino_issue_attestation(uuid, int, date, text, numeric, numeric, boolean, text) to authenticated;
grant execute on function public.ino_revoke_attestation(uuid, text) to authenticated;
grant execute on function public.student_resubmit(uuid, text) to authenticated;
grant execute on function public.verify_attestation(uuid) to anon, authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.states                enable row level security;
alter table public.institutions          enable row level security;
alter table public.schemes               enable row level security;
alter table public.profiles              enable row level security;
alter table public.ino_assignments       enable row level security;
alter table public.verification_requests enable row level security;
alter table public.attestations          enable row level security;
alter table public.documents             enable row level security;
alter table public.request_events        enable row level security;

-- Reference data: readable by any logged-in user
create policy "read states"       on public.states       for select to authenticated using (true);
create policy "read institutions" on public.institutions for select to authenticated using (true);
create policy "read schemes"      on public.schemes      for select to authenticated using (true);

-- Profiles
create policy "read own profile" on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "ino reads students of own institution" on public.profiles for select to authenticated
  using (exists (select 1 from public.verification_requests vr
                  where vr.student_id = profiles.id
                    and vr.institution_id = public.my_institution()));
create policy "officer/admin read profiles" on public.profiles for select to authenticated
  using (public.my_role() in ('officer', 'admin'));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Column-level lock: users may edit only these columns (role can never be self-changed)
revoke update on public.profiles from authenticated;
grant update (full_name, apaar_id, home_state_code) on public.profiles to authenticated;

-- INO assignments
create policy "read own assignment" on public.ino_assignments for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');

-- Verification requests (no UPDATE policy → status changes only via RPCs)
create policy "student creates own request" on public.verification_requests for insert to authenticated
  with check (student_id = auth.uid() and public.my_role() = 'student' and status = 'pending');
create policy "student reads own requests" on public.verification_requests for select to authenticated
  using (student_id = auth.uid());
create policy "ino reads institution requests" on public.verification_requests for select to authenticated
  using (institution_id = public.my_institution());
create policy "officer/admin read requests" on public.verification_requests for select to authenticated
  using (public.my_role() in ('officer', 'admin'));

-- Attestations (no INSERT/UPDATE policy → only via RPCs)
create policy "student reads own attestations" on public.attestations for select to authenticated
  using (student_id = auth.uid());
create policy "ino reads institution attestations" on public.attestations for select to authenticated
  using (institution_id = public.my_institution());
create policy "officer/admin read attestations" on public.attestations for select to authenticated
  using (public.my_role() in ('officer', 'admin'));

-- Documents
create policy "student adds docs to own request" on public.documents for insert to authenticated
  with check (exists (select 1 from public.verification_requests vr
                       where vr.id = request_id and vr.student_id = auth.uid()));
create policy "student reads own docs" on public.documents for select to authenticated
  using (exists (select 1 from public.verification_requests vr
                  where vr.id = request_id and vr.student_id = auth.uid()));
create policy "ino reads institution docs" on public.documents for select to authenticated
  using (exists (select 1 from public.verification_requests vr
                  where vr.id = request_id and vr.institution_id = public.my_institution()));

-- Audit trail (read-only for users)
create policy "read events of visible requests" on public.request_events for select to authenticated
  using (exists (select 1 from public.verification_requests vr where vr.id = request_id));

-- =====================================================================
-- Private storage bucket for documents. Path: <request_id>/<file>
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "student uploads to own request folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and exists (
    select 1 from public.verification_requests vr
     where vr.id::text = (storage.foldername(name))[1] and vr.student_id = auth.uid()));

create policy "student/ino read request files" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and exists (
    select 1 from public.verification_requests vr
     where vr.id::text = (storage.foldername(name))[1]
       and (vr.student_id = auth.uid() or vr.institution_id = public.my_institution())));
