import { Component, inject, signal, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface SiegeState {
  type: string;
  trace_timer_secs: number;
  vault_breach_pct: number;
  topology: any[];
  winner?: string;
}

@Component({
  selector: 'app-siege-attacker-hud',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col gap-3 p-4 bg-zinc-950 border border-red-900/40 rounded-xl font-mono">

      <h3 class="text-red-400 text-xs uppercase tracking-widest flex items-center gap-2">
        <mat-icon class="text-base">rocket_launch</mat-icon>
        Attacker Console
      </h3>

      <!-- Vault breach bar -->
      <div>
        <div class="flex justify-between text-xs mb-1">
          <span class="text-zinc-400">Vault Breach</span>
          <span [class]="breachColor()" class="font-bold">{{ state().vault_breach_pct | number:'1.0-1' }}%</span>
        </div>
        <div class="h-4 bg-zinc-800 rounded-full overflow-hidden">
          <div
            [style.width.%]="state().vault_breach_pct"
            [class]="breachBarColor()"
            class="h-full rounded-full transition-all duration-700"
            [class.animate-pulse]="state().vault_breach_pct > 80">
          </div>
        </div>
        <p class="text-xs text-zinc-600 mt-1">Reach 100% to win</p>
      </div>

      <!-- Trace timer -->
      <div class="border border-red-900/30 bg-red-900/5 rounded-lg p-3 flex items-center justify-between">
        <div>
          <p class="text-xs text-zinc-500 mb-0.5">Trace Countdown</p>
          <p [class]="timerColor()" class="text-2xl font-bold">{{ formatTime(state().trace_timer_secs) }}</p>
        </div>
        <mat-icon [class]="timerColor()" class="text-3xl">hourglass_bottom</mat-icon>
      </div>

      <!-- Honeypot warning -->
      @if (honeypotWarning()) {
        <div class="border border-yellow-600/50 bg-yellow-900/20 rounded-lg p-2 flex items-center gap-2 animate-pulse">
          <mat-icon class="text-yellow-400 text-base">pest_control</mat-icon>
          <span class="text-yellow-400 text-xs font-bold">HONEYPOT TRIGGERED — IP exposed!</span>
        </div>
      }

      <!-- Action console -->
      <div class="flex-1 flex flex-col gap-2">
        <p class="text-xs text-zinc-500">Breach directive</p>
        <textarea
          [(ngModel)]="prompt"
          rows="3"
          placeholder="Describe your breach strategy…"
          class="bg-zinc-800 border border-zinc-700 rounded-lg p-2 text-white text-xs font-mono resize-none focus:outline-none focus:border-red-500">
        </textarea>
        <button
          (click)="sendBreachAction()"
          [disabled]="sending() || !prompt.trim()"
          class="py-2 bg-red-800 hover:bg-red-700 disabled:opacity-40 rounded-lg font-bold text-sm text-white transition-all">
          {{ sending() ? 'Sending…' : 'Execute Breach' }}
        </button>
      </div>

      <!-- Event log -->
      <div class="max-h-24 overflow-y-auto flex flex-col-reverse gap-0.5">
        @for (entry of log(); track entry) {
          <p class="text-xs text-red-300 opacity-70">{{ entry }}</p>
        }
      </div>
    </div>
  `,
})
export class SiegeAttackerHudComponent implements OnChanges {
  @Input() matchId!: number;
  @Input() latestState: SiegeState = { type: '', trace_timer_secs: 600, vault_breach_pct: 0, topology: [] };

  private http = inject(HttpClient);

  state   = signal<SiegeState>({ type: '', trace_timer_secs: 600, vault_breach_pct: 0, topology: [] });
  sending = signal(false);
  honeypotWarning = signal(false);
  log     = signal<string[]>([]);
  prompt  = '';

  ngOnChanges(changes: SimpleChanges) {
    if (changes['latestState'] && this.latestState) {
      this.state.set(this.latestState);
    }
  }

  async sendBreachAction() {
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
      this.log.update(l => [`[${this.ts()}] Breach directive sent`, ...l].slice(0, 20));
      // Simulate honeypot check (server would set flag in real impl)
      if (Math.random() < 0.15) {
        this.honeypotWarning.set(true);
        setTimeout(() => this.honeypotWarning.set(false), 4000);
      }
    } catch {
      this.log.update(l => ['Error sending directive', ...l].slice(0, 20));
    } finally {
      this.sending.set(false);
    }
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

  breachColor()    { return this.state().vault_breach_pct > 80 ? 'text-green-400' : this.state().vault_breach_pct > 50 ? 'text-yellow-400' : 'text-zinc-400'; }
  breachBarColor() { return this.state().vault_breach_pct > 80 ? 'bg-green-500' : 'bg-red-600'; }
  timerColor()     { const t = this.state().trace_timer_secs; return t < 120 ? 'text-red-400 animate-pulse' : t < 300 ? 'text-yellow-400' : 'text-zinc-400'; }
}
