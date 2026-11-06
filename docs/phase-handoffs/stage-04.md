# Stage 4 Handoff — Profiles & avatars

Date: 2026-11-05 · Phase prompt: `implementation-prompts/05-profiles-and-avatars.md` · Branch: `stage-04-profiles` (from `main` at `7048fbb`, which includes PR #2 and PR #3) · Status: **complete, approved by the owner (2026-11-05)**

Nothing is committed or pushed; all changes are in the working tree on `stage-04-profiles`.

## Completed work

- **`/profile` (FR-02)**, replacing the Stage 3 "not available yet" placeholder:
  - **Player card:** photo or initials, display name, "CPP student" (plus "Administrator" when applicable), and the CPP email, which is read-only and labelled private.
  - **Profile details form:**
    - Display name (1–80).
    - Short bio (0–500, marked private, with a characters-left count).
    - Preferred sports as real checkboxes for all 13 A07 sports.
    - One skill level (Beginner/Intermediate/Advanced, A08) per selected sport. The requirement's plural "skill levels" is kept, not the prototype's single global select.
  - **Removed:** the reference's "Games joined/hosted" counts, which have no backing query yet.
- **Optional avatar (D06):**
  - **Upload:** the student picks a file and sees a local preview labelled "not saved yet", then chooses Upload photo. They can also Replace or Remove it.
  - **Processing on the server (trusted boundary)** (`src/data/avatar-image.ts`, `sharp`/libvips):
    1. Size check (≤ 2 MiB on the actual bytes, not the declared size).
    2. Magic-byte check: JPEG, PNG or WebP only. SVG, GIF, HTML and disguised files are rejected.
    3. Full decode. The decoded format must match, the image must be at least 16×16 px and at most 40 MP (decompression-bomb guard).
    4. EXIF orientation applied, then re-encoded to a **512×512 WebP with no metadata** (EXIF, GPS, XMP and ICC dropped; first frame only).
  - **Stored** at `<user id>/<random uuid>.webp`. Objects are immutable, so a new photo always gets a new name.
  - **Replace order:** store the new object → point the profile at it → delete the old one.
  - **Partial failures:**
    - If the profile update fails, the new object is deleted again and the old photo stays.
    - Leftovers from a failed cleanup are cleared before the next upload.
    - Removal clears the profile reference first, then deletes the object.
  - **Fallback:** initials everywhere, also when an image fails to load.
- **Serving avatars:** `GET /api/avatars/<user id>/<file>.webp`, signed-in confirmed students only.
  - Visitors and bad paths get the same 404 (A03).
  - Responses are always `image/webp`, with `nosniff`, a sandboxing CSP and same-origin CORP, and are cached privately for one hour.
  - Storage RLS checks the caller again.
- **Consistent display:** a shared `<Avatar>` component (`src/components/ui/avatar.tsx`). The sidebar now shows the photo or two-letter initials. Game details get name and avatar live from the profile through `get_game` (verified in the DB tests); the organizer id never changes. Messages (phase 10) should use the same component.
- **Private vs public data:** the full profile (bio, sports, skills, email, role) is read only by its owner, through RLS. Other students see only id, display name and avatar reference via `get_game`; visitors see neither (A03). There is no public profile page (D02).
- **Layers:**
  - `src/domain/profile-rules.ts`: parse/validate, skill map, initials.
  - `src/domain/avatar-rules.ts`: limits, magic bytes, safe paths, avatar URL.
  - `src/application/profile.ts`: `saveProfile`, `replaceAvatar` and `removeAvatar` over `ProfileRepository` and `AvatarProcessor` ports.
  - `src/data/profile-repository.ts`: Supabase adapter (column allowlist, Storage).
  - `src/features/profile/`: Server Actions, form and photo card.

### Database (migration `20261105000700_profile_avatars.sql`, applied to the local stack only)

- **Bucket `avatars`:** now accepts `image/webp` only (2 MiB, still private).
- **Insert policy** requires all of:
  - an eligible student;
  - the exact name `<own id>/<lower-case uuid>.webp`;
  - fewer than 3 existing objects in the folder.
- **Update policy dropped:** no overwrites, even by the owner. Read and delete policies are unchanged.
- **`profiles.avatar_path`:** the constraint now requires the same strict name for the row's own id. A new trigger, `profiles_avatar_exists`, requires the object to exist, so a profile can't point at another student's image or a missing one.
- **Helpers:** `app_private.is_avatar_object_name`, `avatar_object_count` and `avatar_object_exists`.
- `supabase gen types` output is unchanged (only `app_private` and `storage` changed).

### Files

New:
- `supabase/migrations/20261105000700_profile_avatars.sql`
- `src/domain/profile-rules.ts`, `avatar-rules.ts` (+ tests)
- `src/application/profile.ts` (+ test)
- `src/data/profile-repository.ts`, `avatar-image.ts` (+ tests)
- `src/components/ui/avatar.tsx` (+ test)
- `src/features/profile/actions.ts`, `profile-form.tsx`, `avatar-card.tsx`
- `src/app/api/avatars/[userId]/[file]/route.ts`
- `tests/db/profiles.test.ts`, `e2e/profile.spec.ts`

Changed:
- `src/app/(app)/profile/page.tsx` (placeholder → real page).
- `src/components/layout/account-area.tsx` (avatar in the sidebar).
- `next.config.ts`: Server Action body limit 2200 KB, for 2 MiB uploads plus multipart overhead.
- `package.json` / lock: `sharp@0.35.5` pinned as a direct dependency. It was already installed as Next's dependency, so nothing new was downloaded.
- `tests/db/storage.test.ts` (rewritten for the narrowed rules), `tests/db/global-setup.ts` and `e2e/support/local-stack.ts`: teardown deletes avatar objects through the Storage API, because Storage refuses SQL deletes.
- `vitest.db.config.mts` (adds the repository mapping test to the DB coverage run).
- `e2e/auth.spec.ts` (the `/profile` heading is now "Your player card").
- `app/README.md`, `app/supabase/README.md`.
- Dated amendments in `docs/data-and-api-contracts.md` and `docs/requirements-traceability.md`.

## Decisions and deviations

- **Server Actions instead of `GET/PATCH /api/profile` and `POST /api/profile/avatar`**, as in Stage 3 (same-origin CSRF protection). The page reads the profile on the server. Recorded in the contracts amendment.
- **Avatars are served through a same-origin route, not Storage signed URLs.** Signed URLs change on every render, so browsers could never cache them, and they put expiring tokens into the HTML. The route repeats the A03 check and fixes the response type.
- **Everything is stored as WebP 512×512.** One output format makes the Storage rules strict (WebP only) and guarantees metadata removal; 512 px is plenty for 104 px display at high DPI.
- **The Storage rules were narrowed** (WebP-only, uuid names, no overwrite, max 3 objects) so the direct-API path matches the app's path as closely as possible. See the first open issue for what this cannot cover.
- **A skill level is required for every selected sport.** The database still accepts a subset, so this is an app-level rule. Unchecking a sport drops its level.
- **The bio counts LF line breaks.** Browsers submit CRLF; it is stored as LF, so the 500 limit matches what the student sees.
- **The profile form is controlled and submitted in a transition**, so React's automatic form reset never wipes typed values on a failed save. It uses `method="post"`, so nothing typed can reach a URL before hydration. Before hydration it doesn't save; the photo forms work as plain posts.
- **Form refresh after an external change:** the details form isn't re-created when the profile changes in another tab; a reload shows the latest values. The shell and photo card refresh after each save (`refresh()`).
- **The 2200 KB body limit applies to every Server Action**, not just uploads. Other actions only receive small forms.
- **No browser Supabase client was added.** Uploads go through the server, so the processing can't be skipped by the app.
- The phase prompt names the handoff `phase-05.md`; per your instructions it is `stage-04.md`.

## Validation (actually executed, 2026-11-05, Windows 11, Node 24.18.0, Docker 29.9.2, local Supabase only)

| Command (in `app/`) | Result |
|---|---|
| `npm run check` | exit 0: ESLint 0 warnings, typecheck clean, **208/208 unit tests** (20 files), build of 22 routes plus proxy |
| `npm run db:reset` then `npm run test:db` | exit 0: **157/157** (9 DB files + 3 adapter-mapping files) |
| `npx playwright test` (production build on :3100, local Auth/DB/Storage) | **86/86 passed**: 12 new profile tests; 74 auth/shell/axe/responsive |
| `npx vitest run --coverage` (new modules) | `application/profile.ts` 95% statements / 92% branches; `domain/profile-rules.ts` 96/93; `domain/avatar-rules.ts` 100/100; `data/avatar-image.ts` 94/90; `components/ui/avatar.tsx` 100/89 |
| `npm run test:db:coverage` | `profile-repository.ts` 92/87; `game-repository.ts` 96/93; `auth-gateway.ts` 85/81 |
| `grep` of `.next/static` for the secret key's name, its value, `sb_secret_` and `sharp` | 0 / 0 / 0 / 0 |
| Teardown check after the runs: `auth.users` with `bp-e2e-%` / `bp-test-%`, objects in `avatars` | 0 / 0 |
| `supabase gen types` diffed against the committed file | identical |
| `git status` on root originals and `implementation-prompts/` | unchanged |
| `npm audit` | the same 8 moderate dev-tooling advisories as Stages 1–3 |

What the new tests cover (real local services; only the use-case unit tests use fakes):

- **Self-edit and persistence:**
  - Name, bio (with line breaks), sports and per-sport skills are saved and survive a reload, both in the form and in the database row.
  - The sidebar shows the new name and initials.
  - Unchecking a sport removes its level.
  - Invalid input (blank name, 501-character bio, a sport without a level, an unknown sport) is refused with field errors; typed values are kept and nothing is saved.
- **Avatars end to end:**
  - A JPEG carrying EXIF is uploaded. Storage then holds a 512×512 WebP with no EXIF and no trace of the marker text.
  - The served response has the required headers and is cached privately.
  - The photo survives a reload and appears in the sidebar.
  - Replacing creates a new object and the old URL returns 404. Removing brings back the initials and leaves the folder empty.
  - A ~1.7 MB PNG uploads successfully, which proves the raised body limit.
- **Trusted boundary:**
  - SVG and > 2 MB files are refused in the browser (fast feedback), and refused again by the server when sent directly.
  - A script disguised as `photo.png` passes the browser check and is refused by the server; nothing is stored.
  - Unit tests with real libvips also cover GIF, truncated JPEG, a fake PNG header, tiny images, a 64-MP image, EXIF orientation and animated WebP (first frame only).
- **Partial failures:**
  - A failed profile update deletes the new object and keeps the old photo (DB test with a real Storage object).
  - Leftovers are cleared on the next upload.
  - Cleanup failures after a successful change are reported but don't fail the change (unit tests).
- **Cross-user and direct-API attempts (students' own sessions, no app code):**
  - Another student's profile can't be read or edited, through the adapter or PostgREST.
  - An update that includes `role` (or `id`) is refused as a whole.
  - A profile can't point at another student's photo, a missing object or a bad path.
  - Another student's objects can't be uploaded into, overwritten, updated or deleted.
  - The use cases can't act on another id.
  - Visitors can't download avatars through Storage or the app route.
  - In Storage: non-WebP types, SVG, > 2 MiB, bad names and a 4th object are refused, and even the owner can't overwrite an object.
- **Game details:** another student sees the organizer's new name and avatar via `get_game`; a visitor sees no organizer (A03).
- **Accessibility and layout:**
  - axe finds no critical/serious issues on `/profile`, in the normal and error states.
  - Keyboard alone: Space on a sport checkbox, Tab to its level select, arrow keys to choose, Enter to save.
  - No horizontal overflow at 375/768/1024/1440 with a long name.
  - Visually checked at 1440 and 375 (screenshots, not committed).

**Not verified:**
- A hosted Supabase project (the migration has not been applied anywhere but local).
- `sharp` on Vercel's runtime. It is a supported native package there, but no deployment exists yet.
- iPhone HEIC photos. They are rejected by design (D06 lists JPEG/PNG/WebP), and the message says which types work.
- Manual screen-reader passes.
- Browsers other than Chromium.
- The CI workflow (no CI run on this branch).
- Coverage of Server Actions and the two form components: Playwright exercises them but doesn't report coverage.

## Open issues

- **Direct Storage uploads can skip re-encoding: accepted by the owner as decision-log A11 (2026-11-05); revisit before a public launch.**
  - **What's possible:** a student who calls the Storage API directly with their own session can store a WebP that didn't go through the app's re-encoder (for example one that still carries metadata) and point their profile at it.
  - **Why the server can't stop it:** without a server-only credential, the server has no more rights than the student.
  - **What already limits it:** it is WebP-only, ≤ 2 MiB, in their own folder, served only as `image/webp` with `nosniff` and a sandbox CSP, and it affects only their own photo.
  - **Rejected alternative:** the server would publish processed images with the secret key and students would lose insert rights on the bucket. That uses the service role for a narrow step of an ordinary request, which the plan avoids.
- **Orphaned objects:** if both the cleanup and the retry cleanup fail, at most two objects can remain until the student's next upload. There is no scheduled sweeper.
- **Avatar requests cost three round trips:** one Auth `getUser`, one profile read and one Storage download each. The browser cache (1 hour) absorbs repeats. Revisit with the NFR-02 load tests.
- **Cache after sign-out:** a signed-out browser may still hold a cached copy of an avatar for up to an hour. Its URL only appears on signed-in pages.
- **Hosted setup:** apply migration 7. No dashboard changes are needed for this stage.
- npm audit dev-tooling advisories, carried over.

## How to review

```bash
cd app
npm run db:start            # Docker Desktop running
npm run db:reset            # applies migration 7
npm run check
npm run test:db             # 157 tests incl. tests/db/profiles.test.ts and storage.test.ts
npx playwright test         # 86 tests incl. e2e/profile.spec.ts
npm run db:seed && npm run dev   # sign in as a demo student, open http://localhost:3000/profile
```

## Next stage — Stage 5: Game creation & editing (phases 04, 06)

Prerequisites are met:
- Real sessions with `requireSignedIn()`.
- Profiles exist for every student.
- `create_game` / `update_game` RPCs with idempotency and version tokens (Stage 2).
- `<Avatar>` for the organizer display.

Work:
- `/games/new` and `/games/[id]/edit` forms: title, sport, description, campus date/time, location–sport pairing (A07), skill (A08), atmosphere and capacity, with a request id for idempotent create.
- Organizer-only edit with version-conflict handling and the A06 "Updated" note.
- Server Actions that follow the same rule as Stages 3–4: identity from the session only, and every write re-authorized by the database.
- Tests:
  - Non-organizer edit denial through the UI and actions.
  - Double-submit and retry idempotency.
  - Capacity below attendance.
  - Stale-version conflict.
  - Keyboard and mobile checks.
