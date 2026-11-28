-- Explicit table privileges for the app's API roles.
-- Row Level Security still decides WHICH rows each user sees.
grant usage on schema public to anon, authenticated;

grant select on
  public.states, public.institutions, public.schemes,
  public.profiles, public.ino_assignments,
  public.verification_requests, public.attestations,
  public.documents, public.request_events
to authenticated;

grant insert on public.verification_requests, public.documents to authenticated;

grant update (full_name, apaar_id, home_state_code) on public.profiles to authenticated;