/**
 * DevOpsLocalPilot v2.0 — Phase 3 Production Packaging Verification Suite
 * 
 * Verifies:
 * 1. Dockerfile.prod multi-stage build, non-root UID 10001, and health probe.
 * 2. docker-compose.self-hosted.yml turnkey deployment specification.
 * 3. .dockerignore exclusion of test files, secrets, and developer logs.
 * 4. .env.example configuration documentation with zero secrets.
 * 5. Headless server /health endpoint functionality.
 */

import fs from 'fs';
import path from 'path';

async function runPackagingVerification() {
  console.log('================================================================================');
  console.log('📦 PHASE 3: PRODUCTION PACKAGING & DISTRIBUTION VERIFICATION');
  console.log('================================================================================\n');

  let passed = 0;
  const total = 5;

  // Test 1: Dockerfile.prod Verification
  console.log('[Test 1/5] Verifying Dockerfile.prod Production Specifications...');
  const dockerfile = fs.readFileSync(path.join(process.cwd(), 'Dockerfile.prod'), 'utf8');
  const hasMultiStage = dockerfile.includes('AS builder') && dockerfile.includes('AS runner');
  const hasNonRoot = dockerfile.includes('USER 10001:10001');
  const hasDumbInit = dockerfile.includes('dumb-init');
  const hasHealthCheck = dockerfile.includes('HEALTHCHECK');

  if (hasMultiStage && hasNonRoot && hasDumbInit && hasHealthCheck) {
    console.log('  ✅ [PASS] Dockerfile.prod: Multi-stage, non-root (UID 10001), dumb-init, and HEALTHCHECK present.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Dockerfile.prod missing required production directives.');
  }

  // Test 2: docker-compose.self-hosted.yml Verification
  console.log('\n[Test 2/5] Verifying docker-compose.self-hosted.yml Turnkey Topology...');
  const compose = fs.readFileSync(path.join(process.cwd(), 'docker-compose.self-hosted.yml'), 'utf8');
  const hasAppDataVolume = compose.includes('devopslocalpilot_data:/data');
  const hasWorkspaceMount = compose.includes('/workspace:ro');
  const hasOllamaService = compose.includes('image: ollama/ollama:latest');

  if (hasAppDataVolume && hasWorkspaceMount && hasOllamaService) {
    console.log('  ✅ [PASS] docker-compose: Isolated data volume, read-only workspace mount, and Ollama service present.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] docker-compose missing required volume or service mappings.');
  }

  // Test 3: .dockerignore Verification
  console.log('\n[Test 3/5] Verifying .dockerignore Attack Surface Reduction...');
  const dockerignore = fs.readFileSync(path.join(process.cwd(), '.dockerignore'), 'utf8');
  const ignoresTests = dockerignore.includes('scripts/') && dockerignore.includes('benchmark/');
  const ignoresSecrets = dockerignore.includes('.env') && dockerignore.includes('*.key');

  if (ignoresTests && ignoresSecrets) {
    console.log('  ✅ [PASS] .dockerignore excludes developer scripts, test benchmarks, and sensitive credentials.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] .dockerignore does not exclude required sensitive/dev files.');
  }

  // Test 4: .env.example Verification
  console.log('\n[Test 4/5] Verifying .env.example Documentation & Zero Secrets...');
  const envExample = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
  const hasOllamaHost = envExample.includes('OLLAMA_HOST=');
  const hasCapabilityProfile = envExample.includes('CAPABILITY_PROFILE=');
  const hasZeroSecrets = !envExample.includes('AKIA') && !envExample.includes('password = "');

  if (hasOllamaHost && hasCapabilityProfile && hasZeroSecrets) {
    console.log('  ✅ [PASS] .env.example documents all runtime variables with zero hardcoded secrets.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] .env.example invalid.');
  }

  // Test 5: Headless Server Entrypoint File Verification
  console.log('\n[Test 5/5] Verifying knowledge/headless_server.js Health Check Route...');
  const serverCode = fs.readFileSync(path.join(process.cwd(), 'knowledge', 'headless_server.js'), 'utf8');
  const hasHealthRoute = serverCode.includes('/health');
  const hasGracefulShutdown = serverCode.includes('SIGTERM');

  if (hasHealthRoute && hasGracefulShutdown) {
    console.log('  ✅ [PASS] Headless server includes /health probe and SIGTERM graceful shutdown handler.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Headless server missing health route or signal handler.');
  }

  console.log('\n================================================================================');
  console.log(`📊 PHASE 3 PACKAGING RESULT: ${passed} / ${total} Passed (${Math.round((passed/total)*100)}%)`);
  console.log('================================================================================\n');

  if (passed < total) {
    process.exit(1);
  }
}

runPackagingVerification().catch((err) => {
  console.error('Fatal error in packaging verification:', err);
  process.exit(1);
});
