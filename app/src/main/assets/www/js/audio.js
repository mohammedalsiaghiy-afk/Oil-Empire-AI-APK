/**
 * Oil Empire AI - Procedural WebAudio SFX & Haptics Bridge
 * Zero external audio files; synthesized cleanly via WebAudio API.
 */
(function (global) {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let enabled = true;
  let hapticsEnabled = true;

  function ensureContext() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.15, ctx.currentTime);

        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.55, ctx.currentTime);

        masterGain.connect(compressor);
        compressor.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function getNoiseBuffer(audioCtx) {
    if (noiseBuffer && noiseBuffer.sampleRate === audioCtx.sampleRate) {
      return noiseBuffer;
    }
    const len = Math.floor(audioCtx.sampleRate * 0.5);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
    return buf;
  }

  function playTone(opts) {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime + (opts.delay || 0);
    const dur = opts.duration || 0.1;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq || 440, now);
    if (opts.freqEnd) {
      if (opts.expFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), now + dur);
      } else {
        osc.frequency.linearRampToValueAtTime(opts.freqEnd, now + dur);
      }
    }

    const peak = opts.gain || 0.25;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + (opts.attack || 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    if (opts.filterFreq) {
      const filter = audioCtx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.filterFreq, now);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playNoiseBurst(opts) {
    const audioCtx = ensureContext();
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime + (opts.delay || 0);
    const dur = opts.duration || 0.12;
    const src = audioCtx.createBufferSource();
    src.buffer = getNoiseBuffer(audioCtx);

    const filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.filterFreq || 800, now);
    if (opts.filterFreqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.filterFreqEnd), now + dur);
    }
    filter.Q.setValueAtTime(opts.q || 1.5, now);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.gain || 0.2, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  function init() {
    ensureContext();
  }

  function setEnabled(bool) {
    enabled = Boolean(bool);
    if (enabled) {
      ensureContext();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function setHapticsEnabled(bool) {
    hapticsEnabled = Boolean(bool);
  }

  function playClick() {
    if (!enabled) return;
    playTone({
      type: 'triangle',
      freq: 820,
      freqEnd: 340,
      expFreq: true,
      duration: 0.045,
      gain: 0.16
    });
    playNoiseBurst({
      filterType: 'highpass',
      filterFreq: 2200,
      duration: 0.02,
      gain: 0.06
    });
  }

  function playDrill() {
    if (!enabled) return;
    playTone({
      type: 'sawtooth',
      freq: 135,
      freqEnd: 58,
      expFreq: true,
      duration: 0.11,
      gain: 0.18,
      filterFreq: 420
    });
    playNoiseBurst({
      filterType: 'bandpass',
      filterFreq: 520,
      filterFreqEnd: 240,
      q: 2.2,
      duration: 0.09,
      gain: 0.15
    });
  }

  function playScan() {
    if (!enabled) return;
    playTone({
      type: 'sine',
      freq: 920,
      freqEnd: 460,
      expFreq: true,
      duration: 0.24,
      gain: 0.22
    });
    playTone({
      type: 'sine',
      freq: 1380,
      freqEnd: 690,
      expFreq: true,
      duration: 0.2,
      delay: 0.09,
      gain: 0.12
    });
  }

  function playOilFound() {
    if (!enabled) return;
    // Celebratory gusher whoosh + golden chord arpeggio
    playNoiseBurst({
      filterType: 'bandpass',
      filterFreq: 260,
      filterFreqEnd: 1400,
      q: 1.2,
      duration: 0.35,
      gain: 0.2
    });
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone({
        type: 'triangle',
        freq: freq,
        duration: 0.22,
        delay: idx * 0.065,
        gain: 0.2
      });
    });
  }

  function playCash() {
    if (!enabled) return;
    playTone({
      type: 'sine',
      freq: 1174.66, // D6
      duration: 0.11,
      gain: 0.2
    });
    playTone({
      type: 'sine',
      freq: 1567.98, // G6
      duration: 0.24,
      delay: 0.075,
      gain: 0.24
    });
    playTone({
      type: 'triangle',
      freq: 2349.32,
      duration: 0.16,
      delay: 0.085,
      gain: 0.09
    });
  }

  function playBid() {
    if (!enabled) return;
    playTone({
      type: 'triangle',
      freq: 520,
      freqEnd: 740,
      expFreq: true,
      duration: 0.09,
      gain: 0.22
    });
  }

  function playGavel() {
    if (!enabled) return;
    [0, 0.14].forEach((offset) => {
      playTone({
        type: 'sine',
        freq: 210,
        freqEnd: 68,
        expFreq: true,
        duration: 0.11,
        delay: offset,
        gain: 0.34
      });
      playNoiseBurst({
        filterType: 'bandpass',
        filterFreq: 950,
        q: 2.5,
        duration: 0.045,
        delay: offset,
        gain: 0.22
      });
    });
  }

  function playAlarm() {
    if (!enabled) return;
    [0, 0.18].forEach((offset) => {
      playTone({
        type: 'sawtooth',
        freq: 660,
        freqEnd: 480,
        duration: 0.14,
        delay: offset,
        gain: 0.18,
        filterFreq: 1400
      });
    });
  }

  function playUpgrade() {
    if (!enabled) return;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      playTone({
        type: 'triangle',
        freq: freq,
        duration: 0.18,
        delay: i * 0.055,
        gain: 0.19
      });
    });
  }

  function vibrate(ms) {
    if (!hapticsEnabled) return;
    const duration = Math.max(5, Number(ms) || 15);
    try {
      if (global.AndroidBridge && typeof global.AndroidBridge.vibrate === 'function') {
        global.AndroidBridge.vibrate(duration);
        return;
      }
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(duration);
      }
    } catch (e) {
      // ignore unsupported vibration environments
    }
  }

  global.OilAudio = {
    init,
    setEnabled,
    isEnabled,
    setHapticsEnabled,
    playClick,
    playDrill,
    playScan,
    playOilFound,
    playCash,
    playBid,
    playGavel,
    playAlarm,
    playUpgrade,
    vibrate
  };
})(window);
