import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-widget-red-team-c2',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full w-full flex flex-col bg-slate-950 border border-rose-500/30 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(244,63,94,0.1)]">
      <!-- Header -->
      <div class="px-4 py-3 bg-rose-950/20 border-b border-rose-500/20 flex items-center justify-between drag-handle cursor-move">
        <div class="flex items-center gap-2">
          <mat-icon class="text-rose-500 scale-75">terminal</mat-icon>
          <h2 class="text-[11px] font-black uppercase tracking-[0.2em] text-rose-500">Red Team C2 Command</h2>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-2 h-2 bg-rose-500 rounded-full animate-pulse"></div>
          <span class="text-[9px] font-mono text-rose-500/70 uppercase tracking-widest">Active Campaign</span>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-4 space-y-6">
        <!-- Campaigns Section -->
        <div>
          <h3 class="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3 flex items-center gap-2">
            <span class="w-1 h-1 bg-rose-500 rounded-full"></span>
            Active Campaigns
          </h3>
          <div class="space-y-3">
            @for (camp of simService.redTeamCampaigns(); track camp.id) {
              <div class="p-3 bg-rose-500/5 border border-rose-500/10 rounded-lg group hover:border-rose-500/30 transition-all">
                <div class="flex justify-between items-start mb-2">
                  <span class="text-xs font-bold text-rose-400">{{ camp.name }}</span>
                  <span class="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500 uppercase font-bold">{{ camp.status }}</span>
                </div>
                <div class="grid grid-cols-2 gap-2 text-[10px] font-mono">
                  <div class="text-zinc-500">PHASE: <span class="text-rose-300/70">{{ camp.phase }}</span></div>
                  <div class="text-zinc-500">STEALTH: <span class="text-rose-300/70 uppercase">{{ camp.stealthLevel }}</span></div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- C2 Nodes Section -->
        <div>
          <h3 class="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3 flex items-center gap-2">
            <span class="w-1 h-1 bg-rose-500 rounded-full"></span>
            C2 Infrastructure
          </h3>
          <div class="grid grid-cols-1 gap-2">
            @for (node of simService.c2Nodes(); track node.id) {
              <div class="flex items-center justify-between p-2 bg-zinc-900/50 border border-zinc-800 rounded-lg">
                <div class="flex items-center gap-3">
                  <div class="w-8 h-8 rounded bg-rose-500/10 flex items-center justify-center border border-rose-500/20">
                    <mat-icon class="text-rose-500 scale-75">dns</mat-icon>
                  </div>
                  <div>
                    <div class="text-[10px] font-bold text-zinc-300">{{ node.label }}</div>
                    <div class="text-[9px] font-mono text-zinc-600">{{ node.ip }}</div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="text-[9px] font-mono text-rose-500">{{ node.connectedAgents }} AGENTS</div>
                  <div class="text-[8px] font-mono text-emerald-500 uppercase">Online</div>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Red Team Telemetry -->
        <div>
          <h3 class="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3 flex items-center gap-2">
            <span class="w-1 h-1 bg-rose-500 rounded-full"></span>
            RT Telemetry Feed
          </h3>
          <div class="space-y-1.5 font-mono text-[9px]">
            @for (log of redLogs(); track log.timestamp) {
              <div class="flex gap-2 text-rose-300/60">
                <span class="text-zinc-700">[{{ log.timestamp | date:'HH:mm:ss' }}]</span>
                <span class="text-rose-500/80">>></span>
                <span class="flex-1">{{ log.message }}</span>
              </div>
            }
          </div>
        </div>
      </div>

      <!-- Footer Stats -->
      <div class="px-4 py-2 bg-rose-950/10 border-t border-rose-500/10 flex items-center justify-between">
        <span class="text-[8px] font-mono text-zinc-600 uppercase tracking-widest italic">Campaign Persistence: 88%</span>
        <div class="flex gap-1">
          <div class="w-1 h-1 bg-rose-500 rounded-full"></div>
          <div class="w-1 h-1 bg-rose-500 rounded-full opacity-50"></div>
          <div class="w-1 h-1 bg-rose-500 rounded-full opacity-20"></div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
    ::-webkit-scrollbar { width: 3px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(244, 63, 94, 0.2); border-radius: 2px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(244, 63, 94, 0.4); }
  `]
})
export class WidgetRedTeamC2Component {
  simService = inject(SimulationService);

  redLogs = () => this.simService.logs().filter(l => l.source === 'RED').slice(0, 10);
}
