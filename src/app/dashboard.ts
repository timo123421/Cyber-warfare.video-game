import { Component, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SimulationService, ScenarioType } from './simulation.service';
import { MatIconModule } from '@angular/material/icon';
import { NodeInspectorComponent } from './node-inspector';
import { WorkspaceManagerComponent } from './workspace-manager';
import { ReportModalComponent } from './report-modal';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, MatIconModule, FormsModule, WorkspaceManagerComponent, ReportModalComponent, NodeInspectorComponent],
  template: `
    <div class="flex flex-col h-screen bg-slate-950 text-zinc-100 font-sans overflow-hidden">
      <!-- Header -->
      <header class="h-16 border-b border-zinc-800 flex items-center justify-between px-6 bg-zinc-900/90 backdrop-blur-md z-20">
        <div class="flex items-center gap-4">
          <div class="w-10 h-10 bg-indigo-600 flex items-center justify-center rounded-lg shadow-[0_0_15px_rgba(79,70,229,0.4)]">
            <mat-icon class="text-white">security</mat-icon>
          </div>
          <div>
            <h1 class="text-lg font-black tracking-[0.3em] uppercase text-white">CyberTwin <span class="text-indigo-500">Apex</span></h1>
            <p class="text-[10px] text-zinc-500 font-mono uppercase tracking-widest">Autonomous Digital Twin Orchestrator</p>
          </div>
        </div>

        <!-- Scenario Selector -->
        <div class="flex items-center gap-6 bg-zinc-800/50 border border-zinc-700 px-4 py-2 rounded-xl">
          <div class="flex items-center gap-3">
            <mat-icon class="text-zinc-500 scale-75">hub</mat-icon>
            <select 
              [ngModel]="simService.currentScenario()" 
              (ngModelChange)="onScenarioChange($event)"
              class="bg-transparent text-[11px] font-mono uppercase tracking-widest outline-none border-none cursor-pointer text-zinc-300"
            >
              <option value="corporate">Corporate HQ</option>
              <option value="refinery">Oil Refinery (OT/ICS)</option>
              <option value="bank">Financial Institution</option>
              <option value="airport">International Airport</option>
            </select>
          </div>
          
          <div class="h-4 w-[1px] bg-zinc-700"></div>

          <div class="flex items-center gap-4">
            <button (click)="onRegenerate()" class="px-4 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all shadow-lg active:scale-95">
              Re-Sync Topology
            </button>
          </div>
        </div>
        
        <div class="flex items-center gap-4">
          <button 
            (click)="simService.showReportModal.set(true)"
            class="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold uppercase tracking-widest rounded-lg border border-zinc-700 transition-all"
          >
            <mat-icon class="scale-75">assessment</mat-icon>
            Post-Mortem Report
          </button>

          <div class="flex gap-2">
            <button 
              (click)="simService.runSimulationStep()"
              [disabled]="simService.isSimulating() || simService.isAutoRunning()"
              class="px-5 py-2 bg-zinc-800 text-zinc-300 text-[10px] font-bold uppercase tracking-widest hover:bg-zinc-700 disabled:opacity-50 transition-all rounded-lg border border-zinc-700"
            >
              {{ simService.isSimulating() ? 'Processing...' : 'Manual Cycle' }}
            </button>
            <button 
              (click)="simService.toggleAutoSimulation()"
              class="px-5 py-2 text-[10px] font-bold uppercase tracking-widest transition-all rounded-lg border"
              [ngClass]="{
                'bg-red-900/20 text-red-500 border-red-900/50 hover:bg-red-900/30': simService.isAutoRunning(),
                'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-700': !simService.isAutoRunning()
              }"
            >
              {{ simService.isAutoRunning() ? 'Stop Auto' : 'Start Auto' }}
            </button>
          </div>
          
          <div class="h-8 w-[1px] bg-zinc-800"></div>
        </div>
      </header>

      <!-- Main Content -->
      <main class="flex-1 overflow-hidden relative">
        <app-workspace-manager></app-workspace-manager>
        <app-node-inspector></app-node-inspector>
      </main>

      <!-- Report Modal -->
      @if (simService.showReportModal()) {
        <app-report-modal></app-report-modal>
      }
    </div>
  `,
  styles: [`
    :host { display: block; height: 100vh; }
    ::-webkit-scrollbar { width: 4px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: #3f3f46; border-radius: 2px; }
    ::-webkit-scrollbar-thumb:hover { background: #52525b; }
  `]
})
export class DashboardComponent {
  simService = inject(SimulationService);
  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);

  constructor() {
    if (isPlatformBrowser(this.platformId) && this.simService.nodes().length === 0) {
      this.simService.generateScenario(this.simService.currentScenario());
    }
  }
  
  onScenarioChange(type: ScenarioType) {
    this.simService.generateScenario(type);
  }
  
  onRegenerate() {
    this.simService.generateScenario(this.simService.currentScenario());
  }
}
