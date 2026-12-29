// Did CI already pass on exactly this code? (.github/workflows/ci.yml, job
// `already-tested`, on a push to main; docs/DEPLOY.md)
//
// A pull request's run tests its branch merged into main as main was then.
// Is the merged code the branch's own code, and was the branch up to date with
// main, then that is the very code on main now, and testing it again tells
// nothing new. Everything else – something merged in between, a direct push,
// an answer missing, any error – says "no", and all checks run.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The jobs that must have passed: the same as `deploy-staging` needs. */
export const REQUIRED_JOBS = ["Lint, types, unit tests, generated files", "Database and RLS tests", "End-to-end (production build) and bundle scan", "Docker image"];
/** An older run says too little: `npm audit` and the runner's software have moved on. */
export const MAX_AGE_DAYS = 3;

/**
 * Pure (tests/unit/ciAlreadyTested.test.ts).
 * @param {{
 *   sha: string, repo: string, now: number,
 *   pulls: { number: number, merged_at: string | null, merge_commit_sha: string | null, base: string, head: string, headRepo: string | null }[],
 *   pullsOfHead: number[], baseChanged: boolean,
 *   mainTree: string, headTree: string, upToDate: boolean,
 *   runs: { status: string, conclusion: string | null, created_at: string, jobs: { name: string, conclusion: string | null }[] }[],
 * }} f
 * @returns {{ same: boolean, why: string }}
 */
export function alreadyTested(f) {
  const no = (/** @type {string} */ why) => ({ same: false, why });
  const merged = f.pulls.filter((p) => p.merged_at && p.merge_commit_sha === f.sha);
  if (merged.length !== 1) return no("not the merge of one pull request");
  const pr = merged[0];
  if (pr.base !== "main") return no(`#${pr.number} was not merged into main`);
  if (pr.headRepo !== f.repo) return no(`#${pr.number} comes from another repository`);
  // The run does not say against which branch it tested; with one pull request that always aimed at main there is only one answer.
  if (f.baseChanged) return no(`#${pr.number} aimed at another branch before`);
  if (f.pullsOfHead.length !== 1 || f.pullsOfHead[0] !== pr.number) return no("the branch has more than one pull request");
  if (!f.mainTree || f.mainTree !== f.headTree) return no(`the code on main is not the code of #${pr.number}`);
  if (!f.upToDate) return no(`main had moved on since #${pr.number} was tested`);
  const latest = [...f.runs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (!latest) return no(`no CI run for #${pr.number}`);
  if (latest.status !== "completed" || latest.conclusion !== "success") return no(`the last CI run of #${pr.number} is not green`);
  const missing = REQUIRED_JOBS.filter((name) => !latest.jobs.some((j) => j.name === name && j.conclusion === "success"));
  if (missing.length) return no(`did not pass in #${pr.number}: ${missing.join(", ")}`);
  if (!(f.now - Date.parse(latest.created_at) < MAX_AGE_DAYS * 86_400_000)) return no(`the CI run of #${pr.number} is older than ${MAX_AGE_DAYS} days`);
  return { same: true, why: `the same code passed every check in #${pr.number}` };
}

const run = (/** @type {string} */ cmd, /** @type {string[]} */ args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();

/** Asks GitHub and Git. Throws when an answer is missing. */
export function collect(sha, repo) {
  const api = (path) => JSON.parse(run("gh", ["api", `repos/${repo}/${path}`]));
  const pulls = api(`commits/${sha}/pulls`).map((p) => ({
    number: p.number,
    merged_at: p.merged_at,
    merge_commit_sha: p.merge_commit_sha,
    base: p.base.ref,
    head: p.head.sha,
    headRepo: p.head.repo?.full_name ?? null,
  }));
  const pr = pulls.find((p) => p.merged_at && p.merge_commit_sha === sha);
  const facts = { sha, repo, now: Date.now(), pulls, pullsOfHead: [], baseChanged: false, mainTree: "", headTree: "", upToDate: false, runs: [] };
  if (!pr) return facts;
  run("git", ["fetch", "--quiet", "origin", `refs/pull/${pr.number}/head`]);
  // Exit code 1 means "no".
  const isAncestor = (a, b) => {
    try {
      run("git", ["merge-base", "--is-ancestor", a, b]);
      return true;
    } catch (e) {
      if (e.status === 1) return false;
      throw e;
    }
  };
  const events = JSON.parse(run("gh", ["api", "--paginate", "--slurp", `repos/${repo}/issues/${pr.number}/events?per_page=100`])).flat();
  return {
    ...facts,
    pullsOfHead: api(`commits/${pr.head}/pulls?per_page=100`).filter((p) => p.head.sha === pr.head).map((p) => p.number),
    baseChanged: events.some((e) => e.event === "base_ref_changed" || e.event === "automatic_base_change_succeeded"),
    mainTree: run("git", ["rev-parse", `${sha}^{tree}`]),
    headTree: run("git", ["rev-parse", `${pr.head}^{tree}`]),
    upToDate: isAncestor(`${sha}^1`, pr.head),
    runs: api(`actions/workflows/ci.yml/runs?event=pull_request&head_sha=${pr.head}&per_page=100`).workflow_runs.map((r) => ({
      status: r.status,
      conclusion: r.conclusion,
      created_at: r.created_at,
      jobs: api(`actions/runs/${r.id}/jobs?per_page=100`).jobs.map((j) => ({ name: j.name, conclusion: j.conclusion })),
    })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let answer;
  try {
    answer = alreadyTested(collect(process.env.GITHUB_SHA, process.env.GITHUB_REPOSITORY));
  } catch (e) {
    answer = { same: false, why: `could not find out (${String(e.message).split("\n")[0]})` };
  }
  const line = answer.same ? `Checks skipped: ${answer.why}.` : `All checks run: ${answer.why}.`;
  console.log(line);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `same=${answer.same}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}
