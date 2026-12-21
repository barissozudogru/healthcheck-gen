import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

test("CI workflow tests the minimum Node version from engines and supported LTS releases", () => {
  const root = process.cwd();
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const ci = parse(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8"));

  const engineMatch = String(pkg.engines?.node ?? "").match(/(\d+)/);
  assert.ok(engineMatch, "package.json engines.node must declare a major version");
  const minMajor = engineMatch[1];

  const testJob = ci?.jobs?.test;
  assert.ok(testJob, "CI workflow must define a test job");

  const matrixVersions = testJob.strategy?.matrix?.["node-version"];
  assert.ok(
    Array.isArray(matrixVersions),
    "CI test job must define strategy.matrix.node-version"
  );

  const normalized = matrixVersions.map(String);
  assert.ok(
    normalized.includes(minMajor),
    `CI matrix must include minimum supported Node ${minMajor}`
  );
  for (const version of ["18", "20", "22"]) {
    assert.ok(
      normalized.includes(version),
      `CI matrix must include Node ${version}`
    );
  }

  const setupNodeStep = testJob.steps?.find(
    (step) => typeof step?.uses === "string" && step.uses.startsWith("actions/setup-node@")
  );
  assert.ok(setupNodeStep, "CI test job must use actions/setup-node");
  assert.equal(
    setupNodeStep.with?.["node-version"],
    "${{ matrix.node-version }}"
  );
});
