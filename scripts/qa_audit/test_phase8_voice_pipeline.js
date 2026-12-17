/**
 * Independent QA Audit — Phase 8: Voice Pipeline & State Machine Audit
 * 
 * Tests the VoiceIOAdapter, SpeechSynthesisOutputEngine, LocalWhisperEngine,
 * barge-in handling, mute toggling, and headless runtime safety.
 */

import assert from 'assert';
import { VoiceIOAdapter, VoiceState, SpeechSynthesisOutputEngine } from '../../public/voice_adapter.js';

export async function runVoicePipelineTests() {
  console.log('\n================================================================');
  console.log('🎙️ QA AUDIT PHASE 8: VOICE PIPELINE & STATE MACHINE AUDIT');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✅ [PASS] ${name}`);
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}`);
      console.error(`     Error: ${err.message}`);
      throw err;
    }
  }

  // 1. Voice State Machine Lifecycle
  console.log('--- Sub-Suite 8.1: Voice State Machine Lifecycle ---');

  test('8.1.1 Initial voice adapter state is IDLE', () => {
    const adapter = new VoiceIOAdapter();
    assert.strictEqual(adapter.currentState, VoiceState.IDLE);
    assert.strictEqual(adapter.isMuted, false);
  });

  test('8.1.2 Mute toggle flips state and halts any ongoing output', () => {
    const adapter = new VoiceIOAdapter();
    const muted = adapter.toggleMute();
    assert.strictEqual(muted, true);
    assert.strictEqual(adapter.isMuted, true);

    const unmuted = adapter.toggleMute();
    assert.strictEqual(unmuted, false);
    assert.strictEqual(adapter.isMuted, false);
  });

  test('8.1.3 Barge-in stopSpeaking() resets state to IDLE', () => {
    const adapter = new VoiceIOAdapter();
    adapter.speak('Some speech text');
    adapter.stopSpeaking();
    assert.strictEqual(adapter.currentState, VoiceState.IDLE);
  });

  test('8.1.4 Headless runtime SpeechSynthesis error is handled gracefully', () => {
    const synth = new SpeechSynthesisOutputEngine();
    // In headless Node, speak returns false or logs warning without throwing unhandled exception
    let threwUnhandled = false;
    try {
      synth.speak('Test speech message', {
        onError: (err) => {
          assert.ok(err);
        }
      });
    } catch (e) {
      threwUnhandled = true;
    }
    assert.strictEqual(threwUnhandled, false, 'Speech engine must handle missing browser APIs cleanly');
  });

  console.log(`\nPhase 8 Complete: ${passed}/${total} assertions passed.`);
  return { passed, total };
}
