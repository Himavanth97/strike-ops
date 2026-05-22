/* ==========================================================================
   DUTYCALL: WEB OPS - PROCEDURAL AUDIO SYNTHESIZER
   ========================================================================== */

export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = 0.75;
    this.musicEnabled = true;
    this.noiseBuffer = null;
    this.activeSirenOsc = null;
    this.activeSirenGain = null;
    
    // Background Music Pulse Loop state
    this.bgPulseTimer = null;
    this.bgPulseBPM = 110;
    this.pulseState = false;
  }

  // Lazy Initialization (Required for Chrome Autoplay Policies)
  init() {
    if (this.ctx) return;
    
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    
    this.ctx = new AudioContextClass();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);
    
    this._createNoiseBuffer();
    this._startBgPulse();
  }

  // Set Master Volume
  setVolume(percent) {
    this.volume = percent / 100;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  // Toggle Background Music
  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this._stopBgPulse();
    } else {
      this._startBgPulse();
    }
  }

  // Pre-generate White Noise Buffer
  _createNoiseBuffer() {
    if (!this.ctx) return;
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = noiseBuffer;
  }

  // Standard procedural footstep sound
  playFootstep() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    // Noise source for foot-scrape
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(100, now);
    noiseFilter.Q.setValueAtTime(5, now);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    
    noise.connect(noiseFilter);
    noiseFilter.connect(gain);
    gain.connect(this.masterGain);
    
    noise.start(now);
    noise.stop(now + 0.15);
  }

  // Procedural weapon gunshot sounds
  playGunshot(type) {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;

    const now = this.ctx.currentTime;

    if (type === 'assault') {
      // M4 Carbine sound
      // 1. Bass thump
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
      
      oscGain.gain.setValueAtTime(0.8, now);
      oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
      
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      
      // 2. High-freq explosive crackle
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      
      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(900, now);
      noiseFilter.Q.setValueAtTime(3, now);
      
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.35, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
      
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      
      osc.start(now);
      noise.start(now);
      
      osc.stop(now + 0.16);
      noise.stop(now + 0.16);
      
    } else if (type === 'smg') {
      // MP5 SMG sound: snappier, higher pitch, faster decay
      // 1. Quick snap
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);
      
      oscGain.gain.setValueAtTime(0.65, now);
      oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      
      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      
      // 2. Quick crackle
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      
      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(1400, now);
      noiseFilter.Q.setValueAtTime(4, now);
      
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.28, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      
      osc.start(now);
      noise.start(now);
      
      osc.stop(now + 0.09);
      noise.stop(now + 0.09);

    } else if (type === 'sniper') {
      // Bolt-action heavy sniper: Deep massive boom + metal reload slide clink later
      // 1. Massive deep boom
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      
      const waveFilter = this.ctx.createBiquadFilter();
      waveFilter.type = 'lowpass';
      waveFilter.frequency.setValueAtTime(160, now);
      waveFilter.frequency.exponentialRampToValueAtTime(20, now + 0.35);

      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(30, now + 0.35);
      
      oscGain.gain.setValueAtTime(1.2, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      
      osc.connect(waveFilter);
      waveFilter.connect(oscGain);
      oscGain.connect(this.masterGain);
      
      // 2. Heavy blast noise
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      
      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(280, now);
      noiseFilter.Q.setValueAtTime(1.8, now);
      
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.7, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      
      osc.start(now);
      noise.start(now);
      
      osc.stop(now + 0.6);
      noise.stop(now + 0.6);

    } else if (type === 'laser') {
      // Sci-fi Laser: swept frequency + high-frequency resonance
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.15);
      
      // Ring filter
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.Q.setValueAtTime(12, now);
      
      oscGain.gain.setValueAtTime(0.4, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      
      osc.connect(filter);
      filter.connect(oscGain);
      oscGain.connect(this.masterGain);
      
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }

  // Weapon Reload sound effect: click-clack sequence
  playReload() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    // First click: Magazine out
    this._playClink(now + 0.05, 1200, 0.05);
    // Second click: Magazine slide
    this._playClink(now + 0.25, 800, 0.08, 'bandpass');
    // Third click: Bolt release
    this._playClink(now + 0.50, 1600, 0.06);
  }

  _playClink(time, freq, duration, filterType = 'highpass') {
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, time);
    filter.Q.setValueAtTime(8, time);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    noise.start(time);
    noise.stop(time + duration + 0.05);
  }

  // satisfying hitmarker crunch sound
  playHitmarker(isHeadshot = false) {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    if (!isHeadshot) {
      // Standard signature COD hitmarker tick
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2600, now);
      osc.frequency.exponentialRampToValueAtTime(1400, now + 0.02);
      
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
      
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(now);
      osc.stop(now + 0.03);
    } else {
      // Headshot chime: double ringing ping (metallic clink)
      // Chime 1
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(950, now);
      
      gain1.gain.setValueAtTime(0.22, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      
      osc1.connect(gain1);
      gain1.connect(this.masterGain);
      
      // Chime 2 (ring modulation tone)
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1250, now);
      
      gain2.gain.setValueAtTime(0.18, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      
      osc2.connect(gain2);
      gain2.connect(this.masterGain);
      
      osc1.start(now);
      osc2.start(now);
      
      osc1.stop(now + 0.5);
      osc2.stop(now + 0.5);
    }
  }

  // Drone energy shot sound
  playDroneFire() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.22);
    
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Player damage alert sound
  playPlayerDamage() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    // Low frequency thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 0.25);
    
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(now);
    osc.stop(now + 0.3);
  }

  // Tactical Nuke Alert Siren (Continuous LFO Sweep)
  playNukeSiren() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    this.stopNukeSiren(); // Prevent overlaps
    
    const now = this.ctx.currentTime;
    
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(450, now);
    
    lfo.type = 'triangle';
    lfo.frequency.setValueAtTime(0.75, now); // Sweep cycle speed (1.33 seconds)
    
    lfoGain.gain.setValueAtTime(200, now); // Frequency range sweep width
    
    gain.gain.setValueAtTime(0.35, now);
    
    // Connect LFO to modulate oscillator frequency
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    lfo.start(now);
    osc.start(now);
    
    this.activeSirenOsc = osc;
    this.activeSirenGain = gain;
  }

  stopNukeSiren() {
    if (this.activeSirenOsc) {
      try {
        this.activeSirenOsc.stop();
      } catch(e){}
      this.activeSirenOsc = null;
    }
    this.activeSirenGain = null;
  }

  // Explosive blast (Nuke / Air Strike)
  playExplosion() {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    // Massive white noise explosion
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(10, now + 2.5);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(1.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
    
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    // Deep oscillator blast rumble
    const rumble = this.ctx.createOscillator();
    const rumbleGain = this.ctx.createGain();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(65, now);
    rumble.frequency.linearRampToValueAtTime(20, now + 2.5);
    
    rumbleGain.gain.setValueAtTime(1.0, now);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    
    rumble.connect(rumbleGain);
    rumbleGain.connect(this.masterGain);
    
    noise.start(now);
    rumble.start(now);
    
    noise.stop(now + 3.1);
    rumble.stop(now + 3.1);
  }

  // Power Up pickup sound (Ammo / Medkit)
  playPickup(type) {
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'triangle';
    if (type === 'health') {
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.18);
    } else {
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);
    }
    
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(now);
    osc.stop(now + 0.25);
  }

  // Announcer voice synthesizer using Web Speech API
  playAnnouncer(text) {
    // Also trigger tactical announcer beep sequence first
    this._playAnnouncerChimes();

    // Leverage Web Speech API for immersive tactical announcements
    if ('speechSynthesis' in window) {
      // Cancel previous utterances to avoid queuing delay
      window.speechSynthesis.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.volume = this.volume;
      utterance.rate = 1.05; // Slightly faster military transmission
      utterance.pitch = 0.85; // Deep robotic voice
      
      // Select a English male / dark-synth voice if available
      const voices = window.speechSynthesis.getVoices();
      const engVoice = voices.find(v => v.lang.startsWith('en') && (v.name.toLowerCase().includes('google') || v.name.toLowerCase().includes('natural')));
      if (engVoice) {
        utterance.voice = engVoice;
      }
      
      window.speechSynthesis.speak(utterance);
    }
  }

  _playAnnouncerChimes() {
    if (!this.ctx || this.ctx.state === 'suspended') return;
    
    const now = this.ctx.currentTime;
    
    // Quick tactical triple beep chime
    for (let i = 0; i < 3; i++) {
      const time = now + (i * 0.08);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, time);
      
      gain.gain.setValueAtTime(0.08, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
      
      osc.connect(gain);
      gain.connect(this.masterGain);
      
      osc.start(time);
      osc.stop(time + 0.08);
    }
  }

  // Procedural Background Music: Pulsing dynamic bass drone
  _startBgPulse() {
    this._stopBgPulse();
    
    const pulseLoop = () => {
      if (!this.musicEnabled) return;
      
      // Schedule next pulse based on current dynamic BPM
      const intervalSec = 60 / this.bgPulseBPM;
      
      this._playPulseBeat();
      
      this.bgPulseTimer = setTimeout(pulseLoop, intervalSec * 1000);
    };
    
    pulseLoop();
  }

  _stopBgPulse() {
    if (this.bgPulseTimer) {
      clearTimeout(this.bgPulseTimer);
      this.bgPulseTimer = null;
    }
  }

  // Play a single procedural low synth heartbeat
  _playPulseBeat() {
    if (!this.ctx || this.ctx.state === 'suspended' || !this.musicEnabled) return;
    
    const now = this.ctx.currentTime;
    
    // Alternate octave
    this.pulseState = !this.pulseState;
    const freq = this.pulseState ? 55 : 41.2; // A1 or E1
    
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(120, now);
    filter.frequency.exponentialRampToValueAtTime(45, now + 0.45);
    filter.Q.setValueAtTime(2, now);
    
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(now);
    osc.stop(now + 0.6);
  }

  // Dynamically update music tension based on health / state
  updateTension(playerHealth, inNukeCountdown = false) {
    if (inNukeCountdown) {
      this.bgPulseBPM = 160; // Hyper fast tense BPM during nuke
    } else if (playerHealth < 40) {
      this.bgPulseBPM = 135; // Accelerated BPM on low health
    } else {
      this.bgPulseBPM = 100; // Calmer tactical baseline BPM
    }
  }
}
export const synth = new AudioSynth();
