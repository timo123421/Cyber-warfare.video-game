import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CampaignService } from './campaign.service';

@Component({
  selector: 'app-infiltration-hud',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col gap-3 p-4 bg-zinc-950 border border-zinc-800 rounded-xl font-mono">
      <h3 class="text-blue-400 text-xs uppercase tracking-widest flex items-center gap-2">
        <mat-icon class="text-base">visibility</mat-icon>
        Alert Level
      </h3>

      <!-- Alert bar -->
      <div class="relative h-4 bg-zinc-800 rounded-full overflow-hidden">
        <div
          [style.width.%]="alertLevel()"
          [class]="barColor()"
          class="h-full transition-all duration-500 rounded-full"
          [class.animate-pulse]="alertLevel() > 80">
        </div>
      </div>
      <div class="flex justify-between text-xs">
        <span [class]="alertLevel() > 80 ? 'text-red-400 animate-pulse font-bold' : 'text-zinc-500'">
          {{ alertLevel() }}% detected
        </span>
        <span class="text-zinc-600">Max: 100%</span>
      </div>

      <!-- Current objective -->
      @if (currentObjective()) {
        <div class="border border-blue-900/40 bg-blue-900/10 rounded-lg p-3">
          <p class="text-xs text-blue-400 uppercase tracking-widest mb-1">Current Objective</p>
          <p class="text-sm text-white">{{ currentObjective() }}</p>
        </div>
      }

      <!-- Completed objectives -->
      @if (completedObjectives().length > 0) {
        <div class="space-y-1">
          @for (obj of completedObjectives(); track obj) {
            <div class="flex items-center gap-2 text-xs text-green-400">
              <mat-icon class="text-xs scale-75">check_circle</mat-icon>
              {{ obj }}
            </div>
          }
        </div>
      }

      <!-- Fail overlay -->
      @if (failed()) {
        <div class="absolute inset-0 bg-red-950/90 flex flex-col items-center justify-center rounded-xl z-10">
          <mat-icon class="text-red-400 text-5xl mb-3">gpp_bad</mat-icon>
          <p class="text-red-400 font-bold text-lg">MISSION FAILED</p>
          <p class="text-red-600 text-xs mt-1">{{ failReason() }}</p>
        </div>
      }
    </div>
  `,
  styles: [':host { position: relative; display: block; }']
})
export class InfiltrationHudComponent {
  private campSvc = inject(CampaignService);

  alertLevel = computed(() => this.campSvc.missionState()?.alert_level ?? 0);
  failed = computed(() => this.campSvc.missionState()?.failed ?? false);
  failReason = computed(() => this.campSvc.missionState()?.reason ?? 'Alert limit reached');

  barColor() {
    const a = this.alertLevel();
    if (a > 80) return 'bg-red-500';
    if (a > 50) return 'bg-yellow-500';
    return 'bg-blue-500';
  }

  currentObjective() {
    const state = this.campSvc.missionState();
    const mission = this.campSvc.activeMission();
    if (!state || !mission) return null;
    const done = new Set(state.completed_objectives);
    const next = mission.objectives.find(o => !done.has(o.id));
    return next?.description ?? null;
  }

  completedObjectives() {
    const state = this.campSvc.missionState();
    const mission = this.campSvc.activeMission();
    if (!state || !mission) return [];
    const done = new Set(state.completed_objectives);
    return mission.objectives.filter(o => done.has(o.id)).map(o => o.description);
  }
}
