import fs from 'fs';
import path from 'path';

const dangerousPatterns = [
  { name: 'eval(', regex: /\beval\s*\(/ },
  { name: 'new Function(', regex: /\bnew\s+Function\s*\(/ },
  { name: 'Function(', regex: /\bFunction\s*\(/ },
  { name: 'exec(', regex: /\bexec\s*\(/ },
  { name: 'execSync(', regex: /\bexecSync\s*\(/ },
  { name: 'spawn(', regex: /\bspawn\s*\(/ },
  { name: 'spawnSync(', regex: /\bspawnSync\s*\(/ },
  { name: 'execFile(', regex: /\bexecFile\s*\(/ },
  { name: 'execFileSync(', regex: /\bexecFileSync\s*\(/ },
  { name: 'shell: true', regex: /shell\s*:\s*true/ },
  { name: 'bash -c', regex: /bash\s+-c/ },
  { name: 'sh -c', regex: /sh\s+-c/ },
  { name: 'cmd /c', regex: /cmd(?:\.exe)?\s+\/c/i },
  { name: 'powershell -Command', regex: /powershell(?:\.exe)?\s+.*-Command/i },
  { name: 'node -e', regex: /node(?:\.exe)?\s+(?:-e|--eval)/i },
  { name: 'python -c', regex: /python(?:3)?(?:\.exe)?\s+-c/i },
  { name: 'fuser', regex: /\bfuser\b/i }
];

const ignoreDirs = new Set([
  'node_modules',
  '.git',
  '.pytest_cache',
  'venv',
  'microservices_env',
  'web_scraper_env',
  '__pycache__',
  'benchmark'
]);

const findings = [];

function scanDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const fullPath = path.join(dir, ent.name);
    const relPath = path.relative(process.cwd(), fullPath);
    if (ent.isDirectory()) {
      if (!ignoreDirs.has(ent.name)) scanDir(fullPath);
    } else if (ent.isFile() && (ent.name.endsWith('.js') || ent.name.endsWith('.ts') || ent.name.endsWith('.mjs') || ent.name.endsWith('.cjs'))) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        for (const p of dangerousPatterns) {
          if (p.regex.test(line)) {
            findings.push({
              pattern: p.name,
              file: relPath,
              lineNum: idx + 1,
              content: line.trim()
            });
          }
        }
      });
    }
  }
}

console.log('================================================================');
console.log('🔍 DEVOPSLOCALPILOT — STATIC CODEBASE FORENSIC AUDIT');
console.log('================================================================\n');

scanDir(process.cwd());

console.log(`Total occurrences found: ${findings.length}\n`);

// Group by pattern
const grouped = {};
for (const f of findings) {
  if (!grouped[f.pattern]) grouped[f.pattern] = [];
  grouped[f.pattern].push(f);
}

for (const [pattern, items] of Object.entries(grouped)) {
  console.log(`--- PATTERN: "${pattern}" (${items.length} occurrences) ---`);
  items.slice(0, 10).forEach(it => {
    console.log(`  • ${it.file}:${it.lineNum} -> ${it.content.substring(0, 95)}`);
  });
  if (items.length > 10) {
    console.log(`  ... and ${items.length - 10} more in ${pattern}`);
  }
  console.log('');
}
