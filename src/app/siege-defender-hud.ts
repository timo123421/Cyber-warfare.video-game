import { Component, inject, signal, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { SiegeState } from './siege-attacker-hud';

interface AlertEntry {
  ts: string;
  text: string;
  severity: 'low' | 'medium' | 'high';
}

@Component({
  selector: 'app-siege-defender-hud',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col gap-3 p-4 bg-zinc-950 border border-blue-900/40 rounded-xl font-mono">

      <h3 class="text-blue-400 text-xs uppercase tracking-widest flex items-center gap-2">
        <mat-icon class="text-base">shield</mat-icon>
        Defender Console
      </h3>

      <!-- Trace timer (defender's view: time remaining to catch attacker) -->
      <div class="border border-blue-900/30 bg-blue-900/5 rounded-lg p-3 flex items-center justify-between">
        <div>
          <p class="text-xs text-zinc-500 mb-0.5">Time to Catch Attacker</p>
          <p [class]="timerColor()" class="text-2xl font-bold">{{ formatTime(state().trace_timer_secs) }}</p>
        </div>
        <mat-icon [class]="timerColor()" class="text-3xl">manage_search</mat-icon>
      </div>

      <!-- Vault breach indicator -->
      <div>
        <div class="flex justify-between text-xs mb-1">
          <span class="text-zinc-400">Vault Integrity</span>
          <span [class]="integrityColor()" class="font-bold">{{ 100 - state().vault_breach_pct | number:'1.0-0' }}%</span>
        </div>
        <div class="h-2 bg-zinc-800 rounded-full overflow-hidden">
          <div
            [style.width.%]="100 - state().vault_breach_pct"
            [class]="integrityBarColor()"
            class="h-full rounded-full transition-all duration-700">
          </div>
        </div>
      </div>

      <!-- Attacker origin estimate -->
      <div class="border border-zinc-800 rounded-lg p-3">
        <p class="text-xs text-zinc-500 mb-2 uppercase tracking-widest">Attacker Origin (estimate)</p>
        <div class="grid grid-cols-2 gap-1">
          @for (quad of quadrants; track quad.label) {
            <div [class]="quadClass(quad.label)" class="rounded p-2 text-center text-xs">
              {{ quad.label }}
            </div>
          }
        </div>
        <p class="text-zinc-600 text-xs mt-1">Narrows with each scan</p>
      </div>

      <!-- ICE activation log -->
      <div>
        <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">ICE Activation Log</p>
        <div class="max-h-20 overflow-y-auto flex flex-col-reverse gap-0.5">
          @for (entry of iceLog(); track entry) {
            <p class="text-xs text-purple-300 opacity-80">{{ entry }}</p>
          }
          @if (iceLog().length === 0) {
            <p class="text-zinc-700 text-xs">No ICE activations yet</p>
          }
        </div>
      </div>

      <!-- Alert feed -->
      <div class="flex-1 overflow-y-auto flex flex-col-reverse gap-0.5">
        <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">Alert Feed</p>
        @for (a of alerts(); track a.ts) {
          <div class="flex gap-2 text-xs">
            <span class="text-zinc-600 shrink-0">{{ a.ts }}</span>
            <span [class]="alertColor(a.severity)">{{ a.text }}</span>
          </div>
        }
      </div>

      <!-- Defense directive -->
      <div class="flex gap-2">
        <input
          [(ngModel)]="prompt"
          (keydown.enter)="sendDefenseAction()"
          placeholder="Issue defense directive…"
          class="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-blue-500">
        <button
          (click)="sendDefenseAction()"
          [disabled]="sending() || !prompt.trim()"
          class="px-3 py-2 bg-blue-800 hover:bg-blue-700 disabled:opacity-40 rounded-lg text-sm font-bold text-white transition-all">
          <mat-icon class="text-base">send</mat-icon>
        </button>
      </div>
    </div>
  `,
})
export class SiegeDefenderHudComponent implements OnChanges {
  @Input() matchId!: number;
  @Input() latestState: SiegeState = { type: '', trace_timer_secs: 600, vault_breach_pct: 0, topology: [] };

  private http = inject(HttpClient);

  state   = signal<SiegeState>({ type: '', trace_timer_secs: 600, vault_breach_pct: 0, topology: [] });
  sending = signal(false);
  alerts  = signal<AlertEntry[]>([]);
  iceLog  = signal<string[]>([]);
  prompt  = '';

  quadrants = [
    { label: 'NW Subnet' },
    { label: 'NE Subnet' },
    { label: 'SW Subnet' },
    { label: 'SE Subnet' },
  ];
  activeQuadrant = signal<string | null>(null);

  ngOnChanges(changes: SimpleChanges) {
    if (changes['latestState'] && this.latestState) {
      this.state.set(this.latestState);
      // Simulate ICE and alert detection on vault breach change
      if (this.latestState.vault_breach_pct > 0) {
        this.addAlert('Breach attempt detected on vault perimeter', 'high');
        if (Math.random() < 0.3) {
          const ice = ['ICE Tripwire — scan logged', 'ICE Blackhole — attacker loop initiated', 'ICE Counter-Trace — reversing trace vector'][Math.floor(Math.random() * 3)];
          this.iceLog.update(l => [`[${this.ts()}] ${ice}`, ...l].slice(0, 15));
          // Estimate attacker quadrant
          const quads = this.quadrants.map(q => q.label);
          this.activeQuadrant.set(quads[Math.floor(Math.random() * quads.length)]);
        }
      }
    }
  }

  async sendDefenseAction() {
    if (!this.prompt.trim()) return;
    this.sending.set(true);
    const text = this.prompt;
    this.prompt = '';
    try {
      await firstValueFrom(
        this.http.post(
          `/api/matches/${this.matchId}/prompt`,
          { prompt_text: text },
          { headers: this.authHeaders() }
        )
      );
      this.addAlert(`Defense directive queued: "${text.slice(0, 40)}"`, 'low');
    } catch {
      this.addAlert('Error sending directive', 'high');
    } finally {
      this.sending.set(false);
    }
  }

  private addAlert(text: string, severity: AlertEntry['severity']) {
    this.alerts.update(a => [{ ts: this.ts(), text, severity }, ...a].slice(0, 30));
  }

  private authHeaders() {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  private ts() { return new Date().toLocaleTimeString('en-US', { hour12: false }); }

  formatTime(secs: number): string {
    const s = Math.max(0, secs);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  timerColor()       { const t = this.state().trace_timer_secs; return t < 120 ? 'text-red-400 animate-pulse' : t < 300 ? 'text-yellow-400' : 'text-blue-400'; }
  integrityColor()   { const i = 100 - this.state().vault_breach_pct; return i > 60 ? 'text-green-400' : i > 30 ? 'text-yellow-400' : 'text-red-400'; }
  integrityBarColor(){ const i = 100 - this.state().vault_breach_pct; return i > 60 ? 'bg-green-500' : i > 30 ? 'bg-yellow-500' : 'bg-red-500'; }
  alertColor(s: string) { return { high: 'text-red-400', medium: 'text-yellow-400', low: 'text-zinc-400' }[s] ?? 'text-zinc-400'; }
  quadClass(label: string) { return this.activeQuadrant() === label ? 'bg-red-900/40 text-red-400 border border-red-700/50' : 'bg-zinc-800 text-zinc-500'; }
}
