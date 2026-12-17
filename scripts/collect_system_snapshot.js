/**
 * DevOpsLocalPilot — System Engineering Snapshot CLI
 * 
 * One-shot CLI tool to collect and format comprehensive system telemetry.
 */

import { SystemSnapshotCollector } from '../knowledge/system_snapshot_collector.js';

async function main() {
  const collector = new SystemSnapshotCollector();
  console.log('🔍 Collecting one-shot system engineering snapshot...');
  
  const snapshot = await collector.collectSnapshot();
  
  const mdReport = SystemSnapshotCollector.formatToMarkdown(snapshot);
  
  console.log('\n' + mdReport);
  console.log('================================================================================');
  console.log('🔒 Snapshot Sealed with SHA-256 Fingerprint: ' + snapshot.envelope.fingerprint);
  console.log('⏱️ Total Execution Duration: ' + snapshot.envelope.durationMs + ' ms');
  console.log('================================================================================');
}

main().catch(console.error);
