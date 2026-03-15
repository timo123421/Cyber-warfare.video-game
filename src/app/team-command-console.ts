import { Component, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatchService } from './match.service';

interface ConsoleEntry {
  ts: Date;
  text: string;
  kind: 'sent' | 'ack' | 'tick' | 'score' | 'event' | 'system' | 'error' | 'win';
}

@Component({
  selector: 'app-team-command-console',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col bg-zinc-900 border rounded-xl overflow-hidden"
         [class]="borderClass()">

      <!-- Header -->
      <div class="px-4 py-2 border-b flex items-center gap-2 shrink-0" [class]="headerClass()">
        <span [class]="dotClass()" class="w-2 h-2 rounded-full animate-pulse"></span>
        <span class="font-mono font-bold text-sm uppercase tracking-wider">
          {{ matchSvc.myTeam() ?? '—' }} Command Console
        </span>
        <span class="ml-auto font-mono text-xs opacity-60">
          {{ statusLabel() }}
          @if (matchSvc.latestTickId() > 0) {
            &nbsp;· Tick {{ matchSvc.latestTickId() }}/20
          }
        </span>
      </div>

      <!-- Log feed -->
      <div class="flex-1 overflow-y-auto p-3 flex flex-col gap-1 font-mono text-xs" #logContainer>
        @for (entry of log(); track $index) {
          <div class="flex gap-2 leading-relaxed" [class]="entryClass(entry.kind)">
            <span class="text-zinc-600 shrink-0 tabular-nums">{{ entry.ts | date:'HH:mm:ss' }}</span>
            <span class="break-all">{{ entry.text }}</span>
          </div>
        }
        @if (log().length === 0) {
          <p class="text-zinc-700 text-center mt-8 leading-relaxed">
            No activity yet.<br>
            <span class="text-zinc-600">Commands influence AI agents on the next tick.</span>
          </p>
        }
      </div>

      <!-- Score bar (shown when active) -->
      @if (matchSvc.matchStatus() === 'active' && hasDeltas()) {
        <div class="px-3 py-1.5 border-t border-zinc-800 flex gap-3 text-xs font-mono shrink-0">
          @for (team of ['red','blue','purple']; track team) {
            @if (delta(team) !== 0) {
              <span [class]="deltaClass(team)">
                {{ team.toUpperCase() }} {{ delta(team) > 0 ? '+' : '' }}{{ delta(team) }}
              </span>
            }
          }
        </div>
      }

      <!-- Input -->
      <div class="border-t p-3 flex gap-2 shrink-0" [class]="inputBorderClass()">
        <input
          [(ngModel)]="draft"
          (keydown.enter)="send()"
          [disabled]="!canSend()"
          [placeholder]="placeholder()"
          class="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm font-mono
                 focus:outline-none disabled:opacity-40"
          [class]="focusClass()">
        <button
          (click)="send()"
          [disabled]="!canSend() || !draft.trim()"
          title="Prompts are aggregated across your team and influence the AI agents on next tick"
          class="px-4 py-2 rounded-lg font-mono font-bold text-sm transition-all disabled:opacity-40"
          [class]="btnClass()">
          <mat-icon class="text-base">send</mat-icon>
        </button>
      </div>
    </div>
  `,
})
export class TeamCommandConsoleComponent {
  matchSvc = inject(MatchService);

  draft = '';
  log = signal<ConsoleEntry[]>([]);

  constructor() {
    // React to new telemetry ticks
    effect(() => {
      const feed = this.matchSvc.telemetryFeed();
      if (feed.length === 0) return;
      const latest = feed[0];
      if (!latest?.tick_id) return;

      const entries: ConsoleEntry[] = [];

      entries.push({
        ts: new Date(),
        text: `━━ TICK ${latest.tick_id} · ${latest.kill_chain_stage ?? '—'} ━━`,
        kind: 'tick',
      });

      // Surface up to 4 events from this tick
      const events: any[] = latest.events ?? [];
      events.slice(0, 4).forEach(ev => {
        const icon = ev.success ? '✓' : '✗';
        entries.push({
          ts: new Date(),
          text: `${icon} [${ev.framework}] ${ev.technique}`,
          kind: 'event',
        });
      });
      if (events.length > 4) {
        entries.push({ ts: new Date(), text: `  … +${events.length - 4} more events`, kind: 'event' });
      }

      this.log.update(l => [...entries, ...l].slice(0, 200));
    });

    // React to score updates
    effect(() => {
      const deltas = this.matchSvc.lastTickDelta();
      if (!deltas || Object.keys(deltas).length === 0) return;
      const parts = Object.entries(deltas)
        .filter(([, v]) => v !== 0)
        .map(([team, v]) => `${team.toUpperCase()} ${v > 0 ? '+' : ''}${v}`)
        .join('  ');
      if (!parts) return;
      this.log.update(l => [{ ts: new Date(), text: `Score: ${parts}`, kind: 'score' }, ...l]);
    });

    // React to match status changes
    effect(() => {
      const status = this.matchSvc.matchStatus();
      if (status === 'active') {
        this.log.update(l => [{ ts: new Date(), text: 'Match started — submit prompts to guide your team', kind: 'system' }, ...l]);
      } else if (status === 'finished') {
        const winner = this.matchSvc.winner();
        const scores = this.matchSvc.finalScores();
        const scoreStr = scores
          ? Object.entries(scores).map(([t, s]) => `${t.toUpperCase()} ${s}`).join(' · ')
          : '';
        this.log.update(l => [
          { ts: new Date(), text: `Match over! Winner: ${winner?.toUpperCase() ?? '?'} · ${scoreStr}`, kind: 'win' },
          ...l,
        ]);
      }
    });
  }

  canSend(): boolean {
    return this.matchSvc.matchStatus() === 'active' && !!this.matchSvc.myTeam();
  }

  placeholder(): string {
    const s = this.matchSvc.matchStatus();
    if (s === 'lobby') return 'Waiting for match to start…';
    if (s === 'finished') return 'Match finished';
    return `Direct your ${this.matchSvc.myTeam() ?? ''} team…`;
  }

  statusLabel(): string {
    const s = this.matchSvc.matchStatus();
    return s === 'active' ? '● LIVE' : s === 'finished' ? '■ FINISHED' : '○ LOBBY';
  }

  hasDeltas(): boolean {
    return Object.values(this.matchSvc.lastTickDelta()).some(v => v !== 0);
  }

  delta(team: string): number {
    return this.matchSvc.lastTickDelta()[team] ?? 0;
  }

  async send() {
    const text = this.draft.trim();
    if (!text || !this.canSend()) return;
    this.draft = '';
    this.log.update(l => [{ ts: new Date(), text: `> ${text}`, kind: 'sent' }, ...l]);
    try {
      await this.matchSvc.submitPrompt(text);
      this.log.update(l => [{ ts: new Date(), text: '✓ Queued for next tick', kind: 'ack' }, ...l]);
    } catch {
      this.log.update(l => [{ ts: new Date(), text: '✗ Failed to send', kind: 'error' }, ...l]);
    }
  }

  private get team() { return this.matchSvc.myTeam() as string | null; }
  private lookup(map: Record<string, string>, fallback: string): string {
    return (this.team && map[this.team]) ? map[this.team] : fallback;
  }

  borderClass() {
    return this.lookup({ red: 'border-red-900/50', blue: 'border-blue-900/50', purple: 'border-purple-900/50' }, 'border-zinc-800');
  }
  headerClass() {
    return this.lookup(
      { red: 'border-red-900/40 bg-red-900/10 text-red-300', blue: 'border-blue-900/40 bg-blue-900/10 text-blue-300', purple: 'border-purple-900/40 bg-purple-900/10 text-purple-300' },
      'border-zinc-800 text-zinc-300'
    );
  }
  dotClass() {
    return this.lookup({ red: 'bg-red-500', blue: 'bg-blue-500', purple: 'bg-purple-500' }, 'bg-zinc-500');
  }
  inputBorderClass() {
    return this.lookup({ red: 'border-red-900/30', blue: 'border-blue-900/30', purple: 'border-purple-900/30' }, 'border-zinc-800');
  }
  focusClass() {
    return this.lookup({ red: 'focus:border-red-500', blue: 'focus:border-blue-500', purple: 'focus:border-purple-500' }, 'focus:border-zinc-500');
  }
  btnClass() {
    return this.lookup(
      { red: 'bg-red-700 hover:bg-red-600 text-white', blue: 'bg-blue-700 hover:bg-blue-600 text-white', purple: 'bg-purple-700 hover:bg-purple-600 text-white' },
      'bg-zinc-700 hover:bg-zinc-600 text-white'
    );
  }
  entryClass(kind: string): string {
    return {
      sent:   'text-zinc-200',
      ack:    'text-green-400',
      tick:   'text-cyan-500 font-bold',
      score:  'text-yellow-400',
      event:  'text-zinc-400',
      system: 'text-zinc-500 italic',
      error:  'text-red-400',
      win:    'text-yellow-300 font-bold',
    }[kind] ?? 'text-zinc-400';
  }
  deltaClass(team: string): string {
    return { red: 'text-red-400', blue: 'text-blue-400', purple: 'text-purple-400' }[team] ?? 'text-zinc-400';
  }
}
