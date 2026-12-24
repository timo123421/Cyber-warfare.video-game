import { Injectable, inject, signal } from '@angular/core';
import { CosmeticsService } from './cosmetics.service';

@Injectable({ providedIn: 'root' })
export class SoundService {
  private cosmetics = inject(CosmeticsService);
  private ctx: AudioContext | null = null;

  muted = signal<boolean>(localStorage.getItem('ct_sound_muted') === '1');

  toggleMute() {
    const next = !this.muted();
    this.muted.set(next);
    localStorage.setItem('ct_sound_muted', next ? '1' : '0');
    if (!next) this.playClick();
  }

  private ensureContext(): AudioContext | null {
    if (this.muted() || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private packWaveform(): OscillatorType {
    const pack = this.cosmetics.activeAudioPack();
    if (pack === 'synthwave') return 'sawtooth';
    if (pack === 'glitch_core') return 'square';
    return 'triangle';
  }

  private tone(freq: number, dur: number, vol = 0.08, type?: OscillatorType, delay = 0, slideTo?: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type ?? this.packWaveform();
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playKey() {
    this.tone(760 + Math.random() * 140, 0.03, 0.025, 'square');
  }

  playClick() {
    this.tone(540, 0.05, 0.05, undefined, 0, 820);
  }

  playScan() {
    this.tone(420, 0.14, 0.06, 'sine', 0, 960);
    this.tone(680, 0.16, 0.04, 'triangle', 0.08, 1240);
  }

  playBreach() {
    this.tone(180, 0.18, 0.1, 'sawtooth', 0, 72);
    this.tone(620, 0.09, 0.06, 'square', 0.03, 310);
  }

  playIceShatter() {
    [523, 659, 880, 1174].forEach((f, i) => this.tone(f, 0.12, 0.07, undefined, i * 0.045));
  }

  playCredits() {
    this.tone(880, 0.08, 0.06, 'sine', 0);
    this.tone(1318, 0.16, 0.07, 'sine', 0.07);
  }

  playShield() {
    this.tone(260, 0.18, 0.07, 'sine', 0, 520);
    this.tone(390, 0.22, 0.05, 'triangle', 0.06, 660);
  }

  playTraceAlarm() {
    this.tone(320, 0.14, 0.09, 'sawtooth', 0, 220);
    this.tone(320, 0.14, 0.09, 'sawtooth', 0.18, 200);
  }

  playLevelUp() {
    [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.16, 0.08, undefined, i * 0.07));
  }

  playVictory() {
    [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.22, 0.08, undefined, i * 0.08));
  }

  playError() {
    this.tone(190, 0.14, 0.07, 'square', 0, 120);
  }

  playSfx(name?: string) {
    switch (name) {
      case 'scan': this.playScan(); break;
      case 'breach': this.playBreach(); break;
      case 'shatter': this.playIceShatter(); break;
      case 'credits': this.playCredits(); break;
      case 'shield': this.playShield(); break;
      case 'alarm': this.playTraceAlarm(); break;
      case 'levelup': this.playLevelUp(); break;
      case 'victory': this.playVictory(); break;
      case 'error': this.playError(); break;
      default: this.playClick(); break;
    }
  }
}
