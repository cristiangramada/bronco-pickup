-- Intentionally empty.
-- Reference data (sports, locations, location→sport mapping) is part of the migrations because
-- every environment needs it. Local-only demo accounts and time-relative games are created by
-- `npm run db:seed` (scripts/seed-local.mjs), which goes through Supabase Auth and the real RPCs
-- and refuses to run against anything but a local stack.
select 1;
