import { Component, inject, signal, OnInit, OnDestroy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

interface GridCell {
  x: number;
  y: number;
  nodeType: string | null;
}

interface PaletteItem {
  key: string;
  label: string;
  icon: string;
  color: string;
  desc: string;
}

const PALETTE: PaletteItem[] = [
  { key: 'firewall',          label: 'Firewall',         icon: 'security',      color: 'text-blue-400',   desc: 'Blocks direct attack vectors' },
  { key: 'honeypot',          label: 'Honeypot',         icon: 'pest_control',  color: 'text-yellow-400', desc: 'Traps and exposes attacker IP' },
  { key: 'ice_tripwire',      label: 'ICE Tripwire',     icon: 'sensors',       color: 'text-orange-400', desc: 'Alerts on any scan' },
  { key: 'ice_blackhole',     label: 'ICE Blackhole',    icon: 'block',         color: 'text-red-400',    desc: 'Traps attacker in infinite loop' },
  { key: 'ice_counter_trace', label: 'ICE Counter-Trace',icon: 'track_changes', color: 'text-purple-400', desc: 'Reverses trace timer onto attacker' },
];

const GRID_COLS = 8;
const GRID_ROWS = 6;
const BUILD_SECONDS = 60;

@Component({
  selector: 'app-siege-builder',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col">

      <!-- Header -->
      <header class="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4">
        <span class="text-cyan-400 font-bold tracking-widest text-sm">NETWORK BUILDER — DEFENDER PHASE</span>
        <span class="ml-auto flex items-center gap-2">
          <mat-icon [class]="timerColor()" class="text-base">timer</mat-icon>
          <span [class]="timerColor()" class="font-bold text-lg">{{ timeLeft() }}s</span>
        </span>
      </header>

      <div class="flex flex-1 gap-4 p-4 overflow-hidden">

        <!-- Palette -->
        <div class="w-52 flex flex-col gap-2">
          <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">Place Nodes</p>
          @for (item of palette; track item.key) {
            <button
              (click)="selectPalette(item.key)"
              [disabled]="!buildActive()"
              [class]="paletteClass(item)"
              class="text-left p-3 border rounded-xl transition-all disabled:opacity-40">
              <div class="flex items-center gap-2 mb-1">
                <mat-icon [class]="item.color" class="text-base">{{ item.icon }}</mat-icon>
                <span class="font-bold text-sm text-white">{{ item.label }}</span>
              </div>
              <p class="text-zinc-600 text-xs">{{ item.desc }}</p>
            </button>
          }

          <div class="mt-auto border border-zinc-800 rounded-xl p-3">
            <p class="text-xs text-zinc-500 mb-2">Placements: {{ placements().length }}</p>
            @if (!buildActive()) {
              <p class="text-red-400 text-xs font-bold">Build phase ended</p>
            }
          </div>
        </div>

        <!-- Grid -->
        <div class="flex-1 flex flex-col gap-2">
          <p class="text-xs text-zinc-500 uppercase tracking-widest mb-1">
            {{ selectedTool() ? 'Click to place: ' + selectedTool() : 'Select a node from the palette' }}
          </p>

          <div
            class="grid gap-1 flex-1"
            [style.grid-template-columns]="'repeat(' + cols + ', 1fr)'"
            [style.grid-template-rows]="'repeat(' + rows + ', 1fr)'">
            @for (cell of grid; track cell.x + '-' + cell.y) {
              <button
                (click)="placeNode(cell)"
                [disabled]="!buildActive() || !selectedTool()"
                [class]="cellClass(cell)"
                class="border rounded-lg flex items-center justify-center transition-all disabled:cursor-not-allowed aspect-square text-xs">
                @if (cell.nodeType) {
                  <mat-icon [class]="nodeColor(cell.nodeType)" class="text-base">
                    {{ nodeIcon(cell.nodeType) }}
                  </mat-icon>
                }
              </button>
            }
          </div>

          <!-- Status messages -->
          @for (msg of statusLog(); track msg) {
            <p class="text-xs text-green-400 font-mono">{{ msg }}</p>
          }
        </div>
      </div>
    </div>
  `,
})
export class SiegeBuilderComponent implements OnInit, OnDestroy {
  @Input() matchId!: number;

  private http = inject(HttpClient);

  palette = PALETTE;
  cols = GRID_COLS;
  rows = GRID_ROWS;

  selectedTool = signal<string | null>(null);
  buildActive  = signal(true);
  timeLeft     = signal(BUILD_SECONDS);
  placements   = signal<{ nodeType: string; x: number; y: number }[]>([]);
  statusLog    = signal<string[]>([]);

  grid: GridCell[] = Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => ({
    x: i % GRID_COLS,
    y: Math.floor(i / GRID_COLS),
    nodeType: null,
  }));

  private _timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this._timer = setInterval(() => {
      const t = this.timeLeft() - 1;
      this.timeLeft.set(t);
      if (t <= 0) {
        this.buildActive.set(false);
        if (this._timer) clearInterval(this._timer);
      }
    }, 1000);
  }

  ngOnDestroy() {
    if (this._timer) clearInterval(this._timer);
  }

  selectPalette(key: string) {
    this.selectedTool.set(this.selectedTool() === key ? null : key);
  }

  async placeNode(cell: GridCell) {
    const tool = this.selectedTool();
    if (!tool || !this.buildActive()) return;

    // Update grid visually
    cell.nodeType = tool;

    try {
      await firstValueFrom(
        this.http.post(
          `/api/matches/${this.matchId}/build/place`,
          { node_type: tool, position: { x: cell.x, y: cell.y } },
          { headers: this.authHeaders() }
        )
      );
      this.placements.update(p => [...p, { nodeType: tool, x: cell.x, y: cell.y }]);
      this.statusLog.update(l => [`[${new Date().toLocaleTimeString()}] Placed ${tool} at (${cell.x},${cell.y})`, ...l].slice(0, 8));
    } catch {
      cell.nodeType = null;
      this.statusLog.update(l => ['Error placing node — reverting', ...l].slice(0, 8));
    }
  }

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  timerColor(): string {
    const t = this.timeLeft();
    return t > 30 ? 'text-green-400' : t > 10 ? 'text-yellow-400' : 'text-red-400 animate-pulse';
  }

  paletteClass(item: PaletteItem): string {
    return this.selectedTool() === item.key
      ? 'border-cyan-500 bg-cyan-900/20'
      : 'border-zinc-800 bg-zinc-900 hover:border-zinc-600';
  }

  cellClass(cell: GridCell): string {
    if (cell.nodeType) return 'border-zinc-600 bg-zinc-800/80';
    const sel = this.selectedTool();
    return sel && this.buildActive()
      ? 'border-zinc-700 bg-zinc-900 hover:border-cyan-600 hover:bg-cyan-900/10'
      : 'border-zinc-800 bg-zinc-950';
  }

  nodeColor(nodeType: string): string {
    const item = PALETTE.find(p => p.key === nodeType);
    return item?.color ?? 'text-zinc-400';
  }

  nodeIcon(nodeType: string): string {
    const item = PALETTE.find(p => p.key === nodeType);
    return item?.icon ?? 'help';
  }
}
