import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-statistics',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 bg-[#050510] text-gray-200 font-mono">
      <!-- Summary Cards -->
      <div class="bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-gray-500 uppercase tracking-widest">Total Hosts</span>
          <mat-icon class="text-blue-500 scale-75">dns</mat-icon>
        </div>
        <div class="text-2xl font-bold text-gray-100">{{ stats().totalHosts }}</div>
      </div>

      <div class="bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-gray-500 uppercase tracking-widest">Compromised</span>
          <mat-icon class="text-red-500 scale-75">bug_report</mat-icon>
        </div>
        <div class="text-2xl font-bold text-red-500 drop-shadow-[0_0_5px_rgba(239,68,68,0.5)]">{{ stats().compromisedHosts }}</div>
      </div>

      <div class="bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-gray-500 uppercase tracking-widest">Secured</span>
          <mat-icon class="text-green-500 scale-75">verified_user</mat-icon>
        </div>
        <div class="text-2xl font-bold text-green-500 drop-shadow-[0_0_5px_rgba(34,197,94,0.5)]">{{ stats().securedHosts }}</div>
      </div>

      <div class="bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <span class="text-xs text-gray-500 uppercase tracking-widest">Kill Chain</span>
          <mat-icon class="text-yellow-500 scale-75">trending_up</mat-icon>
        </div>
        <div class="text-2xl font-bold text-yellow-500 drop-shadow-[0_0_5px_rgba(234,179,8,0.5)]">{{ stats().killChainProgress | number:'1.0-0' }}%</div>
      </div>

      <!-- CVE Table -->
      <div class="md:col-span-2 bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <h3 class="text-xs text-gray-500 uppercase tracking-widest mb-4">Top Exploited CVEs</h3>
        <div class="space-y-2">
          @for (item of stats().topCVEs; track item.cve) {
            <div class="flex items-center justify-between text-xs border-b border-gray-800/50 pb-1">
              <span class="text-red-400 font-bold">{{ item.cve }}</span>
              <span class="bg-red-900/30 border border-red-800 text-red-400 px-2 rounded">{{ item.count }} hits</span>
            </div>
          } @empty {
            <div class="text-xs text-gray-600 italic">No CVEs detected in current simulation cycle.</div>
          }
        </div>
      </div>

      <!-- Kill Chain Visualizer -->
      <div class="md:col-span-2 bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg shadow-sm">
        <h3 class="text-xs text-gray-500 uppercase tracking-widest mb-4">Unified Kill Chain Progress</h3>
        <div class="flex gap-1 h-8">
          @for (stage of killChain(); track stage.id) {
            <div 
              class="flex-1 rounded-sm transition-all duration-500 relative group"
              [ngClass]="{
                'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]': stage.status === 'completed',
                'bg-yellow-500 animate-pulse shadow-[0_0_10px_rgba(234,179,8,0.5)]': stage.status === 'active',
                'bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]': stage.status === 'blocked',
                'bg-gray-800': stage.status === 'pending'
              }"
            >
              <div class="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-[#050510] border border-gray-700 p-1 text-[8px] whitespace-nowrap z-50 transition-opacity text-gray-300">
                {{ stage.name }}: {{ stage.status }}
              </div>
            </div>
          }
        </div>
        <div class="flex justify-between mt-2 text-[8px] text-gray-600 uppercase tracking-tighter">
          <span>Recon</span>
          <span>Actions</span>
        </div>
      </div>

      <!-- Historical Trend -->
      <div class="md:col-span-4 bg-[#0a0a1a] border border-gray-800 p-4 rounded-lg mt-2 shadow-sm">
        <h3 class="text-xs text-gray-500 uppercase tracking-widest mb-2">Compromised Hosts Trend</h3>
        <div class="flex items-end gap-1 h-16">
          @for (stat of historyStats(); track $index) {
            <div 
              class="flex-1 bg-red-900/50 hover:bg-red-500 transition-colors relative group rounded-t-sm border-t border-red-800/50"
              [style.height.%]="(stat.compromisedHosts / (stat.totalHosts || 1)) * 100"
            >
              <div class="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-[#050510] border border-gray-700 p-1 text-[8px] whitespace-nowrap z-50 text-gray-300">
                {{ stat.compromisedHosts }} / {{ stat.totalHosts }}
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
  `]
})
export class StatisticsComponent {
  private simService = inject(SimulationService);
  stats = this.simService.stats;
  killChain = this.simService.killChain;
  historyStats = this.simService.historyStats;
}
