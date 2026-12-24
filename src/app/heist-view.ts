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

const ROLE_ACTIONS: Record<string, string[]> = {
  scrapper:  ['brute_force', 'firewall_smash', 'ddos_burst'],
  ghost:     ['silent_bypass', 'camera_loop', 'log_wipe'],
  overwatch: ['jam_reinforcements', 'share_resources', 'boost_teammate'],
};

const ROLE_COLORS: Record<string, string> = {
  scrapper:  'text-orange-400 border-orange-700',
  ghost:     'text-purple-400 border-purple-700',
  overwatch: 'text-cyan-400 border-cyan-700',
};

const ACTION_ICONS: Record<string, string> = {
  brute_force: 'hardware', firewall_smash: 'shield', ddos_burst: 'bolt',
  silent_bypass: 'visibility_off', camera_loop: 'videocam_off', log_wipe: 'delete_sweep',
  jam_reinforcements: 'signal_wifi_bad', share_resources: 'share', boost_teammate: 'trending_up',
};

const STAGE_NAMES = ['Outer Perimeter', 'Server Room', 'Core Vault', 'AI Firewall', 'Data Extraction'];

interface HeistState {
  event: string;
  role: string;
  action: string;
  success: boolean;
  ghost_caught: boolean;
  alert_level: number;
  current_stage: number;
  stage_name: string;
  stage_objectives_done: string[];
}

@Component({
  selector: 'app-heist-view',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col">

      <!-- Header -->
      <header class="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4 shrink-0">
        <mat-icon class="text-amber-400 text-base">security</mat-icon>
        <span class="text-amber-400 font-bold tracking-widest text-sm">SYNDICATE HEIST</span>
        <span class="text-zinc-600 text-xs ml-2">{{ heistId() | uppercase }}</span>
        @if (matchCode()) {
          <button (click)="copyCode()" class="px-2 py-0.5 rounded bg-zinc-900 border border-amber-700/60 text-xs text-amber-300 font-bold">
            CO-OP CODE: {{ matchCode() }}
          </button>
        }

        <!-- Stage progress -->
        <div class="flex items-center gap-2 ml-auto">
          @for (s of stageList(); track s.idx) {
            <div class="flex items-center gap-1">
              <div class="w-2.5 h-2.5 rounded-full transition-all"
                [class]="s.idx < currentStage() ? 'bg-green-500' : s.idx === currentStage() ? 'bg-amber-400 animate-pulse' : 'bg-zinc-700'">
              </div>
              @if (s.idx < stageList().length - 1) {
                <div class="w-6 h-px" [class]="s.idx < currentStage() ? 'bg-green-700' : 'bg-zinc-700'"></div>
              }
            </div>
          }
          <span class="text-xs text-zinc-500 ml-2">Stage {{ currentStage() + 1 }}</span>
        </div>

        <!-- Alert bar -->
        <div class="flex items-center gap-2 ml-4">
          <span class="text-xs text-zinc-500">ALERT</span>
          <div class="w-24 bg-zinc-800 rounded-full h-2">
            <div class="h-2 rounded-full transition-all duration-500"
              [style.width]="alertLevel() + '%'"
              [class]="alertLevel() > 75 ? 'bg-red-500 animate-pulse' : alertLevel() > 50 ? 'bg-yellow-500' : 'bg-green-500'">
            </div>
          </div>
          <span class="text-xs font-bold" [class]="alertLevel() > 75 ? 'text-red-400' : 'text-zinc-400'">
            {{ alertLevel() | number:'1.0-0' }}%
          </span>
        </div>

        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400 ml-2">
          <mat-icon class="text-base">logout</mat-icon>
        </button>
      </header>

      <!-- Role picker (shown before joining) -->
      @if (!myRole()) {
        <div class="flex-1 flex items-center justify-center">
          <div class="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 max-w-md w-full">
            <p class="text-zinc-400 text-sm uppercase tracking-widest mb-6 text-center">Choose Your Role</p>
            <div class="flex flex-col gap-3">
              @for (role of roleList(); track role) {
                <button (click)="joinAsRole(role)"
                  class="py-3 px-4 rounded-xl border transition-all text-left font-bold text-sm"
                  [class]="roleBorderClass(role) + ' hover:bg-zinc-800'">
                  <p [class]="roleTextClass(role)">{{ role | uppercase }}</p>
                  <p class="text-zinc-600 text-xs font-normal mt-1">{{ roleDesc(role) }}</p>
                </button>
              }
            </div>
          </div>
        </div>
      }

      <!-- Main heist view (after joining) -->
      @if (myRole()) {
        <div class="flex flex-1 overflow-hidden gap-2 p-2">

          <!-- Left: Role panel + actions -->
          <div class="w-64 flex flex-col gap-2">

            <!-- My role badge -->
            <div class="bg-zinc-900 border rounded-xl p-3" [class]="roleBorderClass(myRole()!)">
              <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">Your Role</p>
              <p class="font-bold text-lg" [class]="roleTextClass(myRole()!)">{{ myRole()! | uppercase }}</p>
              <p class="text-xs text-zinc-600 mt-1">{{ roleDesc(myRole()!) }}</p>
            </div>

            <!-- Action buttons -->
            <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex-1">
              <p class="text-xs text-zinc-500 uppercase tracking-widest mb-3">Actions</p>
              <div class="flex flex-col gap-2">
                @for (action of myActions(); track action) {
                  <button (click)="doAction(action)" [disabled]="acting() || heistDone()"
                    class="py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-2
                      bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-200">
                    <mat-icon class="text-xs shrink-0">{{ actionIcon(action) }}</mat-icon>
                    {{ action.replace('_', ' ') | uppercase }}
                  </button>
                }
              </div>
            </div>

            <!-- Team objectives -->
            <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Stage Objectives</p>
              @for (role of roleList(); track role) {
                <div class="flex items-center gap-2 mb-1.5">
                  <mat-icon class="text-xs"
                    [class]="stageObjectivesDone().includes(role) ? 'text-green-400' : 'text-zinc-600'">
                    {{ stageObjectivesDone().includes(role) ? 'check_circle' : 'radio_button_unchecked' }}
                  </mat-icon>
                  <span class="text-xs" [class]="roleTextClass(role)">{{ role | uppercase }}</span>
                </div>
              }
            </div>
          </div>

          <!-- Right: Event feed -->
          <div class="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-3 overflow-y-auto flex flex-col-reverse gap-1">
            <p class="text-xs text-zinc-600 italic mb-2">— heist begins —</p>
            @for (line of eventLog(); track line) {
              <p class="text-xs" [class]="line.startsWith('[WARN]') ? 'text-red-400' : line.startsWith('[STAGE]') ? 'text-amber-400 font-bold' : 'text-zinc-400'">{{ line }}</p>
            }
          </div>
        </div>
      }

      <!-- Heist complete overlay -->
      @if (heistResult()) {
        <div class="fixed inset-0 bg-black/85 flex items-center justify-center z-50">
          <div class="bg-zinc-900 rounded-2xl p-8 text-center max-w-sm w-full"
            [class]="heistResult() === 'HEIST_COMPLETE' ? 'border border-green-600/50' : 'border border-red-600/50'">
            <mat-icon class="text-5xl mb-3"
              [class]="heistResult() === 'HEIST_COMPLETE' ? 'text-green-400' : 'text-red-400'">
              {{ heistResult() === 'HEIST_COMPLETE' ? 'emoji_events' : 'gpp_bad' }}
            </mat-icon>
            <h2 class="text-2xl font-bold mb-2"
              [class]="heistResult() === 'HEIST_COMPLETE' ? 'text-green-400' : 'text-red-400'">
              {{ heistResult() === 'HEIST_COMPLETE' ? 'HEIST SUCCESSFUL' : 'HEIST FAILED' }}
            </h2>
            <p class="text-zinc-400 text-sm mb-6">
              {{ heistResult() === 'HEIST_COMPLETE' ? 'Exfiltration complete. Syndicate notified.' : 'Alert threshold reached. All units retreating.' }}
            </p>
            <button (click)="router.navigate(['/lobby'])"
              class="w-full py-3 rounded-xl font-bold text-white transition-all"
              [class]="heistResult() === 'HEIST_COMPLETE' ? 'bg-green-700 hover:bg-green-600' : 'bg-zinc-700 hover:bg-zinc-600'">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class HeistViewComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);

  matchId = signal<number>(0);
  matchCode = signal<string>('');
  heistId = signal<string>('');
  myRole = signal<string | null>(null);
  acting = signal(false);
  alertLevel = signal<number>(0);
  currentStage = signal<number>(0);
  stageObjectivesDone = signal<string[]>([]);
  eventLog = signal<string[]>([]);
  heistResult = signal<string | null>(null);

  myActions = computed(() => ROLE_ACTIONS[this.myRole() ?? ''] ?? []);
  heistDone = computed(() => this.heistResult() !== null);
  roleList = () => Object.keys(ROLE_ACTIONS);
  stageList = computed(() => [0, 1, 2].map(idx => ({ idx })));

  private socket$: WebSocketSubject<any> | null = null;

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const hid = this.route.snapshot.queryParamMap.get('heist') ?? 'nsa_datacenter';
    this.matchId.set(id);
    this.heistId.set(hid);
    this.loadHeistState(id);
    this.connectWs(id);
  }

  private async loadHeistState(id: number) {
    try {
      const st = await firstValueFrom(
        this.http.get<any>(`/api/matches/${id}/heist/state`, { headers: this.authHeaders() })
      );
      if (st.match_code) this.matchCode.set(st.match_code);
      if (st.heist_id) this.heistId.set(st.heist_id);
      if (st.my_role) this.myRole.set(st.my_role);
      if (st.alert_level !== undefined) this.alertLevel.set(st.alert_level);
      if (st.current_stage !== undefined) this.currentStage.set(st.current_stage);
    } catch { /* ignore */ }
  }

  copyCode() {
    if (this.matchCode()) navigator.clipboard.writeText(this.matchCode());
  }

  ngOnDestroy() {
    this.socket$?.complete();
  }

  private connectWs(matchId: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${matchId}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'HEIST_STATE') this.applyState(msg as HeistState);
      },
      error: () => setTimeout(() => this.connectWs(matchId), 3000),
    });
  }

  private applyState(state: HeistState) {
    this.alertLevel.set(state.alert_level);
    this.currentStage.set(state.current_stage);
    this.stageObjectivesDone.set(state.stage_objectives_done ?? []);

    const t = new Date().toLocaleTimeString('en-US', { hour12: false });
    let line = '';
    if (state.ghost_caught) {
      line = `[WARN] [${t}] Ghost operative detected! Alert surged +30%`;
    } else if (state.event === 'STAGE_ADVANCE') {
      line = `[STAGE] [${t}] Stage complete → ${state.stage_name}`;
    } else if (state.event === 'HEIST_COMPLETE') {
      line = `[STAGE] [${t}] All objectives met — heist successful!`;
      this.heistResult.set('HEIST_COMPLETE');
    } else if (state.event === 'HEIST_FAILED') {
      line = `[WARN] [${t}] Alert maxed — heist compromised!`;
      this.heistResult.set('HEIST_FAILED');
    } else {
      const outcome = state.success ? 'Success' : 'Failed';
      line = `[${t}] ${state.role}/${state.action} — ${outcome} (alert: ${state.alert_level.toFixed(0)}%)`;
    }
    this.eventLog.update(l => [line, ...l].slice(0, 50));
  }

  async joinAsRole(role: string) {
    try {
      await firstValueFrom(
        this.http.post<any>(
          `/api/matches/${this.matchId()}/heist/join`,
          { role },
          { headers: this.authHeaders() }
        )
      );
      this.myRole.set(role);
      // Start the heist (first joiner starts it; server is idempotent)
      await firstValueFrom(
        this.http.post<any>(`/api/matches/${this.matchId()}/heist/start`, {}, { headers: this.authHeaders() })
      );
      const t = new Date().toLocaleTimeString('en-US', { hour12: false });
      this.eventLog.update(l => [`[${t}] Joined as ${role.toUpperCase()}`, ...l]);
    } catch (e: any) {
      console.error('Join failed:', e);
    }
  }

  async doAction(action: string) {
    this.acting.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<HeistState>(
          `/api/matches/${this.matchId()}/heist/action`,
          { action },
          { headers: this.authHeaders() }
        )
      );
      this.applyState(res);
    } catch (e: any) {
      const t = new Date().toLocaleTimeString('en-US', { hour12: false });
      this.eventLog.update(l => [`[${t}] Error: ${e?.error?.detail ?? 'action failed'}`, ...l]);
    } finally {
      this.acting.set(false);
    }
  }

  private authHeaders() {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  roleBorderClass(role: string | null): string {
    return role ? (ROLE_COLORS[role] ?? 'border-zinc-700') : 'border-zinc-700';
  }

  roleTextClass(role: string | null): string {
    if (!role) return 'text-zinc-400';
    const c = ROLE_COLORS[role] ?? '';
    return c.split(' ')[0] ?? 'text-zinc-400';
  }

  roleDesc(role: string): string {
    const descs: Record<string, string> = {
      scrapper: 'Heavy hitter — brute force and DDoS',
      ghost: 'Silent infiltrator — evade all detection',
      overwatch: 'Support — boosts team and jams comms',
    };
    return descs[role] ?? '';
  }

  actionIcon(action: string): string {
    return ACTION_ICONS[action] ?? 'terminal';
  }
}
