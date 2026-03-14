import { Component, inject, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';

@Component({
  selector: 'app-telemetry-terminal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="h-48 bg-slate-950 border-t border-slate-800 flex flex-col font-mono">
      <!-- Terminal Header -->
      <div class="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
          <h3 class="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Live SIEM Telemetry Feed</h3>
        </div>
        <div class="flex gap-4">
          <span class="text-[9px] text-slate-600">SOURCE: REDIS_PUB_SUB</span>
          <span class="text-[9px] text-slate-600">SCHEMA: STIX_V2.0</span>
        </div>
      </div>

      <!-- Logs -->
      <div #scrollContainer class="flex-1 overflow-y-auto p-4 space-y-1 text-[11px]">
        @for (log of simService.logs(); track $index) {
          <div class="flex gap-3 group">
            <span class="text-slate-600 shrink-0">[{{ log.timestamp | date:'HH:mm:ss' }}]</span>
            <span [ngClass]="{
              'text-rose-500': log.type === 'ATTACK',
              'text-blue-400': log.type === 'DEFENSE',
              'text-amber-500': log.type === 'SYSTEM'
            }" class="font-bold shrink-0">{{ log.type }}</span>
            <span class="text-slate-300">{{ log.message }}</span>
          </div>
        }
        @if (simService.logs().length === 0) {
          <div class="text-slate-700 italic">Waiting for simulation tick...</div>
        }
      </div>
    </section>
  `
})
export class TelemetryTerminalComponent implements AfterViewChecked {
  simService = inject(SimulationService);
  @ViewChild('scrollContainer') private scrollContainer!: ElementRef;

  ngAfterViewChecked() {
    this.scrollToBottom();
  }

  private scrollToBottom(): void {
    if (this.scrollContainer) {
      this.scrollContainer.nativeElement.scrollTop = this.scrollContainer.nativeElement.scrollHeight;
    }
  }
}
