import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';
import { MatIconModule } from '@angular/material/icon';
import { animate, stagger } from 'motion';

@Component({
  selector: 'app-report-modal',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div class="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <!-- Header -->
        <div class="p-6 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/50">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 bg-indigo-600/20 rounded-xl flex items-center justify-center border border-indigo-500/30">
              <mat-icon class="text-indigo-500">description</mat-icon>
            </div>
            <div>
              <h2 class="text-xl font-bold tracking-tight text-white italic serif">Post-Mortem Tactical Report</h2>
              <p class="text-xs text-zinc-500 font-mono uppercase tracking-widest">Simulation ID: {{ report()?.simulation_id || 'PENDING' }}</p>
            </div>
          </div>
          <button (click)="close()" class="p-2 hover:bg-zinc-800 rounded-full transition-colors">
            <mat-icon class="text-zinc-500">close</mat-icon>
          </button>
        </div>

        <!-- Content -->
        <div class="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
          @if (loading()) {
            <div class="flex flex-col items-center justify-center h-64 space-y-4">
              <div class="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <p class="text-zinc-500 font-mono text-xs animate-pulse">SYNTHESIZING GRC DATA...</p>
            </div>
          } @else if (report()) {
            <!-- Summary Stats -->
            <div class="grid grid-cols-4 gap-4">
              <div class="bg-zinc-800/50 p-4 rounded-xl border border-zinc-800">
                <div class="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">Total Ticks</div>
                <div class="text-2xl font-mono text-white">{{ report().summary.total_ticks }}</div>
              </div>
              <div class="bg-zinc-800/50 p-4 rounded-xl border border-zinc-800">
                <div class="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">Successful Attacks</div>
                <div class="text-2xl font-mono text-red-500">{{ report().summary.successful_attacks }}</div>
              </div>
              <div class="bg-zinc-800/50 p-4 rounded-xl border border-zinc-800">
                <div class="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">Mitigated Threats</div>
                <div class="text-2xl font-mono text-emerald-500">{{ report().summary.mitigated_threats }}</div>
              </div>
              <div class="bg-zinc-800/50 p-4 rounded-xl border border-zinc-800">
                <div class="text-[10px] uppercase tracking-widest text-zinc-500 mb-1">Final Conflict</div>
                <div class="text-2xl font-mono text-indigo-400">{{ report().summary.final_conflict_level }}</div>
              </div>
            </div>

            <!-- GRC Compliance -->
            <div class="bg-indigo-950/20 border border-indigo-500/20 p-6 rounded-2xl">
              <h3 class="text-sm font-bold uppercase tracking-widest text-indigo-400 mb-4 flex items-center gap-2">
                <mat-icon class="scale-75">gavel</mat-icon>
                GRC Compliance Audit
              </h3>
              <div class="grid grid-cols-3 gap-6">
                <div>
                  <div class="text-[10px] text-zinc-500 uppercase mb-1">TIBER-EU Status</div>
                  <div class="text-sm font-medium text-zinc-200">{{ report().grc_compliance.tiber_eu_status }}</div>
                </div>
                <div>
                  <div class="text-[10px] text-zinc-500 uppercase mb-1">DORA Resilience</div>
                  <div class="text-sm font-medium text-zinc-200">{{ report().grc_compliance.dora_resilience_score * 100 }}%</div>
                </div>
                <div>
                  <div class="text-[10px] text-zinc-500 uppercase mb-1">NIST CSF Alignment</div>
                  <div class="flex flex-wrap gap-2 mt-1">
                    @for (item of report().grc_compliance.nist_csf_alignment; track item) {
                      <span class="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 text-[9px] font-bold uppercase rounded border border-indigo-500/20">{{ item }}</span>
                    }
                  </div>
                </div>
              </div>
            </div>

            <!-- Tactical Timeline -->
            <div class="space-y-4">
              <h3 class="text-sm font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
                <mat-icon class="scale-75">history</mat-icon>
                Tactical Timeline (Last 10 Ticks)
              </h3>
              <div class="space-y-2">
                @for (tick of report().tactical_timeline; track tick.tick) {
                  <div class="bg-zinc-800/30 p-4 rounded-xl border border-zinc-800/50 flex items-center justify-between">
                    <div class="flex items-center gap-6">
                      <div class="text-xs font-mono text-zinc-500">TICK #{{ tick.tick }}</div>
                      <div class="text-sm font-medium text-zinc-300">{{ tick.stage }}</div>
                    </div>
                    <div class="flex gap-2">
                      @for (event of tick.events; track $index) {
                        <div class="px-3 py-1 rounded text-[10px] font-bold uppercase" [ngClass]="{
                          'bg-red-500/10 text-red-500 border border-red-500/20': event.type === 'ATTACK',
                          'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20': event.type === 'DEFENSE'
                        }">
                          {{ event.technique }} - {{ event.success ? 'SUCCESS' : 'FAILED' }}
                        </div>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <!-- Footer -->
        <div class="p-6 border-t border-zinc-800 bg-zinc-900/50 flex justify-end gap-4">
          <button (click)="close()" class="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold uppercase tracking-widest rounded-xl transition-all">
            Dismiss
          </button>
          <button class="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-indigo-600/20">
            Export PDF
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .serif { font-family: 'Georgia', serif; }
    .custom-scrollbar::-webkit-scrollbar { width: 4px; }
    .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
    .custom-scrollbar::-webkit-scrollbar-thumb { background: #27272a; border-radius: 2px; }
    .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #3f3f46; }
  `]
})
export class ReportModalComponent implements OnInit {
  private simService = inject(SimulationService);
  
  report = signal<any>(null);
  loading = signal(true);

  ngOnInit() {
    this.fetchReport();
  }

  fetchReport() {
    this.loading.set(true);
    this.simService.getReport().subscribe(data => {
      this.report.set(data);
      this.loading.set(false);
      
      // Animate items
      setTimeout(() => {
        const items = document.querySelectorAll('.tactical-timeline-item');
        if (items.length) {
          animate(items, { opacity: [0, 1], x: [-20, 0] }, { delay: stagger(0.05) });
        }
      }, 100);
    });
  }

  close() {
    this.simService.showReportModal.set(false);
  }
}
