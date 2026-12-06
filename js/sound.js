'use strict';

/**
 * ============================================================================
 * SoundManager: 현대전 WebAudio 절차적 효과음(총기·로켓·저격·드론·EMP) 및 BGM
 * ============================================================================
 */
class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;
    this.bgmTimer = 0;
    this.bgmStep = 0;
    this.lastSfxTime = {};
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.masterGain.gain.value = this.muted ? 0 : CONFIG.AUDIO.masterVolume;
      this.bgmGain.gain.value = CONFIG.AUDIO.bgmVolume;
      this.sfxGain.gain.value = CONFIG.AUDIO.sfxVolume;

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(0.7);
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (_) {
      this.unlocked = false;
    }
  }

  createNoiseBuffer(durationSec) {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : CONFIG.AUDIO.masterVolume,
        this.ctx.currentTime,
        0.02
      );
    }
    return this.muted;
  }

  canPlaySfx(tag, minIntervalMs = 0) {
    if (this.muted || !this.unlocked || !this.ctx) return false;
    if (minIntervalMs <= 0) return true;
    const now = performance.now();
    const prev = this.lastSfxTime[tag] || 0;
    if (now - prev < minIntervalMs) return false;
    this.lastSfxTime[tag] = now;
    return true;
  }

  playTone(startFreq, endFreq, duration, type = 'triangle', volume = 0.28, delay = 0, dest = null) {
    if (this.muted || !this.unlocked || !this.ctx) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(25, startFreq), now);
      if (endFreq && endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(dest || this.sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_) {}
  }

  playNoise(duration, filterFreq = 1100, volume = 0.25, delay = 0, filterType = 'lowpass') {
    if (this.muted || !this.unlocked || !this.ctx || !this.noiseBuffer) return;
    try {
      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch (_) {}
  }

  playDeploy() {
    if (!this.canPlaySfx('deploy', 40)) return;
    this.playTone(320, 620, 0.09, 'square', 0.14);
    this.playTone(620, 880, 0.12, 'triangle', 0.18, 0.06);
  }

  playRetreat() {
    if (!this.canPlaySfx('retreat', 40)) return;
    this.playTone(520, 260, 0.14, 'triangle', 0.18);
  }

  playShotgun(isCrit = false) {
    if (!this.canPlaySfx('shotgun', CONFIG.AUDIO.minHitSfxIntervalMs)) return;
    this.playNoise(0.11, isCrit ? 1900 : 1200, isCrit ? 0.3 : 0.22, 0, 'bandpass');
    this.playTone(isCrit ? 180 : 135, 48, 0.1, 'sawtooth', 0.2);
  }

  playRocket(isCrit = false) {
    if (!this.canPlaySfx('rocket', CONFIG.AUDIO.minHitSfxIntervalMs)) return;
    this.playNoise(0.18, 650, isCrit ? 0.34 : 0.26, 0, 'lowpass');
    this.playTone(isCrit ? 160 : 120, 36, 0.18, 'sawtooth', 0.24);
  }

  playSniper(isCrit = false) {
    if (!this.canPlaySfx('sniper', CONFIG.AUDIO.minHitSfxIntervalMs)) return;
    this.playNoise(0.07, 2800, 0.22, 0, 'highpass');
    this.playTone(isCrit ? 1280 : 940, 220, 0.09, 'sawtooth', 0.18);
  }

  playHeal() {
    if (!this.canPlaySfx('heal', 90)) return;
    this.playTone(587, 880, 0.12, 'sine', 0.14);
    this.playTone(880, 1175, 0.14, 'sine', 0.12, 0.07);
  }

  playSkill(key) {
    if (!this.canPlaySfx(`skill_${key}`, 120)) return;
    if (key === '1') {
      // 반응장갑 방벽
      this.playTone(220, 520, 0.24, 'triangle', 0.24);
      this.playTone(440, 880, 0.28, 'sine', 0.2, 0.1);
    } else if (key === '2') {
      // 전술 정밀 포격 (JDAM)
      this.playTone(620, 140, 0.22, 'sawtooth', 0.2);
      this.playNoise(0.42, 480, 0.42, 0.14, 'lowpass');
      this.playTone(130, 32, 0.38, 'sawtooth', 0.32, 0.14);
    } else if (key === '3') {
      // 전선 일제 저격
      for (let i = 0; i < 4; i++) {
        this.playNoise(0.06, 2600, 0.18, i * 0.055, 'highpass');
        this.playTone(1100 - i * 80, 260, 0.08, 'sawtooth', 0.15, i * 0.055);
      }
    } else if (key === '4') {
      // 긴급 보급 투하
      this.playTone(440, 660, 0.18, 'sine', 0.2);
      this.playTone(660, 990, 0.24, 'triangle', 0.22, 0.1);
      this.playTone(990, 1320, 0.28, 'sine', 0.18, 0.2);
    }
  }

  playEmp() {
    if (!this.canPlaySfx('emp', 150)) return;
    this.playTone(980, 55, 0.45, 'sawtooth', 0.32);
    this.playNoise(0.32, 1600, 0.28, 0.05, 'bandpass');
  }

  playBossShockwave() {
    if (!this.canPlaySfx('boss', 120)) return;
    this.playNoise(0.36, 420, 0.36, 0, 'lowpass');
    this.playTone(145, 34, 0.36, 'sawtooth', 0.3);
  }

  playBaseHit() {
    if (!this.canPlaySfx('baseHit', 110)) return;
    this.playTone(210, 75, 0.2, 'sawtooth', 0.28);
    this.playTone(540, 420, 0.12, 'square', 0.18, 0.08);
  }

  playUpgrade() {
    if (!this.canPlaySfx('upgrade', 40)) return;
    this.playTone(440, 660, 0.1, 'triangle', 0.18);
    this.playTone(660, 880, 0.14, 'triangle', 0.2, 0.07);
  }

  playWaveStart(isBoss) {
    if (!this.canPlaySfx('waveStart', 150)) return;
    if (isBoss) {
      this.playTone(320, 180, 0.28, 'sawtooth', 0.26);
      this.playTone(320, 180, 0.28, 'sawtooth', 0.26, 0.32);
    } else {
      this.playTone(520, 780, 0.12, 'square', 0.14);
      this.playTone(780, 1040, 0.16, 'triangle', 0.16, 0.11);
    }
  }

  playWaveClear() {
    if (!this.canPlaySfx('waveClear', 200)) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, idx) => this.playTone(f, f, 0.18, 'triangle', 0.18, idx * 0.085));
  }

  playGameEnd(victory) {
    if (!this.canPlaySfx('end', 300)) return;
    const notes = victory ? [523, 659, 784, 1046, 1318] : [392, 349, 311, 233];
    notes.forEach((f, idx) => this.playTone(f, f * (victory ? 1.02 : 0.96), 0.26, 'triangle', 0.22, idx * 0.13));
  }

  playError() {
    if (!this.canPlaySfx('error', 80)) return;
    this.playTone(220, 150, 0.12, 'square', 0.15);
  }

  updateBgm(rawDt, phase, paused, isBossWave) {
    if (this.muted || !this.unlocked || !this.ctx || paused || phase === 'ended') return;
    const bpm =
      phase !== 'combat'
        ? CONFIG.AUDIO.calmBpm
        : isBossWave
          ? CONFIG.AUDIO.bossBpm
          : CONFIG.AUDIO.normalBpm;
    const stepSec = 60 / bpm / 2;
    this.bgmTimer += Math.min(rawDt, 0.1);
    if (this.bgmTimer < stepSec) return;
    this.bgmTimer -= stepSec;

    // 현대전 전술 신스 베이스 + 펄스 리드 (D minor / F minor)
    const bassPattern = isBossWave
      ? [110, 110, 130.8, 110, 146.8, 130.8, 98, 103.8]
      : [110, 0, 110, 130.8, 146.8, 0, 130.8, 98];
    const leadPattern = isBossWave
      ? [440, 523.3, 587.3, 523.3, 659.3, 587.3, 523.3, 493.9]
      : [329.6, 0, 440, 0, 392, 440, 523.3, 0];

    const i = this.bgmStep % 8;
    const bassFreq = bassPattern[i];
    if (bassFreq > 0) {
      this.playTone(bassFreq, bassFreq * 0.98, stepSec * 0.82, 'sawtooth', 0.18, 0, this.bgmGain);
    }

    if (phase === 'combat') {
      const leadFreq = leadPattern[i];
      if (leadFreq > 0 && (isBossWave || this.bgmStep % 2 === 0)) {
        this.playTone(leadFreq, leadFreq, stepSec * 0.55, 'triangle', 0.12, 0, this.bgmGain);
      }
    }

    this.bgmStep = (this.bgmStep + 1) % 32;
  }
}
