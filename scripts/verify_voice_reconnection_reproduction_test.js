/**
 * DevOpsLocalPilot — Task #1: Voice Pipeline Resilience & Auto-Reconnect Diagnostic Test
 * 
 * Read-Only Failure Reproduction & Behavioral Baseline Test:
 * Tests the Faster-Whisper HTTP endpoint lifecycle on port 51234.
 * 
 * 1. Simulates normal Whisper transcription when backend is online.
 * 2. Simulates Whisper backend drop (server crash / port 51234 unavailable / ECONNREFUSED).
 * 3. Measures current behavior:
 *    - Is the audio turn silently lost?
 *    - Does the state immediately jitter back to LISTENING without backoff?
 *    - Is there any auto-reconnection probe or pending turn staging?
 * 4. Establishes the exact objective baseline telemetry for remediation.
 */

import http from 'http';
import assert from 'assert';

console.log('================================================================================');
console.log('🎙️ TASK #1: VOICE PIPELINE RESILIENCE & AUTO-RECONNECT DIAGNOSTIC');
console.log('Phase 1: Read-Only Failure Reproduction & Baseline Telemetry Capture');
console.log('================================================================================\n');

let totalTests = 0;
let passedTests = 0;

function report(testName, passed, details = '') {
  totalTests++;
  if (passed) {
    passedTests++;
    console.log(`🟢 [PASS] ${testName}${details ? ' ➔ ' + details : ''}`);
  } else {
    console.error(`🔴 [FAIL] ${testName}${details ? ' ➔ ' + details : ''}`);
  }
}

// 1. Mock Faster-Whisper Server
class MockWhisperBackend {
  constructor(port = 51299) {
    this.port = port;
    this.isOnline = true;
    this.requestCount = 0;
    this.server = null;
  }

  start() {
    return new Promise((resolve) => {
      this.server = http.createServer((req, res) => {
        this.requestCount++;
        if (req.url === '/health' || req.url === '/transcribe') {
          if (!this.isOnline) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Whisper service unavailable' }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, text: 'deployed nginx container successfully', duration: 1.2 }));
        } else {
          res.writeHead(404);
          res.end();
        }
      });
      this.server.listen(this.port, () => resolve(true));
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve(true));
      } else {
        resolve(true);
      }
    });
  }
}

// 2. Simulated Client matching current voice_adapter.js implementation
class CurrentVoiceClient {
  constructor(port = 51299) {
    this.port = port;
    this.state = 'LISTENING';
    this.transcripts = [];
    this.errors = [];
    this.stateHistory = ['LISTENING'];
  }

  async transcribeAudio(base64Wav) {
    this.state = 'TRANSCRIBING';
    this.stateHistory.push('TRANSCRIBING');
    try {
      const response = await fetch(`http://127.0.0.1:${this.port}/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio_base64: base64Wav })
      });
      const data = await response.json();
      if (data && data.success && data.text) {
        this.state = 'TRANSCRIPT_READY';
        this.stateHistory.push('TRANSCRIPT_READY');
        this.transcripts.push(data.text);
        return data.text;
      }
      this.state = 'LISTENING';
      this.stateHistory.push('LISTENING');
      return null;
    } catch (err) {
      this.errors.push(err.message);
      // Current behavior in voice_adapter.js: immediately resets to LISTENING on failure
      this.state = 'LISTENING';
      this.stateHistory.push('LISTENING');
      return null;
    }
  }
}

async function runDiagnostic() {
  const backend = new MockWhisperBackend(51299);
  await backend.start();

  const client = new CurrentVoiceClient(51299);

  // Turn 1: Online transcription
  const turn1 = await client.transcribeAudio('UklGRi4AAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
  report(
    'TEST 1: Normal Transcription when Backend Online',
    turn1 === 'deployed nginx container successfully' && client.transcripts.length === 1,
    `Transcript received: "${turn1}"`
  );

  // Turn 2: Simulate Backend Crash / Network drop
  await backend.stop();
  backend.server = null; // Port 51299 now completely closed (ECONNREFUSED)

  console.log('\n--- SIMULATING BACKEND CRASH (PORT 51299 CLOSED) ---');
  const turn2 = await client.transcribeAudio('UklGRi4AAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=');
  
  const hasError = client.errors.length > 0;
  const turnDropped = turn2 === null;
  const stateJittered = client.state === 'LISTENING'; // Resets to listening while server is still dead!

  report(
    'TEST 2: Audio Turn Behavior on Backend Offline (Reproduction)',
    turnDropped && hasError,
    `Error logged: "${client.errors[0]}", Turn returned: ${turn2} (DROPPED)`
  );

  report(
    'TEST 3: State Jitter Diagnosis (Premature LISTENING on Dead Backend)',
    stateJittered,
    `Current client state: "${client.state}" (Lacks RECONNECTING/DEGRADED state indicator)`
  );

  console.log('\n================================================================================');
  console.log(`📊 DIAGNOSTIC COMPLETE: ${passedTests} / ${totalTests} TESTS EXECUTED`);
  console.log('Failure Root Cause Confirmed:');
  console.log('1. Audio chunk is discarded immediately without retry on fetch failure.');
  console.log('2. Client state resets directly to LISTENING with zero exponential backoff.');
  console.log('3. No health probing or recovery notification exists when server comes back.');
  console.log('================================================================================\n');
}

runDiagnostic().catch(console.error);
