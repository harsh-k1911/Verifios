-- =====================================================================
-- Run AFTER you have signed up these 3 accounts from the app:
--   student@veridex.test   (stays a student — nothing to do)
--   ino@veridex.test       → Institute Nodal Officer of Sahyadri Institute, Pune
--   ino2@veridex.test      → Institute Nodal Officer of Deccan College, Pune
--   officer@veridex.test   → Home-state scholarship officer
-- Change the emails below if you used different ones.
-- =====================================================================

update public.profiles set role = 'ino'
 where email = 'ino@veridex.test';

insert into public.ino_assignments (user_id, institution_id)
select p.id, i.id
  from public.profiles p, public.institutions i
 where p.email = 'ino@veridex.test' and i.aishe_code = 'C-90001'
on conflict (user_id) do update set institution_id = excluded.institution_id;

-- Second INO at a different college (used to demo duplicate detection)
update public.profiles set role = 'ino'
 where email = 'ino2@veridex.test';

insert into public.ino_assignments (user_id, institution_id)
select p.id, i.id
  from public.profiles p, public.institutions i
 where p.email = 'ino2@veridex.test' and i.aishe_code = 'C-90002'
on conflict (user_id) do update set institution_id = excluded.institution_id;

update public.profiles set role = 'officer'
 where email = 'officer@veridex.test';

-- Check:
select email, role from public.profiles order by role;
