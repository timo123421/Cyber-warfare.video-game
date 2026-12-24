import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CyberNavComponent } from './cyber-nav';
import { CampaignService, MissionBriefing } from './campaign.service';

@Component({
  selector: 'app-campaign-hub',
  standalone: true,
  imports: [CommonModule, MatIconModule, CyberNavComponent],
  template: `
    <div class="min-h-screen flex flex-col font-mono" [class]="hubBg()">
      <app-cyber-nav></app-cyber-nav>

      <!-- Header -->
      <header class="flex items-center gap-4 px-6 py-3 border-b" [class]="headerBorder()">
        <span [class]="titleColor()" class="text-lg font-bold tracking-widest uppercase">
          {{ hubName() }}
        </span>
        <span class="ml-auto flex gap-6 text-xs">
          <span class="text-yellow-400">⚡ {{ campSvc.currency() }} credits</span>
          <span class="text-red-400">☠ Infamy {{ campSvc.infamy() }}</span>
          <span [class]="factionColor()" class="uppercase font-bold">{{ campSvc.faction() }}</span>
        </span>
        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400 transition">
          <mat-icon class="text-base">arrow_back</mat-icon>
        </button>
      </header>

      <!-- Body -->
      <div class="flex flex-1 gap-4 p-4 overflow-hidden">

        <!-- Mission Board -->
        <div class="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
          <h2 [class]="titleColor()" class="text-sm uppercase tracking-widest opacity-70 mb-1">Mission Board</h2>

          @for (m of missions(); track m.mission_id) {
            <button
              (click)="openMission(m)"
              [disabled]="m.status === 'locked'"
              [class]="missionCard(m)"
              class="text-left p-4 rounded-xl border transition-all disabled:opacity-40 disabled:cursor-not-allowed">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span [class]="typeBadge(m.type)" class="text-[10px] font-bold px-2 py-0.5 rounded uppercase mr-2">{{ m.type }}</span>
                  <span [class]="difficultyStars(m.difficulty)">{{ '★'.repeat(m.difficulty) }}{{ '☆'.repeat(5-m.difficulty) }}</span>
                  <h3 class="text-white font-bold mt-1">{{ m.title }}</h3>
                  <p class="text-zinc-500 text-xs mt-0.5 line-clamp-2">{{ m.briefing_text }}</p>
                </div>
                <span [class]="statusBadge(m.status)" class="text-[10px] font-bold px-2 py-1 rounded shrink-0 uppercase">{{ m.status }}</span>
              </div>
              <div class="flex gap-4 mt-2 text-xs text-zinc-500">
                <span>⚡ +{{ m.reward_currency }}</span>
                <span>☠ +{{ m.reward_infamy }}</span>
              </div>
            </button>
          }
        </div>

        <!-- Side Panel: Hub Stats + Upgrade -->
        <div class="w-64 flex flex-col gap-4">
          <!-- Hub Level -->
          <div class="border rounded-xl p-4" [class]="panelBorder()">
            <h3 [class]="titleColor()" class="text-xs uppercase tracking-widest mb-3">Hub Level {{ campSvc.hubLevel() }}/5</h3>
            <div class="flex gap-1 mb-3">
              @for (n of [1,2,3,4,5]; track n) {
                <div [class]="n <= campSvc.hubLevel() ? 'bg-cyan-500' : 'bg-zinc-700'" class="h-1 flex-1 rounded-full transition-all"></div>
              }
            </div>
            <button
              (click)="upgradeHub()"
              [disabled]="campSvc.hubLevel() >= 5 || upgrading()"
              class="w-full py-2 bg-cyan-800 hover:bg-cyan-700 disabled:opacity-40 rounded-lg text-sm font-bold text-white transition-all">
              {{ upgrading() ? 'Upgrading…' : 'Upgrade Hub' }}
            </button>
            @if (upgradeError()) {
              <p class="text-red-400 text-xs mt-2">{{ upgradeError() }}</p>
            }
          </div>

          <!-- Faction info -->
          <div class="border rounded-xl p-4" [class]="panelBorder()">
            <h3 [class]="titleColor()" class="text-xs uppercase tracking-widest mb-2">Faction</h3>
            <p [class]="factionColor()" class="font-bold uppercase text-sm">{{ campSvc.faction() }}</p>
            <p class="text-zinc-600 text-xs mt-1">{{ factionDesc() }}</p>
          </div>

          <!-- Narrative flags -->
          @if (activeFlags().length > 0) {
            <div class="border rounded-xl p-4" [class]="panelBorder()">
              <h3 [class]="titleColor()" class="text-xs uppercase tracking-widest mb-2">World State</h3>
              <ul class="space-y-1">
                @for (flag of activeFlags(); track flag) {
                  <li class="text-xs text-green-400 flex items-center gap-1">
                    <mat-icon class="text-xs scale-75">check_circle</mat-icon>
                    {{ flagLabel(flag) }}
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </div>

      <!-- Briefing Modal -->
      @if (selectedMission()) {
        <div class="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div class="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 max-w-lg w-full">
            <div class="flex items-center gap-3 mb-4">
              <span [class]="typeBadge(selectedMission()!.type)" class="text-xs font-bold px-3 py-1 rounded uppercase">{{ selectedMission()!.type }}</span>
              <h2 class="text-white font-bold text-lg">{{ selectedMission()!.title }}</h2>
            </div>
            <p class="text-zinc-400 text-sm mb-4">{{ selectedMission()!.briefing_text }}</p>
            <ul class="space-y-2 mb-5">
              @for (obj of selectedMission()!.objectives; track obj.id) {
                <li class="flex items-start gap-2 text-sm text-zinc-300">
                  <mat-icon class="text-cyan-500 text-base shrink-0">adjust</mat-icon>
                  {{ obj.description }}
                </li>
              }
            </ul>
            <div class="flex gap-3">
              <button (click)="selectedMission.set(null)" class="flex-1 py-2 border border-zinc-700 rounded-lg text-zinc-400 hover:text-white transition-all">
                Cancel
              </button>
              <button
                (click)="launchMission()"
                [disabled]="launching()"
                class="flex-1 py-2 bg-cyan-700 hover:bg-cyan-600 rounded-lg font-bold text-white transition-all disabled:opacity-40">
                {{ launching() ? 'Launching…' : 'Start Mission' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class CampaignHubComponent {
  router = inject(Router);
  campSvc = inject(CampaignService);

  selectedMission = signal<MissionBriefing | null>(null);
  upgrading = signal(false);
  upgradeError = signal('');
  launching = signal(false);

  missions = computed(() => this.campSvc.availableMissions());
  activeFlags = computed(() =>
    Object.entries(this.campSvc.narrativeFlags())
      .filter(([, v]) => v)
      .map(([k]) => k)
  );

  // Hub visual theming
  hubName() {
    const names = ['', 'Dingy Basement', 'Rented Office', 'Underground Bunker', 'Deep Web HQ', 'Subterranean Command Center'];
    return names[this.campSvc.hubLevel()] ?? 'Unknown';
  }

  hubBg() {
    const lvl = this.campSvc.hubLevel();
    if (lvl <= 1) return 'bg-black text-green-400';
    if (lvl <= 2) return 'bg-zinc-950 text-zinc-200';
    if (lvl <= 3) return 'bg-zinc-900 text-zinc-100';
    if (lvl <= 4) return 'bg-slate-950 text-blue-100';
    return 'bg-black text-cyan-100';
  }

  headerBorder() { return this.campSvc.hubLevel() <= 1 ? 'border-green-900/50' : 'border-zinc-800'; }
  panelBorder()  { return this.campSvc.hubLevel() <= 1 ? 'border-green-900/40 bg-green-900/5' : 'border-zinc-800 bg-zinc-900/50'; }
  titleColor()   { return this.campSvc.hubLevel() <= 1 ? 'text-green-400' : this.campSvc.hubLevel() >= 5 ? 'text-cyan-400' : 'text-zinc-300'; }

  factionColor() {
    return { shadow_broker: 'text-red-400', liberation_front: 'text-blue-400', ghost_protocol: 'text-purple-400' }[this.campSvc.faction()] ?? 'text-zinc-400';
  }

  factionDesc() {
    return {
      shadow_broker: 'Master of information. Every secret has a price.',
      liberation_front: 'Freedom fighters. The people\'s voice in the dark.',
      ghost_protocol: 'No name. No trace. Pure phantom.',
    }[this.campSvc.faction()] ?? '';
  }

  typeBadge(type: string) {
    return { infiltration: 'bg-blue-900 text-blue-300', sabotage: 'bg-orange-900 text-orange-300', defense: 'bg-green-900 text-green-300' }[type] ?? 'bg-zinc-700 text-zinc-300';
  }

  difficultyStars(d: number) { return d >= 4 ? 'text-red-400 text-xs' : d >= 3 ? 'text-yellow-400 text-xs' : 'text-zinc-500 text-xs'; }

  statusBadge(status: string) {
    return { available: 'bg-green-900/40 text-green-400', completed: 'bg-blue-900/40 text-blue-400', failed: 'bg-red-900/40 text-red-400', locked: 'bg-zinc-800 text-zinc-600' }[status] ?? 'bg-zinc-800 text-zinc-600';
  }

  missionCard(m: MissionBriefing) {
    const base = 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-600';
    if (m.status === 'available') return 'border-cyan-900/50 bg-cyan-900/10 hover:border-cyan-700';
    if (m.status === 'completed') return 'border-blue-900/40 bg-blue-900/5';
    if (m.status === 'failed') return 'border-red-900/40 bg-red-900/5';
    return base;
  }

  flagLabel(flag: string) { return flag.replace(/_/g, ' '); }

  openMission(m: MissionBriefing) {
    if (m.status !== 'available') return;
    this.selectedMission.set(m);
  }

  async launchMission() {
    const m = this.selectedMission();
    if (!m) return;
    this.launching.set(true);
    try {
      await this.campSvc.startMission(m.mission_id);
      this.selectedMission.set(null);
      this.router.navigate(['/campaign/mission', m.mission_id]);
    } catch (e: any) {
      alert(e?.error?.detail ?? 'Failed to start mission');
    } finally {
      this.launching.set(false);
    }
  }

  async upgradeHub() {
    this.upgrading.set(true);
    this.upgradeError.set('');
    try {
      await this.campSvc.upgradeHub();
    } catch (e: any) {
      this.upgradeError.set(e?.error?.detail ?? 'Upgrade failed');
    } finally {
      this.upgrading.set(false);
    }
  }
}
