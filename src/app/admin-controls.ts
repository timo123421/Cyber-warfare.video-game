import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SimulationService, TelemetryPayload } from './simulation.service';

@Component({
  selector: 'app-admin-controls',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full w-full flex flex-col bg-slate-950 border border-emerald-500/30 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(16,185,129,0.1)]">
      <!-- Header -->
      <div class="px-4 py-3 bg-emerald-950/20 border-b border-emerald-500/20 flex items-center justify-between drag-handle cursor-move">
        <div class="flex items-center gap-2">
          <mat-icon class="text-emerald-500 scale-75">settings_suggest</mat-icon>
          <h2 class="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-500">Admin Overrides</h2>
        </div>
        <div class="flex items-center gap-2">
          <button 
            (click)="isManualMode.set(!isManualMode())"
            class="px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest transition-colors"
            [ngClass]="isManualMode() ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-500'"
          >
            {{ isManualMode() ? 'Manual' : 'Auto' }}
          </button>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        @if (!isManualMode()) {
          <div class="text-center py-8 space-y-4">
            <mat-icon class="text-zinc-700 scale-[2] mb-2">auto_awesome</mat-icon>
            <p class="text-[10px] text-zinc-500 uppercase tracking-widest leading-relaxed">
              Simulation is in <span class="text-emerald-500 font-bold">Autonomous Mode</span>.<br>
              Neural agents are orchestrating events based on scenario tiers.
            </p>
            <button 
              (click)="triggerAutoTick()"
              [disabled]="isSimulating()"
              class="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] font-bold uppercase tracking-widest rounded transition-all disabled:opacity-50"
            >
              {{ isSimulating() ? 'Processing...' : 'Force Auto Tick' }}
            </button>
          </div>
        } @else {
          <div class="space-y-4">
            <!-- Conflict Level -->
            <div class="space-y-2">
              <label class="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Conflict Level</label>
              <select 
                [(ngModel)]="manualState.conflict_level"
                class="w-full bg-zinc-900 border border-zinc-800 p-2 rounded text-xs text-zinc-300 outline-none focus:border-emerald-500"
              >
                <option value="Peace">Peace</option>
                <option value="Gray Zone">Gray Zone</option>
                <option value="Total War">Total War</option>
              </select>
            </div>

            <!-- TIBER Phase -->
            <div class="space-y-2">
              <label class="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">TIBER-EU Phase</label>
              <select 
                [(ngModel)]="manualState.tiber_phase"
                class="w-full bg-zinc-900 border border-zinc-800 p-2 rounded text-xs text-zinc-300 outline-none focus:border-emerald-500"
              >
                <option value="Preparation">Preparation</option>
                <option value="Testing">Testing</option>
                <option value="Closure">Closure</option>
              </select>
            </div>

            <!-- Fines -->
            <div class="space-y-2">
              <label class="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Simulated Fines (USD)</label>
              <input 
                type="number"
                [(ngModel)]="manualState.fines"
                class="w-full bg-zinc-900 border border-zinc-800 p-2 rounded text-xs text-zinc-300 outline-none focus:border-emerald-500"
              >
            </div>

            <!-- Event Type -->
            <div class="space-y-2">
              <label class="text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Inject Event Type</label>
              <div class="flex gap-2">
                <button 
                  (click)="manualState.eventType = 'ATTACK'"
                  class="flex-1 py-2 rounded text-[9px] font-bold uppercase tracking-widest border transition-all"
                  [ngClass]="manualState.eventType === 'ATTACK' ? 'bg-rose-500/10 border-rose-500 text-rose-500' : 'bg-zinc-900 border-zinc-800 text-zinc-500'"
                >
                  Attack
                </button>
                <button 
                  (click)="manualState.eventType = 'DEFENSE'"
                  class="flex-1 py-2 rounded text-[9px] font-bold uppercase tracking-widest border transition-all"
                  [ngClass]="manualState.eventType === 'DEFENSE' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-500' : 'bg-zinc-900 border-zinc-800 text-zinc-500'"
                >
                  Defense
                </button>
              </div>
            </div>

            <button 
              (click)="injectManualTick()"
              [disabled]="isSimulating()"
              class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded transition-all active:scale-95 shadow-lg shadow-emerald-600/20"
            >
              {{ isSimulating() ? 'Injecting...' : 'Inject Manual State' }}
            </button>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
  `]
})
export class AdminControlsComponent {
  private simService = inject(SimulationService);
  
  isManualMode = signal(false);
  isSimulating = this.simService.isSimulating;

  manualState = {
    conflict_level: 'Peace',
    tiber_phase: 'Preparation',
    fines: 0,
    eventType: 'ATTACK' as 'ATTACK' | 'DEFENSE'
  };

  triggerAutoTick() {
    this.simService.triggerTick();
  }

  injectManualTick() {
    const telemetry: TelemetryPayload = {
      tick_id: 0, // Backend will overwrite
      timestamp: new Date().toISOString(),
      kill_chain_stage: 'Manual Intervention',
      events: [
        {
          type: this.manualState.eventType,
          framework: this.manualState.eventType === 'ATTACK' ? 'MITRE ATT&CK' : 'MITRE D3FEND',
          technique: 'Manual Override',
          vector_type: 'Human-in-the-loop',
          success: true,
          cti_payload: { message: 'Manual state injection by administrator.' },
          white_team_state: {
            tiber_eu_phase: this.manualState.tiber_phase,
            conflict_level: this.manualState.conflict_level,
            grc_impact: {
              violated_frameworks: this.manualState.fines > 0 ? ['DORA', 'GDPR'] : [],
              simulated_fines_usd: this.manualState.fines
            }
          },
          red_team_state: { stealth_level: 'Medium', active_c2_nodes: 1 },
          soc_state: { ticket_status: 'Manual', phase: 'Intervention' },
          animation_trigger: { 
            style: this.manualState.eventType === 'ATTACK' ? 'pulse_red' : 'shield_blue', 
            speed: 'normal' 
          }
        }
      ]
    };

    this.simService.triggerTick(telemetry);
  }
}
