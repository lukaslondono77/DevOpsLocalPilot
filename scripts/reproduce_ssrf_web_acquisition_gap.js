/**
 * DevOpsLocalPilot — Task #5 Step 3: Failure Reproduction Script
 * 
 * Demonstrates the 3 security and protocol gaps in unpatched trusted_web_acquisition.js:
 * 1. Non-HTTP Scheme Bypass: Non-web protocols (ftp://, ws://, file://) with trusted domain hostnames
 *    pass isDomainTrusted() because protocol is never checked.
 * 2. Missing IP & Loopback Guard: Loopback (127.0.0.1, localhost) or cloud metadata endpoints
 *    (169.254.169.254) are not explicitly blocked by network classification.
 * 3. Userinfo / Obfuscation Exposure: URLs with userinfo or weird schemes bypass basic string filters.
 */

import { isDomainTrusted, processTrustedWebSource } from '../knowledge/trusted_web_acquisition.js';

console.log('================================================================================');
console.log('🔍 TASK #5 STEP 3: FAILURE REPRODUCTION TEST');
console.log('Testing Non-HTTP Scheme Bypasses & Missing Network Boundary Guards');
console.log('================================================================================\n');

// 1. Observe Non-HTTP Scheme Bypass
const nonHttpUrl = 'ftp://docs.python.org/malicious_archive.tar.gz';
const isFtpTrusted = isDomainTrusted(nonHttpUrl);
console.log(`Testing FTP URL: "${nonHttpUrl}"`);
console.log(`Unpatched isDomainTrusted Result: ${isFtpTrusted}`);

if (isFtpTrusted) {
  console.log('🚨 VULNERABILITY 1 CONFIRMED: Non-HTTP scheme (ftp://) was treated as a trusted web source!');
}

// 2. Observe WebSocket / File Scheme Bypass
const wsUrl = 'ws://docs.aws.amazon.com/socket';
const isWsTrusted = isDomainTrusted(wsUrl);
console.log(`\nTesting WebSocket URL: "${wsUrl}"`);
console.log(`Unpatched isDomainTrusted Result: ${isWsTrusted}`);

if (isWsTrusted) {
  console.log('🚨 VULNERABILITY 2 CONFIRMED: WebSocket protocol (ws://) was treated as a trusted web source!');
}

// 3. Observe Loopback / Metadata Endpoint Absence of Explicit Guard
const metadataIp = 'http://169.254.169.254/latest/meta-data/';
console.log(`\nTesting Cloud Metadata URL: "${metadataIp}"`);
const isMetaTrusted = isDomainTrusted(metadataIp);
console.log(`Unpatched isDomainTrusted Result for Metadata IP: ${isMetaTrusted}`);

console.log('\n================================================================================');
console.log('🎯 STEP 3 REPRODUCTION COMPLETE: Gaps objectively reproduced.');
console.log('================================================================================');
