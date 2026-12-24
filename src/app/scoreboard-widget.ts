import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { MatchService, TeamProgression } from './match.service';

@Component({
  selector: 'app-scoreboard-widget',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <h3 class="font-mono font-bold text-zinc-300 text-sm uppercase tracking-widest flex items-center gap-2">
          <mat-icon class="text-yellow-400 text-base">emoji_events</mat-icon>
          Scoreboard
        </h3>
        <span class="text-xs font-mono text-zinc-600">Tick #{{ matchSvc.latestTickId() }}</span>
      </div>

      <div class="flex flex-col gap-2 flex-1 overflow-y-auto">
        @for (entry of matchSvc.sortedScores(); track entry.team) {
          <div [class]="rowClass(entry.team)" class="flex items-center justify-between px-3 py-2 rounded-lg border">
            <div class="flex items-center gap-2">
              <span [class]="dotClass(entry.team)" class="w-2 h-2 rounded-full"></span>
              <span class="font-mono font-bold text-sm uppercase">{{ entry.team }}</span>
              <span class="text-xs text-zinc-500">{{ entry.player_count }}p</span>
              @if (teamProg(entry.team); as tp) {
                <span class="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 font-mono text-[10px] text-amber-300 font-bold">
                  L{{ tp.level }}
                </span>
                <span class="font-mono text-[10px] text-rose-400" title="Offensive Stacks">⚔️{{ tp.offensive_stacks }}</span>
                <span class="font-mono text-[10px] text-cyan-400" title="Defensive Stacks">🛡️{{ tp.defensive_stacks }}</span>
              }
            </div>
            <div class="flex items-center gap-2">
              @if (delta(entry.team); as d) {
                @if (d > 0) {
                  <span class="text-xs font-mono text-green-400 animate-pulse">+{{ d }}</span>
                }
              }
              <span class="font-mono font-bold text-white">{{ entry.total_score }}</span>
            </div>
          </div>
        }

        @if (matchSvc.sortedScores().length === 0) {
          <p class="text-zinc-600 text-xs font-mono text-center mt-4">Waiting for match data…</p>
        }
      </div>

      @if (matchSvc.matchStatus() === 'finished' && matchSvc.winner()) {
        <div class="border border-yellow-500/40 bg-yellow-900/20 rounded-lg p-3 text-center">
          <p class="text-yellow-400 font-mono font-bold uppercase text-sm">
            Winner: {{ matchSvc.winner() }}
          </p>
        </div>
      }
    </div>
  `,
})
export class ScoreboardWidgetComponent {
  matchSvc = inject(MatchService);

  rowClass(team: string): string {
    const map: Record<string, string> = {
      red: 'border-red-800/40 bg-red-900/10',
      blue: 'border-blue-800/40 bg-blue-900/10',
      purple: 'border-purple-800/40 bg-purple-900/10',
    };
    return map[team] ?? 'border-zinc-800 bg-zinc-800/30';
  }

  dotClass(team: string): string {
    const map: Record<string, string> = {
      red: 'bg-red-500',
      blue: 'bg-blue-500',
      purple: 'bg-purple-500',
    };
    return map[team] ?? 'bg-zinc-500';
  }

  delta(team: string): number {
    return this.matchSvc.lastTickDelta()[team] ?? 0;
  }

  teamProg(team: string): TeamProgression | null {
    return this.matchSvc.progression()[team] ?? null;
  }
}
