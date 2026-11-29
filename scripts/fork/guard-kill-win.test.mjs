import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const guard = join(dirname(fileURLToPath(import.meta.url)), "guard-kill-win");

function verdict(command) {
  const result = spawnSync("python3", [guard], { input: JSON.stringify({ tool_input: { command } }), encoding: "utf8" });
  return result.status === 2 ? "blocked" : result.status === 0 ? "allowed" : `status ${result.status}: ${result.stderr}`;
}

test("killing by name or filter is blocked", () => {
  for (const command of [
    "taskkill /IM chrome.exe /F",
    "taskkill //im ArdiaLite.exe //f",
    "taskkill /F /FI \"IMAGENAME eq Ardia*\"",
    "Stop-Process -Name ArdiaLite -Force",
    "Stop-Process -name 'chrome'",
    "spps -n node",
    "kill -ProcessName Ardia",
    "Get-Process ArdiaLite | Stop-Process -Force",
    "gps chrome | kill",
    "Get-Process -Name node | ForEach-Object { $_.Kill() }",
    "cd D:\\x; taskkill /IM node.exe",
  ]) {
    assert.equal(verdict(command), "blocked", command);
  }
});

test("killing an exact pid, or only reading, is allowed", () => {
  for (const command of [
    "taskkill /PID 1234 /F",
    "Stop-Process -Id 1234 -Force",
    "kill 1234",
    "Get-Process -Id 1234 | Stop-Process",
    "Get-Process ArdiaLite | Select-Object Id, WorkingSet",
    "tasklist /FI \"IMAGENAME eq chrome.exe\"",
    "echo \"taskkill /IM chrome.exe\"",
    "git log --oneline -n 5",
  ]) {
    assert.equal(verdict(command), "allowed", command);
  }
});
