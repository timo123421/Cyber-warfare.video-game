import { Component, inject, OnInit, OnDestroy, signal, effect } from '@angular/core';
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
import { CyberdeckHudComponent } from './cyberdeck-hud';
import { SoundService } from './sound.service';
import { CosmeticsService } from './cosmetics.service';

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
    CyberdeckHudComponent,
  ],
  template: `
    <div class="min-h-screen bg-black flex flex-col">
      <!-- Top Bar -->
      <header class="min-h-12 bg-zinc-950 border-b border-zinc-800 flex flex-wrap items-center px-4 py-1.5 gap-2.5 shrink-0 font-mono">
        <span class="font-bold text-cyan-400 tracking-widest text-sm whitespace-nowrap">CYBERTWIN WAR ROOM</span>
        <button (click)="copyCode()" title="Click to copy 6-char room code for friends"
                class="px-2 py-0.5 rounded bg-zinc-900 border border-cyan-800/60 hover:border-cyan-500 text-xs text-cyan-300 font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0">
          CODE: {{ matchSvc.matchCode() }}
          <mat-icon class="text-xs scale-75">content_copy</mat-icon>
        </button>
        @if (copied()) {
          <span class="text-[10px] text-emerald-400">Copied!</span>
        }

        <div class="flex flex-wrap items-center gap-2 ml-auto">
          @if (matchSvc.matchStatus() === 'active') {
            <span class="text-xs text-cyan-400 mr-1 hidden md:inline whitespace-nowrap">
              Tick {{ matchSvc.latestTickId() }}/20 · Next AI tick {{ tickCountdown() }}s
            </span>
          }

          <!-- AI Bot Fill Toggle -->
          <button (click)="toggleBots()"
                  [class]="matchSvc.botsEnabled() ? 'bg-purple-950/80 border-purple-600/70 text-purple-200' : 'bg-zinc-900 border-zinc-700 text-zinc-500'"
                  title="AI Bots automatically command empty teams so solo/small lobbies have full Red/Blue/Purple action"
                  class="px-2 py-1 border rounded text-[11px] font-bold transition whitespace-nowrap shrink-0">
            AI Bots: {{ matchSvc.botsEnabled() ? 'ON' : 'OFF' }}
          </button>

          <!-- Toggle Cyberdeck Dock -->
          <button (click)="showDeck.set(!showDeck())"
                  [class]="showDeck() ? 'bg-cyan-950 border-cyan-500 text-cyan-200' : 'bg-zinc-900 border-zinc-700 text-zinc-400'"
                  class="px-2 py-1 border rounded text-[11px] font-bold transition whitespace-nowrap shrink-0">
            {{ showDeck() ? 'Hide Cyberdeck' : 'Show Cyberdeck' }}
          </button>

          <!-- Status badge -->
          <span [class]="statusBadge()" class="px-2 py-0.5 rounded text-xs font-bold uppercase whitespace-nowrap shrink-0">
            {{ matchSvc.matchStatus() }}
          </span>

          @if (matchSvc.matchStatus() === 'lobby') {
            <button
              (click)="rerollLevel()"
              [disabled]="matchSvc.rerollingLevel()"
              title="Generate a brand-new Gemini AI network layout and mission"
              class="px-2.5 py-1 bg-indigo-800 hover:bg-indigo-700 disabled:opacity-50 text-indigo-100 text-xs font-bold rounded transition-all flex items-center gap-1 whitespace-nowrap shrink-0">
              <mat-icon class="text-xs scale-75">casino</mat-icon>
              {{ matchSvc.rerollingLevel() ? 'Generating…' : 'New AI Level' }}
            </button>
            <button (click)="startMatch()" class="px-3 py-1 bg-green-700 hover:bg-green-600 text-white text-xs font-bold rounded transition-all whitespace-nowrap shrink-0">
              Start Match
            </button>
          }

          <button (click)="sound.toggleMute()" class="text-zinc-400 hover:text-cyan-300 transition shrink-0" title="Toggle Synth SFX">
            <mat-icon class="text-base">{{ sound.muted() ? 'volume_off' : 'volume_up' }}</mat-icon>
          </button>

          <button (click)="toggleTheme()" class="w-7 h-7 rounded bg-zinc-900 border border-zinc-700 hover:border-cyan-500 flex items-center justify-center text-xs transition shrink-0" title="Toggle Dark / Light Mode">
            {{ cosmeticsSvc.uiTheme() === 'light' ? '🌙' : '☀️' }}
          </button>

          <button (click)="leaveMatch()" class="text-zinc-500 hover:text-red-400 transition ml-1 shrink-0" title="Leave match">
            <mat-icon class="text-base">logout</mat-icon>
          </button>
        </div>
      </header>

      <!-- Dynamic Gemini Mission Briefing Strip -->
      @if (simSvc.activeLevel(); as lvl) {
        <div class="bg-zinc-950/90 border-b border-zinc-800 px-4 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0 font-mono text-xs">
          <div class="flex items-center gap-2">
            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
              [class]="lvl.source === 'gemini' ? 'bg-cyan-950 border border-cyan-700 text-cyan-300' : 'bg-zinc-800 border border-zinc-700 text-zinc-400'">
              {{ lvl.source === 'gemini' ? 'Gemini AI Level' : 'Procedural Level' }}
            </span>
            <span class="text-cyan-300 font-bold tracking-wider">{{ lvl.operation_name }}</span>
            <span class="text-zinc-500">·</span>
            <span class="text-zinc-200">{{ lvl.facility_name }}</span>
          </div>
          <span class="px-2 py-0.5 rounded bg-amber-950/50 border border-amber-700/50 text-amber-300 text-[11px]">
            Crown Jewel: {{ lvl.primary_target_label }} ({{ lvl.primary_target_id }})
          </span>
          <span class="text-zinc-400 text-[11px] truncate max-w-2xl" [title]="lvl.mission_briefing">
            {{ lvl.mission_briefing }}
          </span>
          @if (myObjective()) {
            <span class="ml-auto text-[11px] text-emerald-400">
              Objective: {{ myObjective() }}
            </span>
          }
        </div>
      }

      <!-- Main Grid -->
      <div class="flex-1 grid grid-cols-12 gap-2 p-2 lg:overflow-hidden lg:h-[calc(100vh-5.5rem)]">
        <!-- Left 8 cols: Hex/3D Map + Live Midnight Protocol Cyberdeck Dock -->
        <div class="col-span-12 lg:col-span-8 flex flex-col gap-2 min-h-0">
          <div class="h-[430px] lg:h-auto lg:flex-1 min-h-[340px]">
            <app-network-graph class="h-full block"></app-network-graph>
          </div>
          @if (showDeck() && matchSvc.matchId()) {
            <div class="shrink-0">
              <app-cyberdeck-hud [matchId]="matchSvc.matchId()!"></app-cyberdeck-hud>
            </div>
          }
        </div>

        <!-- Right 4 cols: Scoreboard + Team Command Console -->
        <div class="col-span-12 lg:col-span-4 flex flex-col gap-2 min-h-0">
          <div class="shrink-0 max-h-52 overflow-y-auto">
            <app-scoreboard-widget class="block"></app-scoreboard-widget>
          </div>
          <div class="h-[430px] lg:h-auto lg:flex-1 min-h-0">
            <app-team-command-console class="h-full block"></app-team-command-console>
          </div>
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
  simSvc = inject(SimulationService);
  sound = inject(SoundService);
  cosmeticsSvc = inject(CosmeticsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  toggleTheme() {
    this.sound.playClick();
    this.cosmeticsSvc.setUiTheme(
      this.cosmeticsSvc.uiTheme() === 'light' ? 'cyber' : 'light'
    );
  }

  tickCountdown = signal<number>(15);
  showDeck = signal<boolean>(true);
  copied = signal<boolean>(false);
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const tick = this.matchSvc.latestTickId();
      const status = this.matchSvc.matchStatus();
      if (status === 'active' || tick > 0) {
        this.tickCountdown.set(15);
      }
    }, { allowSignalWrites: true });
  }

  ngOnInit() {
    const matchId = Number(this.route.snapshot.paramMap.get('id'));
    if (!this.simSvc.activeLevel() && this.simSvc.nodes().length === 0) {
      this.simSvc.generateScenario('corporate');
    }
    if (matchId) {
      this.matchSvc.connectToMatch(matchId);
      this.simSvc.connectToMatchWebSocket(matchId);
      this.matchSvc.syncMatchState(matchId).then(() => {
        if (!this.simSvc.activeLevel()) {
          const t = this.matchSvc.scenarioTier();
          this.simSvc.generateScenario(t === 3 ? 'airport' : t === 2 ? 'refinery' : 'corporate');
        }
        this.matchSvc.fetchScoreboard();
      });
      this.matchSvc.fetchScoreboard();
    }
    this.countdownInterval = setInterval(() => {
      if (this.matchSvc.matchStatus() === 'active') {
        this.tickCountdown.update(c => (c > 0 ? c - 1 : 0));
      }
    }, 1000);
  }

  ngOnDestroy() {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
    this.matchSvc.disconnect();
  }

  async rerollLevel() {
    try {
      await this.matchSvc.rerollLevel();
    } catch (e: any) {
      alert(e?.error?.detail ?? 'Failed to generate new level');
    }
  }

  myObjective(): string {
    const lvl = this.simSvc.activeLevel();
    const team = this.matchSvc.myTeam();
    if (!lvl || !team) return '';
    if (team === 'red') return lvl.red_objective;
    if (team === 'blue') return lvl.blue_objective;
    return lvl.purple_objective;
  }

  async startMatch() {
    try {
      this.sound.playScan();
      await this.matchSvc.startMatch();
    } catch (e: any) {
      alert(e?.error?.detail ?? 'Failed to start match');
    }
  }

  copyCode() {
    navigator.clipboard.writeText(this.matchSvc.matchCode());
    this.sound.playClick();
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }

  async toggleBots() {
    this.sound.playClick();
    try {
      await this.matchSvc.toggleBots(!this.matchSvc.botsEnabled());
    } catch { /* ignore */ }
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
