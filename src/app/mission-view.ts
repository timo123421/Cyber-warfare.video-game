import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CampaignService } from './campaign.service';
import { SimulationService } from './simulation.service';
import { InfiltrationHudComponent } from './infiltration-hud';
import { SabotageHudComponent } from './sabotage-hud';
import { DefenseHudComponent } from './defense-hud';
import { NarrativeChoiceModalComponent } from './narrative-choice-modal';
import { NetworkGraphComponent } from './network-graph';

const ACTION_NOISE_LABELS: Record<string, string> = {
  ddos:               'High noise (~25% alert)',
  brute_force:        'High noise (~20% alert)',
  exploit:            'Low noise (~10% alert)',
  stealth:            'Very low noise (~5% alert)',
  social_engineering: 'Low noise (~8% alert)',
  defend:             'No noise — defensive',
  reroute:            'No noise — rerouting traffic',
};

@Component({
  selector: 'app-mission-view',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    MatIconModule,
    InfiltrationHudComponent,
    SabotageHudComponent,
    DefenseHudComponent,
    NarrativeChoiceModalComponent,
    NetworkGraphComponent,
  ],
  template: `
    <div class="min-h-screen bg-black font-mono flex flex-col">

      <!-- Header -->
      <header class="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center px-4 gap-4 shrink-0">
        <button (click)="leaveToHub()" class="text-zinc-600 hover:text-zinc-400">
          <mat-icon class="text-base">arrow_back</mat-icon>
        </button>
        <span class="text-zinc-200 font-bold">{{ campSvc.activeMission()?.title ?? 'Mission' }}</span>
        @if (campSvc.activeMission()) {
          <span [class]="typeBadge(campSvc.activeMission()!.type)" class="text-xs font-bold px-2 py-0.5 rounded uppercase">
            {{ campSvc.activeMission()!.type }}
          </span>
        }
        <span class="ml-auto text-xs text-yellow-400">⚡ {{ campSvc.currency() }}</span>
      </header>

      <!-- Main grid -->
      <div class="flex-1 grid grid-cols-3 gap-2 p-2 overflow-hidden" style="height: calc(100vh - 3rem)">

        <!-- Left: Network Graph -->
        <div class="col-span-2 overflow-hidden">
          <app-network-graph class="h-full block"></app-network-graph>
        </div>

        <!-- Right: HUD + Controls -->
        <div class="flex flex-col gap-2 overflow-hidden">

          <!-- Type-specific HUD -->
          @if (missionType() === 'infiltration') {
            <app-infiltration-hud class="flex-1 block overflow-hidden"></app-infiltration-hud>
          } @else if (missionType() === 'sabotage') {
            <app-sabotage-hud class="flex-1 block overflow-hidden"></app-sabotage-hud>
          } @else if (missionType() === 'defense') {
            <app-defense-hud class="flex-1 block overflow-hidden"></app-defense-hud>
          }

          <!-- Action panel -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex flex-col gap-2">
            <p class="text-xs text-zinc-500 uppercase tracking-widest">Execute Action</p>

            <div class="grid grid-cols-2 gap-1">
              @for (action of availableActions(); track action) {
                <button
                  (click)="selectedAction.set(action)"
                  [class]="actionBtn(action)"
                  [title]="actionNoise(action)"
                  class="py-1.5 px-2 text-xs font-bold rounded border transition-all text-left">
                  {{ action.replace('_', ' ') }}
                </button>
              }
            </div>

            @if (selectedAction()) {
              <p class="text-xs text-zinc-500">{{ actionNoise(selectedAction()!) }}</p>
            }

            <button
              (click)="executeAction()"
              [disabled]="!selectedAction() || executing() || isTerminal()"
              class="py-2 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-40 rounded-lg text-sm font-bold text-white transition-all">
              {{ executing() ? 'Executing…' : 'Execute' }}
            </button>
          </div>

          <!-- Result log -->
          <div class="bg-zinc-900 border border-zinc-800 rounded-xl p-3 h-28 overflow-y-auto flex flex-col-reverse gap-0.5">
            @for (entry of log(); track entry.t) {
              <div class="text-xs flex gap-2">
                <span class="text-zinc-600 shrink-0">{{ entry.t }}</span>
                <span [class]="entry.color">{{ entry.text }}</span>
              </div>
            }
          </div>
        </div>
      </div>

      <!-- Success/Fail overlay -->
      @if (isTerminal()) {
        <div class="fixed inset-0 bg-black/80 flex items-center justify-center z-40 pointer-events-none">
          <div class="pointer-events-auto bg-zinc-900 border rounded-2xl p-8 text-center max-w-sm w-full"
               [class]="campSvc.missionState()?.succeeded ? 'border-green-600/50' : 'border-red-600/50'">
            <mat-icon [class]="campSvc.missionState()?.succeeded ? 'text-green-400' : 'text-red-400'" class="text-5xl mb-3">
              {{ campSvc.missionState()?.succeeded ? 'verified' : 'gpp_bad' }}
            </mat-icon>
            <h2 [class]="campSvc.missionState()?.succeeded ? 'text-green-400' : 'text-red-400'" class="text-2xl font-bold mb-2">
              {{ campSvc.missionState()?.succeeded ? 'MISSION COMPLETE' : 'MISSION FAILED' }}
            </h2>
            <p class="text-zinc-400 text-sm mb-5">{{ campSvc.missionState()?.reason ?? '' }}</p>
            <button (click)="leaveToHub()" class="px-6 py-3 bg-cyan-700 hover:bg-cyan-600 text-white font-bold rounded-xl w-full transition-all">
              Return to Hub
            </button>
          </div>
        </div>
      }

      <!-- Narrative choice modal -->
      <app-narrative-choice-modal></app-narrative-choice-modal>
    </div>
  `,
})
export class MissionViewComponent implements OnInit {
  router     = inject(Router);
  private route = inject(ActivatedRoute);
  campSvc    = inject(CampaignService);
  private simSvc = inject(SimulationService);

  selectedAction = signal<string | null>(null);
  executing = signal(false);

  log = signal<{ t: string; text: string; color: string }[]>([]);

  missionType = computed(() => this.campSvc.activeMission()?.type ?? 'infiltration');
  isTerminal  = computed(() => !!(this.campSvc.missionState()?.succeeded || this.campSvc.missionState()?.failed));

  ngOnInit() {
    const missionId = this.route.snapshot.paramMap.get('id');
    if (missionId && !this.campSvc.activeMission()) {
      // Resume from direct navigation
      this.campSvc.refreshMissions().then(() => {
        const m = this.campSvc.availableMissions().find(x => x.mission_id === missionId);
        if (m) {
          this.campSvc.activeMission.set(m);
          this.campSvc.startMission(missionId);
        }
      });
    }

    // Populate topology based on mission type
    const type = this.campSvc.activeMission()?.type ?? 'infiltration';
    const scenarioMap: Record<string, 'corporate' | 'refinery' | 'bank' | 'airport'> = {
      infiltration: 'corporate',
      sabotage:     'refinery',
      defense:      'bank',
    };
    this.simSvc.generateScenario(scenarioMap[type] ?? 'corporate');
  }

  availableActions(): string[] {
    const type = this.missionType();
    if (type === 'infiltration') return ['stealth', 'exploit', 'social_engineering', 'ddos', 'brute_force'];
    if (type === 'sabotage') return ['exploit', 'brute_force', 'ddos', 'stealth'];
    return ['defend', 'reroute', 'hunter_killer', 'stealth'];
  }

  actionNoise(action: string): string { return ACTION_NOISE_LABELS[action] ?? ''; }

  actionBtn(action: string): string {
    return this.selectedAction() === action
      ? 'border-cyan-500 bg-cyan-900/30 text-cyan-300'
      : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-zinc-500';
  }

  typeBadge(type: string): string {
    return { infiltration: 'bg-blue-900 text-blue-300', sabotage: 'bg-orange-900 text-orange-300', defense: 'bg-green-900 text-green-300' }[type] ?? '';
  }

  async executeAction() {
    const action = this.selectedAction();
    if (!action || this.executing()) return;
    this.executing.set(true);
    try {
      const result = await this.campSvc.submitAction(action);
      const event = result.event ?? 'TICK';
      const color = event === 'MISSION_COMPLETE' ? 'text-green-400' : event === 'MISSION_FAILED' ? 'text-red-400' : event === 'WAVE_START' ? 'text-yellow-400' : 'text-zinc-400';
      const text = event === 'WAVE_START' ? `Wave ${result.current_wave} started — ${result.enemies_in_wave} enemies` : event;
      this.addLog(text, color);
    } catch (e: any) {
      this.addLog(e?.error?.detail ?? 'Error', 'text-red-400');
    } finally {
      this.executing.set(false);
    }
  }

  private addLog(text: string, color: string) {
    const t = new Date().toLocaleTimeString('en-US', { hour12: false });
    this.log.update(l => [{ t, text, color }, ...l].slice(0, 40));
  }

  leaveToHub() {
    this.campSvc.activeMission.set(null);
    this.campSvc.missionState.set(null);
    this.router.navigate(['/campaign']);
  }
}
