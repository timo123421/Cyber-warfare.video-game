import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-node-inspector',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    @if (node()) {
      <div class="absolute top-4 right-4 z-30 w-80 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div class="p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/50">
          <h3 class="text-sm font-bold text-white uppercase tracking-widest">{{ node()?.label }}</h3>
          <button (click)="close()" class="text-zinc-500 hover:text-white">
            <mat-icon class="scale-75">close</mat-icon>
          </button>
        </div>
        <div class="p-4 space-y-4 text-xs font-mono text-zinc-400">
          <div class="grid grid-cols-2 gap-2">
            <div><span class="text-zinc-600 uppercase">Type:</span> {{ node()?.type }}</div>
            <div><span class="text-zinc-600 uppercase">Status:</span> {{ node()?.status }}</div>
            <div><span class="text-zinc-600 uppercase">IP:</span> {{ node()?.ip || 'N/A' }}</div>
            <div><span class="text-zinc-600 uppercase">OS:</span> {{ node()?.os || 'N/A' }}</div>
          </div>
          
          @if (node()?.cves && node()!.cves!.length > 0) {
            <div>
              <span class="text-zinc-600 uppercase">CVEs:</span>
              <div class="flex flex-wrap gap-1 mt-1">
                @for (cve of node()?.cves; track cve) {
                  <span class="px-2 py-0.5 bg-red-900/20 text-red-500 border border-red-900/50 rounded">{{ cve }}</span>
                }
              </div>
            </div>
          }
          
          @if (node()?.securityRules && node()!.securityRules!.length > 0) {
            <div>
              <span class="text-zinc-600 uppercase">Security Rules:</span>
              <ul class="list-disc list-inside mt-1">
                @for (rule of node()?.securityRules; track rule) {
                  <li>{{ rule }}</li>
                }
              </ul>
            </div>
          }
        </div>
      </div>
    }
  `
})
export class NodeInspectorComponent {
  private simService = inject(SimulationService);
  node = this.simService.selectedNode;

  close() {
    this.simService.selectedNodeId.set(null);
  }
}
