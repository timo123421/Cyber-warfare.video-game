import {
  Component, inject, signal, OnInit, computed
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { CyberNavComponent } from './cyber-nav';

interface LeaderboardEntry {
  rank: number;
  user_id: number;
  username: string;
  faction: string;
  infamy: number;
  title: string;
  is_bounty: boolean;
  bounty_value: number;
  is_me: boolean;
}

@Component({
  selector: 'app-infamy-leaderboard',
  standalone: true,
  imports: [CommonModule, MatIconModule, CyberNavComponent],
  template: `
    <div class="min-h-screen cyber-hex-bg font-mono flex flex-col">
      <app-cyber-nav></app-cyber-nav>
      <div class="p-4 max-w-6xl w-full mx-auto">

      <!-- Header -->
      <div class="flex items-center gap-3 mb-6">
        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400">
          <mat-icon class="text-base">arrow_back</mat-icon>
        </button>
        <mat-icon class="text-red-500">local_fire_department</mat-icon>
        <h1 class="text-red-400 font-bold tracking-widest text-lg">INFAMY LEADERBOARD</h1>
        <span class="text-zinc-600 text-xs ml-auto">TOP {{ entries().length }}</span>
      </div>

      <!-- Table header -->
      <div class="grid grid-cols-12 gap-2 text-xs text-zinc-600 uppercase tracking-widest px-3 mb-2">
        <span class="col-span-1">#</span>
        <span class="col-span-3">Operator</span>
        <span class="col-span-2">Faction</span>
        <span class="col-span-2">Title</span>
        <span class="col-span-2 text-right">Infamy</span>
        <span class="col-span-2 text-right">Bounty</span>
      </div>

      <!-- Rows -->
      <div class="flex flex-col gap-1">
        @for (entry of entries(); track entry.user_id) {
          <div class="grid grid-cols-12 gap-2 items-center px-3 py-2 rounded-lg transition-all cursor-default"
            [class]="rowClass(entry)">

            <!-- Rank -->
            <span class="col-span-1 font-bold" [class]="rankColor(entry.rank)">
              {{ entry.rank }}
            </span>

            <!-- Username -->
            <div class="col-span-3 flex items-center gap-2">
              @if (entry.is_me) {
                <mat-icon class="text-cyan-400 text-xs">person</mat-icon>
              }
              <span class="text-sm truncate" [class]="entry.is_me ? 'text-cyan-300 font-bold' : 'text-zinc-300'">
                {{ entry.username }}
              </span>
            </div>

            <!-- Faction -->
            <span class="col-span-2 text-xs text-zinc-500 truncate">{{ entry.faction || '—' }}</span>

            <!-- Title -->
            <span class="col-span-2 text-xs" [class]="titleColor(entry.infamy)">{{ entry.title }}</span>

            <!-- Infamy -->
            <span class="col-span-2 text-right font-bold text-white">
              {{ entry.infamy | number }}
            </span>

            <!-- Bounty -->
            <div class="col-span-2 flex justify-end items-center gap-1">
              @if (entry.is_bounty) {
                <span class="bg-red-900/60 border border-red-700/50 text-red-300 text-xs px-2 py-0.5 rounded font-bold">
                  BOUNTY {{ entry.bounty_value | number }}
                </span>
                <button (click)="challengeBounty(entry)" class="text-red-500 hover:text-red-400 ml-1">
                  <mat-icon class="text-xs">gps_fixed</mat-icon>
                </button>
              } @else {
                <span class="text-zinc-700 text-xs">—</span>
              }
            </div>
          </div>
        }
      </div>

      @if (loading()) {
        <div class="flex justify-center py-12">
          <mat-icon class="text-zinc-600 animate-spin">autorenew</mat-icon>
        </div>
      }

      @if (!loading() && entries().length === 0) {
        <p class="text-center text-zinc-700 py-12">No infamy data yet. Complete Netruns or campaign missions to earn infamy.</p>
      }
      </div>
    </div>
  `,
})
export class InfamyLeaderboardComponent implements OnInit {
  router = inject(Router);
  private http = inject(HttpClient);

  entries = signal<LeaderboardEntry[]>([]);
  loading = signal(true);

  ngOnInit() {
    this.loadLeaderboard();
  }

  private async loadLeaderboard() {
    try {
      const data = await firstValueFrom(
        this.http.get<LeaderboardEntry[]>('/api/leaderboard/infamy', { headers: this.authHeaders() })
      );
      this.entries.set(data);
    } catch { /* not logged in or empty */ } finally {
      this.loading.set(false);
    }
  }

  challengeBounty(entry: LeaderboardEntry) {
    // Queue a ranked match against this bounty target
    this.router.navigate(['/lobby'], { queryParams: { challenge: entry.user_id } });
  }

  rowClass(entry: LeaderboardEntry): string {
    if (entry.is_me) return 'bg-cyan-950/30 border border-cyan-800/30';
    if (entry.is_bounty) return 'bg-red-950/20 border border-red-900/20';
    return 'bg-zinc-900 border border-zinc-800';
  }

  rankColor(rank: number): string {
    if (rank === 1) return 'text-yellow-400';
    if (rank === 2) return 'text-zinc-300';
    if (rank === 3) return 'text-amber-600';
    return 'text-zinc-600';
  }

  titleColor(infamy: number): string {
    if (infamy >= 5000) return 'text-purple-400';
    if (infamy >= 1000) return 'text-red-400';
    if (infamy >= 500)  return 'text-orange-400';
    if (infamy >= 100)  return 'text-yellow-400';
    return 'text-zinc-600';
  }

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }
}
