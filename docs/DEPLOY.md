# Deploying: staging and production

One branch, two environments, promoted by tag (decided 2026-12-22, `docs/DECISIONS.md`).

```
feature branch ──PR, CI──▶ main ──CI green──▶ staging          (automatic)
                                 └──tag v2026.12.22, CI green, your OK──▶ production
```

- **`main` is what comes next.** Every push to `main` runs CI (`.github/workflows/ci.yml`); when
  every job is green, `deploy-staging` migrates the staging database and deploys the app to the
  staging Vercel project.
- **"Too many requests … api-upload-free"** in the Deploy step: the day's 5,000 uploads of Vercel's
  free plan are used up, for staging and production together. The site stays as it is; run the failed
  job again a day later. Deploys go up as one archive since 2026-12-29, so this should not come back.
- **The database is kept awake** (since 2026-12-29): Supabase pauses a free project after about a week
  with too few requests. Vercel's timer (`crons` in `vercel.json`) opens `/api/awake` four times a day, for
  production and staging; it asks the database one question. Does production's not
  answer twice in a row, IT gets an alert in Chat (`ALERT_CHAT_WEBHOOK_URL`). Is a project paused all the same (Supabase
  writes to its owner a week before), restore it in the Supabase dashboard. Paid projects are never paused.
- **The same code is not tested twice** (since 2026-12-29). After a merge the job `already-tested`
  (`scripts/ci-already-tested.mjs`) compares the code on `main` with the code that passed in the pull
  request. Is it the same, the checks are skipped and staging is deployed at once. Was something else
  merged in between, was it pushed directly, or can it not find out, all checks run as before.
  To run them all by hand: a pull request, or an empty commit pushed to `main`.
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
back – see the rules below. Back past a release that changed the Drive jobs: read the next section first.

### Releases that change the Drive jobs

The first one is the release with `20261227000100_drive_identity.sql`; its migration refuses to run on production
while a job runs, and unless the mark of step 1 (`job_runner_url_paused`) is there – no address at all does not count.
A database that `private.config` does not call `staging` or `development` is treated as production, unless it is
empty. Those two are let through before anything is checked, also while a job runs. (`npm run test:migration`.) A worker of the version before finds folders and Docs by name, so it must not work next to
the new one. In the SQL editor of production:

1. **Pause:** nothing starts jobs from now on; the app queues them, and they wait (Chat messages too).
   ```sql
   update private.config set key = 'job_runner_url_paused' where key = 'job_runner_url';
   ```
2. **Let the running ones finish.** Repeat until it says 0 (a request already on its way may still start some, so
   wait a minute before the first look). A job whose worker died stays `running`: older than ten minutes, set it
   back with `update public.jobs set status = 'pending', locked_at = null, locked_by = null where status =
   'running' and locked_at < now() - interval '10 minutes';`.
   ```sql
   select count(*) from public.jobs where status = 'running';
   ```
3. **Release** as above: tag, approve. Wait until the run is green ("The site answers").
4. **Check** in Vercel that the new deployment is the current one of production.
5. **Resume:**
   ```sql
   update private.config set key = 'job_runner_url' where key = 'job_runner_url_paused';
   ```
   Look at Admin → Jobs a few minutes later: no failed Drive job. And at Admin, "Folders to put right in
   Drive": it fills as the jobs look at the folders.
6. **What is still open:** run `scripts/drive-cutover.sql` in the SQL editor before and after step 5 (it only reads):
   whether the jobs are paused, folder ids not confirmed in Drive yet, folders in dispute, old exports nobody has
   dealt with. Again until the open ones are 0. An old export that is dealt with in Drive:
   `update public.drive_old_exports set settled_at = now() where file_id = '…';`
   Where folders were joined in Drive before the release, `scripts/drive-retired-ids.sql` says whether the app still
   knows an old one: fill in their ids (not in the repository) and how many there are, before step 5. It ends with an error
   unless that number fits, and it must find none; otherwise leave the
   jobs paused and put the event's row right first.

**Who looks at albums:** the app asks Drive once about every photo folder after the release (about 100 an hour, those
of members' events first), and about members' events every week from then on. Until the first round is through, an
old album shared with guests is not known. **IT** has what it finds, and whether it keeps up, at Admin,
"Folders to put right in Drive", and jobs that fail at Admin → Jobs.

**Rolling back past such a release:** pause first (step 1 and 2), then promote the older deployment, and **leave the
jobs paused** until a newer version is live again. The older app works, but its Chat, Drive and role jobs wait. Do
not resume them on the older version: its photo jobs would look for folders by name and store what they find.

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
| `GOOGLE_CHAT_CARDS` | empty = the status of each event's space is a card and messages have buttons, once Google allows it (section 2a, step 9), text with links until then; `off` = always text | optional |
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
   description; the rest is step 9.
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
9. **Cards and buttons in Chat:** add `https://www.googleapis.com/auth/chat.memberships.app` to the
   delegation of step 4. Then Chat API → Configuration: interactive features **on** with "Join spaces and
   group conversations", HTTP endpoint URL `https://events.esnmesa.org/api/chat`, visible only to the bot
   user, App status **Live**. With interactive features off Google calls the app "disabled by the developer"
   and lets it into no space (tried 2026-12-28). Nothing answers at that address: the app only sends, and
   its buttons are links. Run the check below: it posts and pins a card, and a message with a button in the
   card's thread. If it says the status went out as text, the app may not join the space yet. Nothing
   to set on Vercel: the app tries it by itself, and replaces a status it posted as text by the card.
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

**Proof on real Drive** (once, before the release with the event folders of 2026-12-27): `npm run proof:drive`
on two empty test drives with the bot user in its real role. It shows what Google's documentation leaves open
(reserved folder ids in a shared drive, reading who may open a folder, moves with contents, stamps on copies), and
that the app's jobs refuse where they should. How to run it is at the top of `scripts/drive-proof.mjs`. It refuses
the real drives, and test drives whose name, members or contents are not what the private input file says. An outside
guest gets read access to empty folders only; that access is taken away and checked before anything goes to the bin,
and the run fails if it, or any other clean-up, cannot be confirmed. The jobs use a database made for the run.
If anybody or anything unexpected turns up in the test drives, the test work ends, the guest is taken out, and the
rest stays for somebody to look at. First `npm run proof:drive -- --check-settings`: whether the settings mean the
drives written down as production.

**Old exports in Drive.** The Docs exported before 2026-12-27 are listed in `public.drive_old_exports` (event, kind,
file id); the app leaves them alone.

**"The folder … in Drive is gone / was moved / is in the bin"** (a failed Drive job): a semester folder is not where
the app knows it, or that of a category or series in the workspace drive. Put it back in Drive, and the job goes
through on "Retry". Only if it is gone for good, let the app look by name again (photo drive, categories):
`delete from public.drive_containers where path = 'Public Events/2026 WiSe';` For a series, whose path is
`series:<id>`, the app then makes a new folder, or stops and asks if there is one of that name; a reviewed id in
`drive_series.folder_choice` has to go as well.

**Places in the photo drive** (2026-12-27). A semester may be there under another name ("WiSe_26-27", "Wise_26",
"26/27 WiSe"). The app makes no second folder then and takes none by such a name; its photo jobs for that semester fail
until somebody has set the right folder. So before the jobs are resumed, `photos` in `scripts/drive-series.sql` gets
"Public Events", "Internal Events" and the current semester of each, by id; `scripts/drive-cutover.sql` lists what is
set. Two folders for one semester are for a person to compare: nothing goes to the bin because the app stopped.
"Network Events" is kept by hand.
The version before looks for "2026 WiSe" by name, so it may make a second one until the moment of the release. Hence,
inside the pause, right before `scripts/drive-series.sql` and once more before resuming:
`npm run check:places -- --list <the private list>`. It only reads. It stops at a category, series or photo place that is not
where the list says, is called like another one or is on the list twice; at a folder of this semester or a later one that
is not on the list or there twice; and if somebody may open the workspaces but not the photos. Older semesters are only
named: the app makes no album in one with another name until it is set. As long as it
says STOP, the jobs stay paused.

**Series in Event Workspaces** (2026-12-27). A workspace lies in `<category>/<series>/<edition>`; the photo drive keeps
audience, semester and album. The app takes no existing series folder by its name. After the migration, still inside
the release pause, fill in `scripts/drive-series.sql` and run it: the ids of the six category folders, without which
the app makes no workspace at all (it never makes a category or looks for one by name), and the reviewed series
(category, name, folder id). More series can follow with later batches.
Before that, `scripts/drive-series-check.sql` (reads only) shows which series the app has already that may be one of the list, and
which events ahead would get its place. A person decides; the same ones go into `joined`, by id. Without that a series of the
same name stops the import. It queues no job: compare `select count(*), max(id::text) from jobs` before and after. Its result lists the events
ahead that now have a place and no folder. At a series that has a folder and is not on
the list the app stops and asks the Events team, which is safe but slow.
**Semester folders at the top** ("2026 WiSe", "WiSe_26-27") are what the version before made, until the moment of the
release. The new version makes none and puts nothing new into them; the workspaces in them go on where they are, their
Docs are kept up to date, and nothing is moved or deleted by the release. Before it, look once more which events got a
folder there since the last look. Whoever sorts the old workspaces takes them from there; an empty semester folder can
then go to the bin by hand.
Who moves old workspaces out of the semester folders does so in Drive: the app never moves them, and takes over the
series of the folder it finds them in with the event's next change. Do not rename or move semester folders of the
photo drive while jobs run.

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
