import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CampaignService } from './campaign.service';

@Component({
  selector: 'app-sabotage-hud',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col gap-3 p-4 bg-zinc-950 border border-orange-900/40 rounded-xl font-mono">
      <h3 class="text-orange-400 text-xs uppercase tracking-widest flex items-center gap-2">
        <mat-icon class="text-base">timer</mat-icon>
        Sabotage HUD
      </h3>

      <!-- Countdown -->
      <div class="border border-orange-900/30 bg-orange-900/10 rounded-lg p-3 text-center">
        <p class="text-xs text-orange-600 mb-1">Time before physical lockdown</p>
        <p [class]="countdown() < 60 ? 'text-red-400 animate-pulse' : 'text-orange-400'" class="text-3xl font-bold">
          {{ formatTime(countdown()) }}
        </p>
      </div>

      <!-- Damage meters -->
      <div class="space-y-3">
        <p class="text-xs text-zinc-500 uppercase tracking-widest">Target Damage</p>
        @for (entry of damageEntries(); track entry.key) {
          <div>
            <div class="flex justify-between text-xs mb-1">
              <span class="text-zinc-400">{{ formatKey(entry.key) }}</span>
              <span class="text-orange-400">{{ entry.value | number:'1.0-0' }}%</span>
            </div>
            <div class="h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div [style.width.%]="entry.value" class="h-full bg-orange-500 rounded-full transition-all duration-500"></div>
            </div>
          </div>
        }
      </div>

      <!-- Event feed -->
      @if (lastEvent()) {
        <div class="border-t border-zinc-800 pt-2">
          <p class="text-xs text-orange-300">⚡ {{ lastEvent() }}</p>
        </div>
      }

      @if (failed()) {
        <div class="absolute inset-0 bg-red-950/90 flex flex-col items-center justify-center rounded-xl z-10">
          <mat-icon class="text-red-400 text-5xl mb-3">timer_off</mat-icon>
          <p class="text-red-400 font-bold text-lg">PHYSICAL LOCKDOWN</p>
          <p class="text-red-600 text-xs mt-1">{{ failReason() }}</p>
        </div>
      }
    </div>
  `,
  styles: [':host { position: relative; display: block; }']
})
export class SabotageHudComponent {
  private campSvc = inject(CampaignService);

  countdown = computed(() => this.campSvc.missionState()?.countdown_remaining ?? 360);
  failed    = computed(() => this.campSvc.missionState()?.failed ?? false);
  failReason = computed(() => this.campSvc.missionState()?.reason ?? '');
  lastEvent  = computed(() => {
    const e = this.campSvc.missionState()?.event;
    return e && e !== 'TICK' ? e : null;
  });

  damageEntries() {
    const dm = this.campSvc.missionState()?.damage_meters ?? {};
    return Object.entries(dm).map(([key, value]) => ({ key, value }));
  }

  formatTime(secs: number): string {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  formatKey(key: string): string {
    return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}
