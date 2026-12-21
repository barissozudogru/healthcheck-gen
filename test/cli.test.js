import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { analyzeDockerfile } from "../dist/index.js";

test("CLI and API reject healthcheck timings and retries outside Docker limits", () => {
  for (const [option, name, value] of [
    ["--interval", "interval", "999us"],
    ["--timeout", "timeout", "999us"],
    ["--start-period", "startPeriod", "999us"],
    ["--timeout", "timeout", "999\u00B5s"],
    ["--timeout", "timeout", "999\u03BCs"],
    ["--timeout", "timeout", "999999.5ns0.5ns"],
    ["--retries", "retries", 2147483648],
  ]) {
    const result = spawnSync(
      process.execPath,
      ["dist/cli.js", option, String(value), "--dockerfile", "package.json", "--json"],
      { encoding: "utf8" }
    );
    assert.equal(result.status, 1, option + " accepted " + value);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, new RegExp(option + " must be"));
    assert.throws(() => analyzeDockerfile("package.json", { [name]: value }), {
      message: new RegExp(option.slice(2) + " must be"),
    });
  }
});

test("CLI and API preserve the healthcheck limits and zero start period", () => {
  for (const timeout of ["1ms", "1000us", "1000\u00B5s", "1000\u03BCs"]) {
    const options = { interval: "500us500us", timeout, startPeriod: "0s", retries: 2147483647 };
    const result = spawnSync(
      process.execPath,
      ["dist/cli.js", "--interval", options.interval, "--timeout", timeout,
        "--start-period", options.startPeriod, "--retries", String(options.retries),
        "--dockerfile", "package.json", "--json"],
      { encoding: "utf8" }
    );
    assert.equal(result.status, 0, result.stderr);
    const api = analyzeDockerfile("package.json", options);
    const cli = JSON.parse(result.stdout);
    for (const [name, value] of Object.entries(options)) {
      assert.equal(api.healthcheck[name], value);
      assert.equal(cli.healthcheck[name], value);
    }
  }
});

test("retries rejects values that are not positive integers", () => {
  for (const retries of ["3oops", "1.5", "1e3"]) {
    const result = spawnSync(
      process.execPath,
      ["dist/cli.js", "--retries", retries, "--dockerfile", "package.json", "--json"],
      { cwd: process.cwd(), encoding: "utf8" }
    );

    assert.equal(result.status, 1, `accepted --retries ${retries}`);
    assert.match(result.stderr, /--retries must be a positive integer/);
  }
});

test("duration overrides reject values outside Docker duration syntax", () => {
  const result = spawnSync(
    process.execPath,
    ["dist/cli.js", "--timeout", "banana", "--dockerfile", "package.json", "--json"],
    { cwd: process.cwd(), encoding: "utf8" }
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /--timeout must be a valid Docker duration/);
});

test("interval and timeout reject zero durations during CLI parsing", () => {
  for (const [option, value] of [
    ["--interval", "0s"],
    ["--timeout", "0s"],
  ]) {
    const result = spawnSync(
      process.execPath,
      ["dist/cli.js", option, value, "--dockerfile", "package.json", "--json"],
      { cwd: process.cwd(), encoding: "utf8" }
    );

    assert.equal(result.status, 1, `accepted ${option} ${value}`);
    assert.match(result.stderr, new RegExp(`${option} must be a valid Docker duration`));
    assert.doesNotMatch(result.stderr, /Failed to parse Dockerfile/);
  }
});
