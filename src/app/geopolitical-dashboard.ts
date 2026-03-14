import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-geopolitical-dashboard',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full w-full flex flex-col bg-slate-950 border border-amber-500/30 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(245,158,11,0.1)]">
      <!-- Header -->
      <div class="px-4 py-3 bg-amber-950/20 border-b border-amber-500/20 flex items-center justify-between drag-handle cursor-move">
        <div class="flex items-center gap-2">
          <mat-icon class="text-amber-500 scale-75">public</mat-icon>
          <h2 class="text-[11px] font-black uppercase tracking-[0.2em] text-amber-500">Geopolitical Arbitration</h2>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[9px] font-mono text-amber-500/70 uppercase tracking-widest">{{ conflictLevel() }}</span>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-4 space-y-6">
        <!-- Conflict Level Indicator -->
        <div class="space-y-2">
          <div class="flex justify-between items-end">
            <span class="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Escalation State</span>
            <span class="text-xs font-bold" [ngClass]="getConflictColor()">{{ conflictLevel() }}</span>
          </div>
          <div class="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden flex">
            <div class="h-full transition-all duration-1000" [style.width.%]="getConflictProgress()" [ngClass]="getConflictBg()"></div>
          </div>
        </div>

        <!-- TIBER-EU Phase -->
        <div class="p-3 bg-zinc-900/50 border border-zinc-800 rounded-lg">
          <div class="text-[9px] font-mono text-zinc-500 uppercase mb-2">TIBER-EU Framework Phase</div>
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full border-2 border-amber-500/30 flex items-center justify-center text-amber-500 font-bold text-xs">
              {{ tiberPhase().charAt(0) }}
            </div>
            <div>
              <div class="text-xs font-bold text-zinc-200">{{ tiberPhase() }}</div>
              <div class="text-[9px] text-zinc-500 uppercase tracking-tighter">Arbitration Active</div>
            </div>
          </div>
        </div>

        <!-- GRC Impact -->
        <div>
          <h3 class="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3 flex items-center gap-2">
            <span class="w-1 h-1 bg-amber-500 rounded-full"></span>
            Compliance & GRC
          </h3>
          <div class="space-y-2">
            <div class="flex justify-between items-center p-2 bg-rose-500/5 border border-rose-500/10 rounded">
              <span class="text-[10px] text-rose-400 font-mono">Simulated Fines (USD)</span>
              <span class="text-xs font-bold text-rose-500">{{ grcFines() | currency:'USD':'symbol':'1.2-2' }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (framework of violatedFrameworks(); track framework) {
                <span class="px-2 py-1 bg-zinc-800 text-[9px] text-zinc-400 rounded border border-zinc-700">{{ framework }}</span>
              } @empty {
                <span class="px-2 py-1 bg-zinc-800 text-[9px] text-zinc-400 rounded border border-zinc-700">NIST CSF 2.0</span>
                <span class="px-2 py-1 bg-zinc-800 text-[9px] text-zinc-400 rounded border border-zinc-700">GDPR</span>
                <span class="px-2 py-1 bg-zinc-800 text-[9px] text-zinc-400 rounded border border-zinc-700">DORA</span>
              }
            </div>
          </div>
        </div>

        <!-- Geopolitical Injects -->
        <div>
          <h3 class="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3 flex items-center gap-2">
            <span class="w-1 h-1 bg-amber-500 rounded-full"></span>
            Strategic Injects
          </h3>
          <div class="space-y-2">
            @for (inject of injects(); track inject.timestamp) {
              <div class="text-[10px] font-mono p-2 bg-amber-500/5 border-l-2 border-amber-500 rounded-r">
                <div class="text-amber-500/50 text-[8px] mb-1">{{ inject.timestamp | date:'HH:mm:ss' }}</div>
                <div class="text-zinc-300">{{ inject.message }}</div>
              </div>
            } @empty {
              <div class="text-[10px] font-mono text-zinc-600 italic">No active strategic injects...</div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
  `]
})
export class GeopoliticalDashboardComponent {
  private simService = inject(SimulationService);

  conflictLevel = this.simService.conflictLevel;
  tiberPhase = this.simService.tiberPhase;
  grcFines = this.simService.grcFines;
  violatedFrameworks = this.simService.violatedFrameworks;
  injects = this.simService.activeInjects;

  getConflictColor() {
    const level = this.conflictLevel();
    if (level === 'Total War') return 'text-rose-500';
    if (level === 'Gray Zone') return 'text-amber-500';
    return 'text-emerald-500';
  }

  getConflictBg() {
    const level = this.conflictLevel();
    if (level === 'Total War') return 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]';
    if (level === 'Gray Zone') return 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]';
    return 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]';
  }

  getConflictProgress() {
    const level = this.conflictLevel();
    if (level === 'Total War') return 100;
    if (level === 'Gray Zone') return 60;
    return 20;
  }
}
