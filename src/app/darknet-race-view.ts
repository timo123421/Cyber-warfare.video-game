import {
  Component, inject, signal, OnInit, OnDestroy, Input, computed, ElementRef, ViewChild, AfterViewInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';

interface RaceNode {
  id: string;
  type: 'civilian' | 'corporate';
  owner: number | null;
  infection_strength: number;
  x?: number;
  y?: number;
}

interface RaceState {
  type: string;
  time_remaining: number;
  scores: Record<string, number>;
  nodes: RaceNode[];
  winner?: string;
  final_scores?: Record<string, number>;
}

const PLAYER_COLORS = [
  '#ef4444', '#3b82f6', '#22c55e', '#f59e0b',
  '#8b5cf6', '#ec4899', '#06b6d4', '#f97316',
];

@Component({
  selector: 'app-darknet-race-view',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col">

      <!-- Header -->
      <header class="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4 shrink-0">
        <span class="text-green-400 font-bold tracking-widest text-sm">DARKNET RACE — BOTNET WAR</span>
        @if (matchCode()) {
          <button (click)="copyCode()" class="px-2 py-0.5 rounded bg-zinc-900 border border-green-700/60 text-xs text-green-300 font-bold">
            CODE: {{ matchCode() }}
          </button>
        }
        <div class="flex items-center gap-2 ml-auto">
          <mat-icon [class]="timerColor()" class="text-base">timer</mat-icon>
          <span [class]="timerColor()" class="font-bold">{{ formatTime(raceState().time_remaining) }}</span>
        </div>
        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400">
          <mat-icon class="text-base">logout</mat-icon>
        </button>
      </header>

      <div class="flex flex-1 overflow-hidden gap-2 p-2">

        <!-- Map canvas -->
        <div class="flex-1 relative bg-zinc-950 border border-zinc-800 rounded-xl overflow-hidden">
          <svg #mapSvg class="w-full h-full">
            <defs>
              <filter id="glow">
                <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>

            @for (node of nodes(); track node.id) {
              <g [attr.transform]="'translate(' + (node.x ?? 0) + ',' + (node.y ?? 0) + ')'">
                <!-- Corporate = rect, Civilian = circle -->
                @if (node.type === 'corporate') {
                  <rect x="-8" y="-8" width="16" height="16"
                    [attr.fill]="nodeColor(node)"
                    [attr.stroke]="nodeStroke(node)"
                    stroke-width="1.5"
                    rx="2"
                    [attr.filter]="node.owner !== null ? 'url(#glow)' : ''"
                    class="cursor-pointer transition-all"
                    (click)="selectNode(node)"/>
                } @else {
                  <circle r="6"
                    [attr.fill]="nodeColor(node)"
                    [attr.stroke]="nodeStroke(node)"
                    stroke-width="1"
                    [attr.filter]="node.owner !== null ? 'url(#glow)' : ''"
                    class="cursor-pointer transition-all"
                    (click)="selectNode(node)"/>
                }
                @if (node.id === selectedNode()?.id) {
                  <circle r="12" fill="none" stroke="white" stroke-width="1" stroke-dasharray="3 2" class="animate-spin" style="animation-duration:4s"/>
                }
              </g>
            }
          </svg>

          <!-- Map legend -->
          <div class="absolute bottom-3 left-3 flex gap-4 text-xs text-zinc-500">
            <span class="flex items-center gap-1"><span class="inline-block w-3 h-3 rounded-full bg-zinc-600 border border-zinc-500"></span> Civilian</span>
            <span class="flex items-center gap-1"><span class="inline-block w-3 h-3 rounded bg-zinc-600 border border-zinc-500"></span> Corporate (3×)</span>
          </div>
        </div>

        <!-- Right panel -->
        <div class="w-60 flex flex-col gap-2 overflow-hidden">

          <!-- Leaderboard -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex-1 overflow-y-auto">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Botnet Leaderboard</p>
            @for (entry of sortedScores(); track entry.playerId; let i = $index) {
              <div class="flex items-center gap-2 mb-2">
                <span class="text-zinc-600 text-xs w-4">{{ i + 1 }}</span>
                <span class="w-3 h-3 rounded-full shrink-0" [style.background]="playerColor(entry.playerId)"></span>
                <span class="text-xs text-zinc-300 flex-1 truncate">Player {{ entry.playerId }}</span>
                <span class="text-xs font-bold text-white">{{ entry.score }}</span>
              </div>
            }
            @if (sortedScores().length === 0) {
              <p class="text-zinc-700 text-xs">No nodes owned yet</p>
            }
          </div>

          <!-- Selected node -->
          @if (selectedNode()) {
            <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
              <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Selected Node</p>
              <p class="text-white text-sm font-bold">{{ selectedNode()!.id }}</p>
              <p class="text-zinc-500 text-xs">Type: {{ selectedNode()!.type }}</p>
              <p class="text-xs mt-1">
                Owner:
                <span [style.color]="selectedNode()!.owner !== null ? playerColor(selectedNode()!.owner!) : '#6b7280'">
                  {{ selectedNode()!.owner !== null ? 'Player ' + selectedNode()!.owner : 'Unowned' }}
                </span>
              </p>
              <p class="text-xs text-zinc-600">Strength: {{ selectedNode()!.infection_strength | number:'1.0-0' }}%</p>
              <div class="flex gap-1 mt-2">
                <button (click)="infectSelected()" [disabled]="acting()"
                  class="flex-1 py-1 text-xs bg-green-900 hover:bg-green-800 disabled:opacity-40 rounded text-green-300 font-bold transition-all">
                  Infect
                </button>
                <button (click)="stealSelected()" [disabled]="acting() || selectedNode()!.owner === null"
                  class="flex-1 py-1 text-xs bg-red-900 hover:bg-red-800 disabled:opacity-40 rounded text-red-300 font-bold transition-all">
                  Steal
                </button>
              </div>
            </div>
          }

          <!-- Action console -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
            <p class="text-xs text-zinc-500 uppercase tracking-widest mb-2">Directive</p>
            <input
              [(ngModel)]="prompt"
              placeholder="Infection strategy…"
              class="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white focus:outline-none focus:border-green-500 mb-2">
            <div class="flex gap-1">
              <button (click)="infectSelected()" [disabled]="!selectedNode() || acting()"
                class="flex-1 py-1.5 text-xs bg-green-800 hover:bg-green-700 disabled:opacity-40 rounded font-bold text-white transition-all">
                {{ acting() ? '…' : 'Infect' }}
              </button>
              <button (click)="stealSelected()" [disabled]="!selectedNode() || acting()"
                class="flex-1 py-1.5 text-xs bg-orange-800 hover:bg-orange-700 disabled:opacity-40 rounded font-bold text-white transition-all">
                {{ acting() ? '…' : 'Steal' }}
              </button>
            </div>
          </div>

          <!-- Log -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 h-28 overflow-y-auto flex flex-col-reverse gap-0.5">
            @for (entry of log(); track entry) {
              <p class="text-xs text-zinc-400">{{ entry }}</p>
            }
          </div>
        </div>
      </div>

      <!-- Winner overlay -->
      @if (winner()) {
        <div class="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div class="bg-zinc-900 border border-green-600/50 rounded-2xl p-8 text-center max-w-sm w-full">
            <mat-icon class="text-green-400 text-5xl mb-3">emoji_events</mat-icon>
            <h2 class="text-green-400 text-2xl font-bold mb-2">Race Over</h2>
            <p class="text-zinc-400 text-sm mb-4">Winner: Player {{ winner() }}</p>
            <button (click)="router.navigate(['/lobby'])" class="px-6 py-3 bg-cyan-700 hover:bg-cyan-600 text-white font-bold rounded-xl w-full transition-all">
              Return to Lobby
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class DarknetRaceViewComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('mapSvg') mapSvgRef!: ElementRef<SVGElement>;

  router = inject(Router);
  private route  = inject(ActivatedRoute);
  private http   = inject(HttpClient);

  matchId = signal<number>(0);
  matchCode = signal<string>('');
  raceState = signal<RaceState>({ type: '', time_remaining: 900, scores: {}, nodes: [] });
  selectedNode = signal<RaceNode | null>(null);
  acting   = signal(false);
  winner   = signal<string | null>(null);
  log      = signal<string[]>([]);
  prompt   = '';

  private socket$: WebSocketSubject<any> | null = null;

  nodes = computed(() => this.raceState().nodes);

  sortedScores = computed(() =>
    Object.entries(this.raceState().scores)
      .map(([playerId, score]) => ({ playerId: Number(playerId), score }))
      .sort((a, b) => b.score - a.score)
  );

  ngOnInit() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.matchId.set(id);
    this.connectWs(id);
    this.loadMap(id);
  }

  ngAfterViewInit() {
    this.layoutNodes();
  }

  ngOnDestroy() {
    this.socket$?.complete();
  }

  private connectWs(matchId: number) {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.socket$ = webSocket(`${proto}//${location.host}/ws/match/${matchId}`);
    this.socket$.subscribe({
      next: (msg: any) => {
        if (msg.type === 'RACE_STATE') {
          this.raceState.set(msg as RaceState);
          this.layoutNodes();
        } else if (msg.type === 'MATCH_FINISHED') {
          this.winner.set(msg.winner);
        }
      },
      error: () => setTimeout(() => this.connectWs(matchId), 3000),
    });
  }

  private async loadMap(matchId: number) {
    try {
      const data = await firstValueFrom(
        this.http.get<any>(`/api/matches/${matchId}/race/map`, { headers: this.authHeaders() })
      );
      if (data.match_code) this.matchCode.set(data.match_code);
      this.raceState.update(s => ({ ...s, nodes: data.nodes, scores: data.scores, time_remaining: data.time_remaining }));
      this.layoutNodes();
    } catch { /* race not started yet */ }
  }

  copyCode() {
    if (this.matchCode()) navigator.clipboard.writeText(this.matchCode());
  }

  private layoutNodes() {
    const svg = this.mapSvgRef?.nativeElement;
    if (!svg) return;
    const W = svg.clientWidth || 800;
    const H = svg.clientHeight || 500;
    const nodes = this.raceState().nodes;
    if (nodes.length === 0) return;

    // Deterministic layout: arrange in a grid with some jitter
    const cols = Math.ceil(Math.sqrt(nodes.length * (W / H)));
    const cellW = W / cols;
    const cellH = H / Math.ceil(nodes.length / cols);

    const updated = nodes.map((n, i) => ({
      ...n,
      x: (i % cols) * cellW + cellW / 2 + (((i * 17) % 20) - 10),
      y: Math.floor(i / cols) * cellH + cellH / 2 + (((i * 13) % 20) - 10),
    }));
    this.raceState.update(s => ({ ...s, nodes: updated }));
  }

  selectNode(node: RaceNode) {
    this.selectedNode.set(node);
  }

  async infectSelected() {
    const node = this.selectedNode();
    if (!node) return;
    this.acting.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<any>(
          `/api/matches/${this.matchId()}/race/infect`,
          { node_id: node.id, action_prompt: this.prompt || undefined },
          { headers: this.authHeaders() }
        )
      );
      this.addLog(`Infected ${node.id} — ${res.owned ? 'OWNED' : 'failed'} (str ${res.strength})`);
      if (res.node) this.raceState.update(s => ({ ...s, nodes: s.nodes.map(n => n.id === node.id ? { ...n, ...res.node } : n) }));
    } catch (e: any) {
      this.addLog(`Error: ${e?.error?.detail ?? 'infect failed'}`);
    } finally {
      this.acting.set(false);
    }
  }

  async stealSelected() {
    const node = this.selectedNode();
    if (!node || node.owner === null) return;
    this.acting.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<any>(
          `/api/matches/${this.matchId()}/race/steal`,
          { node_id: node.id, action_prompt: this.prompt || undefined },
          { headers: this.authHeaders() }
        )
      );
      this.addLog(`Steal ${node.id} — ${res.flipped ? 'FLIPPED!' : 'resisted'} (str ${res.attack_strength})`);
      if (res.node) this.raceState.update(s => ({ ...s, nodes: s.nodes.map(n => n.id === node.id ? { ...n, ...res.node } : n) }));
    } catch (e: any) {
      this.addLog(`Error: ${e?.error?.detail ?? 'steal failed'}`);
    } finally {
      this.acting.set(false);
    }
  }

  private addLog(msg: string) {
    const t = new Date().toLocaleTimeString('en-US', { hour12: false });
    this.log.update(l => [`[${t}] ${msg}`, ...l].slice(0, 30));
  }

  private authHeaders() {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  playerColor(playerId: number): string {
    return PLAYER_COLORS[playerId % PLAYER_COLORS.length];
  }

  nodeColor(node: RaceNode): string {
    if (node.owner === null) return '#27272a';
    return this.playerColor(node.owner);
  }

  nodeStroke(node: RaceNode): string {
    return node.type === 'corporate' ? '#facc15' : '#52525b';
  }

  formatTime(secs: number): string {
    const s = Math.max(0, secs);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  timerColor(): string {
    const t = this.raceState().time_remaining;
    return t < 120 ? 'text-red-400 animate-pulse' : t < 300 ? 'text-yellow-400' : 'text-green-400';
  }
}
