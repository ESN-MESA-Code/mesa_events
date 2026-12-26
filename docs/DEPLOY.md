# Deploying: staging and production

One branch, two environments, promoted by tag (decided 2026-12-22, `docs/DECISIONS.md`).

```
feature branch ──PR, CI──▶ main ──CI green──▶ staging          (automatic)
                                 └──tag v2026.12.22, CI green, your OK──▶ production
```

- **`main` is what comes next.** Every push to `main` runs CI (`.github/workflows/ci.yml`); when
  every job is green, `deploy-staging` migrates the staging database and deploys the app to the
  staging Vercel project.
- **Production is a version tag on a commit of `main`.** Pushing `v2026.12.22` does not run the checks
  again (since 2026-12-24): the job `main-green` only confirms that the tagged commit already has a
  green CI run on `main`, so tag a commit once its run on `main` has passed. Then `deploy-production` waits for an approval on the GitHub
  Environment `production`, then migrates the production database and deploys the same commit.
  "What is live?" = the newest `v*` tag.
- **No `production` branch.** A second long-lived branch drifts from `main` (hotfixes on one,
  forgotten on the other); a tag cannot.
- **Vercel never builds from Git.** `vercel.json` turns Git deployments off for both projects. The
  workflow (`.github/workflows/deploy.yml`) builds in the GitHub runner with the Vercel project's
  environment variables and uploads the build – so the database is always migrated *before* the
  app that needs it goes live, and nothing deploys that CI has not passed.
- Until an environment has its Vercel project set up (the variable `VERCEL_PROJECT_ID`), its
  deploy job only writes a notice and skips; CI stays green.

## Releasing

```bash
git checkout main && git pull
git tag v2026.12.22            # the date; a second release that day: v2026.12.22.2
git push origin v2026.12.22
```

Then GitHub → Actions → the run of the tag → **Review deployments** → approve `production`.
The run checks that the tag is on `main` and that the production environment points at the
production Supabase project before it touches anything.

**Rollback:** in Vercel → mesa-events → Deployments, "Promote to Production" on the previous one
(instant), or tag the previous good commit again (`v2026.12.22.3` on it). Migrations are not rolled
back – see the rules below.

## Rules for migrations

1. **They run in CI, not from a laptop.** Staging gets every migration first (on the push to `main`),
   production only at the next tag. (By hand only to repair; check the linked ref twice.)
2. **They must work with the app that is still live.** The database is migrated about a minute
   before the new app is. Add first (new column, new function), remove in a later release once no
   live code uses the old thing. Renames = add, copy, switch the app, drop later.
3. **Never `supabase/seed.sql` and never the staging demo data on production** – `db push` does not
   seed, and the demo functions refuse unless `private.config` says `environment = staging`.
4. **Merged branches may bring older-dated migrations** (a branch started before the last release):
   the deploy pushes with `--include-all`, so they run too – which is why rule 2 matters. By hand
   that needs `--include-all` as well.
5. A failed migration stops the deploy: the old app keeps running on the old schema. Fix forward
   with a new migration on `main`.

## One-time setup

### 1. Supabase – the production project

1. Supabase dashboard → New project, e.g. `mesa-events` (region **EU Central / Frankfurt**, the
   plan the association pays for – Free pauses after a week without traffic). Pick a strong
   database password and keep it: it becomes the secret `SUPABASE_DB_PASSWORD`.
2. Note the **ref** (`https://<ref>.supabase.co`), the **anon key** and the **service-role key**
   (Settings → API).
3. Database → Extensions: enable **pg_cron** and **pg_net** (the migrations need both).
4. Authentication → Providers: **Google** only (the Workspace's internal OAuth client, as in
   MESAttendance), Email off. URL Configuration: Site URL `https://events.esnmesa.org`, redirect
   URL `https://events.esnmesa.org/auth/callback`. In Google Cloud add
   `https://<ref>.supabase.co/auth/v1/callback` to the OAuth client's redirect URIs.
5. The migrations arrive with the first production deploy (step 4 below). After that, in the SQL
   editor:

   ```sql
   insert into private.config (key, value) values
     ('job_runner_url', 'https://events.esnmesa.org/api/jobs/run'),
     ('job_runner_secret', '<JOBS_SECRET – the same value as in Vercel>'),
     ('workspace_domain', 'esnmesa.org')
   on conflict (key) do update set value = excluded.value;
   ```

   Never add an `environment` row here – only staging has one.

**Access token for CI:** supabase.com → Account → Access Tokens → "github-deploy". It acts as your
account on every project you can reach; better a dedicated Supabase user (e.g. it@esnmesa.org)
that is a member of only the two MESA projects. Staging and production may share the token; the
database passwords differ.

### 2. Vercel – two projects

Create both under the association's Vercel team (Add New → Project). Import the GitHub repository
or create the project with the CLI – either way `vercel.json` keeps Git from deploying:

| | Staging | Production |
|---|---|---|
| Project name | `mesa-events-staging` | `mesa-events` |
| Framework | Next.js (defaults) | Next.js (defaults) |
| Functions region | Frankfurt `fra1` – set in `vercel.json` (`regions`), which the prebuilt deploys use; check: the response header `x-vercel-id` reads `fra1::fra1::…` | same |
| Domain | `staging.events.esnmesa.org` | `events.esnmesa.org` |
| Environment variables | `.env.staging.example`, `docs/STAGING.md` | the table below |

Enter the variables under Settings → Environment Variables for the **Production** environment of
each project (the workflow pulls that one; "Preview" and "Development" stay empty). `NEXT_PUBLIC_*`
values are baked in at build time – change one, then deploy again.

**Production variables** (every one is documented in `.env.example`):

| Variable | Value | |
|---|---|---|
| `APP_ENV` | `production` | required |
| `NEXT_PUBLIC_APP_ENV` | `production` | required, build time |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<prod-ref>.supabase.co` | required, build time |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key | required, build time |
| `SUPABASE_SERVICE_ROLE_KEY` | service-role key – mark **Sensitive** | required |
| `PRODUCTION_SUPABASE_PROJECT_REF` | `<prod-ref>` | required (the staging gates compare against it) |
| `APP_BASE_URL` | `https://events.esnmesa.org` | required |
| `NEXT_PUBLIC_GOOGLE_WORKSPACE_DOMAIN` | `esnmesa.org` | required, build time |
| `JOBS_SECRET` | `openssl rand -base64 48` – Sensitive; same value in `private.config` | required |
| `GROUP_EVENTS`, `GROUP_COMMS`, `GROUP_FINANCE`, `GROUP_EXECUTIVES`, `GROUP_BOARD`, `GROUP_HR`, `GROUP_NEWBIES`, `GROUP_ADMINS` | the Workspace groups (`events@esnmesa.org` …, IT = `it@esnmesa.org`) | required |
| `GOOGLE_MODE` | `real` | required |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `…@….iam.gserviceaccount.com` | required |
| `GCP_PROJECT_NUMBER`, `GCP_WORKLOAD_IDENTITY_POOL_ID`, `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID` | the Cloud project's number, `vercel`, `vercel` (section 2a) – no key | required |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | only without federation (e.g. the Docker/VPS target): a JSON key's private key with `\n` line breaks – Sensitive | instead of the three above |
| `GOOGLE_ADMIN_SUBJECT` | a Workspace admin the Directory API impersonates | required (role sync) |
| `GOOGLE_CHAT_SUBJECT` | `events-bot@esnmesa.org` | required (Chat spaces) |
| `GOOGLE_CHAT_CARDS` | `on` = the status message of each event's space is a card with buttons (section 2a, step 9); empty = text with links | optional |
| `GOOGLE_CALENDAR_SYNC` | `on` = members get a "MESA Events" calendar in their Google Calendar and the personal iCal links stop working (section 2a, step 10); empty = iCal links | optional |
| `DRIVE_PHOTOS_FOLDER_ID` | the photo shared drive's own id – the app makes `Public Events` and `Internal Events` in it (before 2026-12-25 this was the `Public Events` folder; left like that, the app makes a second `Public Events` inside it) | required (photos) |
| `DRIVE_WORKSPACES_FOLDER_ID` | root folder of the event-workspaces shared drive | required (Playbook workspaces) |
| `BACKUP_DRIVE_FOLDER_ID` | backup folder (shared with IT and the Board only) | required (nightly backup) |
| `ALERT_CHAT_WEBHOOK_URL` | incoming webhook of IT's Google Chat space (Space → Apps & integrations → Webhooks) | recommended (error alerts) |
| `GOOGLE_DRIVE_SUBJECT` | a Workspace user for Drive, if not the service account itself | optional |
| `SHOW_LINK_SECRET` | `openssl rand -base64 48` | recommended (else derived from the service-role key) |
| `FEEDBACK_IP_SECRET` | `openssl rand -base64 48` | optional |
| `ADDRESS_LOOKUP`, `PHOTON_URL` | unset = the public Photon | optional |
| `FEATURE_APPRECIATION` | `true` / `false` overrides the database switch | optional |
| `PRETIX_URL`, `PRETIX_ORGANIZER` | only for another pretix | optional |

**Never on production:** `NEXT_PUBLIC_LOCAL_LOGIN`, `STAGING_SUPABASE_PROJECT_REF`,
`STAGING_ACCESS_CODE`, `GOOGLE_MODE=fake`. `BACKUP_LOCAL_DIR` does nothing on Vercel (no disk).

**Token for CI:** vercel.com → Account Settings → Tokens → "github-deploy", scope = the team.
**IDs:** Team → Settings → General → *Team ID* (`VERCEL_ORG_ID`); each project → Settings →
General → *Project ID* (`VERCEL_PROJECT_ID`).

### 2a. Google Workspace – service account, bot user, drives

Staging always runs on the fakes, so real Google is first used by production. Set it up and check
it from a laptop before the first production deploy:

1. **Cloud project** (console.cloud.google.com, organization `esnmesa.org`): enable the Admin SDK
   API, Google Chat API and Google Drive API. Google Chat API → Configuration: name, avatar,
   description, interactive features off, available to nobody.
2. **Service account** without project roles and **without a key** – production signs through
   workload identity federation (decided 2026-12-23):
   - enable the IAM Service Account Credentials API and the Security Token Service API;
   - Vercel → Team → Settings → Security → OIDC Federation, issuer mode **Team**;
   - IAM & Admin → Workload Identity Federation → pool `vercel`, provider `vercel` (OIDC):
     issuer `https://oidc.vercel.com/<team-slug>`, allowed audience `https://vercel.com/<team-slug>`,
     mapping `google.subject = assertion.sub`, condition
     `assertion.sub == 'owner:<team-slug>:project:mesa-events:environment:production'`;
   - on the service account grant **Service Account Token Creator** (not just "User": domain-wide
     delegation needs IAM's `signJwt`) to
     `principal://iam.googleapis.com/projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/vercel/subject/owner:<team-slug>:project:mesa-events:environment:production`;
   - for the check below, the same role to your own admin account.
3. **Bot user** `events-bot@esnmesa.org` with a licence, Chat and Drive on; sign in as it once.
4. **Domain-wide delegation** (Admin console → Security → API controls): the service account's
   Unique ID with `chat.spaces`, `chat.memberships`, `chat.messages`, `drive`,
   `admin.directory.group.member.readonly` (all `https://www.googleapis.com/auth/…`).
5. **Groups:** a custom admin role with only Admin API → Groups → Read, assigned to the bot user;
   `GOOGLE_ADMIN_SUBJECT` = the bot user.
6. **Drives:** photos, event workspaces, backups (IT and Board only) – the bot user as Content
   manager of each; `GOOGLE_DRIVE_SUBJECT` = the bot user.
7. **Sign-in:** an OAuth client (Web, audience Internal) with the Supabase callback
   `https://<ref>.supabase.co/auth/v1/callback`.
8. **Alerts:** a webhook in IT's Chat space (`ALERT_CHAT_WEBHOOK_URL`).
9. **Status cards** (optional): add `https://www.googleapis.com/auth/chat.memberships.app` to the
   delegation of step 4, make the Chat app available to the bot user (Chat API → Configuration →
   Visibility), set `GOOGLE_CHAT_CARDS=on` in `.env.google-check` and run the check below; it posts
   and pins one. Only then set it on Vercel.
10. **Members' Google calendars** (optional): enable the Google Calendar API, add
   `https://www.googleapis.com/auth/calendar.app.created` to the delegation of step 4 (it covers
   only calendars the app creates, not members' own), set `GOOGLE_CALENDAR_SYNC=on` in
   `.env.google-check` and run the check below: it makes a calendar in the `--member` account,
   writes an entry and deletes both. Then set it on Vercel and redeploy. Within the hour every
   member who accepted the rules gets the calendar (one every 5 seconds). **From that moment the
   personal iCal links answer "gone"** – tell the members. Setting it back to empty stops the
   updates and brings the links back; the calendars stay until a member deletes theirs.

**Check:** put the variables (names as in the table above) into `.env.google-check`, install the
Google Cloud CLI, `gcloud auth login` with your admin account, and run

```bash
npm run check:google -- --member you@esnmesa.org
```

Without a key it signs through your login; only that first step differs from Vercel, where the
project's OIDC token is exchanged instead. (With a JSON key: `--key <file.json>`.)

It reads the groups, creates a Chat space with you and posts in it, sends you a direct message,
writes and trashes a folder in each drive, and posts a test alert – with the app's own clients, no
app and no database. Each failure comes with what to fix. Afterwards delete the space
"MESA Events check – delete me" in Chat (the app may not delete spaces).

### 3. GitHub – environments, variables, secrets

The environments exist already (set up 2026-12-22): **staging** (deploys only from `main`) and
**production** (deploys only from `v*` tags, needs a reviewer's approval – add more reviewers under
Settings → Environments → production). Fill them in (`gh` from the repository, or the web UI):

```bash
R=ESN-MESA-Code/mesa_events

# Repository: which project is production (the guard on both environments)
gh variable set PRODUCTION_SUPABASE_PROJECT_REF -R $R --body <prod-ref>

# Staging (SUPABASE_PROJECT_REF is set: ujyecyhwetaqivlnssvz)
gh variable set VERCEL_ORG_ID       -R $R --env staging --body <team-id>
gh variable set VERCEL_PROJECT_ID   -R $R --env staging --body <staging-project-id>
gh variable set APP_URL             -R $R --env staging --body https://staging.events.esnmesa.org
gh secret   set SUPABASE_ACCESS_TOKEN -R $R --env staging      # paste when asked
gh secret   set SUPABASE_DB_PASSWORD  -R $R --env staging
gh secret   set VERCEL_TOKEN          -R $R --env staging

# Production
gh variable set SUPABASE_PROJECT_REF -R $R --env production --body <prod-ref>
gh variable set VERCEL_ORG_ID        -R $R --env production --body <team-id>
gh variable set VERCEL_PROJECT_ID    -R $R --env production --body <production-project-id>
gh variable set APP_URL              -R $R --env production --body https://events.esnmesa.org
gh secret   set SUPABASE_ACCESS_TOKEN -R $R --env production
gh secret   set SUPABASE_DB_PASSWORD  -R $R --env production
gh secret   set VERCEL_TOKEN          -R $R --env production
```

`gh secret set` without `--body` asks for the value, so it does not end up in the shell history.

### 4. First deploys

1. Staging: push anything to `main` (or re-run the latest CI run). Check the staging pre-flight list
   in `docs/STAGING.md`.
2. Production: tag `main` as above and approve. Then the `private.config` rows (step 1.5), and in
   the app: Admin → Background jobs after the first minute, sign in with Google, check that the role
   sync gave the teams their roles. Press "Send test alert" (same card) and check IT's Chat space.

### 5. `main` is protected

Since 2026-12-22: changes reach `main` through a pull request, with the status checks "Lint, types,
unit tests, generated files", "Database and RLS tests", "End-to-end (production build) and bundle
scan" and "Docker image" green; no force pushes, no deleting. Repository admins can still push in an
emergency (GitHub shows the bypass).
