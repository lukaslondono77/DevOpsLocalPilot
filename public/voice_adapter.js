/**
 * DevOpsLocalPilot — Modular Voice I/O Adapter (ChatGPT-Style Local Two-Way Conversational Edition)
 * 
 * FUNDAMENTAL ARCHITECTURAL LAW:
 * VOICE IS AN I/O MODALITY, NOT AN EXECUTION AUTHORITY.
 * 
 * Flow:
 * Physical Microphone -> Web Audio API Float32 PCM -> 16kHz Mono WAV Encoder -> Base64 -> Local Faster-Whisper STT -> Untrusted Transcript -> Chat Input -> Control Plane -> Ollama -> Conversational TTS
 */

// Voice Adapter UI & Diagnostic States
const VoiceState = {
  IDLE: 'IDLE',
  REQUESTING_PERMISSION: 'REQUESTING_PERMISSION',
  MIC_READY: 'MIC_READY',
  LISTENING: 'LISTENING',
  TRANSCRIBING: 'TRANSCRIBING',
  TRANSCRIPT_READY: 'TRANSCRIPT_READY',
  SUBMITTING: 'SUBMITTING',
  PROCESSING: 'PROCESSING',
  SPEAKING: 'SPEAKING',
  RECONNECTING: 'RECONNECTING',
  ERROR: 'ERROR'
};

// --- PURE 16kHz 16-BIT MONO WAV ENCODER ---
function encodeWAV(samples, sampleRate = 16000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(offset, string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  // RIFF chunk descriptor
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');

  // fmt sub-chunk
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // 16 for PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono (1 channel)
  view.setUint32(24, sampleRate, true); // 16000 Hz
  view.setUint32(28, sampleRate * 2, true); // ByteRate = SampleRate * NumChannels * BitsPerSample/8
  view.setUint16(32, 2, true); // BlockAlign = NumChannels * BitsPerSample/8
  view.setUint16(34, 16, true); // 16-bit

  // data sub-chunk
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  // Write 16-bit signed PCM samples
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1.0, Math.min(1.0, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }

  return new Uint8Array(buffer);
}

function uint8ArrayToBase64(uint8Array) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(uint8Array).toString('base64');
  }
  let binary = '';
  const len = uint8Array.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(uint8Array[i]);
  }
  return btoa(binary);
}

// --- PROVENANCE AUDIT LOGGER ---
class VoiceProvenanceLogger {
  constructor() {
    this.logs = [];
  }

  logEvent(entry) {
    const record = {
      event_id: `voice_evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      input_method: 'voice',
      state: entry.state || 'UNKNOWN',
      transcript: entry.transcript || '',
      stt_engine: entry.stt_engine || 'Local Whisper (faster-whisper tiny.en)',
      is_air_gapped: entry.is_air_gapped !== undefined ? entry.is_air_gapped : true,
      confidence: entry.confidence || 1.0,
      control_plane_decision: entry.control_plane_decision || 'PENDING',
      policy_decision: entry.policy_decision || 'PENDING',
      execution_result: entry.execution_result || 'N/A',
      verification_result: entry.verification_result || 'N/A',
      notes: entry.notes || ''
    };

    this.logs.push(record);
    
    try {
      if (typeof localStorage !== 'undefined') {
        const existing = JSON.parse(localStorage.getItem('devops_voice_audit_log') || '[]');
        existing.push(record);
        if (existing.length > 500) existing.shift();
        localStorage.setItem('devops_voice_audit_log', JSON.stringify(existing));
      }
    } catch (e) {}

    return record;
  }

  getLogs() {
    return [...this.logs];
  }
}

// --- DIRECT WEB AUDIO PCM RECORDER & LOCAL WHISPER INPUT ADAPTER ---
class LocalWhisperInputAdapter {
  constructor(options = {}) {
    this.callbacks = {};
    this.currentState = VoiceState.IDLE;
    this.audioContext = null;
    this.mediaStream = null;
    this.processor = null;
    this.analyser = null;
    
    // Audio PCM Buffers & Ring Buffer for Zero Clipping
    this.pcmSamples = [];
    this.preSpeechRingBuffer = [];
    this.targetSampleRate = 16000;
    this.sourceSampleRate = 16000;
    
    // VAD Parameters for Natural Spontaneous Speech
    this.vadThreshold = options.vadThreshold || 0.010; // Sensitive speech threshold
    this.silenceTimeoutMs = options.silenceTimeoutMs || 800; // 800ms natural speech pause
    this.minSpeechDurationMs = options.minSpeechDurationMs || 250;
    this.preferredDeviceId = options.deviceId || null;
    
    this.isSpeaking = false;
    this.speechStartTime = 0;
    this.silenceTimer = null;
    this.isTranscribing = false;
    this.vadIntervalId = null;

    // Resilient Auto-Reconnect State & Bounded Audio Staging
    this.serverUrl = options.serverUrl || 'http://127.0.0.1:51234';
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectBackoffDelays = [1000, 2000, 4000, 8000, 8000];
    this.stagedAudioPayload = null; // Strictly bounded 1-turn buffer: { base64Wav, timestamp }
    this.reconnectTimer = null;
    this.isReconnecting = false;
  }

  setDeviceId(deviceId) {
    this.preferredDeviceId = deviceId;
  }

  getEngineMetadata() {
    return {
      name: 'Local Whisper Engine (faster-whisper)',
      phase: 'Phase 1 Local-First Offline STT',
      isAirGapped: true,
      isExternalService: false,
      model: 'tiny.en / base.en',
      sampleRate: 16000,
      format: 'RIFF 16-bit Mono WAV'
    };
  }

  async start(callbacks = {}) {
    this.callbacks = callbacks;
    this._setState(VoiceState.REQUESTING_PERMISSION);
    console.log('[LocalWhisper] Requesting raw microphone access...');

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('navigator.mediaDevices.getUserMedia is not supported in this runtime.');
      }

      const audioConstraints = {
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: true,
        channelCount: 1
      };

      if (this.preferredDeviceId && this.preferredDeviceId !== 'default') {
        audioConstraints.deviceId = { exact: this.preferredDeviceId };
      }

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false
      });

      console.log('[LocalWhisper] Physical microphone stream acquired.');
      this._setState(VoiceState.MIC_READY);

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('AudioContext not supported');

      this.audioContext = new AudioContextClass();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      this.sourceSampleRate = this.audioContext.sampleRate || 48000;
      console.log(`[LocalWhisper] AudioContext running at ${this.sourceSampleRate}Hz (will downsample to ${this.targetSampleRate}Hz for Whisper)`);

      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      
      // Analyser for real-time visualizer & meter
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      // ScriptProcessor for direct uncompressed Float32 PCM sample buffering
      const bufferSize = 2048;
      this.processor = this.audioContext.createScriptProcessor(bufferSize, 1, 1);
      
      this.ambientRms = 0.0035;
      this.isSpeaking = false;
      this.speechStartTime = 0;
      this.silenceStartTime = 0;

      this.processor.onaudioprocess = (e) => {
        if (this.currentState === VoiceState.IDLE || this.currentState === VoiceState.ERROR) return;
        const inputData = e.inputBuffer.getChannelData(0);

        // 1. Calculate real-time RMS
        let sumSquares = 0;
        for (let i = 0; i < inputData.length; i++) {
          sumSquares += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sumSquares / inputData.length);

        // 2. Track ambient background noise floor slowly when not actively speaking
        if (!this.isSpeaking) {
          this.ambientRms = (this.ambientRms * 0.95) + (rms * 0.05);
        }

        // 3. Compute normalized visual energy for UI meter & Orb (0.0 to 1.0)
        const visualEnergy = Math.min(1.0, Math.max(0.0, (rms - 0.004) / 0.05));
        if (this.callbacks.onAudioEnergy) {
          this.callbacks.onAudioEnergy(visualEnergy);
        }

        // 4. Hysteresis Thresholds:
        const onsetThreshold = Math.max(0.015, this.ambientRms * 2.8);
        const holdThreshold = Math.max(0.008, this.ambientRms * 1.6);

        if (!this.isSpeaking) {
          // Detect Speech Onset
          if (rms >= onsetThreshold && !this.isTranscribing) {
            this.isSpeaking = true;
            this.speechStartTime = Date.now();
            this.silenceStartTime = 0;
            this.pcmSamples = [];

            // Prepend pre-speech ring buffer so initial syllables are never lost
            for (const chunk of this.preSpeechRingBuffer) {
              for (let i = 0; i < chunk.length; i++) {
                this.pcmSamples.push(chunk[i]);
              }
            }
            this.preSpeechRingBuffer = [];

            console.log(`[LocalWhisper] 🎙️ Speech onset detected! (RMS: ${rms.toFixed(4)}, NoiseFloor: ${this.ambientRms.toFixed(4)})`);
            if (this.callbacks.onBargeIn) this.callbacks.onBargeIn();
          } else {
            // Keep rolling 300ms pre-speech buffer
            this.preSpeechRingBuffer.push(new Float32Array(inputData));
            if (this.preSpeechRingBuffer.length > 7) {
              this.preSpeechRingBuffer.shift();
            }
          }
        } else {
          // Currently speaking -> buffer incoming audio
          for (let i = 0; i < inputData.length; i++) {
            this.pcmSamples.push(inputData[i]);
          }

          const now = Date.now();
          const speechDuration = now - this.speechStartTime;

          // Check if sound dropped below hold threshold (silence/pause)
          if (rms < holdThreshold) {
            if (!this.silenceStartTime) {
              this.silenceStartTime = now;
            } else if (now - this.silenceStartTime >= 750) {
              // Natural speech pause reached (750ms of silence)!
              console.log(`[LocalWhisper] Natural pause reached (${speechDuration}ms speech, ${this.pcmSamples.length} samples). Transcribing WAV...`);
              this.isSpeaking = false;
              this.silenceStartTime = 0;
              if (speechDuration >= 350 && this.pcmSamples.length > 2500) {
                this._commitPcmAndTranscribe();
              } else {
                console.log('[LocalWhisper] Discarding short audio burst.');
                this.pcmSamples = [];
                this._setState(VoiceState.LISTENING);
              }
            }
          } else {
            // Sound is still active -> reset silence timer
            this.silenceStartTime = 0;
          }

          // Hard Safety Cap: automatically commit after 8 seconds of continuous speech
          if (speechDuration >= 8000) {
            console.log(`[LocalWhisper] Max turn duration reached (8.0s). Auto-committing turn...`);
            this.isSpeaking = false;
            this.silenceStartTime = 0;
            this._commitPcmAndTranscribe();
          }
        }
      };

      source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);

      this._setState(VoiceState.LISTENING);
      console.log('[LocalWhisper] ✅ Live Spontaneous PCM Audio & VAD Engine listening!');
      return true;
    } catch (err) {
      console.warn('[LocalWhisper Error] Audio capture setup failed:', err.message);
      this._setState(VoiceState.ERROR);
      if (this.callbacks.onError) this.callbacks.onError(err);
      return false;
    }
  }

  _downsample(sourceBuffer, sourceRate, targetRate) {
    if (sourceRate === targetRate) return sourceBuffer;
    const ratio = sourceRate / targetRate;
    const newLength = Math.round(sourceBuffer.length / ratio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetSource = 0;
    while (offsetResult < result.length) {
      const nextOffsetSource = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetSource; i < nextOffsetSource && i < sourceBuffer.length; i++) {
        accum += sourceBuffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetSource = nextOffsetSource;
    }
    return result;
  }

  async _probeWhisperHealth() {
    try {
      if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.transcribeLocalAudio) {
        return true;
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 1200) : null;
      const fetchOpts = { method: 'GET' };
      if (controller) fetchOpts.signal = controller.signal;
      
      const healthUrl = this.serverUrl.replace(/\/transcribe\/?$/, '') + '/health';
      const res = await fetch(healthUrl, fetchOpts).catch(() => null);
      if (timeoutId) clearTimeout(timeoutId);
      if (res && (res.status === 200 || res.status === 204 || res.status === 404)) {
        return true; // Server process is alive and responding
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  _scheduleReconnection(failedBase64Wav) {
    if (failedBase64Wav) {
      // Bounded single-turn staging buffer (strictly 1 turn, discarded if > 30s old)
      this.stagedAudioPayload = {
        base64Wav: failedBase64Wav,
        timestamp: Date.now()
      };
    }

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn(`[LocalWhisper] ❌ Reconnection failed after ${this.maxReconnectAttempts} attempts (1s, 2s, 4s, 8s, 8s). Failing visibly.`);
      this.isReconnecting = false;
      this.stagedAudioPayload = null;
      this.reconnectAttempts = 0;
      this._setState(VoiceState.ERROR);
      if (this.callbacks.onError) {
        this.callbacks.onError(new Error(`Faster-Whisper service on ${this.serverUrl} unreachable after ${this.maxReconnectAttempts} reconnection attempts.`));
      }
      return;
    }

    const delayMs = this.reconnectBackoffDelays[this.reconnectAttempts] || 8000;
    this.reconnectAttempts++;
    this.isReconnecting = true;
    this._setState(VoiceState.RECONNECTING);
    console.log(`[LocalWhisper] 🔄 Scheduling reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delayMs}ms...`);

    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(async () => {
      console.log(`[LocalWhisper] 🔍 Probing Faster-Whisper health on ${this.serverUrl} (Attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
      const isHealthy = await this._probeWhisperHealth();
      if (isHealthy) {
        console.log(`[LocalWhisper] ✅ Faster-Whisper backend is healthy! Reconnection successful.`);
        this.reconnectAttempts = 0;
        this.isReconnecting = false;
        
        // Safeguard: Only replay staged turn if backend is confirmed healthy and buffer is fresh (<30s)
        const staged = this.stagedAudioPayload;
        this.stagedAudioPayload = null;
        if (staged && staged.base64Wav && (Date.now() - staged.timestamp < 30000)) {
          console.log(`[LocalWhisper] 🎙️ Replaying verified staged audio turn through healthy backend...`);
          await this._dispatchBase64Wav(staged.base64Wav);
        } else {
          this._setState(VoiceState.LISTENING);
        }
      } else {
        console.warn(`[LocalWhisper] ⚠️ Health probe failed on attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}.`);
        this._scheduleReconnection();
      }
    }, delayMs);
  }

  async _dispatchBase64Wav(base64Wav) {
    this._setState(VoiceState.TRANSCRIBING);
    let transcript = '';
    let latency = '0.0';
    let duration = '0.0';
    const sttStart = performance.now();

    try {
      if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.transcribeLocalAudio) {
        const res = await window.electronAPI.transcribeLocalAudio(base64Wav);
        latency = ((performance.now() - sttStart) / 1000).toFixed(2);
        if (res && res.success && res.text) {
          transcript = res.text.trim();
          duration = res.duration ? res.duration.toFixed(2) : duration;
        }
      } else {
        const transcribeUrl = this.serverUrl.endsWith('/transcribe') ? this.serverUrl : `${this.serverUrl}/transcribe`;
        const fetchRes = await fetch(transcribeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio_base64: base64Wav })
        });
        latency = ((performance.now() - sttStart) / 1000).toFixed(2);
        if (!fetchRes.ok) {
          throw new Error(`HTTP ${fetchRes.status}: ${fetchRes.statusText}`);
        }
        const resJson = await fetchRes.json();
        if (resJson && resJson.success && resJson.text) {
          transcript = resJson.text.trim();
          duration = resJson.duration ? resJson.duration.toFixed(2) : duration;
        }
      }

      console.log(`[STT] Engine: local-faster-whisper (tiny.en) | Duration: ${duration}s | Latency: ${latency}s`);
      if (transcript) {
        console.log(`[TRANSCRIPT] "${transcript}"`);
        this._setState(VoiceState.TRANSCRIPT_READY);
        if (this.callbacks.onTranscript) {
          this.callbacks.onTranscript({
            text: transcript,
            isFinal: true,
            confidence: 0.95,
            isUntrusted: true
          });
        }
      } else {
        console.log('[TRANSCRIPT] [EMPTY - Silence/Noise Discarded]');
        this._setState(VoiceState.LISTENING);
      }
    } catch (err) {
      console.warn('[STT Error] Transcription request failed:', err.message);
      // Initiate safe exponential backoff auto-reconnection and stage turn
      this._scheduleReconnection(base64Wav);
      if (this.callbacks.onError) this.callbacks.onError(err);
    } finally {
      this.isTranscribing = false;
    }
  }

  async _commitPcmAndTranscribe() {
    this.isSpeaking = false;
    this.isTranscribing = true;
    const rawFloats = Float32Array.from(this.pcmSamples);
    this.pcmSamples = [];

    // 1. Downsample to 16kHz if needed
    const downsampledFloats = this._downsample(rawFloats, this.sourceSampleRate, 16000);
    
    // 2. Calculate forensic waveform stats
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < downsampledFloats.length; i++) {
      const val = Math.abs(downsampledFloats[i]);
      if (val > peak) peak = val;
      sumSq += downsampledFloats[i] * downsampledFloats[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, downsampledFloats.length));

    // Digital AGC Pre-Gain Normalization (Amplifies low hardware gain up to 0.70 peak)
    let normalizedFloats = downsampledFloats;
    let appliedGain = 1.0;
    if (peak > 0.003 && peak < 0.50) {
      appliedGain = Math.min(25.0, 0.70 / peak);
      normalizedFloats = new Float32Array(downsampledFloats.length);
      for (let i = 0; i < downsampledFloats.length; i++) {
        normalizedFloats[i] = Math.max(-1.0, Math.min(1.0, downsampledFloats[i] * appliedGain));
      }
    }

    // 3. Encode into valid RIFF 16-bit Mono WAV
    const wavBytes = encodeWAV(normalizedFloats, 16000);
    const base64Wav = uint8ArrayToBase64(wavBytes);

    console.log(`[AUDIO] Duration: ${((downsampledFloats.length / 16000) * 1000).toFixed(0)}ms | Samples: ${downsampledFloats.length} | WAV Bytes: ${wavBytes.length} | RMS: ${rms.toFixed(4)} | Peak: ${peak.toFixed(4)} | AGC Gain: ${appliedGain.toFixed(2)}x`);
    
    await this._dispatchBase64Wav(base64Wav);
  }

  stop() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.isSpeaking = false;
    this.isTranscribing = false;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
    this.stagedAudioPayload = null;
    this.pcmSamples = [];

    if (this.processor) {
      try { this.processor.disconnect(); } catch (e) {}
      this.processor = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(t => t.stop());
      this.mediaStream = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try { this.audioContext.close(); } catch (e) {}
    }
    this._setState(VoiceState.IDLE);
    console.log('[LocalWhisper] Audio capture stopped.');
  }

  cancel() {
    this.stop();
  }

  _setState(newState) {
    this.currentState = newState;
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(newState);
    }
  }
}

// --- CONVERSATIONAL SPEECH SYNTHESIS OUTPUT ENGINE ---
class SpeechSynthesisOutputEngine {
  constructor() {
    this.synth = (typeof window !== 'undefined' && window.speechSynthesis) ? window.speechSynthesis : null;
    this.currentUtterance = null;
    this.selectedVoice = null;
    this.rate = 1.0;
    this.pitch = 1.0;
    this.isAirGapped = true;
    this.isExternalService = false;
  }

  getEngineMetadata() {
    return {
      name: 'OS Native SpeechSynthesis TTS (Windows SAPI5 / Local OS)',
      phase: 'Phase 2 Local OS Conversational Voices',
      isAirGapped: true,
      isExternalService: false,
      notes: 'Local operating system speech synthesis engine.'
    };
  }

  getVoices() {
    if (!this.synth) return [];
    return this.synth.getVoices() || [];
  }

  setVoice(voiceNameOrURI) {
    const voices = this.getVoices();
    const match = voices.find(v => v.name === voiceNameOrURI || v.voiceURI === voiceNameOrURI);
    if (match) this.selectedVoice = match;
  }

  setRate(rateVal) {
    this.rate = Math.max(0.5, Math.min(2.0, Number(rateVal) || 1.0));
  }

  setPitch(pitchVal) {
    this.pitch = Math.max(0.5, Math.min(1.5, Number(pitchVal) || 1.0));
  }

  sanitizeForSpeech(rawMarkdown) {
    if (!rawMarkdown) return '';
    let text = String(rawMarkdown);

    // Strip code fences: replace ```code``` with conversational summary note
    text = text.replace(/```[\s\S]*?```/g, ' [code block omitted for voice summary] ');
    
    // Strip inline backticks `command` -> command
    text = text.replace(/`([^`]+)`/g, '$1');

    // Strip image links and markdown links: [label](url) -> label
    text = text.replace(/!\[.*?\]\(.*?\)/g, '');
    text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

    // Strip URLs
    text = text.replace(/https?:\/\/[^\s]+/g, ' web link ');

    // Strip markdown table rows (lines starting with |)
    text = text.replace(/^\|.*\|$/gm, '');

    // Strip header markers and markdown formatting
    text = text.replace(/[#*_~>]/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();

    return text;
  }

  speak(text, callbacks = {}) {
    this.stop(); // Intercept and cancel any ongoing speech immediately

    const cleanText = this.sanitizeForSpeech(text);
    if (!cleanText) {
      if (callbacks.onEnd) callbacks.onEnd();
      return false;
    }

    console.log('[TTS] Speaking sanitized text:', cleanText.substring(0, 80) + '...');
    if (callbacks.onStart) callbacks.onStart();

    // 1. Hardware-Direct OS Native TTS Bridge (SAPI5 / System.Speech) via Electron
    if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.speakText) {
      window.electronAPI.speakText(cleanText).then(() => {
        if (callbacks.onEnd) callbacks.onEnd();
      }).catch((e) => {
        console.warn('[TTS Error] Native TTS notice:', e);
        if (callbacks.onEnd) callbacks.onEnd();
      });
      return true;
    }

    // 2. Web Speech API Fallback
    if (!this.synth) {
      if (callbacks.onError) callbacks.onError(new Error('speechSynthesis is not available'));
      return false;
    }

    const utterance = (typeof SpeechSynthesisUtterance !== 'undefined') ? new SpeechSynthesisUtterance(cleanText) : null;
    if (!utterance) return false;

    if (this.selectedVoice) utterance.voice = this.selectedVoice;
    utterance.rate = this.rate;
    utterance.pitch = this.pitch;

    utterance.onstart = () => {
      console.log('[TTS] Speech utterance started.');
      if (callbacks.onStart) callbacks.onStart();
    };

    utterance.onend = () => {
      console.log('[TTS] Speech utterance completed.');
      this.currentUtterance = null;
      if (callbacks.onEnd) callbacks.onEnd();
    };

    utterance.onerror = (event) => {
      console.warn('[TTS ERROR] Utterance error:', event);
      this.currentUtterance = null;
      if (callbacks.onError) callbacks.onError(event);
    };

    this.currentUtterance = utterance;
    this.synth.speak(utterance);
    return true;
  }

  stop() {
    // 1. Halt OS native TTS process immediately
    if (typeof window !== 'undefined' && window.electronAPI && window.electronAPI.stopSpeech) {
      try { window.electronAPI.stopSpeech(); } catch (e) {}
    }

    // 2. Halt Web Speech API
    if (this.synth) {
      try {
        this.synth.cancel();
        console.log('[TTS] Speech cancelled / stopped.');
      } catch (e) {}
    }
    this.currentUtterance = null;
  }
}

// --- MASTER VOICE I/O ADAPTER (TWO-WAY CONVERSATIONAL ENGINE) ---
class VoiceIOAdapter {
  constructor(options = {}) {
    this.provenanceLogger = new VoiceProvenanceLogger();
    this.localWhisperEngine = new LocalWhisperInputAdapter(options);
    this.outputEngine = options.outputEngine || new SpeechSynthesisOutputEngine();
    
    this.isMuted = false;
    let savedAutoDispatch = false;
    try {
      if (typeof localStorage !== 'undefined') {
        savedAutoDispatch = localStorage.getItem('devops_voice_auto_dispatch') === 'true';
      }
    } catch (e) {}
    this.autoDispatch = options.autoDispatch !== undefined ? !!options.autoDispatch : savedAutoDispatch;

    this.transcriptListeners = [];
    this.stateListeners = [];
    this.errorListeners = [];
    this.bargeInListeners = [];
    this.energyListeners = [];

    this.currentState = VoiceState.IDLE;
  }

  startListening() {
    if (this.currentState === VoiceState.SPEAKING) {
      this.handleBargeIn();
    }

    console.log('[VOICE] Starting local Whisper voice listener...');
    this._setState(VoiceState.LISTENING);

    return this.localWhisperEngine.start({
      onBargeIn: () => this.handleBargeIn(),
      onAudioEnergy: (energy) => {
        if (this.currentState === VoiceState.SPEAKING) {
          if (energy > 0.35) {
            this.handleBargeIn();
          }
          return;
        }
        this.energyListeners.forEach(fn => fn(energy));
      },
      onTranscript: (result) => {
        result.isUntrusted = true;
        this.transcriptListeners.forEach(fn => fn(result));
      },
      onStateChange: (state) => this._setState(state),
      onError: (err) => {
        this.errorListeners.forEach(fn => fn(err));
      }
    });
  }

  stopListening() {
    this.localWhisperEngine.stop();
    this._setState(VoiceState.IDLE);
    console.log('[VOICE] Stopped voice listener.');
  }

  cancelListening() {
    this.localWhisperEngine.cancel();
    this._setState(VoiceState.IDLE);
    console.log('[VOICE] Cancelled voice listener.');
  }

  handleBargeIn() {
    if (this.currentState === VoiceState.SPEAKING) {
      console.log('[VOICE] ⚡ Barge-In Triggered! Cancelling active TTS speech.');
      this.outputEngine.stop();
      this._setState(VoiceState.LISTENING);
      this.bargeInListeners.forEach(fn => fn());
      return true;
    }
    return false;
  }

  speak(text) {
    if (this.isMuted) return false;

    this._setState(VoiceState.SPEAKING);

    return this.outputEngine.speak(text, {
      onStart: () => {
        this._setState(VoiceState.SPEAKING);
      },
      onEnd: () => {
        console.log('[VOICE] TTS finished speaking. Re-engaging local listening mode for next turn.');
        this._setState(VoiceState.LISTENING);
        this.startListening();
      },
      onError: (err) => {
        console.warn('[VOICE] TTS error notice:', err);
        this._setState(VoiceState.LISTENING);
        this.startListening();
      }
    });
  }

  stopSpeaking() {
    this.outputEngine.stop();
    this._setState(VoiceState.IDLE);
  }

  setMuted(muted) {
    this.isMuted = !!muted;
    if (this.isMuted) {
      this.stopSpeaking();
    }
  }

  toggleMute() {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  setAutoDispatch(enabled) {
    this.autoDispatch = !!enabled;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('devops_voice_auto_dispatch', String(this.autoDispatch));
      }
    } catch (e) {}
    console.log(`[VOICE] Auto-Dispatch set to: ${this.autoDispatch}`);
    return this.autoDispatch;
  }

  toggleAutoDispatch() {
    return this.setAutoDispatch(!this.autoDispatch);
  }

  logVoiceAction(entry) {
    return this.provenanceLogger.logEvent({
      ...entry,
      state: this.currentState,
      stt_engine: this.localWhisperEngine.getEngineMetadata().name,
      is_air_gapped: true
    });
  }

  getAuditTrail() {
    return this.provenanceLogger.getLogs();
  }

  _setState(newState) {
    this.currentState = newState;
    this.stateListeners.forEach(fn => fn(newState));
  }

  onTranscript(fn) { this.transcriptListeners.push(fn); }
  onStateChange(fn) { this.stateListeners.push(fn); }
  onError(fn) { this.errorListeners.push(fn); }
  onBargeIn(fn) { this.bargeInListeners.push(fn); }
  onAudioEnergy(fn) { this.energyListeners.push(fn); }

  destroy() {
    this.cancelListening();
    this.stopSpeaking();
    this.transcriptListeners = [];
    this.stateListeners = [];
    this.errorListeners = [];
    this.bargeInListeners = [];
    this.energyListeners = [];
  }
}

// --- LIVE VOICE CALL MANAGER (FULL-DUPLEX CONVERSATIONAL CALL) ---
class LiveVoiceCallManager {
  constructor(adapter, options = {}) {
    this.adapter = adapter;
    this.isCallActive = false;
    this.isMuted = false;
    this.callbacks = {};
    this.currentTranscript = '';
  }

  async startCall(callbacks = {}) {
    this.callbacks = callbacks;
    this.isCallActive = true;
    console.log('[LiveVoiceCall] Starting ChatGPT-style two-way local voice call...');

    this.adapter.onAudioEnergy((energy) => {
      this._updateVisualizerAndEnergy(energy);
    });

    this.adapter.onTranscript((res) => {
      if (res.text) {
        this.currentTranscript = res.text;
        console.log('[LiveVoiceCall] Spoken transcript received:', res.text);
        if (this.callbacks.onSubtitle) {
          this.callbacks.onSubtitle(res.text, 'user', res.isFinal);
        }
        
        if (res.isFinal) {
          console.log('[LiveVoiceCall] Turn complete. Submitting to unified control plane...');
          if (this.callbacks.onTurnComplete) {
            this.callbacks.onTurnComplete(res.text);
          }
        }
      }
    });

    this.adapter.onStateChange((state) => {
      console.log('[LiveVoiceCall] State change:', state);
      if (this.callbacks.onStateChange) this.callbacks.onStateChange(state);
    });

    this.adapter.startListening();
    return true;
  }

  _updateVisualizerAndEnergy(normalizedVolume) {
    if (!this.isCallActive) return;

    const micBar = typeof document !== 'undefined' ? document.getElementById('mic-energy-bar') : null;
    const micLabel = typeof document !== 'undefined' ? document.getElementById('mic-energy-label') : null;
    if (micBar) {
      micBar.style.width = Math.min(100, Math.round(normalizedVolume * 100)) + '%';
    }
    if (micLabel) {
      if (normalizedVolume > 0.02) {
        micLabel.textContent = '🎙️ Hearing you!';
        micLabel.style.color = '#4ade80';
      } else {
        micLabel.textContent = 'Mic Ready';
        micLabel.style.color = '#94a3b8';
      }
    }

    const canvas = typeof document !== 'undefined' ? document.getElementById('voice-visualizer-canvas') : null;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const baseRadius = 70 + (normalizedVolume * 25);

    ctx.beginPath();
    ctx.arc(centerX, centerY, baseRadius, 0, Math.PI * 2);
    ctx.strokeStyle = this.adapter.currentState === VoiceState.SPEAKING 
      ? `rgba(56, 189, 248, ${0.4 + normalizedVolume * 0.5})` 
      : `rgba(168, 85, 247, ${0.3 + normalizedVolume * 0.5})`;
    ctx.lineWidth = 3 + (normalizedVolume * 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(centerX, centerY, baseRadius + 14 + (normalizedVolume * 15), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(239, 68, 68, ${normalizedVolume * 0.6})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  interrupt() {
    console.log('[LiveVoiceCall] User manually interrupted speech.');
    this.adapter.stopSpeaking();
    this.adapter.startListening();
    if (this.callbacks.onStateChange) this.callbacks.onStateChange(VoiceState.LISTENING);
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.adapter.setMuted(this.isMuted);
    return this.isMuted;
  }

  endCall() {
    this.isCallActive = false;
    console.log('[LiveVoiceCall] Ending voice call session.');
    this.adapter.stopSpeaking();
    this.adapter.stopListening();
    if (this.callbacks.onCallEnd) this.callbacks.onCallEnd();
  }
}

// Universal Global Registration
if (typeof window !== 'undefined') {
  window.VoiceState = VoiceState;
  window.VoiceIOAdapter = VoiceIOAdapter;
  window.LiveVoiceCallManager = LiveVoiceCallManager;
  window.LocalWhisperInputAdapter = LocalWhisperInputAdapter;
  window.SpeechSynthesisOutputEngine = SpeechSynthesisOutputEngine;
  window.VoiceProvenanceLogger = VoiceProvenanceLogger;
}

if (typeof globalThis !== 'undefined') {
  globalThis.VoiceState = VoiceState;
  globalThis.VoiceIOAdapter = VoiceIOAdapter;
  globalThis.LiveVoiceCallManager = LiveVoiceCallManager;
  globalThis.LocalWhisperInputAdapter = LocalWhisperInputAdapter;
  globalThis.SpeechSynthesisOutputEngine = SpeechSynthesisOutputEngine;
  globalThis.VoiceProvenanceLogger = VoiceProvenanceLogger;
}

export {
  VoiceState,
  VoiceIOAdapter,
  LiveVoiceCallManager,
  LocalWhisperInputAdapter,
  SpeechSynthesisOutputEngine,
  VoiceProvenanceLogger
};
