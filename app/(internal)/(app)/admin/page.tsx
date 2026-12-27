import { DriveRepairs } from "./DriveRepairs";
import type { Metadata } from "next";
import { createSessionClient } from "@/lib/supabase/session";
import { requirePageRole } from "@/lib/access";
import { APP_ROLES, ROLE_GROUP_ENV, ROLE_LABELS, roleGroups, type AppRole } from "@/lib/roles";
import { googleMode } from "@/lib/google";
import { formatDateTime, nowMs } from "@/lib/dates";
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui";
import { ActionButton } from "@/components/ActionButton";
import { AddRoleForm, SettingsForm, SitePasswordForm } from "./forms";
import { backupNow, removeManualRole, retryJob, setSiteProtection, syncRolesNow } from "@/app/actions/admin";
import { TestAlertButton } from "./TestAlertButton";
import { alertWebhook } from "@/lib/alerts";
import { SITE_PASSWORD_MIN } from "@/lib/siteAccess";
import { ACCESS_TTL_MS } from "@/lib/siteAccessState";
import { publicSiteHosts, publicSiteUrl, sitePreviewEnabled } from "@/lib/site/config";
import { backupStores } from "@/lib/backup/job";
import { isStaging } from "@/lib/staging";
import { StagingCard } from "./StagingCard";
import { AppFeedbackList } from "./AppFeedbackList";

export const metadata: Metadata = { title: "Admin" };

// Admin (IT): role mapping (groups from env), manual role members, settings,
// and the jobs queue (Chat, Drive, role sync) with retries.
export default async function AdminPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  await requirePageRole(["admin"], { page: "Admin" });
  const { demo } = await searchParams;
  const supabase = await createSessionClient();
  const [repairs, checks, { data: members }, { data: jobs }, { data: settings }, { data: backups }, { data: feedback }, { data: siteAccess }] = await Promise.all([
    supabase.rpc("drive_repairs"),
    supabase.rpc("album_checks"),
    supabase.from("role_members").select("*").order("role").order("email"),
    supabase.from("jobs").select("id, kind, status, attempts, max_attempts, last_error, run_after, updated_at, idempotency_key").order("id", { ascending: false }).limit(50),
    supabase.from("app_settings").select("key, value").order("key"),
    supabase.from("backup_runs").select("id, started_at, finished_at, status, targets, folder_url, tables, rows_total, files, error").order("id", { ascending: false }).limit(5),
    // Feedback on the app (round 2026-12-20): the newest first.
    supabase.from("app_feedback").select("id, kind, message, page, roles, created_at, done_at, done_by, profiles(full_name, email)").order("created_at", { ascending: false }).limit(100),
    // The website's password (2026-12-21): whether it is on and whether one is set – never the hash itself.
    supabase.from("site_access").select("enabled, password_hash, updated_at, updated_by").eq("id", true).maybeSingle(),
  ]);
  // A missing row counts as locked, as in the proxy (lib/siteAccessState.ts).
  const siteLocked = siteAccess?.enabled !== false;
  const sitePasswordSet = Boolean(siteAccess?.password_hash);
  const siteAddress = publicSiteHosts().length ? publicSiteUrl() : null;
  // Where the nightly backup goes (round 2026-12-19): Drive and/or a server folder, from the environment.
  const backupTargets = backupStores(process.env).map((s) => (s.kind === "drive" ? "Google Drive" : "server folder"));
  const lastGood = (backups ?? []).find((b) => b.status === "done");
  const backupStale = !lastGood || Date.parse(lastGood.started_at) < nowMs() - 2 * 86_400_000;
  const groups = roleGroups();
  const mode = googleMode();

  return (
    <>
      <PageHeader title="Admin" description="Role mapping, settings and background jobs." />
      <div className="space-y-6">
        {/* Staging builds only (a build-time constant), and only on the staging site. */}
        {process.env.NEXT_PUBLIC_APP_ENV === "staging" && isStaging() && <StagingCard result={demo} />}
        {mode === "fake" && (
          <Alert tone="warning">
            Google services run in <strong>fake mode</strong> (no service account configured): Chat spaces, messages and the Drive
            photo folders are recorded in the database only (<code>npm run fake:drive</code> puts files into a folder).
          </Alert>
        )}
        {repairs.error || checks.error ? (
          <Alert tone="warning">Drive repair information could not be loaded. Reload to try again.</Alert>
        ) : (repairs.data.length > 0 || !!checks.data[0]?.overdue) && (
          <DriveRepairs events={repairs.data} albums={checks.data[0] ?? { albums: 0, overdue: 0 }} />
        )}
        <Card data-testid="site-access">
          <CardHeader>
            <CardTitle>Public website</CardTitle>
            <Badge tone={siteLocked ? "amber" : "green"} data-testid="site-access-status">
              {siteLocked ? "Password protected" : "Public"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-gray-600">
              {siteLocked
                ? "Until the website goes public, every page of it asks for this password first – on its own domain and in the preview under /site. Share it only with whoever should see the site before launch."
                : "The website is open to everyone. Lock it again to ask for the password before any page."}{" "}
              {siteAddress ? (
                <>
                  Address:{" "}
                  <a href={siteAddress} target="_blank" rel="noopener noreferrer" className="text-esn hover:underline">
                    {siteAddress} ↗
                  </a>
                  .
                </>
              ) : sitePreviewEnabled() ? (
                <>
                  No public domain is set (<code>PUBLIC_SITE_HOSTS</code>); the preview is at{" "}
                  <a href="/site" target="_blank" rel="noopener noreferrer" className="text-esn hover:underline">
                    /site ↗
                  </a>
                  .
                </>
              ) : (
                <>
                  No public domain is set (<code>PUBLIC_SITE_HOSTS</code>) and the preview is off.
                </>
              )}
            </p>
            {siteLocked && !sitePasswordSet && (
              <Alert tone="warning">No password set yet: nobody can open the website. Set one below to let people preview it.</Alert>
            )}
            {siteLocked && <SitePasswordForm hasPassword={sitePasswordSet} minLength={SITE_PASSWORD_MIN} />}
            <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-3">
              {siteLocked ? (
                <ActionButton
                  action={setSiteProtection}
                  input={{ enabled: false }}
                  variant="outline"
                  confirm="Make the website public? Everyone can then open it without the password."
                  done="The website is public now."
                >
                  Make the website public
                </ActionButton>
              ) : (
                <ActionButton action={setSiteProtection} input={{ enabled: true }} variant="outline" done="The website asks for the password again.">
                  Lock the website again
                </ActionButton>
              )}
              <span className="text-xs text-gray-500">
                Changes apply within {Math.round(ACCESS_TTL_MS / 1000)} seconds.
                {siteAccess?.updated_by && (
                  <>
                    {" "}
                    Last changed {formatDateTime(siteAccess.updated_at)} by {siteAccess.updated_by}.
                  </>
                )}
              </span>
            </div>
          </CardContent>
        </Card>
        <AppFeedbackList items={(feedback ?? []).map((f) => ({ ...f, profile: f.profiles as unknown as { full_name: string; email: string } | null }))} />
        <Card data-testid="backups">
          <CardHeader>
            <CardTitle>Backups</CardTitle>
            <ActionButton action={backupNow} input={{}} variant="outline" done="Backup started – it shows here when done." disabled={!backupTargets.length}>
              Back up now
            </ActionButton>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!backupTargets.length ? (
              <Alert tone="warning">
                No backup target: set <code>BACKUP_DRIVE_FOLDER_ID</code> (a Google Drive folder the service account may write) or <code>BACKUP_LOCAL_DIR</code>. Until then only the provider&apos;s own backups exist.
              </Alert>
            ) : (
              <p className="text-gray-600">
                Every night at 01:30 UTC to {backupTargets.join(" and ")}: the whole database (for a restore), every table as CSV, and readable Sheets and a Doc in the
                folder <em>Current</em>. Daily copies 30 days, monthly ones a year. See README → Backups for the restore.
              </p>
            )}
            {backupTargets.length > 0 && backupStale && <Alert tone="error">No successful backup in the last two days – check the jobs below.</Alert>}
            <ul className="divide-y divide-gray-100" data-testid="backup-runs">
              {(backups ?? []).map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                  <Badge tone={b.status === "done" ? "green" : b.status === "failed" ? "red" : "gray"}>{b.status}</Badge>
                  <span>{formatDateTime(b.started_at)}</span>
                  {b.status === "done" && (
                    <span className="text-gray-600">
                      {b.tables} tables · {b.rows_total} rows · {b.files} files
                    </span>
                  )}
                  {b.folder_url && (
                    <a href={b.folder_url} target="_blank" rel="noopener noreferrer" className="text-esn hover:underline">
                      Open ↗
                    </a>
                  )}
                  {b.error && <span className="w-full break-words text-xs text-red-700">{b.error}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Role groups</CardTitle>
            <ActionButton action={syncRolesNow} input={{}} variant="outline">
              Sync roles now
            </ActionButton>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-3">
              Group addresses are configuration variables; members are synced daily and at each login.
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500">
                  <th className="py-1">Role</th>
                  <th>Variable</th>
                  <th>Group</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {APP_ROLES.map((r) => (
                  <tr key={r}>
                    <td className="py-1.5">{ROLE_LABELS[r]}</td>
                    <td className="font-mono text-xs">{ROLE_GROUP_ENV[r]}</td>
                    <td>{groups[r] ?? <span className="text-gray-400">not set</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Role members</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <AddRoleForm />
            <ul className="divide-y divide-gray-100 text-sm">
              {(members ?? []).map((m) => (
                <li key={`${m.email}-${m.role}-${m.source}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="w-40 shrink-0">{ROLE_LABELS[m.role as AppRole] ?? m.role}</span>
                  <span className="mr-auto min-w-0 break-all">{m.email}</span>
                  <Badge tone={m.source === "group" ? "blue" : "gray"}>{m.source === "group" ? "from group" : "manual"}</Badge>
                  {m.source === "manual" && (
                    <ActionButton action={removeManualRole} input={{ email: m.email, role: m.role }} variant="ghost" confirm={`Remove ${m.email} from ${ROLE_LABELS[m.role as AppRole] ?? m.role}?`}>
                      Remove
                    </ActionButton>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <SettingsForm settings={Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Background jobs</CardTitle>
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-500">Latest 50</span>
              <TestAlertButton disabled={!alertWebhook(process.env)} />
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {!alertWebhook(process.env) && (
              <Alert tone="warning" className="mb-3">
                No error alerts: set <code>ALERT_CHAT_WEBHOOK_URL</code> (an incoming webhook of IT&apos;s Google Chat space). Until then a job that gives up and a failing page only show here and in Vercel&apos;s logs.
              </Alert>
            )}
            <table className="w-full text-sm" data-testid="jobs-table">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500">
                  <th className="py-1">#</th>
                  <th>Kind</th>
                  <th>Status</th>
                  <th>Attempts</th>
                  <th>Updated</th>
                  <th>Error</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(jobs ?? []).map((j) => (
                  <tr key={j.id} className="align-top">
                    <td className="py-1.5 tabular-nums">{j.id}</td>
                    <td className="font-mono text-xs" title={j.idempotency_key}>{j.kind}</td>
                    <td>
                      <Badge tone={j.status === "done" ? "green" : j.status === "dead" ? "red" : j.status === "failed" ? "amber" : "blue"}>{j.status}</Badge>
                    </td>
                    <td className="tabular-nums">
                      {j.attempts}/{j.max_attempts}
                    </td>
                    <td className="whitespace-nowrap">{formatDateTime(j.updated_at)}</td>
                    <td className="text-xs text-red-700 max-w-xs break-words">{j.last_error}</td>
                    <td>
                      {(j.status === "dead" || j.status === "failed") && (
                        <ActionButton action={retryJob} input={{ id: j.id }} variant="outline">
                          Retry
                        </ActionButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
