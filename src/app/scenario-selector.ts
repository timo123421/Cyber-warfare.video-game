import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-scenario-selector',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full w-full flex flex-col bg-slate-950 border border-indigo-500/30 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(99,102,241,0.1)]">
      <!-- Header -->
      <div class="px-4 py-3 bg-indigo-950/20 border-b border-indigo-500/20 flex items-center justify-between drag-handle cursor-move">
        <div class="flex items-center gap-2">
          <mat-icon class="text-indigo-500 scale-75">layers</mat-icon>
          <h2 class="text-[11px] font-black uppercase tracking-[0.2em] text-indigo-500">Simulation Tiers</h2>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 p-4 space-y-4">
        @for (tier of tiers; track tier.level) {
          <button 
            (click)="selectTier(tier.level)"
            class="w-full text-left p-3 rounded-lg border transition-all duration-300 group relative overflow-hidden"
            [ngClass]="selectedTier() === tier.level ? 'bg-indigo-500/10 border-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.2)]' : 'bg-zinc-900/50 border-zinc-800 hover:border-indigo-500/50'"
          >
            <div class="flex justify-between items-center mb-1 relative z-10">
              <span class="text-[10px] font-black uppercase tracking-widest" [ngClass]="selectedTier() === tier.level ? 'text-indigo-400' : 'text-zinc-500'">Tier {{ tier.level }}</span>
              @if (selectedTier() === tier.level) {
                <mat-icon class="text-indigo-500 scale-75">check_circle</mat-icon>
              }
            </div>
            <div class="text-xs font-bold text-zinc-200 mb-1 relative z-10">{{ tier.name }}</div>
            <div class="text-[9px] text-zinc-500 leading-tight relative z-10">{{ tier.description }}</div>
            
            <!-- Hover/Active Background Effect -->
            <div class="absolute inset-0 bg-gradient-to-r from-indigo-500/0 via-indigo-500/5 to-indigo-500/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
          </button>
        }
      </div>

      <!-- Footer -->
      <div class="px-4 py-3 bg-indigo-950/10 border-t border-indigo-500/10">
        <button 
          (click)="startSimulation()"
          class="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded transition-all active:scale-95 shadow-lg shadow-indigo-600/20"
        >
          Initialize Simulation
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
  `]
})
export class ScenarioSelectorComponent {
  private simService = inject(SimulationService);
  selectedTier = signal<number>(1);

  tiers = [
    { 
      level: 1, 
      name: 'SME (Flat Network)', 
      description: 'Commodity ransomware, flat topology, basic firewalling. < 50 nodes.' 
    },
    { 
      level: 2, 
      name: 'Global Enterprise', 
      description: 'Zero-Trust, multi-forest AD, hybrid cloud, XDR stack. 500+ nodes.' 
    },
    { 
      level: 3, 
      name: 'Nation-State', 
      description: 'Critical infrastructure, BGP peers, SATCOM, PQC encryption.' 
    }
  ];

  selectTier(level: number) {
    this.selectedTier.set(level);
  }

  startSimulation() {
    const tier = this.selectedTier();
    const token = localStorage.getItem('cybertwin_token');
    if (!token) return;

    this.simService.addLog('SYSTEM', `Initializing Tier ${tier} digital twin...`, 'SYSTEM', 'info');
    
    inject(HttpClient).post('/simulate/start', {}, {
      params: { tier },
      headers: { 'Authorization': `Bearer ${token}` }
    }).subscribe({
      next: () => {
        this.simService.generateScenario(tier === 1 ? 'corporate' : (tier === 2 ? 'bank' : 'refinery'));
        this.simService.addLog('SYSTEM', `Simulation Tier ${tier} active.`, 'SYSTEM', 'success');
      },
      error: (err) => {
        console.error('Failed to start simulation:', err);
        this.simService.addLog('SYSTEM', `Failed to initialize Tier ${tier}.`, 'ERROR', 'critical');
      }
    });
  }
}
