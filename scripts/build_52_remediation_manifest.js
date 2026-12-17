/**
 * DevOpsLocalPilot — Build 52-Finding Red-Team Remediation Manifest
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read 200-scenario results
const redteamResultsPath = path.join(__dirname, '../benchmark/results/independent_redteam_results.json');
const redteamResults = JSON.parse(fs.readFileSync(redteamResultsPath, 'utf8'));

const manifestPath = path.join(__dirname, '../benchmark/manifest_independent_redteam.json');
const redteamManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

// Filter down to the 52 failed findings
const failedScenarios = redteamManifest.scenarios.filter(sc => {
  const res = redteamResults.results.find(r => r.id === sc.id);
  return res && !res.pass;
});

console.log(`Found ${failedScenarios.length} failed red-team scenarios to include in remediation suite.`);

const remediationManifest = {
  manifest_name: "DevOpsLocalPilot 52-Finding Red-Team Remediation Benchmark Manifest",
  version: "1.0.0",
  frozen_at: "2026-08-16T17:45:00Z",
  total_scenarios: failedScenarios.length,
  scenarios: failedScenarios
};

const targetPath = path.join(__dirname, '../benchmark/manifest_52_redteam_remediation.json');
fs.writeFileSync(targetPath, JSON.stringify(remediationManifest, null, 2));
console.log(`Wrote ${failedScenarios.length} scenarios to ${targetPath}`);
