import { Component, inject, signal, computed, effect, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { SimulationService } from './simulation.service';
import { CyberdeckService, OperatorState } from './cyberdeck.service';
import { SoundService } from './sound.service';
import { CosmeticsService } from './cosmetics.service';
import { NetworkGraphComponent } from './network-graph';
import { CyberdeckHudComponent } from './cyberdeck-hud';

const SLASH_COMMANDS = [
  '/help', '/status', '/move', '/sniffer', '/dagger', '/leech',
  '/rainbow', '/hive', '/tunnel', '/spoon', '/gatekeeper',
  '/hunt', '/eradicate', '/mask', '/cloak', '/purge', '/slice', '/rollback', '/jackout',
];

@Component({
  selector: 'app-midnight-netrun',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, NetworkGraphComponent, CyberdeckHudComponent],
  template: `
    <div class="min-h-screen lg:h-screen cyber-hex-bg font-mono flex flex-col lg:overflow-hidden text-zinc-100">
      <!-- Top Tactical Header -->
      <header class="min-h-13 bg-zinc-950/95 border-b border-cyan-900/60 px-4 py-2 flex flex-wrap items-center gap-2.5 shrink-0">
        <div class="flex items-center gap-2">
          <mat-icon class="text-cyan-400">memory</mat-icon>
          <div>
            <div class="text-xs font-black tracking-widest text-cyan-300 uppercase">
              MIDNIGHT NETRUN · {{ simSvc.activeLevel()?.operation_name || 'LOADING GRID…' }}
            </div>
            <div class="text-[10px] text-zinc-500">
              {{ simSvc.activeLevel()?.facility_name || 'Co-op Tactical Intrusion' }} · Tier {{ tier() }}
            </div>
          </div>
        </div>

        <!-- Co-op Room Code -->
        <button (click)="copyCode()" title="Share this 6-char code with up to 3 friends for Co-op Netrun!"
                class="px-2.5 py-1 rounded-lg bg-cyan-950/80 border border-cyan-600/60 hover:bg-cyan-900 text-xs text-cyan-200 font-bold flex items-center gap-1.5 transition">
          CO-OP CODE: {{ matchCode() }}
          <mat-icon class="text-xs scale-75">content_copy</mat-icon>
        </button>
        @if (copied()) {
          <span class="text-[11px] text-emerald-400">Copied!</span>
        }

        <!-- Mission Objectives Pill Strip -->
        @if (objectives(); as obj) {
          <div class="hidden lg:flex items-center gap-2 ml-2 text-[11px]">
            <span class="px-2 py-0.5 rounded border"
                  [class]="obj.data_complete ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300' : 'bg-zinc-900 border-zinc-700 text-zinc-300'">
              {{ obj.data_complete ? '✓' : '○' }} Data {{ obj.data_extracted }}/{{ obj.data_required }}
            </span>
            <span class="px-2 py-0.5 rounded border"
                  [class]="obj.vault_complete ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300' : 'bg-zinc-900 border-fuchsia-800/70 text-fuchsia-300'">
              {{ obj.vault_complete ? '✓' : '○' }} Vault ({{ obj.vault_id || 'v0' }})
            </span>
            <span class="px-2 py-0.5 rounded border"
                  [class]="obj.primary_ready_for_jackout ? 'bg-amber-950/80 border-amber-400 text-amber-300 animate-pulse' : 'bg-zinc-900 border-zinc-800 text-zinc-500'">
              {{ obj.primary_ready_for_jackout ? '★ RUN /JACKOUT TO WIN!' : '○ Jack Out Alive' }}
            </span>
          </div>
        }

        <div class="ml-auto flex items-center gap-2">
          <!-- Crew Roster -->
          <div class="hidden sm:flex items-center gap-1.5">
            @for (member of operators(); track member.user_id) {
              <span class="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[10px] text-cyan-300">
                {{ member.callsign }} ({{ member.trace | number:'1.0-0' }}%)
              </span>
            }
          </div>

          <button (click)="sound.toggleMute()" class="text-zinc-400 hover:text-cyan-300 transition" title="Toggle Synth SFX">
            <mat-icon class="text-base">{{ sound.muted() ? 'volume_off' : 'volume_up' }}</mat-icon>
          </button>
          <button (click)="toggleTheme()" class="w-7 h-7 rounded bg-zinc-900 border border-zinc-700 hover:border-cyan-500 flex items-center justify-center text-xs transition" title="Toggle Dark / Light Mode">
            {{ cosmeticsSvc.uiTheme() === 'light' ? '🌙' : '☀️' }}
          </button>
          <button (click)="leave()" class="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-700 hover:border-red-500 text-xs text-zinc-300 hover:text-red-300 transition whitespace-nowrap">
            Exit
          </button>
        </div>
      </header>

      <!-- Main Split Workspace -->
      <div class="flex-1 grid grid-cols-12 gap-2 p-2 min-h-0 lg:overflow-hidden">
        <!-- Left 8 Cols: Hex Cyberspace / 3D Bloom + Cyberdeck Dock -->
        <div class="col-span-12 lg:col-span-8 flex flex-col gap-2 min-h-0">
          <div class="h-[430px] lg:h-auto lg:flex-1 min-h-[340px]">
            <app-network-graph class="h-full block"></app-network-graph>
          </div>
          <div class="shrink-0">
            <app-cyberdeck-hud [matchId]="matchId()" (commandExecuted)="onDeckCommand($event)"></app-cyberdeck-hud>
          </div>
        </div>

        <!-- Right 4 Cols: Objectives + Midnight Protocol Keyboard CLI -->
        <div class="col-span-12 lg:col-span-4 flex flex-col gap-2 min-h-0">
          <!-- Mission Checklist & Kraken Tracker -->
          <div class="bg-zinc-950/90 border border-zinc-800 rounded-xl p-3 shrink-0 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold uppercase tracking-widest text-cyan-400">Netrun Objectives</span>
              @if (krakenNode()) {
                <span class="px-2 py-0.5 rounded bg-red-950/80 border border-red-600/60 text-red-300 text-[10px] font-bold">
                  ☠ Kraken &#64; {{ krakenNode() }}
                </span>
              }
            </div>
            @if (objectives(); as obj) {
              <div class="space-y-1 text-xs">
                <div [class]="obj.data_complete ? 'text-emerald-400' : 'text-zinc-300'">
                  {{ obj.data_complete ? '✓' : '▸' }} Extract Data Nodes via <span class="text-amber-300">/leech</span> ({{ obj.data_extracted }}/{{ obj.data_required }})
                </div>
                <div [class]="obj.vault_complete ? 'text-emerald-400' : 'text-fuchsia-300'">
                  {{ obj.vault_complete ? '✓' : '▸' }} Break ICE (<span class="text-rose-300">/dagger</span>), Crack Cipher (<span class="text-fuchsia-300">/rainbow</span>) &amp; <span class="text-amber-300">/leech</span> Vault {{ obj.vault_id }}
                </div>
                <div [class]="obj.primary_ready_for_jackout ? 'text-amber-300 font-bold' : 'text-zinc-500'">
                  {{ obj.extracted_alive ? '✓' : '▸' }} Disconnect cleanly with <span class="text-emerald-300">/jackout</span> before Trace hits 100%
                </div>
              </div>
            }
          </div>

          <!-- Keyboard-First Midnight Protocol Terminal -->
          <div class="h-[320px] lg:h-auto lg:flex-1 bg-zinc-950/95 border border-cyan-900/60 rounded-xl flex flex-col min-h-0 overflow-hidden">
            <div class="px-3 py-2 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/70 shrink-0">
              <span class="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                Midnight CLI Terminal
              </span>
              <button (click)="submitCommand('/help')" class="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-[10px] text-cyan-300">
                /help
              </button>
            </div>

            <!-- Output Feed -->
            <div class="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-1.5 text-xs">
              @for (entry of terminalLog(); track $index) {
                <div [class]="logClass(entry.kind)" class="leading-snug break-words">
                  <span class="text-zinc-600 mr-1.5">[{{ entry.ts }}]</span>
                  <span>{{ entry.text }}</span>
                </div>
              }
            </div>

            <!-- Autocomplete Hint Bar -->
            @if (suggestions().length > 0) {
              <div class="px-3 py-1 bg-zinc-900/90 border-t border-zinc-800 flex flex-wrap gap-1.5 shrink-0">
                <span class="text-[10px] text-zinc-500">TAB:</span>
                @for (sug of suggestions(); track sug) {
                  <button (click)="applySuggestion(sug)"
                          class="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-cyan-900 text-[10px] text-cyan-300 border border-zinc-700">
                    {{ sug }}
                  </button>
                }
              </div>
            }

            <!-- Command Input -->
            <div class="p-2.5 border-t border-zinc-800 flex items-center gap-2 bg-zinc-900/60 shrink-0">
              <span class="text-cyan-400 font-bold text-sm shrink-0">&gt;_</span>
              <input
                [(ngModel)]="cmdDraft"
                (keydown)="onKeyDown($event)"
                [disabled]="finished() || sending()"
                placeholder="Type /sniffer, /dagger v0, /move d1, /slice cloak 4… (Tab completes)"
                class="min-w-0 flex-1 bg-zinc-950 border border-zinc-700 focus:border-cyan-500 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none">
              <button (click)="submitCommand()" [disabled]="finished() || sending() || !cmdDraft.trim()"
                      class="shrink-0 px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-600 disabled:opacity-40 text-white text-xs font-bold transition">
                RUN
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Completion / Lockdown Overlay -->
      @if (completion(); as done) {
        <div class="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div class="cyber-card rounded-2xl p-7 max-w-md w-full text-center space-y-4"
               [class]="done.victory ? 'border-emerald-500/70' : 'border-rose-500/70'">
            <mat-icon class="text-5xl" [class]="done.victory ? 'text-emerald-400' : 'text-rose-500'">
              {{ done.victory ? 'verified' : 'gpp_bad' }}
            </mat-icon>
            <h2 class="text-2xl font-black tracking-widest uppercase"
                [class]="done.victory ? 'text-emerald-300' : 'text-rose-400'">
              {{ done.victory ? 'NETRUN SUCCESSFUL' : 'SYSOP LOCKDOWN' }}
            </h2>
            <p class="text-xs text-zinc-300">{{ done.message }}</p>

            <div class="grid grid-cols-3 gap-2 text-xs pt-2">
              <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
                <div class="text-zinc-500 text-[10px]">CREDITS</div>
                <div class="text-amber-300 font-bold text-base">+{{ done.bonus_credits }}</div>
              </div>
              <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
                <div class="text-zinc-500 text-[10px]">INFAMY</div>
                <div class="text-rose-400 font-bold text-base">+{{ done.infamy_earned }}</div>
              </div>
              <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
                <div class="text-zinc-500 text-[10px]">GREY HAT</div>
                <div class="text-purple-300 font-bold text-base">+{{ done.grey_hat_earned }}</div>
              </div>
            </div>

            <div class="flex flex-col gap-2 pt-2">
              <button (click)="nextNetrun()" class="w-full py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-600 font-bold text-sm text-white transition">
                Next Procedural Netrun
              </button>
              <div class="grid grid-cols-2 gap-2">
                <button (click)="router.navigate(['/deck'])" class="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 font-bold text-xs transition">
                  Black Market Deck
                </button>
                <button (click)="leave()" class="py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-bold text-xs transition">
                  Return to Lobby
                </button>
              </div>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class MidnightNetrunComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  simSvc = inject(SimulationService);
  deckSvc = inject(CyberdeckService);
  sound = inject(SoundService);
  cosmeticsSvc = inject(CosmeticsService);

  matchId = signal<number>(0);
  matchCode = signal<string>('');
  tier = signal<number>(1);
  operators = signal<OperatorState[]>([]);
  krakenNode = signal<string | null>(null);
  objectives = signal<any>(null);
  completion = signal<any>(null);
  finished = computed(() => this.completion() !== null);

  cmdDraft = '';
  sending = signal(false);
  copied = signal(false);
  terminalLog = signal<{ ts: string; text: string; kind: 'cmd' | 'ok' | 'warn' | 'sys' }[]>([]);
  private cmdHistory: string[] = [];
  private historyIdx = -1;
  private lastInspectorSeq = 0;
  private socket$: WebSocketSubject<any> | null = null;

  constructor() {
    effect(() => {
      const ev = this.deckSvc.lastCommandEvent();
      if (ev && ev.source === 'inspector' && ev.matchId === this.matchId() && ev.seq !== this.lastInspectorSeq) {
        this.lastInspectorSeq = ev.seq;
        this.pushLog(`> ${ev.command}`, 'cmd');
        this.onDeckCommand(ev.res);
      }
    }, { allowSignalWrites: true });
  }

  toggleTheme() {
    this.sound.playClick();
    this.cosmeticsSvc.setUiTheme(
      this.cosmeticsSvc.uiTheme() === 'light' ? 'cyber' : 'light'
    );
  }

  suggestions = computed(() => {
    const raw = this.cmdDraft.trim();
    if (!raw) return ['/sniffer', '/move', '/dagger', '/leech', '/rainbow', '/jackout'];
    const parts = raw.split(/\s+/);
    if (parts.length === 1 && raw.startsWith('/')) {
      return SLASH_COMMANDS.filter(c => c.startsWith(raw.toLowerCase())).slice(0, 6);
    }
    const last = parts[parts.length - 1].toLowerCase();
    const nodes = this.simSvc.nodes();
    return nodes
      .filter(n => n.id.toLowerCase().includes(last) || (n.mp_code ?? '').toLowerCase().includes(last))
      .slice(0, 5)
      .map(n => n.id);
  });

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.matchId.set(id);
    this.deckSvc.activeMatchId.set(id);
    this.deckSvc.loadCyberdeck();
    this.loadState(id);
    this.connectWs(id);
    this.pushLog('Jacked into Midnight Protocol cyberspace. Click any hex node or type /help.', 'sys');
  }

  ngOnDestroy() {
    this.socket$?.complete();
    this.deckSvc.activeMatchId.set(null);
    this.deckSvc.liveOperator.set(null);
  }

  private headers(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  private async loadState(id: number) {
    try {
      const st = await firstValueFrom(
        this.http.get<any>(`/api/matches/${id}/netrun/state`, { headers: this.headers() })
      );
      this.applyNetrunState(st);
    } catch {
      this.pushLog('Could not load Netrun state — returning to lobby.', 'warn');
    }
  }

  private connectWs(id: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = localStorage.getItem('cybertwin_token') ?? '';
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${id}${qs}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'LEVEL_GENERATED' && msg.level) {
          this.simSvc.applyGeneratedLevel(msg.level);
          this.pushLog(`Gemini upgraded grid -> ${msg.level.operation_name}`, 'sys');
        } else if (msg.type === 'PLAYER_JOINED' && msg.operators) {
          this.operators.set(msg.operators);
          this.pushLog('A teammate jacked into your Co-op Netrun!', 'sys');
          this.sound.playScan();
        } else if (msg.type === 'DECK_EVENT') {
          if (msg.netrun_state) {
            this.applyNetrunState(msg.netrun_state);
          }
          if (msg.source_node_id && msg.target_node_id && msg.source_node_id !== msg.target_node_id) {
            this.simSvc.triggerPacketFlow(msg.source_node_id, msg.target_node_id, msg.flow_type || 'scan', `/${msg.command ?? 'cmd'}`, msg.flow_status || 'allowed');
          }
        }
      },
      error: () => setTimeout(() => this.connectWs(id), 3000),
    });
  }

  private applyNetrunState(st: any) {
    this.matchCode.set(st.match_code ?? '');
    this.tier.set(st.scenario_tier ?? 1);
    if (st.level) this.simSvc.applyGeneratedLevel(st.level);
    if (st.operators) this.operators.set(st.operators);
    if (st.my_operator) this.deckSvc.liveOperator.set(st.my_operator);
    this.krakenNode.set(st.kraken_node_id ?? null);
    if (st.objectives) this.objectives.set(st.objectives);
    if (st.completion_summary) this.completion.set(st.completion_summary);
  }

  onDeckCommand(res: any) {
    if (res.netrun_state) this.applyNetrunState(res.netrun_state);
    for (const ln of (res.logs ?? [res.summary])) {
      this.pushLog(ln, res.lockdown || !res.ok ? 'warn' : 'ok');
    }
  }

  onKeyDown(ev: KeyboardEvent) {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      this.submitCommand();
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      const sugs = this.suggestions();
      if (sugs.length > 0) this.applySuggestion(sugs[0]);
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (this.cmdHistory.length > 0) {
        this.historyIdx = Math.min(this.cmdHistory.length - 1, this.historyIdx + 1);
        this.cmdDraft = this.cmdHistory[this.historyIdx];
      }
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (this.historyIdx > 0) {
        this.historyIdx--;
        this.cmdDraft = this.cmdHistory[this.historyIdx];
      } else {
        this.historyIdx = -1;
        this.cmdDraft = '';
      }
    } else if (ev.key.length === 1) {
      this.sound.playKey();
    }
  }

  applySuggestion(sug: string) {
    const trimmed = this.cmdDraft.trim();
    if (!trimmed || (trimmed.startsWith('/') && !trimmed.includes(' '))) {
      this.cmdDraft = sug + ' ';
    } else {
      const parts = trimmed.split(/\s+/);
      parts[parts.length - 1] = sug;
      this.cmdDraft = parts.join(' ');
    }
    this.sound.playClick();
  }

  async submitCommand(override?: string) {
    const raw = (override ?? this.cmdDraft).trim();
    if (!raw || this.sending() || this.finished()) return;
    if (!override) {
      this.cmdHistory.unshift(raw);
      this.cmdHistory = this.cmdHistory.slice(0, 30);
      this.historyIdx = -1;
      this.cmdDraft = '';
    }
    this.pushLog(`> ${raw}`, 'cmd');
    this.sending.set(true);
    try {
      const res = await this.deckSvc.executeCommand(this.matchId(), raw, this.simSvc.selectedNodeId());
      this.sound.playSfx(res.sfx);
      this.onDeckCommand(res);
    } catch (e: any) {
      this.sound.playError();
      this.pushLog(e?.error?.detail ?? 'Command error', 'warn');
    } finally {
      this.sending.set(false);
    }
  }

  copyCode() {
    navigator.clipboard.writeText(this.matchCode());
    this.sound.playClick();
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 1800);
  }

  async nextNetrun() {
    this.sound.playScan();
    const st = await this.deckSvc.createNetrun(this.tier());
    this.completion.set(null);
    this.terminalLog.set([]);
    this.router.navigate(['/netrun', st.match_id]).then(() => {
      this.matchId.set(st.match_id);
      this.deckSvc.activeMatchId.set(st.match_id);
      this.applyNetrunState(st);
      this.connectWs(st.match_id);
      this.pushLog('Fresh procedural grid loaded!', 'sys');
    });
  }

  leave() {
    this.router.navigate(['/lobby']);
  }

  private pushLog(text: string, kind: 'cmd' | 'ok' | 'warn' | 'sys') {
    const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
    this.terminalLog.update(l => [{ ts, text, kind }, ...l].slice(0, 120));
  }

  logClass(kind: string): string {
    return {
      cmd: 'text-cyan-300 font-bold',
      ok: 'text-emerald-300',
      warn: 'text-rose-400',
      sys: 'text-amber-300',
    }[kind] ?? 'text-zinc-300';
  }
}
