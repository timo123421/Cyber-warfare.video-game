import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatchService } from './match.service';
import { SimulationService } from './simulation.service';
import { ScoreboardWidgetComponent } from './scoreboard-widget';
import { TeamCommandConsoleComponent } from './team-command-console';
import { NetworkGraphComponent } from './network-graph';
import { MetricsDashboardComponent } from './metrics-dashboard';
import { LiveThreatFeedComponent } from './live-threat-feed';

@Component({
  selector: 'app-war-room-multiplayer',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    ScoreboardWidgetComponent,
    TeamCommandConsoleComponent,
    NetworkGraphComponent,
    MetricsDashboardComponent,
    LiveThreatFeedComponent,
  ],
  template: `
    <div class="min-h-screen bg-black flex flex-col">
      <!-- Top Bar -->
      <header class="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4 shrink-0">
        <span class="font-mono font-bold text-cyan-400 tracking-widest text-sm">CYBERTWIN WAR ROOM</span>
        <span class="font-mono text-xs text-zinc-600">Match {{ matchSvc.matchCode() }}</span>

        <div class="flex items-center gap-2 ml-auto">
          <!-- Status badge -->
          <span [class]="statusBadge()" class="px-2 py-0.5 rounded font-mono text-xs font-bold uppercase">
            {{ matchSvc.matchStatus() }}
          </span>

          @if (matchSvc.matchStatus() === 'lobby') {
            <button (click)="startMatch()" class="px-3 py-1 bg-green-700 hover:bg-green-600 text-white font-mono text-xs font-bold rounded transition-all">
              Start Match
            </button>
          }

          <button (click)="leaveMatch()" class="text-zinc-600 hover:text-red-400 transition ml-2" title="Leave match">
            <mat-icon class="text-base">logout</mat-icon>
          </button>
        </div>
      </header>

      <!-- Main Grid -->
      <div class="flex-1 grid grid-cols-12 grid-rows-2 gap-2 p-2 overflow-hidden" style="height: calc(100vh - 3rem)">
        <!-- Network Graph — spans 8 cols, full height -->
        <div class="col-span-8 row-span-2">
          <app-network-graph class="h-full block"></app-network-graph>
        </div>

        <!-- Scoreboard — cols 9-12, row 1 -->
        <div class="col-span-4 row-span-1">
          <app-scoreboard-widget class="h-full block"></app-scoreboard-widget>
        </div>

        <!-- Team Command Console — cols 9-12, row 2 -->
        <div class="col-span-4 row-span-1">
          <app-team-command-console class="h-full block"></app-team-command-console>
        </div>
      </div>

      <!-- Bottom Bar: metrics + threat feed -->
      <div class="h-48 grid grid-cols-2 gap-2 p-2 border-t border-zinc-900 shrink-0">
        <app-metrics-dashboard class="block h-full overflow-hidden"></app-metrics-dashboard>
        <app-live-threat-feed class="block h-full overflow-auto"></app-live-threat-feed>
      </div>

      <!-- Match Finished Overlay -->
      @if (matchSvc.matchStatus() === 'finished') {
        <div class="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div class="bg-zinc-900 border border-yellow-500/40 rounded-2xl p-8 text-center max-w-sm w-full">
            <mat-icon class="text-yellow-400 text-5xl mb-4">military_tech</mat-icon>
            <h2 class="text-2xl font-bold font-mono text-yellow-400 mb-2">Match Over</h2>
            <p class="text-zinc-400 text-sm mb-4">Winner: <span class="font-bold text-white uppercase">{{ matchSvc.winner() }}</span></p>

            @for (entry of matchSvc.sortedScores(); track entry.team) {
              <div class="flex justify-between font-mono text-sm mb-1 px-4">
                <span [class]="teamColor(entry.team)" class="uppercase font-bold">{{ entry.team }}</span>
                <span class="text-white">{{ entry.total_score }}</span>
              </div>
            }

            <button (click)="leaveMatch()" class="mt-6 px-6 py-3 bg-cyan-700 hover:bg-cyan-600 text-white font-bold font-mono rounded-xl w-full transition-all">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class WarRoomMultiplayerComponent implements OnInit, OnDestroy {
  matchSvc = inject(MatchService);
  private simSvc = inject(SimulationService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  ngOnInit() {
    const matchId = Number(this.route.snapshot.paramMap.get('id'));
    if (matchId) {
      this.matchSvc.connectToMatch(matchId);
      this.simSvc.connectToMatchWebSocket(matchId);
      this.matchSvc.fetchScoreboard();
    }
  }

  ngOnDestroy() {
    this.matchSvc.disconnect();
  }

  async startMatch() {
    try {
      await this.matchSvc.startMatch();
    } catch (e: any) {
      alert(e?.error?.detail ?? 'Failed to start match');
    }
  }

  leaveMatch() {
    this.matchSvc.reset();
    this.router.navigate(['/lobby']);
  }

  statusBadge(): string {
    const s = this.matchSvc.matchStatus();
    return {
      lobby: 'bg-zinc-700 text-zinc-300',
      active: 'bg-green-900 text-green-400',
      finished: 'bg-yellow-900 text-yellow-400',
    }[s] ?? 'bg-zinc-700 text-zinc-300';
  }

  teamColor(team: string): string {
    return { red: 'text-red-400', blue: 'text-blue-400', purple: 'text-purple-400' }[team] ?? 'text-zinc-400';
  }
}
