import { Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { SiegeBuilderComponent } from './siege-builder';
import { SiegeAttackerHudComponent, SiegeState } from './siege-attacker-hud';
import { SiegeDefenderHudComponent } from './siege-defender-hud';
import { NetworkGraphComponent } from './network-graph';
import { SimulationService } from './simulation.service';
import { SoundService } from './sound.service';

@Component({
  selector: 'app-siege-view',
  standalone: true,
  imports: [
    CommonModule,
    MatIconModule,
    SiegeBuilderComponent,
    SiegeAttackerHudComponent,
    SiegeDefenderHudComponent,
    NetworkGraphComponent,
  ],
  template: `
    <div class="h-screen cyber-hex-bg font-mono flex flex-col overflow-hidden text-zinc-100">
      <!-- Top Header -->
      <header class="h-12 bg-zinc-950/95 border-b border-zinc-800 px-4 flex items-center gap-3 shrink-0">
        <mat-icon class="text-orange-400">fort</mat-icon>
        <span class="font-black text-orange-300 tracking-widest text-sm">SERVER SIEGE</span>
        <button (click)="copyCode()" class="px-2 py-0.5 rounded bg-zinc-900 border border-orange-700/60 hover:border-orange-400 text-xs text-orange-200 font-bold flex items-center gap-1">
          CODE: {{ matchCode() }}
          <mat-icon class="text-xs scale-75">content_copy</mat-icon>
        </button>
        @if (copied()) {
          <span class="text-[10px] text-emerald-400">Copied!</span>
        }
        <span class="px-2 py-0.5 rounded text-[11px] font-bold uppercase"
              [class]="myRole() === 'defender' ? 'bg-blue-950 text-blue-300 border border-blue-700/60' : 'bg-red-950 text-red-300 border border-red-700/60'">
          {{ myRole() }}
        </span>
        @if (vsBot()) {
          <span class="text-[10px] text-purple-300 px-2 py-0.5 rounded bg-purple-950/70 border border-purple-700/50">AI Opponent Active</span>
        }

        <div class="ml-auto flex items-center gap-2">
          @if (buildPhase()) {
            <button (click)="finishBuildEarly()" [disabled]="starting()"
                    class="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition">
              {{ starting() ? 'Launching…' : 'Lock Defenses & Start Siege Now' }}
            </button>
          }
          <button (click)="sound.toggleMute()" class="text-zinc-400 hover:text-cyan-300">
            <mat-icon class="text-base">{{ sound.muted() ? 'volume_off' : 'volume_up' }}</mat-icon>
          </button>
          <button (click)="router.navigate(['/lobby'])" class="text-zinc-500 hover:text-red-400">
            <mat-icon class="text-base">logout</mat-icon>
          </button>
        </div>
      </header>

      <!-- Phase 1: Defender Network ICE Builder -->
      @if (buildPhase()) {
        <div class="flex-1 min-h-0 overflow-auto">
          @if (myRole() === 'defender') {
            <app-siege-builder [matchId]="matchId()"></app-siege-builder>
          } @else {
            <div class="h-full flex flex-col items-center justify-center p-8 text-center gap-4">
              <mat-icon class="text-5xl text-red-400 animate-pulse">radar</mat-icon>
              <h2 class="text-xl font-bold text-red-300 uppercase tracking-widest">Defender Fortifying Network…</h2>
              <p class="text-xs text-zinc-400 max-w-md">
                The Defender is placing Firewalls, Honeypots, and ICE Tripwires/Blackholes. Once the build phase locks, breach the Vault to 100% before Trace hits 0:00!
              </p>
              <button (click)="finishBuildEarly()" class="px-4 py-2 rounded-xl bg-red-800 hover:bg-red-700 text-white text-xs font-bold">
                Force Start Siege Now
              </button>
            </div>
          }
        </div>
      } @else {
        <!-- Phase 2: Live Asymmetric Siege -->
        <div class="flex-1 grid grid-cols-12 gap-2 p-2 min-h-0 overflow-hidden">
          <div class="col-span-12 lg:col-span-7 min-h-0">
            <app-network-graph class="h-full block"></app-network-graph>
          </div>
          <div class="col-span-12 lg:col-span-5 min-h-0 overflow-y-auto">
            @if (myRole() === 'defender') {
              <app-siege-defender-hud [matchId]="matchId()" [latestState]="siegeState()"></app-siege-defender-hud>
            } @else {
              <app-siege-attacker-hud [matchId]="matchId()" [latestState]="siegeState()"></app-siege-attacker-hud>
            }
          </div>
        </div>
      }

      <!-- Winner Overlay -->
      @if (winner()) {
        <div class="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4">
          <div class="cyber-card rounded-2xl p-8 text-center max-w-sm w-full border-amber-500/60">
            <mat-icon class="text-5xl text-amber-400 mb-3">emoji_events</mat-icon>
            <h2 class="text-2xl font-black text-amber-300 uppercase mb-2">SIEGE COMPLETE</h2>
            <p class="text-sm text-zinc-300 mb-5">
              Winner: <span class="font-bold uppercase text-white">{{ winner() }}</span>
            </p>
            <button (click)="router.navigate(['/lobby'])" class="w-full py-3 rounded-xl bg-cyan-700 hover:bg-cyan-600 text-white font-bold">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class SiegeViewComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private simSvc = inject(SimulationService);
  sound = inject(SoundService);

  matchId = signal<number>(0);
  matchCode = signal<string>('');
  myRole = signal<'defender' | 'attacker'>('defender');
  buildPhase = signal<boolean>(true);
  vsBot = signal<boolean>(false);
  starting = signal<boolean>(false);
  copied = signal<boolean>(false);
  winner = signal<string | null>(null);
  siegeState = signal<SiegeState>({ type: 'SIEGE_STATE', trace_timer_secs: 600, vault_breach_pct: 0, topology: [] });

  private socket$: WebSocketSubject<any> | null = null;

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.matchId.set(id);
    this.simSvc.generateScenario('bank');
    this.loadState(id);
    this.connectWs(id);
  }

  ngOnDestroy() {
    this.socket$?.complete();
  }

  private headers() {
    return new HttpHeaders({ Authorization: `Bearer ${localStorage.getItem('cybertwin_token') ?? ''}` });
  }

  private async loadState(id: number) {
    try {
      const st = await firstValueFrom(
        this.http.get<any>(`/api/matches/${id}/siege/state`, { headers: this.headers() })
      );
      this.matchCode.set(st.match_code ?? '');
      this.myRole.set(st.my_role === 'attacker' ? 'attacker' : 'defender');
      this.buildPhase.set(!!st.build_phase);
      this.vsBot.set(!!st.vs_bot);
      this.siegeState.set({
        type: 'SIEGE_STATE',
        trace_timer_secs: st.trace_timer_secs ?? 600,
        vault_breach_pct: st.vault_breach_pct ?? 0,
        topology: st.topology ?? [],
      });
    } catch { /* ignore */ }
  }

  private connectWs(id: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${id}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'BUILD_PHASE_END') {
          this.buildPhase.set(false);
          this.sound.playScan();
        } else if (msg.type === 'SIEGE_STATE') {
          this.buildPhase.set(false);
          this.siegeState.set(msg as SiegeState);
        } else if (msg.type === 'MATCH_FINISHED') {
          this.winner.set(msg.winner ?? 'defender');
          this.sound.playVictory();
        }
      },
      error: () => setTimeout(() => this.connectWs(id), 3000),
    });
  }

  async finishBuildEarly() {
    this.starting.set(true);
    try {
      await firstValueFrom(
        this.http.post(`/api/matches/${this.matchId()}/build/ready`, {}, { headers: this.headers() })
      );
      this.buildPhase.set(false);
      this.sound.playScan();
    } finally {
      this.starting.set(false);
    }
  }

  copyCode() {
    navigator.clipboard.writeText(this.matchCode());
    this.sound.playClick();
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }
}
