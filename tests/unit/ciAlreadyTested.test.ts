// When CI may skip its checks after a merge (scripts/ci-already-tested.mjs): only for exactly the code that passed.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { alreadyTested, REQUIRED_JOBS } from "../../scripts/ci-already-tested.mjs";

type Facts = Parameters<typeof alreadyTested>[0];
const passed = REQUIRED_JOBS.map((name) => ({ name, conclusion: "success" }));
const run = { status: "completed", conclusion: "success", created_at: "2026-12-29T10:00:00Z", jobs: passed };
const pull = { number: 16, merged_at: "2026-12-29T11:00:00Z", merge_commit_sha: "m", base: "main", head: "h", headRepo: "org/app" };
const facts: Facts = {
  sha: "m",
  repo: "org/app",
  now: Date.parse("2026-12-29T12:00:00Z"),
  pulls: [pull],
  pullsOfHead: [16],
  baseChanged: false,
  mainTree: "t",
  headTree: "t",
  upToDate: true,
  runs: [run],
};

it("the code that passed in the pull request is not tested again", () => {
  expect(alreadyTested(facts)).toEqual({ same: true, why: "the same code passed every check in #16" });
});

it.each<[string, Partial<Facts>]>([
  ["a direct push", { pulls: [] }],
  ["a pull request that only contains the commit", { pulls: [{ ...pull, merge_commit_sha: "other" }] }],
  ["merged into another branch", { pulls: [{ ...pull, base: "next" }] }],
  ["from a fork", { pulls: [{ ...pull, headRepo: "someone/app" }] }],
  ["from a fork that is gone", { pulls: [{ ...pull, headRepo: null }] }],
  ["aimed at another branch before", { baseChanged: true }],
  ["a second pull request of the same branch", { pullsOfHead: [16, 17] }],
  ["other code on main", { mainTree: "x" }],
  ["nothing known about the code", { mainTree: "", headTree: "" }],
  ["something merged in between", { upToDate: false }],
  ["no run", { runs: [] }],
  ["a failed run", { runs: [{ ...run, conclusion: "failure" }] }],
  ["a run still going", { runs: [{ ...run, status: "in_progress", conclusion: null }] }],
  ["green once, then failed", { runs: [run, { ...run, conclusion: "failure", created_at: "2026-12-29T10:30:00Z" }] }],
  ["a check skipped", { runs: [{ ...run, jobs: passed.map((j, i) => (i ? j : { ...j, conclusion: "skipped" })) }] }],
  ["a check missing", { runs: [{ ...run, jobs: passed.slice(1) }] }],
  ["an old run", { now: Date.parse("2027-01-05T12:00:00Z") }],
  ["a run without a date", { runs: [{ ...run, created_at: "" }] }],
])("everything is tested again: %s", (_, change) => {
  expect(alreadyTested({ ...facts, ...change }).same).toBe(false);
});

it("the workflow runs the checks unless the answer is a clear yes, and knows the jobs by these names", () => {
  const yml = readFileSync(".github/workflows/ci.yml", "utf8");
  for (const name of REQUIRED_JOBS) {
    const job = yml.slice(yml.indexOf(`    name: ${name}\n`)).split("\n").slice(0, 3).join("\n");
    expect(job, name).toContain("needs: [already-tested]");
    expect(job, name).toContain("if: ${{ !cancelled() && github.ref_type != 'tag' && needs.already-tested.outputs.same != 'true' }}");
  }
});
