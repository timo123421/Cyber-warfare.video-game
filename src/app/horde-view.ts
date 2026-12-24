import {
  Component, inject, signal, OnInit, OnDestroy, computed
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';

interface Enemy {
  id: string;
  type: string;
  hp: number;
  alive: boolean;
  is_boss?: boolean;
}

interface HordeState {
  type: string;
  wave: number;
  is_boss_wave: boolean;
  enemies: Enemy[];
  server_hp: number;
  total_score: number;
  killed?: string[];
  hp_lost?: number;
  score_delta?: number;
  remaining_enemies?: number;
  waves_survived?: number;
}

const ENEMY_ICONS: Record<string, string> = {
  script_kiddie: 'pest_control',
  worm: 'bug_report',
  apt_agent: 'skull',
  government_tracer: 'gps_fixed',
};

const ENEMY_COLORS: Record<string, string> = {
  script_kiddie: 'text-yellow-400',
  worm: 'text-green-400',
  apt_agent: 'text-red-400',
  government_tracer: 'text-purple-400',
};

@Component({
  selector: 'app-horde-view',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col">

      <!-- Header -->
      <header class="h-14 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4 shrink-0">
        <mat-icon class="text-red-500">crisis_alert</mat-icon>
        <span class="text-red-400 font-bold tracking-widest">ENDLESS HORDE</span>
        @if (matchCode()) {
          <button (click)="copyCode()" class="px-2 py-0.5 rounded bg-zinc-900 border border-red-800/60 text-xs text-red-300 font-bold">
            CO-OP CODE: {{ matchCode() }}
          </button>
        }

        <!-- Server HP — prominent -->
        <div class="flex items-center gap-3 mx-auto">
          <mat-icon class="text-cyan-400">dns</mat-icon>
          <div>
            <p class="text-xs text-zinc-500 leading-none mb-1">Central Server</p>
            <div class="flex items-center gap-2">
              <div class="w-48 bg-zinc-800 rounded-full h-3">
                <div class="h-3 rounded-full transition-all duration-700"
                  [style.width]="serverHp() + '%'"
                  [class]="serverHp() < 25 ? 'bg-red-500 animate-pulse' : serverHp() < 50 ? 'bg-yellow-500' : 'bg-cyan-500'">
                </div>
              </div>
              <span class="font-bold text-sm" [class]="serverHp() < 25 ? 'text-red-400' : 'text-cyan-400'">
                {{ serverHp() }} HP
              </span>
            </div>
          </div>
        </div>

        <!-- Score + wave -->
        <div class="flex items-center gap-4 ml-auto text-right">
          <div>
            <p class="text-xs text-zinc-600">SCORE</p>
            <p class="text-white font-bold">{{ totalScore() | number }}</p>
          </div>
          <div>
            <p class="text-xs text-zinc-600">WAVE</p>
            <p class="text-white font-bold">{{ wave() }}</p>
          </div>
        </div>

        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400 ml-2">
          <mat-icon class="text-base">logout</mat-icon>
        </button>
      </header>

      <!-- Boss incoming banner -->
      @if (isBossWave()) {
        <div class="bg-red-950 border-b border-red-700 py-2 px-4 flex items-center justify-center gap-2 animate-pulse">
          <mat-icon class="text-red-400">warning</mat-icon>
          <span class="text-red-300 font-bold tracking-widest text-sm">BOSS INCOMING — WAVE {{ wave() }}</span>
          <mat-icon class="text-red-400">warning</mat-icon>
        </div>
      }

      <!-- Wave incoming countdown -->
      @if (waveCountdown() > 0) {
        <div class="bg-zinc-950 border-b border-zinc-800 py-1 px-4 flex items-center gap-2">
          <mat-icon class="text-zinc-500 text-sm">timer</mat-icon>
          <span class="text-zinc-500 text-xs">Next wave in</span>
          <span class="text-amber-400 font-bold text-sm">{{ waveCountdown() }}s</span>
        </div>
      }

      <div class="flex flex-1 overflow-hidden gap-2 p-2">

        <!-- Left: Enemy swarm visualization -->
        <div class="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col">
          <p class="text-xs text-zinc-500 uppercase tracking-widest mb-3">
            Enemy Swarm — Wave {{ wave() }}
            @if (activeEnemies().length > 0) {
              <span class="text-red-400 ml-2">{{ activeEnemies().length }} active</span>
            }
          </p>

          <!-- Enemy grid -->
          <div class="flex flex-wrap gap-2 flex-1 content-start overflow-y-auto">
            @for (enemy of activeEnemies(); track enemy.id) {
              <div class="flex flex-col items-center p-2 rounded-lg border transition-all"
                [class]="enemy.is_boss ? 'border-red-600 bg-red-950/40 w-20' : 'border-zinc-700 bg-zinc-800 w-14'">
                <mat-icon [class]="enemyColor(enemy.type) + (enemy.is_boss ? ' text-2xl' : ' text-base')">
                  {{ enemyIcon(enemy.type) }}
                </mat-icon>
                <p class="text-xs mt-1 text-center truncate w-full text-center"
                  [class]="enemyColor(enemy.type)">
                  {{ enemy.is_boss ? 'BOSS' : enemy.type.replace('_', '\n') }}
                </p>
                <div class="w-full bg-zinc-700 rounded h-1 mt-1">
                  <div class="h-1 rounded bg-red-500" [style.width]="(enemy.hp / (enemy.is_boss ? 50 : 10) * 100) + '%'"></div>
                </div>
              </div>
            }
            @if (activeEnemies().length === 0 && wave() > 0) {
              <div class="flex items-center gap-2 text-green-400">
                <mat-icon>check_circle</mat-icon>
                <span class="text-sm">Wave {{ wave() }} cleared!</span>
              </div>
            }
            @if (wave() === 0) {
              <p class="text-zinc-700 text-sm">Awaiting first wave…</p>
            }
          </div>

          <!-- Score delta log -->
          <div class="mt-3 h-24 overflow-y-auto border-t border-zinc-800 pt-2 flex flex-col-reverse gap-0.5">
            @for (entry of combatLog(); track entry) {
              <p class="text-xs" [class]="entry.includes('+') ? 'text-green-400' : entry.includes('-') ? 'text-red-400' : 'text-zinc-500'">{{ entry }}</p>
            }
          </div>
        </div>

        <!-- Right: Team console + event log -->
        <div class="w-64 flex flex-col gap-2">

          <!-- Defend console -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Instant Cyberdeck Defenses</p>
            <div class="grid grid-cols-1 gap-1.5 mb-2.5">
              <button (click)="quickDefend('Deploy Gatekeeper Firewall barrier against incoming swarm')" [disabled]="acting() || gameOver()"
                      class="py-1.5 px-2 rounded bg-blue-950/70 hover:bg-blue-900 border border-blue-700/60 text-blue-200 text-[11px] font-bold text-left transition">
                🛡 Gatekeeper Barrier
              </button>
              <button (click)="quickDefend('Launch Hive counter-swarm against active APT agents')" [disabled]="acting() || gameOver()"
                      class="py-1.5 px-2 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-700/60 text-rose-200 text-[11px] font-bold text-left transition">
                ⚡ Hive Counter-Swarm
              </button>
              <button (click)="quickDefend('Execute Purge antidote on worms and quarantine tracers')" [disabled]="acting() || gameOver()"
                      class="py-1.5 px-2 rounded bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 text-[11px] font-bold text-left transition">
                ✦ Purge Worm Swarm
              </button>
            </div>
            <textarea
              [(ngModel)]="directive"
              rows="2"
              placeholder="Or type custom defense directive…"
              class="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-red-500 resize-none mb-2">
            </textarea>
            <button (click)="sendDirective()" [disabled]="acting() || !directive.trim() || gameOver()"
              class="w-full py-2 text-xs font-bold rounded transition-all
                bg-red-900 hover:bg-red-800 disabled:opacity-40 text-red-300">
              <mat-icon class="text-xs align-middle mr-1">shield</mat-icon>
              {{ acting() ? 'DEFENDING…' : 'FIRE COUNTERMEASURE' }}
            </button>
          </div>

          <!-- Live event log -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex-1 overflow-y-auto flex flex-col-reverse gap-0.5">
            <p class="text-xs text-zinc-700 italic">— begin —</p>
            @for (entry of eventLog(); track entry) {
              <p class="text-xs"
                [class]="entry.includes('BOSS') ? 'text-red-400 font-bold' : entry.includes('cleared') ? 'text-green-400' : 'text-zinc-400'">
                {{ entry }}
              </p>
            }
          </div>

          <!-- Leaderboard tier info -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">Session</p>
            <p class="text-xs text-zinc-400">Waves cleared: <span class="text-white font-bold">{{ wave() }}</span></p>
            <p class="text-xs text-zinc-400">Score: <span class="text-white font-bold">{{ totalScore() | number }}</span></p>
          </div>
        </div>
      </div>

      <!-- Game over overlay -->
      @if (gameOver()) {
        <div class="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
          <div class="bg-zinc-900 border border-red-700/50 rounded-2xl p-8 text-center max-w-sm w-full">
            <mat-icon class="text-red-400 text-5xl mb-3">dangerous</mat-icon>
            <h2 class="text-red-400 text-2xl font-bold mb-2">SERVER DESTROYED</h2>
            <p class="text-zinc-400 text-sm mb-1">Waves survived: <span class="text-white font-bold">{{ finalWaves() }}</span></p>
            <p class="text-zinc-400 text-sm mb-6">Final score: <span class="text-white font-bold">{{ totalScore() | number }}</span></p>
            <button (click)="router.navigate(['/lobby'])"
              class="w-full py-3 bg-zinc-700 hover:bg-zinc-600 text-white font-bold rounded-xl">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class HordeViewComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);

  matchId = signal<number>(0);
  matchCode = signal<string>('');
  serverHp = signal<number>(100);
  wave = signal<number>(0);
  totalScore = signal<number>(0);
  isBossWave = signal<boolean>(false);
  activeEnemies = signal<Enemy[]>([]);
  eventLog = signal<string[]>([]);
  combatLog = signal<string[]>([]);
  waveCountdown = signal<number>(0);
  gameOver = signal<boolean>(false);
  finalWaves = signal<number>(0);
  acting = signal(false);
  directive = '';

  private socket$: WebSocketSubject<any> | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.matchId.set(id);
    this.loadInitialState(id);
    this.connectWs(id);
    this.startCountdown();
  }

  private async loadInitialState(id: number) {
    try {
      const st = await firstValueFrom(
        this.http.get<any>(`/api/matches/${id}/horde/state`, { headers: this.authHeaders() })
      );
      if (st.match_code) this.matchCode.set(st.match_code);
      this.applyState(st as HordeState);
    } catch { /* ignore */ }
  }

  copyCode() {
    if (this.matchCode()) navigator.clipboard.writeText(this.matchCode());
  }

  async quickDefend(text: string) {
    this.directive = text;
    await this.sendDirective();
  }

  ngOnDestroy() {
    this.socket$?.complete();
    if (this.countdownTimer) clearInterval(this.countdownTimer);
  }

  private connectWs(matchId: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${matchId}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'HORDE_STATE') this.applyState(msg as HordeState);
        else if (msg.type === 'MATCH_FINISHED') {
          this.finalWaves.set(msg.waves_survived ?? this.wave());
          this.gameOver.set(true);
        }
      },
      error: () => setTimeout(() => this.connectWs(matchId), 3000),
    });
  }

  private startCountdown() {
    this.waveCountdown.set(30);
    this.countdownTimer = setInterval(() => {
      this.waveCountdown.update(c => Math.max(0, c - 1));
    }, 1000);
  }

  private applyState(state: HordeState) {
    this.serverHp.set(state.server_hp);
    this.wave.set(state.wave);
    this.totalScore.set(state.total_score);
    this.isBossWave.set(state.is_boss_wave);
    this.activeEnemies.set((state.enemies ?? []).filter(e => e.alive));
    this.waveCountdown.set(30); // reset countdown after each wave

    const t = new Date().toLocaleTimeString('en-US', { hour12: false });
    if (state.is_boss_wave) {
      this.eventLog.update(l => [`[${t}] BOSS WAVE ${state.wave} begins!`, ...l].slice(0, 50));
    } else {
      this.eventLog.update(l => [`[${t}] Wave ${state.wave} — ${state.enemies?.length ?? 0} enemies incoming`, ...l].slice(0, 50));
    }

    if (state.killed?.length) {
      const pts = (state.score_delta ?? 0) > 0 ? `+${state.score_delta}` : `${state.score_delta}`;
      this.combatLog.update(l => [`[${t}] Eliminated ${state.killed!.length} enemies (${pts} pts, −${state.hp_lost ?? 0} HP)`, ...l].slice(0, 30));
    }

    if (state.type === 'SERVER_DESTROYED') {
      this.finalWaves.set(state.wave);
      this.gameOver.set(true);
    }
  }

  async sendDirective() {
    if (!this.directive.trim()) return;
    this.acting.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<any>(
          `/api/matches/${this.matchId()}/horde/defend`,
          { prompt_text: this.directive },
          { headers: this.authHeaders() }
        )
      );
      const t = new Date().toLocaleTimeString('en-US', { hour12: false });
      this.eventLog.update(l => [`[${t}] Countermeasure fired: "${this.directive.slice(0, 42)}"`, ...l]);
      this.applyState(res as HordeState);
      this.directive = '';
    } catch { /* ignore */ } finally {
      this.acting.set(false);
    }
  }

  private authHeaders() {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  enemyIcon(type: string): string { return ENEMY_ICONS[type] ?? 'bug_report'; }
  enemyColor(type: string): string { return ENEMY_COLORS[type] ?? 'text-zinc-400'; }
}
