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

interface ScanIntel {
  region?: string;
  os_type?: string;
  open_ports?: number[];
  scan_count: number;
  target_revealed: boolean;
  ghost_address?: string;
  newly_revealed?: boolean;
}

interface GhostStatus {
  match_code?: string;
  vs_bot?: boolean;
  my_ghost_address: string;
  my_hp: number;
  opponents?: { player_id: number; callsign: string; eliminated: boolean; hp: number }[];
  winner?: string | null;
  scans: Record<string, { count: number; revealed: boolean }>;
}

@Component({
  selector: 'app-ghost-machine-view',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col text-green-400">

      <!-- Header -->
      <header class="h-12 bg-zinc-950 border-b border-green-900/40 flex items-center px-4 gap-4 shrink-0">
        <mat-icon class="text-green-500 text-base">radar</mat-icon>
        <span class="text-green-400 font-bold tracking-widest text-sm">GHOST IN THE MACHINE — 1v1 DUEL</span>
        @if (myStatus()?.match_code) {
          <button (click)="copyCode()" class="px-2 py-0.5 rounded bg-zinc-900 border border-green-700/60 text-xs text-green-300 font-bold">
            CODE: {{ myStatus()!.match_code }}
          </button>
        }
        <div class="ml-auto flex items-center gap-3">
          <span class="text-xs text-zinc-500">Your address:</span>
          <span class="text-xs font-bold text-green-300 tracking-widest">{{ myStatus()?.my_ghost_address ?? '0x??????' }}</span>
          <div class="flex items-center gap-1">
            <mat-icon class="text-red-400 text-sm">favorite</mat-icon>
            <span [class]="hpColor()" class="text-sm font-bold">{{ myStatus()?.my_hp ?? 100 }}</span>
          </div>
        </div>
        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400 ml-2">
          <mat-icon class="text-base">logout</mat-icon>
        </button>
      </header>

      <div class="flex flex-1 overflow-hidden gap-2 p-2">

        <!-- Left: Your system -->
        <div class="w-72 flex flex-col gap-2">

          <!-- HP Bar -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">System Integrity</p>
            <div class="w-full bg-zinc-800 rounded-full h-3 mb-1">
              <div class="h-3 rounded-full transition-all duration-700"
                [style.width]="(myStatus()?.my_hp ?? 100) + '%'"
                [class]="hpBarClass()">
              </div>
            </div>
            <p class="text-xs text-zinc-500">{{ myStatus()?.my_hp ?? 100 }} / 100 HP</p>
          </div>

          <!-- Incoming scan alerts -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex-1 overflow-y-auto">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Defense Feed</p>
            @for (alert of defenseFeed(); track alert) {
              <div class="flex items-start gap-1 mb-1.5">
                <mat-icon class="text-yellow-500 text-xs shrink-0 mt-0.5">warning</mat-icon>
                <p class="text-xs text-yellow-300">{{ alert }}</p>
              </div>
            }
            @if (defenseFeed().length === 0) {
              <p class="text-zinc-700 text-xs">No incoming activity detected</p>
            }
          </div>

          <!-- Action log -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 h-36 overflow-y-auto flex flex-col-reverse gap-0.5">
            @for (entry of actionLog(); track entry) {
              <p class="text-xs text-zinc-400">{{ entry }}</p>
            }
          </div>
        </div>

        <!-- Right: Target intel + scan control -->
        <div class="flex-1 flex flex-col gap-2">

          <!-- Target selector (auto-populated from live match opponents!) -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <p class="text-xs text-zinc-500 uppercase tracking-widest">Targets:</p>
            @for (opp of myStatus()?.opponents ?? []; track opp.player_id) {
              <button (click)="targetId = opp.player_id"
                      [class]="targetId === opp.player_id ? 'bg-green-900/60 border-green-400 text-green-200' : 'bg-zinc-800 border-zinc-700 text-zinc-300'"
                      class="px-3 py-1 rounded-lg border text-xs font-bold transition">
                {{ opp.callsign }} ({{ opp.eliminated ? 'DOWN' : opp.hp + ' HP' }})
              </button>
            }
            @if ((myStatus()?.opponents ?? []).length === 0) {
              <span class="text-amber-400 text-xs">Waiting for friend to join with code {{ myStatus()?.match_code }}…</span>
            }
          </div>

          <!-- Reveal pips + intel card -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex-1">
            <div class="flex items-center gap-3 mb-4">
              <p class="text-xs text-zinc-500 uppercase tracking-widest">Scan Progress</p>
              <!-- 3 pips -->
              @for (pip of [1,2,3]; track pip) {
                <div class="w-5 h-5 rounded-full border-2 transition-all duration-300"
                  [class]="pip <= scanCount() ? 'bg-green-500 border-green-400 shadow-[0_0_8px_#22c55e]' : 'border-zinc-700 bg-zinc-800'">
                </div>
              }
              @if (isRevealed()) {
                <span class="text-xs font-bold text-green-300 animate-pulse ml-2">TARGET LOCKED</span>
              }
            </div>

            <!-- Partial intel display -->
            @if (lastIntel()) {
              <div class="border border-zinc-700 rounded-xl p-3 mb-4 space-y-2">
                <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Intel Report</p>

                <div class="flex gap-2">
                  <span class="text-zinc-600 text-xs w-20">Region:</span>
                  <span class="text-xs text-green-300">{{ lastIntel()?.region ?? '???' }}</span>
                </div>
                <div class="flex gap-2">
                  <span class="text-zinc-600 text-xs w-20">OS:</span>
                  <span class="text-xs text-green-300">{{ lastIntel()?.os_type ?? '???' }}</span>
                </div>
                <div class="flex gap-2">
                  <span class="text-zinc-600 text-xs w-20">Open Ports:</span>
                  <span class="text-xs text-green-300">{{ lastIntel()?.open_ports?.join(', ') ?? '???' }}</span>
                </div>

                @if (isRevealed() && lastIntel()?.ghost_address) {
                  <div class="mt-3 p-2 bg-green-950/40 border border-green-700/50 rounded">
                    <p class="text-xs text-zinc-400">Ghost Address Acquired:</p>
                    <p class="text-green-300 font-bold tracking-widest text-sm mt-1">{{ lastIntel()!.ghost_address }}</p>
                  </div>
                }
              </div>
            }

            <!-- Scan history -->
            <div class="h-40 overflow-y-auto flex flex-col-reverse gap-0.5 border border-zinc-800 rounded-lg p-2">
              @for (entry of scanLog(); track entry) {
                <p class="text-xs text-zinc-500">{{ entry }}</p>
              }
              @if (scanLog().length === 0) {
                <p class="text-zinc-700 text-xs">No scans performed yet</p>
              }
            </div>
          </div>

          <!-- Action buttons -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex gap-2">
            <button (click)="doScan()" [disabled]="acting() || !targetId"
              class="flex-1 py-2 text-sm font-bold rounded transition-all
                bg-green-900 hover:bg-green-800 disabled:opacity-40 text-green-300">
              <mat-icon class="text-sm align-middle mr-1">radar</mat-icon>
              {{ acting() ? 'SCANNING…' : 'SCAN TARGET' }}
            </button>

            <button (click)="doAttack()" [disabled]="acting() || !isRevealed() || !targetId"
              class="flex-1 py-2 text-sm font-bold rounded transition-all
                bg-red-900 hover:bg-red-800 disabled:opacity-50 text-red-300">
              <mat-icon class="text-sm align-middle mr-1">bolt</mat-icon>
              {{ isRevealed() ? 'DIRECT ATTACK' : 'LOCKED (scan 3×)' }}
            </button>

            <div class="flex flex-col justify-center">
              <label class="text-xs text-zinc-500 mb-1">Dmg</label>
              <input type="number" [(ngModel)]="attackDamage" min="1" max="50"
                class="w-16 bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-red-500">
            </div>
          </div>
        </div>
      </div>

      <!-- Victory or Eliminated overlay -->
      @if (myStatus()?.winner === 'me') {
        <div class="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
          <div class="bg-zinc-900 border border-emerald-500/60 rounded-2xl p-8 text-center max-w-sm w-full">
            <mat-icon class="text-emerald-400 text-5xl mb-3">emoji_events</mat-icon>
            <h2 class="text-emerald-400 text-2xl font-bold mb-2">TARGET ELIMINATED</h2>
            <p class="text-zinc-300 text-sm mb-6">You traced and neutralized your rival! (+250 Credits · +20 Infamy)</p>
            <button (click)="router.navigate(['/lobby'])"
              class="px-6 py-3 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-xl w-full">
              Return to Lobby
            </button>
          </div>
        </div>
      }
      @if ((myStatus()?.my_hp ?? 100) <= 0) {
        <div class="fixed inset-0 bg-black/90 flex items-center justify-center z-50">
          <div class="bg-zinc-900 border border-red-700/60 rounded-2xl p-8 text-center max-w-sm w-full">
            <mat-icon class="text-red-400 text-5xl mb-3">skull</mat-icon>
            <h2 class="text-red-400 text-2xl font-bold mb-2">SYSTEM COMPROMISED</h2>
            <p class="text-zinc-400 text-sm mb-6">Your node has been eliminated.</p>
            <button (click)="router.navigate(['/lobby'])"
              class="px-6 py-3 bg-zinc-700 hover:bg-zinc-600 text-white font-bold rounded-xl w-full">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class GhostMachineViewComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);

  matchId = signal<number>(0);
  targetId: number | null = null;
  attackDamage = 20;
  acting = signal(false);

  myStatus = signal<GhostStatus | null>(null);
  lastIntel = signal<ScanIntel | null>(null);
  scanLog = signal<string[]>([]);
  actionLog = signal<string[]>([]);
  defenseFeed = signal<string[]>([]);

  private socket$: WebSocketSubject<any> | null = null;
  private pollInterval: ReturnType<typeof setInterval> | null = null;

  scanCount = computed(() => this.lastIntel()?.scan_count ?? 0);
  isRevealed = computed(() => this.lastIntel()?.target_revealed ?? false);

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.matchId.set(id);
    this.connectWs(id);
    this.pollStatus();
    this.pollInterval = setInterval(() => this.pollStatus(), 5000);
  }

  ngOnDestroy() {
    this.socket$?.complete();
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  private connectWs(matchId: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${matchId}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'GHOST_SCAN_ALERT') {
          const t = new Date().toLocaleTimeString('en-US', { hour12: false });
          this.defenseFeed.update(f => [`[${t}] Scan probe detected from unknown source`, ...f].slice(0, 20));
        }
      },
      error: () => setTimeout(() => this.connectWs(matchId), 3000),
    });
  }

  private async pollStatus() {
    try {
      const status = await firstValueFrom(
        this.http.get<GhostStatus>(
          `/api/matches/${this.matchId()}/ghost/status`,
          { headers: this.authHeaders() }
        )
      );
      this.myStatus.set(status);
      if (!this.targetId && status.opponents && status.opponents.length > 0) {
        this.targetId = status.opponents[0].player_id;
      }
    } catch { /* not yet active */ }
  }

  copyCode() {
    if (this.myStatus()?.match_code) {
      navigator.clipboard.writeText(this.myStatus()!.match_code!);
    }
  }

  async doScan() {
    if (!this.targetId) return;
    this.acting.set(true);
    try {
      const intel = await firstValueFrom(
        this.http.post<ScanIntel>(
          `/api/matches/${this.matchId()}/ghost/scan`,
          { target_player_id: this.targetId },
          { headers: this.authHeaders() }
        )
      );
      this.lastIntel.set(intel);
      const t = new Date().toLocaleTimeString('en-US', { hour12: false });
      const note = intel.newly_revealed
        ? `[${t}] TARGET REVEALED — address: ${intel.ghost_address}`
        : `[${t}] Scan ${intel.scan_count}/3 — ${intel.region ?? '???'}, ${intel.os_type ?? '???'}, ports: ${intel.open_ports?.join(',') ?? '???'}`;
      this.scanLog.update(l => [note, ...l].slice(0, 30));
    } catch (e: any) {
      this.addAction(`Scan error: ${e?.error?.detail ?? 'failed'}`);
    } finally {
      this.acting.set(false);
    }
  }

  async doAttack() {
    if (!this.targetId || !this.isRevealed()) return;
    this.acting.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<any>(
          `/api/matches/${this.matchId()}/ghost/attack`,
          { target_player_id: this.targetId, damage: this.attackDamage },
          { headers: this.authHeaders() }
        )
      );
      const t = new Date().toLocaleTimeString('en-US', { hour12: false });
      const msg = res.target_eliminated
        ? `[${t}] TARGET ELIMINATED! HP → 0`
        : `[${t}] Attack hit — ${this.attackDamage} dmg, target HP: ${res.target_hp}`;
      this.addAction(msg);
    } catch (e: any) {
      this.addAction(`Attack error: ${e?.error?.detail ?? 'failed'}`);
    } finally {
      this.acting.set(false);
      await this.pollStatus();
    }
  }

  private addAction(msg: string) {
    this.actionLog.update(l => [msg, ...l].slice(0, 30));
  }

  private authHeaders() {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  hpColor(): string {
    const hp = this.myStatus()?.my_hp ?? 100;
    return hp < 30 ? 'text-red-400 animate-pulse' : hp < 60 ? 'text-yellow-400' : 'text-green-400';
  }

  hpBarClass(): string {
    const hp = this.myStatus()?.my_hp ?? 100;
    return hp < 30 ? 'bg-red-500' : hp < 60 ? 'bg-yellow-500' : 'bg-green-500';
  }
}
