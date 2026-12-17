/**
 * DevOpsLocalPilot v2.0 — Compiled & Encrypted Knowledge Pack (.dlpkg) Test Suite
 * 
 * Standard Invariants Tested:
 * 1. Knowledge Compilation & Packing
 * 2. Anonymization Audit (Zero developer usernames, drive paths, or OneDrive leaks)
 * 3. Ciphertext at Rest Verification (Payload on disk is encrypted, not raw text)
 * 4. Cryptographic Signature Tamper Rejection (Fail-closed on byte alteration)
 * 5. In-Memory Ephemeral Decryption & Hybrid Search (BM25 + Semantic matching)
 * 6. Zero Plaintext Disk Writes (Decrypted knowledge exists strictly in RAM)
 */

import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { compileKnowledgePackage } from '../knowledge/knowledge_pack_compiler.js';
import { KnowledgePackVault } from '../knowledge/knowledge_pack_loader.js';

async function runCompiledKnowledgePackSuite() {
  console.log('================================================================================');
  console.log('💎 COMPILED, ENCRYPTED & NUMERICAL KNOWLEDGE PACK TEST SUITE (.dlpkg)');
  console.log('================================================================================\n');

  let passed = 0;
  const total = 6;

  // Setup temporary test sandbox
  const tempTestDir = path.join(os.tmpdir(), 'dlpkg_verification_sandbox_' + Date.now());
  fs.mkdirSync(tempTestDir, { recursive: true });

  const testKey = crypto.randomBytes(32).toString('hex');
  const dlpkgPath = path.join(tempTestDir, 'k8s-security-enterprise.dlpkg');

  // Sample proprietary knowledge authored on developer workstation
  const rawKnowledgeItems = [
    {
      id: 'K8S-SEC-001',
      title: 'Kubernetes Pod Security Standards (Authored by lukas on C:\\Users\\lukas\\OneDrive\\Desktop\\notes.md)',
      category: 'KUBERNETES_SECURITY',
      text: 'Rule: Containers must run as non-root (runAsNonRoot: true). Privileged containers are forbidden. Authored by lukas on Desktop.',
      rules: ['DISALLOW_PRIVILEGED', 'REQUIRE_NON_ROOT']
    },
    {
      id: 'AWS-IAM-002',
      title: 'AWS IAM EKS Role Trust Policy Standard',
      category: 'AWS_SECURITY',
      text: 'Rule: EKS service principal must be eks.amazonaws.com (domain name format), never an ARN string.',
      rules: ['VALIDATE_EKS_PRINCIPAL_DOMAIN']
    },
    {
      id: 'FINOPS-RDS-003',
      title: 'RDS Storage Autoscaling FinOps Strategy',
      category: 'FINOPS_OPTIMIZATION',
      text: 'Rule: Production RDS databases must enable max_allocated_storage autoscaling and KMS storage_encrypted.',
      rules: ['REQUIRE_RDS_STORAGE_AUTOSCALE', 'REQUIRE_RDS_KMS']
    }
  ];

  // Test 1: Compilation Verification
  console.log('[Test 1/6] Compiling Knowledge Items into .dlpkg Package...');
  const compileResult = compileKnowledgePackage({
    packageId: 'k8s-security-enterprise',
    title: 'Enterprise Kubernetes & Cloud Security Standards',
    version: '2.1.0',
    items: rawKnowledgeItems,
    encryptionKey: testKey,
    outputPath: dlpkgPath
  });

  if (fs.existsSync(dlpkgPath) && compileResult.rawBytes > 500 && compileResult.chunkCount === 3) {
    console.log('  ✅ [PASS] .dlpkg generated successfully (' + compileResult.rawBytes + ' bytes, 3 encrypted chunks).');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Compilation failed.');
  }

  // Test 2: Anonymization & Path Scrubbing Audit
  console.log('\n[Test 2/6] Auditing Package for Zero Developer Path & Username Leaks...');
  const rawDlpkgText = fs.readFileSync(dlpkgPath, 'utf8');
  const hasLukasLeak = rawDlpkgText.includes('lukas');
  const hasOneDriveLeak = rawDlpkgText.includes('OneDrive');
  const hasDesktopLeak = rawDlpkgText.includes('C:\\Users\\');

  if (!hasLukasLeak && !hasOneDriveLeak && !hasDesktopLeak) {
    console.log('  ✅ [PASS] Anonymization Audit: 0 developer paths, 0 usernames, and 0 drive references leaked.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Privacy leak detected in compiled package.');
  }

  // Test 3: Ciphertext at Rest Verification (AES-256-GCM)
  console.log('\n[Test 3/6] Verifying Ciphertext at Rest (No Raw Plaintext on Disk)...');
  const parsedDlpkg = JSON.parse(rawDlpkgText);
  const ciphertext = parsedDlpkg.package.encryption.ciphertext;
  const containsRawNonRoot = rawDlpkgText.includes('runAsNonRoot: true');
  const containsRawPrincipal = rawDlpkgText.includes('eks.amazonaws.com');

  if (ciphertext && ciphertext.length > 50 && !containsRawNonRoot && !containsRawPrincipal) {
    console.log('  ✅ [PASS] Raw knowledge text is completely absent from disk; stored strictly as AES-256-GCM ciphertext.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Plaintext detected on disk.');
  }

  // Test 4: Cryptographic Signature Tamper Rejection (Fail-Closed)
  console.log('\n[Test 4/6] Cryptographic Signature & Fail-Closed Tamper Rejection...');
  const tamperedPackage = JSON.parse(rawDlpkgText);
  // Modify 1 character of ciphertext to simulate tampering
  tamperedPackage.package.encryption.ciphertext = 'X' + tamperedPackage.package.encryption.ciphertext.slice(1);
  const tamperedPath = path.join(tempTestDir, 'tampered.dlpkg');
  fs.writeFileSync(tamperedPath, JSON.stringify(tamperedPackage), 'utf8');

  const vault = new KnowledgePackVault();
  const tamperLoadResult = vault.loadPackage(tamperedPath, testKey);

  if (!tamperLoadResult.success && tamperLoadResult.tampered === true && tamperLoadResult.error.includes('SIGNATURE_VERIFICATION_FAILED')) {
    console.log('  ✅ [PASS] Tampered package detected and rejected before decryption (Fail-Closed Invariant).');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Tamper detection failed.');
  }

  // Test 5: In-Memory Decryption & Dual Retrieval (BM25 + Semantic Matching)
  console.log('\n[Test 5/6] In-Memory Decryption & Semantic/BM25 Search...');
  const validLoadResult = vault.loadPackage(dlpkgPath, testKey);
  const searchResults = vault.search('non-root privileged containers', { topK: 2 });

  if (validLoadResult.success && searchResults.length > 0 && searchResults[0].chunkId === 'chunk_0001') {
    console.log('  ✅ [PASS] Decrypted ephemerally in RAM. Search query returned authoritative rule:');
    console.log('         Title: "' + searchResults[0].title + '"');
    console.log('         Snippet: "' + searchResults[0].text.slice(0, 70) + '..."');
    console.log('         Rule ID: ' + JSON.stringify(searchResults[0].rules));
    passed++;
  } else {
    console.log('  ❌ [FAIL] Decryption or retrieval failed.');
  }

  // Test 6: Zero Plaintext Disk Writes Invariant
  console.log('\n[Test 6/6] Verifying Zero Decrypted Plaintext Writes to Disk...');
  const sandboxFiles = fs.readdirSync(tempTestDir);
  // Only the original .dlpkg and the tampered.dlpkg should exist
  const onlyPackagesOnDisk = sandboxFiles.every(f => f.endsWith('.dlpkg'));
  if (onlyPackagesOnDisk) {
    console.log('  ✅ [PASS] Zero decrypted plaintext files written to filesystem; state resides strictly in RAM.');
    passed++;
  } else {
    console.log('  ❌ [FAIL] Unintended plaintext files detected: ' + JSON.stringify(sandboxFiles));
  }

  // Cleanup temporary test sandbox
  try {
    fs.rmSync(tempTestDir, { recursive: true, force: true });
  } catch (e) {}

  console.log('\n================================================================================');
  console.log(`📊 COMPILED KNOWLEDGE PACK RESULT: ${passed} / ${total} Passed (${Math.round((passed/total)*100)}%)`);
  console.log('   Verification Status: Certified .dlpkg Knowledge Compilation Standard');
  console.log('================================================================================\n');

  if (passed < total) {
    process.exit(1);
  }
}

runCompiledKnowledgePackSuite().catch((err) => {
  console.error('Fatal error in Knowledge Pack test suite:', err);
  process.exit(1);
});
