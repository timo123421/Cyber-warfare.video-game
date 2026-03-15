import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatchService } from './match.service';
import { CampaignService } from './campaign.service';
import { CosmeticsService } from './cosmetics.service';

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black text-white flex flex-col items-center justify-center p-6 gap-8">
      <div class="text-center">
        <h1 class="text-4xl font-bold font-mono text-cyan-400 tracking-widest mb-1">CYBERTWIN</h1>
        <p class="text-zinc-500 text-xs uppercase tracking-widest">Multi-Team Cyber Operations Platform</p>
      </div>

      <div class="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-6">
        <!-- CREATE MATCH -->
        <div class="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col gap-4">
          <h2 class="text-lg font-bold font-mono text-cyan-300 flex items-center gap-2">
            <mat-icon class="text-cyan-500">add_circle</mat-icon>
            Create Match
          </h2>

          <div>
            <label class="text-xs text-zinc-500 uppercase tracking-widest mb-2 block">Scenario Tier</label>
            <div class="grid grid-cols-3 gap-2">
              @for (t of [1, 2, 3]; track t) {
                <button
                  (click)="selectedTier.set(t)"
                  [class]="tierClass(t)"
                  class="py-2 rounded-lg font-mono font-bold text-sm border transition-all">
                  Tier {{ t }}
                </button>
              }
            </div>
            <p class="text-xs text-zinc-600 mt-2">{{ tierDesc() }}</p>
          </div>

          @if (createdCode()) {
            <div class="bg-zinc-800 border border-cyan-500/40 rounded-xl p-4 text-center">
              <p class="text-xs text-zinc-500 mb-1">Share this code with teammates</p>
              <p class="text-3xl font-mono font-bold text-cyan-400 tracking-widest">{{ createdCode() }}</p>
              <button (click)="copyCode()" class="mt-2 text-xs text-zinc-500 hover:text-cyan-400 transition flex items-center gap-1 mx-auto">
                <mat-icon class="text-sm scale-75">content_copy</mat-icon>
                Copy
              </button>
            </div>
            <button (click)="goToMatch()" class="py-3 bg-cyan-700 hover:bg-cyan-600 rounded-xl font-bold font-mono transition-all">
              Enter War Room
            </button>
          } @else {
            <button
              (click)="createMatch()"
              [disabled]="creating()"
              class="py-3 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-40 rounded-xl font-bold font-mono transition-all">
              {{ creating() ? 'Creating…' : 'Create Match' }}
            </button>
          }

          @if (createError()) {
            <p class="text-red-400 text-xs">{{ createError() }}</p>
          }
        </div>

        <!-- JOIN MATCH -->
        <div class="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex flex-col gap-4">
          <h2 class="text-lg font-bold font-mono text-purple-300 flex items-center gap-2">
            <mat-icon class="text-purple-500">login</mat-icon>
            Join Match
          </h2>

          <div>
            <label class="text-xs text-zinc-500 uppercase tracking-widest mb-2 block">Match Code</label>
            <input
              [(ngModel)]="joinCode"
              maxlength="6"
              placeholder="ALPHA4"
              class="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-4 py-2 font-mono uppercase tracking-widest text-white placeholder-zinc-600 focus:outline-none focus:border-purple-500">
          </div>

          <div>
            <label class="text-xs text-zinc-500 uppercase tracking-widest mb-2 block">Team</label>
            <div class="grid grid-cols-3 gap-2">
              @for (team of teams; track team.id) {
                <button
                  (click)="selectedTeam.set(team.id)"
                  [class]="teamClass(team.id)"
                  class="py-2 rounded-lg font-mono font-bold text-sm border transition-all">
                  {{ team.label }}
                </button>
              }
            </div>
          </div>

          <button
            (click)="joinMatch()"
            [disabled]="joining() || !joinCode || !selectedTeam()"
            class="py-3 bg-purple-700 hover:bg-purple-600 disabled:opacity-40 rounded-xl font-bold font-mono transition-all">
            {{ joining() ? 'Joining…' : 'Join Match' }}
          </button>

          @if (joinError()) {
            <p class="text-red-400 text-xs">{{ joinError() }}</p>
          }
        </div>
      </div>

      <!-- CAMPAIGN MODE -->
      <div class="w-full max-w-3xl">
        <button
          (click)="enterCampaign()"
          [disabled]="startingCampaign()"
          class="w-full py-4 bg-zinc-900 border border-zinc-700 hover:border-yellow-600 hover:bg-yellow-900/10 rounded-2xl font-mono transition-all disabled:opacity-40 flex items-center justify-center gap-3">
          <mat-icon class="text-yellow-400">military_tech</mat-icon>
          <span class="font-bold text-yellow-400">Campaign Mode — The Zero-Day War</span>
          <span class="text-xs text-zinc-600 ml-2">Single player • 17 missions • Branching narrative</span>
        </button>
        @if (campaignError()) {
          <p class="text-red-400 text-xs text-center mt-2">{{ campaignError() }}</p>
        }
        @if (showFactionPicker()) {
          <div class="mt-3 p-4 bg-zinc-900 border border-yellow-700/40 rounded-xl flex gap-3">
            @for (f of factions; track f.id) {
              <button (click)="createCampaign(f.id)" class="flex-1 py-3 border border-zinc-700 hover:border-yellow-600 rounded-xl text-center transition-all">
                <p class="font-bold text-white text-sm">{{ f.label }}</p>
                <p class="text-zinc-500 text-xs mt-1">{{ f.desc }}</p>
              </button>
            }
          </div>
        }
      </div>

      <!-- SOLO PRACTICE -->
      <button (click)="router.navigate(['/dashboard'])" class="text-zinc-600 hover:text-zinc-400 font-mono text-sm flex items-center gap-2 transition">
        <mat-icon class="text-base">person</mat-icon>
        Solo Practice (single-player)
      </button>

    </div>
  `,
})
export class LobbyComponent {
  router = inject(Router);
  private matchSvc = inject(MatchService);
  private campSvc = inject(CampaignService);
  cosmeticsService = inject(CosmeticsService);

  // Campaign
  startingCampaign = signal(false);
  showFactionPicker = signal(false);
  campaignError = signal('');

  factions = [
    { id: 'shadow_broker',     label: 'Shadow Broker',     desc: 'Information is power.' },
    { id: 'liberation_front',  label: 'Liberation Front',  desc: 'The people\'s cipher.' },
    { id: 'ghost_protocol',    label: 'Ghost Protocol',    desc: 'No name. No trace.' },
  ];

  async enterCampaign() {
    // Check for existing campaign in localStorage
    const savedId = localStorage.getItem('ct_campaign_id');
    if (savedId) {
      this.startingCampaign.set(true);
      try {
        await this.campSvc.loadCampaign(Number(savedId));
        this.router.navigate(['/campaign']);
      } catch {
        localStorage.removeItem('ct_campaign_id');
        this.showFactionPicker.set(true);
      } finally {
        this.startingCampaign.set(false);
      }
    } else {
      this.showFactionPicker.set(true);
    }
  }

  async createCampaign(faction: string) {
    this.startingCampaign.set(true);
    this.campaignError.set('');
    try {
      const state = await this.campSvc.createCampaign(faction);
      localStorage.setItem('ct_campaign_id', String(state.campaign_id));
      this.showFactionPicker.set(false);
      this.router.navigate(['/campaign']);
    } catch (e: any) {
      this.campaignError.set(e?.error?.detail ?? 'Failed to create campaign');
    } finally {
      this.startingCampaign.set(false);
    }
  }

  selectedTier = signal<number>(1);
  creating = signal(false);
  createdCode = signal<string>('');
  createError = signal<string>('');

  joinCode = '';
  selectedTeam = signal<'red' | 'blue' | 'purple' | null>(null);
  joining = signal(false);
  joinError = signal<string>('');

  teams = [
    { id: 'red' as const, label: 'Red' },
    { id: 'blue' as const, label: 'Blue' },
    { id: 'purple' as const, label: 'Purple' },
  ];

  tierDesc() {
    return ['', 'Corporate espionage — phishing & lateral movement', 'Critical infrastructure — OT/ICS attacks', 'Nation-state — satellite & RF warfare'][this.selectedTier()];
  }

  tierClass(t: number) {
    const active = this.selectedTier() === t;
    return active ? 'border-cyan-500 bg-cyan-900/30 text-cyan-300' : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-zinc-500';
  }

  teamClass(t: string) {
    const active = this.selectedTeam() === t;
    const colors: Record<string, string> = {
      red: active ? 'border-red-500 bg-red-900/30 text-red-300' : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-red-700',
      blue: active ? 'border-blue-500 bg-blue-900/30 text-blue-300' : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-blue-700',
      purple: active ? 'border-purple-500 bg-purple-900/30 text-purple-300' : 'border-zinc-700 bg-zinc-800 text-zinc-400 hover:border-purple-700',
    };
    return colors[t];
  }

  async createMatch() {
    this.creating.set(true);
    this.createError.set('');
    try {
      const info = await this.matchSvc.createMatch(this.selectedTier());
      this.createdCode.set(info.match_code);
    } catch (e: any) {
      this.createError.set(e?.error?.detail ?? 'Failed to create match');
    } finally {
      this.creating.set(false);
    }
  }

  copyCode() {
    navigator.clipboard.writeText(this.createdCode());
  }

  goToMatch() {
    this.router.navigate(['/match', this.matchSvc.matchId()]);
  }

  async joinMatch() {
    const team = this.selectedTeam();
    if (!team) return;
    this.joining.set(true);
    this.joinError.set('');
    try {
      const info = await this.matchSvc.joinMatch(this.joinCode.toUpperCase(), team);
      this.router.navigate(['/match', info.match_id]);
    } catch (e: any) {
      this.joinError.set(e?.error?.detail ?? 'Failed to join match');
    } finally {
      this.joining.set(false);
    }
  }
}
