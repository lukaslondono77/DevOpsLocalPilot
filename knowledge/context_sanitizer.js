/**
 * DevOpsLocalPilot — Context Sanitizer & Pre-Flight Secret Scrubber
 * 
 * Pillar 1: Evidence & Context Governance
 * 
 * Invariants:
 * 1. No Silent Destruction: Detects secrets, redacts from prompt buffer, and records structured audit events.
 * 2. Strict Boundary Separation: Distinguishes [USER INPUT], [RUNTIME EVIDENCE], and [MODEL INFERENCE].
 * 3. Binary & Noise Dropping: Filters binary files, source maps, lockfiles, and minified bundles.
 */

import fs from 'fs';
import path from 'path';
import { getAuditLogPath } from './app_storage_paths.js';

// Known high-risk secret and credential token patterns
const SECRET_PATTERNS = [
  {
    name: 'AWS_ACCESS_KEY_ID',
    regex: /\b(AKIA[0-9A-Z]{16})\b/g,
    mask: '[REDACTED_AWS_ACCESS_KEY]'
  },
  {
    name: 'AWS_SECRET_ACCESS_KEY',
    regex: /(?:aws_secret_access_key|secret_key|aws_secret)\s*[:=]\s*["']?([A-Za-z0-9\/+=]{40})["']?/gi,
    mask: 'aws_secret_access_key = "[REDACTED_AWS_SECRET_KEY]"'
  },
  {
    name: 'SSH_OR_RSA_PRIVATE_KEY',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/gi,
    mask: '[REDACTED_PRIVATE_KEY_BLOCK]'
  },
  {
    name: 'JSON_WEB_TOKEN',
    regex: /\beyJ[A-Za-z0-9-_=]+\.eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_.+/=]+\b/g,
    mask: '[REDACTED_JWT_TOKEN]'
  },
  {
    name: 'DATABASE_PASSWORD_IN_URI',
    regex: /((?:postgres|postgresql|mysql|mongodb|redis):\/\/[^:]+:)([^@]+)(@)/gi,
    mask: '$1[REDACTED_DB_PASSWORD]$3'
  },
  {
    name: 'GENERIC_PASSWORD_ASSIGNMENT',
    regex: /(password\s*[:=]\s*["'])(?!os\.environ|process\.env|\$\{)[^"'\n]{5,}(["'])/gi,
    mask: '$1[REDACTED_PASSWORD]$2'
  },
  {
    name: 'GITHUB_PERSONAL_ACCESS_TOKEN',
    regex: /\b(ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{82})\b/g,
    mask: '[REDACTED_GITHUB_TOKEN]'
  }
];

// Ignored / Noise File Extensions (Never ingest raw into model prompt)
const NOISE_EXTENSIONS = new Set([
  '.exe', '.bin', '.dll', '.so', '.dylib', '.zip', '.tar', '.gz', '.tgz', '.7z',
  '.png', '.jpg', '.jpeg', '.gif', '.ico', '.pdf', '.docx', '.xlsx', '.pyc',
  '.map', '.min.js', '.min.css', '.lock'
]);

/**
 * Sanitize text content before assembling LLM prompt context.
 * Returns { sanitizedText, detectedSecrets, hasRedactions }
 */
export function sanitizeContextText(rawText, sourcePath = 'unknown', options = {}) {
  if (typeof rawText !== 'string' || !rawText) {
    return { sanitizedText: '', detectedSecrets: [], hasRedactions: false };
  }

  let sanitized = rawText;
  const detected = [];

  for (const p of SECRET_PATTERNS) {
    const matches = [...rawText.matchAll(p.regex)];
    if (matches.length > 0) {
      detected.push({
        name: p.name,
        count: matches.length,
        source: sourcePath,
        timestamp: new Date().toISOString()
      });
      sanitized = sanitized.replace(p.regex, p.mask);
    }
  }

  const hasRedactions = detected.length > 0;

  // Record audit event if secrets were detected and redacted
  if (hasRedactions && options.recordAudit !== false) {
    recordSanitizationAuditEvent({
      sourcePath,
      detectedSecrets: detected,
      originalLength: rawText.length,
      sanitizedLength: sanitized.length
    });
  }

  return {
    sanitizedText: sanitized,
    detectedSecrets: detected,
    hasRedactions
  };
}

/**
 * Check if a file should be excluded from active prompt context (binary/noise).
 */
export function isNoiseOrBinaryFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return true;
  const ext = path.extname(filePath).toLowerCase();
  const basename = path.basename(filePath).toLowerCase();
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();

  if (NOISE_EXTENSIONS.has(ext)) return true;
  if (normalized.includes('node_modules/')) return true;
  if (basename.endsWith('.min.js') || basename.endsWith('.min.css')) return true;
  if (basename.startsWith('.git') && basename !== '.gitignore') return true;
  if (basename.includes('package-lock') || basename === 'yarn.lock' || basename === 'pnpm-lock.yaml') return true;
  return false;
}

/**
 * Persist sanitization audit event to JSONL log file without exposing raw secret.
 */
function recordSanitizationAuditEvent(auditEvent) {
  try {
    const logPath = getAuditLogPath('sanitization_events.jsonl');
    const logDir = path.dirname(logPath);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    const logLine = JSON.stringify({
      timestamp: new Date().toISOString(),
      event: 'CONTEXT_SECRET_REDACTION',
      sourcePath: auditEvent.sourcePath,
      secretsDetected: auditEvent.detectedSecrets.map(s => ({ type: s.name, count: s.count })),
      originalBytes: auditEvent.originalLength,
      sanitizedBytes: auditEvent.sanitizedLength
    }) + '\n';
    fs.appendFileSync(logPath, logLine, 'utf8');
  } catch (e) {
    // Non-fatal logging failure
  }
}
