import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <aside class="col-span-2 bg-slate-900 border-r border-slate-800 flex flex-col h-full overflow-hidden">
      <!-- Header -->
      <div class="p-6 border-b border-slate-800">
        <div class="flex items-center gap-3 mb-1">
          <div class="w-8 h-8 bg-blue-500/20 border border-blue-500/50 rounded flex items-center justify-center">
            <span class="text-blue-400 text-xs font-bold">CT</span>
          </div>
          <h2 class="text-sm font-bold text-slate-100 tracking-tight">CYBER TWIN</h2>
        </div>
        <p class="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Digital Twin V1.0</p>
      </div>

      <!-- Controls -->
      <div class="flex-1 overflow-y-auto p-4 space-y-6">
        <!-- Simulation Controls -->
        <section>
          <h3 class="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-4 px-2">Simulation Controls</h3>
          <div class="space-y-2">
            <button 
              (click)="simService.startSimulation()"
              class="w-full flex items-center gap-3 px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400 hover:bg-emerald-500/20 transition-all group"
            >
              <span class="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
              <span class="text-xs font-bold uppercase tracking-wider">Start Tick Loop</span>
            </button>
            <button 
              (click)="simService.stopSimulation()"
              class="w-full flex items-center gap-3 px-4 py-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-400 hover:bg-rose-500/20 transition-all"
            >
              <span class="w-2 h-2 bg-rose-500 rounded-full"></span>
              <span class="text-xs font-bold uppercase tracking-wider">Halt Simulation</span>
            </button>
            <button 
              (click)="simService.showReportModal.set(true)"
              class="w-full flex items-center gap-3 px-4 py-3 bg-indigo-500/10 border border-indigo-500/30 rounded-lg text-indigo-400 hover:bg-indigo-500/20 transition-all"
            >
              <span class="w-2 h-2 bg-indigo-500 rounded-full"></span>
              <span class="text-xs font-bold uppercase tracking-wider">Post-Mortem Report</span>
            </button>
          </div>
        </section>

        <!-- Team Toggles -->
        <section>
          <h3 class="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-4 px-2">Agent Orchestration</h3>
          <div class="grid grid-cols-2 gap-2">
            <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg text-center">
              <p class="text-[9px] font-mono text-rose-500 uppercase mb-1">Red Team</p>
              <p class="text-xs font-bold text-slate-300">ACTIVE</p>
            </div>
            <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg text-center">
              <p class="text-[9px] font-mono text-blue-400 uppercase mb-1">Blue Team</p>
              <p class="text-xs font-bold text-slate-300">OAADF</p>
            </div>
          </div>
        </section>

        <!-- Scenarios -->
        <section>
          <h3 class="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-4 px-2">Scenario Templates</h3>
          <div class="space-y-2">
            <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg hover:border-slate-700 cursor-pointer transition-colors">
              <p class="text-xs font-bold text-slate-300">Oil Refinery (OT/ICS)</p>
              <p class="text-[9px] font-mono text-slate-600 mt-1">12 Nodes | Air-Gapped</p>
            </div>
            <div class="p-3 bg-slate-950 border border-slate-800 rounded-lg hover:border-slate-700 cursor-pointer transition-colors">
              <p class="text-xs font-bold text-slate-300">Financial Hub (AD)</p>
              <p class="text-[9px] font-mono text-slate-600 mt-1">45 Nodes | PQC Enabled</p>
            </div>
          </div>
        </section>
      </div>

      <!-- Footer -->
      <div class="p-4 bg-slate-950 border-t border-slate-800">
        <div class="flex items-center justify-between">
          <span class="text-[9px] font-mono text-slate-600">SYSTEM STATUS</span>
          <span class="text-[9px] font-mono text-emerald-500">OPERATIONAL</span>
        </div>
      </div>
    </aside>
  `
})
export class SidebarComponent {
  simService = inject(SimulationService);
}
