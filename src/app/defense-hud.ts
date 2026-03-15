import { Component, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CampaignService } from './campaign.service';

@Component({
  selector: 'app-defense-hud',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col gap-3 p-4 bg-zinc-950 border border-green-900/40 rounded-xl font-mono">
      <h3 class="text-green-400 text-xs uppercase tracking-widest flex items-center gap-2">
        <mat-icon class="text-base">shield</mat-icon>
        Defense HUD
      </h3>

      <!-- Wave indicator -->
      <div class="border border-green-900/30 bg-green-900/10 rounded-lg p-3">
        <div class="flex justify-between items-center">
          <div>
            <p class="text-xs text-green-600 mb-1">Incoming Wave</p>
            <p class="text-green-400 text-2xl font-bold">{{ wave() }} / {{ totalWaves() }}</p>
          </div>
          <div class="text-right">
            <p class="text-xs text-zinc-600 mb-1">Enemies</p>
            <p class="text-red-400 font-bold text-lg">{{ enemies() }}</p>
          </div>
        </div>
      </div>

      <!-- Traceback bar -->
      <div>
        <div class="flex justify-between text-xs mb-1">
          <span class="text-zinc-400 flex items-center gap-1">
            <mat-icon class="text-xs scale-75">track_changes</mat-icon>
            Enemy Traceback
          </span>
          <span [class]="traceColor()" class="font-bold">{{ tracebackPct() | number:'1.0-1' }}%</span>
        </div>
        <div class="h-3 bg-zinc-800 rounded-full overflow-hidden">
          <div
            [style.width.%]="tracebackPct()"
            [class]="tracebarColor()"
            class="h-full rounded-full transition-all duration-500"
            [class.animate-pulse]="tracebackPct() > 75">
          </div>
        </div>
        <p class="text-xs text-zinc-600 mt-1">Reach 100% → Location exposed</p>
      </div>

      <!-- Hunter-Killer button -->
      <button
        (click)="deployHK()"
        [disabled]="deploying()"
        class="flex items-center justify-center gap-2 py-2 border border-red-800 bg-red-900/20 hover:bg-red-900/40 text-red-400 text-sm font-bold rounded-lg transition-all disabled:opacity-40">
        <mat-icon class="text-base">rocket_launch</mat-icon>
        Hunter-Killer (-200 credits)
      </button>

      @if (hkResult()) {
        <p [class]="hkResult() === 'deployed' ? 'text-green-400' : 'text-red-400'" class="text-xs">
          {{ hkResult() === 'deployed' ? '✓ HK drone deployed. Traceback reduced.' : '✗ ' + hkResult() }}
        </p>
      }

      @if (failed()) {
        <div class="absolute inset-0 bg-red-950/90 flex flex-col items-center justify-center rounded-xl z-10">
          <mat-icon class="text-red-400 text-5xl mb-3">gpp_bad</mat-icon>
          <p class="text-red-400 font-bold text-lg">LOCATION COMPROMISED</p>
          <p class="text-red-600 text-xs mt-1">{{ failReason() }}</p>
        </div>
      }
    </div>
  `,
  styles: [':host { position: relative; display: block; }']
})
export class DefenseHudComponent {
  private campSvc = inject(CampaignService);

  wave         = computed(() => this.campSvc.missionState()?.current_wave ?? 0);
  totalWaves   = computed(() => this.campSvc.missionState()?.total_waves ?? 5);
  enemies      = computed(() => this.campSvc.missionState()?.enemies_in_wave ?? 0);
  tracebackPct = computed(() => this.campSvc.missionState()?.traceback_pct ?? 0);
  failed       = computed(() => this.campSvc.missionState()?.failed ?? false);
  failReason   = computed(() => this.campSvc.missionState()?.reason ?? '');

  deploying = signal(false);
  hkResult  = signal<string | null>(null);

  traceColor()   { return this.tracebackPct() > 75 ? 'text-red-400' : this.tracebackPct() > 40 ? 'text-yellow-400' : 'text-green-400'; }
  tracebarColor(){ return this.tracebackPct() > 75 ? 'bg-red-500' : this.tracebackPct() > 40 ? 'bg-yellow-500' : 'bg-green-500'; }

  async deployHK() {
    this.deploying.set(true);
    this.hkResult.set(null);
    try {
      const result = await this.campSvc.submitAction('hunter_killer');
      this.hkResult.set(result.event === 'MISSION_FAILED' ? (result.reason ?? 'Failed') : 'deployed');
    } catch (e: any) {
      this.hkResult.set(e?.error?.error ?? 'Insufficient credits');
    } finally {
      this.deploying.set(false);
    }
  }
}
