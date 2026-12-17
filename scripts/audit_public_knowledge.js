import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

/**
 * DevOpsLocalPilot — Public Repository Copyright & Knowledge Audit Script
 * Scans all Git-tracked files to ensure no private/copyrighted technical reference material,
 * PDFs, EPUBs, book chunks, or private BM25 search indexes are committed to GitHub.
 */

const BLOCKED_EXT = new Set(['.pdf', '.epub', '.mobi', '.azw3', '.zip', '.tar', '.gz']);
const BLOCKED_FILES = new Set([
  'knowledge/data/chunks.json',
  'knowledge/data/index.json',
  'knowledge/data/metadata.json'
]);

function runAudit() {
  console.log('============================================================');
  console.log('🔒 DEVOPSLOCALPILOT — PUBLIC REPOSITORY COPYRIGHT AUDIT');
  console.log('============================================================\n');

  let trackedFiles = [];
  try {
    const raw = execSync('git ls-files', { encoding: 'utf-8' });
    trackedFiles = raw.split('\n').map(f => f.trim()).filter(Boolean);
  } catch (e) {
    console.error('Failed to run git ls-files:', e.message);
    process.exit(1);
  }

  let safeCount = 0;
  let reviewCount = 0;
  let blockedCount = 0;
  const auditReport = [];

  for (const file of trackedFiles) {
    const ext = path.extname(file).toLowerCase();
    
    if (BLOCKED_EXT.has(ext)) {
      blockedCount++;
      auditReport.push({ status: 'BLOCKED', file, reason: 'Unsupported binary/book extension (' + ext + ')' });
      continue;
    }

    if (BLOCKED_FILES.has(file) || file.startsWith('knowledge/data/private') || file.startsWith('.agents/skills/')) {
      if (!file.endsWith('.gitkeep') && !file.endsWith('README.md')) {
        blockedCount++;
        auditReport.push({ status: 'BLOCKED', file, reason: 'Private knowledge file or generated index tracked in Git' });
        continue;
      }
    }

    if (ext === '.md' || ext === '.txt') {
      try {
        const stat = fs.statSync(file);
        if (stat.size > 500 * 1024) {
          reviewCount++;
          auditReport.push({ status: 'REVIEW', file, reason: 'Large text file (' + (stat.size / 1024).toFixed(1) + ' KB) — verify open license' });
          continue;
        }
      } catch (e) {}
    }

    safeCount++;
  }

  console.log('Processed ' + trackedFiles.length + ' tracked files:\n');
  console.log('  🟢 SAFE:    ' + safeCount + ' files');
  console.log('  🟡 REVIEW:  ' + reviewCount + ' files');
  console.log('  🔴 BLOCKED: ' + blockedCount + ' files\n');

  if (auditReport.length > 0) {
    console.log('--- AUDIT FINDINGS ---');
    for (const item of auditReport) {
      const icon = item.status === 'BLOCKED' ? '🔴' : '🟡';
      console.log('  ' + icon + ' [' + item.status + '] ' + item.file + ' — ' + item.reason);
    }
    console.log('');
  }

  if (blockedCount > 0) {
    console.log('FAILED AUDIT: BLOCKED files detected in Git index. Remove with git rm --cached before pushing.');
    process.exit(1);
  } else {
    console.log('PASSED AUDIT: No blocked or copyrighted knowledge artifacts tracked in Git.');
  }
}

runAudit();
