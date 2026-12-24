import { Component, inject, signal, computed, Output, EventEmitter, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CyberdeckService, DeckProgram, OperatorState } from './cyberdeck.service';
import { SimulationService } from './simulation.service';
import { SoundService } from './sound.service';

@Component({
  selector: 'app-cyberdeck-hud',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    @if (op(); as o) {
      <div class="bg-zinc-950/95 border border-cyan-900/60 rounded-xl p-2.5 font-mono text-xs flex flex-col gap-2 shadow-[0_0_20px_rgba(6,182,212,0.12)]">
        <!-- Top Telemetry Row: Position, Trace, Credits, Actions -->
        <div class="flex flex-wrap items-center gap-2">
          <span class="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-700/60 text-cyan-300 font-bold text-[11px] flex items-center gap-1">
            <mat-icon class="text-xs scale-75">my_location</mat-icon>
            {{ o.callsign }} &#64; {{ o.node_id }}
          </span>

          <!-- Trace Meter -->
          <div class="flex items-center gap-1.5 flex-1 min-w-[130px]">
            <span class="text-[10px] uppercase tracking-wider" [class]="traceTextClass(o.trace)">TRACE</span>
            <div class="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden border border-zinc-700/60">
              <div class="h-full transition-all duration-300"
                   [style.width.%]="o.trace"
                   [class]="traceBarClass(o.trace)"></div>
            </div>
            <span class="text-[11px] font-bold tabular-nums" [class]="traceTextClass(o.trace)">
              {{ o.trace | number:'1.0-0' }}%
            </span>
          </div>

          @if (o.mask_turns > 0) {
            <span class="px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-500/60 text-indigo-300 text-[10px] font-bold">
              MASK {{ o.mask_turns }}t
            </span>
          }

          <!-- Unbanked Loot + Jackout -->
          <span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-700/50 text-amber-300 text-[11px] font-bold"
                title="Unbanked Dark-Web Credits — Run /jackout before 100% Trace to keep!">
            ⚡ {{ o.unbanked_credits }}
          </span>

          @if (o.team === 'blue' || o.team === 'purple') {
            <button (click)="runCmd('/hunt')" [disabled]="busy()"
                    title="Sweep next dark subnet to reveal systems & detect Red Team implants"
                    class="px-2 py-0.5 rounded bg-sky-800 hover:bg-sky-700 border border-sky-400/70 text-white text-[10px] font-bold disabled:opacity-35 transition">
              🔍 Hunt
            </button>
            <button (click)="runCmd('/eradicate')" [disabled]="busy()"
                    title="Evict Red Team implant, sever forward pivot & harden compromised host"
                    class="px-2 py-0.5 rounded bg-rose-800 hover:bg-rose-700 border border-rose-400/70 text-white text-[10px] font-bold disabled:opacity-35 transition">
              🧼 Eradicate
            </button>
          }

          <button (click)="runCmd('/rollback')" [disabled]="busy() || o.rollback_charges <= 0"
                  title="Emergency Rewind to Entry a0 (-40% Trace & clears malware)"
                  class="px-2 py-0.5 rounded bg-amber-900/50 hover:bg-amber-800/70 border border-amber-600/60 text-amber-200 text-[10px] font-bold disabled:opacity-35 transition">
            ↺ Rollback ({{ o.rollback_charges }})
          </button>

          <button (click)="runCmd('/jackout')" [disabled]="busy()"
                  title="Safely disconnect, bank all siphoned Credits, and reset Trace to 0%"
                  class="px-2.5 py-0.5 rounded bg-emerald-800 hover:bg-emerald-700 border border-emerald-500/60 text-white text-[10px] font-bold transition">
            ⏏ JACK OUT
          </button>
        </div>

        <!-- Slices Processing Power Bar -->
        <div class="flex items-center gap-2">
          <span class="text-[10px] text-zinc-400 uppercase tracking-wider shrink-0">
            Slices {{ usedSlices(o) }}/{{ usableSlices(o) }}
          </span>
          <div class="flex gap-1 flex-1">
            @for (bar of sliceBars(o); track bar.idx) {
              <div class="h-2 flex-1 rounded-sm transition-all"
                   [class]="bar.state === 'poisoned' ? 'bg-purple-500 animate-pulse' : bar.state === 'used' ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]' : 'bg-zinc-800 border border-zinc-700'">
              </div>
            }
          </div>
          @if (o.poisoned_slices > 0) {
            <button (click)="runCmd('/purge')" [disabled]="busy()"
                    class="px-2 py-0.5 rounded bg-purple-900/80 hover:bg-purple-800 border border-purple-500 text-purple-200 text-[10px] font-bold animate-pulse">
              ☠ PURGE ({{ o.poisoned_slices }})
            </button>
          }
        </div>

        <!-- 5 Equipped Holographic Program Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          @for (prog of equippedCards(o); track prog.key) {
            <div class="rounded-lg border p-1.5 bg-zinc-900/90 flex flex-col gap-1 transition hover:brightness-110"
                 [style.border-color]="prog.color + '66'">
              <button (click)="castProgram(prog)" [disabled]="busy()"
                      [title]="prog.summary + ' (Target: ' + activeTarget() + ')'"
                      class="flex items-center gap-1 text-left w-full group disabled:opacity-40">
                <mat-icon class="text-sm shrink-0" [style.color]="prog.color">{{ prog.icon }}</mat-icon>
                <div class="min-w-0 flex-1">
                  <div class="text-[11px] font-bold text-white truncate group-hover:text-cyan-300">{{ prog.name }}</div>
                  <div class="text-[9px] text-zinc-500">v{{ o.program_levels[prog.key] || 1 }} · {{ prog.command }}</div>
                </div>
              </button>

              @if (prog.uses_slices) {
                <div class="flex items-center justify-between bg-zinc-950/80 rounded px-1 py-0.5 border border-zinc-800">
                  <button (click)="adjustSlice(o, prog.key, -1)" [disabled]="busy() || (o.allocated_slices[prog.key] || 0) <= 0"
                          class="w-4 h-4 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold disabled:opacity-30">-</button>
                  <span class="text-[10px] font-bold" [style.color]="prog.color">
                    {{ o.allocated_slices[prog.key] || 0 }} SL
                  </span>
                  <button (click)="adjustSlice(o, prog.key, 1)" [disabled]="busy()"
                          class="w-4 h-4 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold disabled:opacity-30">+</button>
                </div>
              } @else {
                <div class="text-[9px] text-center text-zinc-500 py-0.5 bg-zinc-950/60 rounded border border-zinc-800/80">
                  INSTANT
                </div>
              }
            </div>
          }
        </div>

        @if (statusToast()) {
          <div class="text-[11px] px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-cyan-200 truncate">
            ▸ {{ statusToast() }}
          </div>
        }
      </div>
    }
  `,
})
export class CyberdeckHudComponent {
  @Input() matchId!: number;
  @Output() commandExecuted = new EventEmitter<any>();

  deckSvc = inject(CyberdeckService);
  simSvc = inject(SimulationService);
  sound = inject(SoundService);

  busy = signal(false);
  statusToast = signal<string>('');

  op = computed<OperatorState | null>(() => this.deckSvc.liveOperator());

  activeTarget(): string {
    return this.simSvc.selectedNodeId() || this.op()?.node_id || 'a0';
  }

  usableSlices(o: OperatorState): number {
    return Math.max(1, o.max_slices - (o.poisoned_slices || 0));
  }

  usedSlices(o: OperatorState): number {
    return Object.values(o.allocated_slices || {}).reduce((a, b) => a + (b || 0), 0);
  }

  sliceBars(o: OperatorState): { idx: number; state: 'used' | 'free' | 'poisoned' }[] {
    const used = this.usedSlices(o);
    const poisoned = o.poisoned_slices || 0;
    const usable = Math.max(0, o.max_slices - poisoned);
    return Array.from({ length: o.max_slices }, (_, i) => {
      if (i >= usable) return { idx: i, state: 'poisoned' };
      return { idx: i, state: i < used ? 'used' : 'free' };
    });
  }

  equippedCards(o: OperatorState): DeckProgram[] {
    const catalog = this.deckSvc.snapshot()?.programs ?? [];
    const byKey = new Map(catalog.map(p => [p.key, p]));
    return (o.equipped_programs || []).map(k => byKey.get(k) ?? {
      key: k,
      name: k.toUpperCase(),
      command: `/${k}`,
      category: 'utility',
      icon: 'terminal',
      color: '#38bdf8',
      uses_slices: k !== 'rollback' && k !== 'purge',
      summary: `Execute /${k}`,
      alignment_hint: 'grey',
      level: o.program_levels?.[k] ?? 1,
      owned: true,
      equipped: true,
      maxed: false,
      next_cost: 0,
      can_afford: false,
    });
  }

  traceBarClass(t: number): string {
    if (t >= 75) return 'bg-red-500 animate-pulse shadow-[0_0_10px_#ef4444]';
    if (t >= 45) return 'bg-amber-400';
    return 'bg-cyan-400';
  }

  traceTextClass(t: number): string {
    if (t >= 75) return 'text-red-400 animate-pulse';
    if (t >= 45) return 'text-amber-300';
    return 'text-cyan-300';
  }

  async adjustSlice(o: OperatorState, progKey: string, delta: number) {
    const next = Math.max(0, Math.min(o.max_slices, (o.allocated_slices[progKey] || 0) + delta));
    await this.runCmd(`/slice ${progKey} ${next}`);
  }

  async castProgram(prog: DeckProgram) {
    if (prog.key === 'cloak') {
      const curr = this.op()?.allocated_slices?.['cloak'] ?? 0;
      await this.runCmd(`/slice cloak ${curr >= 4 ? 2 : curr + 1}`);
      return;
    }
    const target = this.activeTarget();
    const cmd = ['mask', 'purge', 'rollback'].includes(prog.key)
      ? prog.command
      : `${prog.command} ${target}`;
    await this.runCmd(cmd, target);
  }

  async runCmd(cmd: string, targetNodeId?: string) {
    const mid = this.matchId || this.deckSvc.activeMatchId();
    if (!mid || this.busy()) return;
    this.busy.set(true);
    try {
      const res = await this.deckSvc.executeCommand(mid, cmd, targetNodeId ?? this.simSvc.selectedNodeId());
      this.sound.playSfx(res.sfx);
      this.statusToast.set(res.summary ?? cmd);
      if (res.source_node_id && res.target_node_id && res.source_node_id !== res.target_node_id) {
        this.simSvc.triggerPacketFlow(res.source_node_id, res.target_node_id, res.flow_type || 'scan', `/${res.command}`, res.flow_status || 'allowed');
      }
      if (res.level) {
        this.simSvc.applyGeneratedLevel(res.level);
      } else if (res.netrun_state?.level) {
        this.simSvc.applyGeneratedLevel(res.netrun_state.level);
      }
      this.commandExecuted.emit(res);
    } catch (e: any) {
      this.sound.playError();
      this.statusToast.set(e?.error?.detail ?? 'Command failed');
    } finally {
      this.busy.set(false);
    }
  }
}
