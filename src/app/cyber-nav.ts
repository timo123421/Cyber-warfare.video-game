import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CyberdeckService } from './cyberdeck.service';
import { SoundService } from './sound.service';
import { CosmeticsService } from './cosmetics.service';

@Component({
  selector: 'app-cyber-nav',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, MatIconModule],
  template: `
    <nav class="sticky top-0 z-40 min-h-14 bg-zinc-950/95 backdrop-blur border-b border-zinc-800/90 px-3 py-1.5 flex items-center gap-2 font-mono shrink-0">
      <!-- Brand -->
      <a routerLink="/lobby" (click)="sound.playClick()" class="flex items-center gap-2 group shrink-0">
        <div class="w-8 h-8 rounded-lg bg-cyan-950/90 border border-cyan-500/60 flex items-center justify-center shadow-[0_0_12px_rgba(6,182,212,0.35)]">
          <mat-icon class="text-cyan-400 text-lg">terminal</mat-icon>
        </div>
        <div class="leading-tight hidden sm:block">
          <span class="block text-xs font-black tracking-widest text-cyan-300 group-hover:text-cyan-200 transition">CYBERTWIN</span>
          <span class="hidden xl:block text-[9px] tracking-[0.2em] text-zinc-400 uppercase">Midnight Protocol OS</span>
        </div>
      </a>

      <!-- Nav Links (fits cleanly on 768px+ with zero truncation) -->
      <div class="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto">
        <a routerLink="/lobby"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">hub</mat-icon> Lobby
        </a>
        <button (click)="quickNetrun()"
           title="Instant 1-4P Midnight Protocol Netrun"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-emerald-400 hover:text-emerald-200 hover:bg-emerald-950/40 hover:border-emerald-700/60 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">memory</mat-icon> Netrun
        </button>
        <a routerLink="/deck"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           title="TheWire.org Black Market Cyberdeck"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">developer_board</mat-icon> Deck
        </a>
        <a routerLink="/inbox"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0 relative">
          <mat-icon class="text-sm scale-90">mail</mat-icon> Inbox
          @if (deckSvc.unreadCount() > 0) {
            <span class="px-1.5 rounded-full bg-rose-600 text-white text-[9px] font-bold">
              {{ deckSvc.unreadCount() }}
            </span>
          }
        </a>
        <a routerLink="/campaign"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">military_tech</mat-icon> Campaign
        </a>
        <a routerLink="/leaderboard"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">local_fire_department</mat-icon> Bounties
        </a>
        <a routerLink="/cosmetics"
           [routerLinkActive]="['!bg-cyan-950/90', '!border-cyan-400/80', '!text-cyan-200', 'font-bold']"
           [routerLinkActiveOptions]="{ exact: true }"
           (click)="sound.playClick()"
           class="px-2 py-1.5 rounded-lg border border-transparent text-[11px] text-zinc-400 hover:text-white hover:bg-zinc-900 transition flex items-center gap-1 whitespace-nowrap shrink-0">
          <mat-icon class="text-sm scale-90">palette</mat-icon> Themes
        </a>
      </div>

      <!-- Right Status HUD -->
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] text-amber-300 font-bold whitespace-nowrap"
              title="Dark-Web Credits (earned via Leech, Netruns & Contracts)">
          ⚡ {{ deckSvc.credits() | number }}
        </span>
        <span class="hidden xl:inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[11px] whitespace-nowrap"
              [style.color]="deckSvc.alignment().color"
              title="White / Grey / Black Hat Alignment">
          <span class="w-1.5 h-1.5 rounded-full" [style.background]="deckSvc.alignment().color"></span>
          {{ deckSvc.callsign() }} · {{ deckSvc.alignment().label }}
        </span>
        <button (click)="sound.toggleMute()"
                [title]="sound.muted() ? 'Unmute Cyber Synth SFX' : 'Mute Cyber Synth SFX'"
                class="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-cyan-500/60 flex items-center justify-center text-zinc-300 hover:text-cyan-300 transition">
          <mat-icon class="text-sm">{{ sound.muted() ? 'volume_off' : 'volume_up' }}</mat-icon>
        </button>
        <button (click)="toggleTheme()"
                title="Toggle Dark / Light Mode"
                class="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-cyan-500/60 flex items-center justify-center text-xs text-zinc-300 hover:text-cyan-300 transition">
          {{ cosmeticsSvc.uiTheme() === 'light' ? '🌙' : '☀️' }}
        </button>
      </div>
    </nav>
  `,
})
export class CyberNavComponent implements OnInit {
  deckSvc = inject(CyberdeckService);
  sound = inject(SoundService);
  cosmeticsSvc = inject(CosmeticsService);
  private router = inject(Router);

  ngOnInit() {
    if (!this.deckSvc.snapshot()) {
      this.deckSvc.loadCyberdeck();
    }
    if (this.deckSvc.inbox().length === 0) {
      this.deckSvc.loadInbox();
    }
  }

  toggleTheme() {
    this.sound.playClick();
    this.cosmeticsSvc.setUiTheme(
      this.cosmeticsSvc.uiTheme() === 'light' ? 'cyber' : 'light'
    );
  }

  async quickNetrun() {
    this.sound.playScan();
    try {
      const state = await this.deckSvc.createNetrun(1);
      this.router.navigate(['/netrun', state.match_id]);
    } catch {
      this.router.navigate(['/lobby']);
    }
  }
}
