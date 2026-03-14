import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-live-threat-feed',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full w-full flex flex-col bg-slate-950 border border-cyan-500/30 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(6,182,212,0.1)]">
      <!-- Header -->
      <div class="px-4 py-3 bg-cyan-950/20 border-b border-cyan-500/20 flex items-center justify-between drag-handle cursor-move">
        <div class="flex items-center gap-2">
          <mat-icon class="text-cyan-500 scale-75">rss_feed</mat-icon>
          <h2 class="text-[11px] font-black uppercase tracking-[0.2em] text-cyan-500">Live CTI Threat Feed</h2>
        </div>
        <div class="flex items-center gap-2">
          <div class="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-ping"></div>
          <span class="text-[9px] font-mono text-cyan-500/70 uppercase tracking-widest">Real-time</span>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-2 space-y-2">
        @for (item of feedItems(); track item.id) {
          <div class="p-3 bg-zinc-900/40 border border-zinc-800/50 rounded-lg hover:border-cyan-500/30 transition-colors group">
            <div class="flex justify-between items-start mb-1">
              <span class="text-[10px] font-bold text-cyan-400 uppercase tracking-tight">{{ item.source }}</span>
              <span class="text-[8px] font-mono text-zinc-600">{{ item.timestamp | date:'HH:mm:ss' }}</span>
            </div>
            <div class="text-[11px] text-zinc-300 leading-relaxed mb-2">{{ item.title }}</div>
            <div class="flex items-center gap-2">
              <span class="px-1.5 py-0.5 rounded bg-zinc-800 text-[8px] font-mono text-zinc-500 uppercase">{{ item.category }}</span>
              @if (item.cve) {
                <span class="text-[8px] font-mono text-rose-500 font-bold tracking-tighter">{{ item.cve }}</span>
              }
            </div>
          </div>
        }
      </div>

      <!-- Footer -->
      <div class="px-4 py-2 bg-cyan-950/10 border-t border-cyan-500/10">
        <div class="flex justify-between items-center text-[8px] font-mono text-zinc-600 uppercase tracking-widest">
          <span>Feeds: GitHub, RSS, CVE-MITRE</span>
          <span>Status: Polling</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
    ::-webkit-scrollbar { width: 3px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: rgba(6, 182, 212, 0.2); border-radius: 2px; }
  `]
})
export class LiveThreatFeedComponent {
  private simService = inject(SimulationService);

  feedItems = computed(() => {
    const injects = this.simService.activeInjects();
    return injects.map((inject: any, index: number) => ({
      id: index,
      source: 'CyberTwin CTI',
      title: inject.message,
      category: 'Intelligence',
      cve: '', // Add empty CVE or extract from message if possible
      timestamp: inject.timestamp
    }));
  });
}
