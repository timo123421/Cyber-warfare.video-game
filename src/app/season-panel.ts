import {
  Component, inject, signal, OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

interface SeasonInfo {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
}

interface PlayerRank {
  rank: number;
  infamy_earned: number;
  rank_tier: string;
}

@Component({
  selector: 'app-season-panel',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 flex items-center gap-4">
      <mat-icon class="text-amber-400 text-base shrink-0">military_tech</mat-icon>
      @if (season()) {
        <div class="flex-1 min-w-0">
          <p class="text-xs text-zinc-500 uppercase tracking-widest truncate">{{ season()!.name }}</p>
          <p class="text-xs text-zinc-600">{{ daysRemaining() }} days remaining</p>
        </div>
        @if (myRank()) {
          <div class="text-right shrink-0">
            <p class="text-xs text-zinc-500">Season Rank</p>
            <p class="text-sm font-bold text-amber-400">#{{ myRank()!.rank }}</p>
            <p class="text-xs text-zinc-600">{{ myRank()!.infamy_earned | number }} infamy</p>
          </div>
        }
      } @else {
        <span class="text-xs text-zinc-700">No active season</span>
      }
    </div>
  `,
})
export class SeasonPanelComponent implements OnInit {
  private http = inject(HttpClient);

  season = signal<SeasonInfo | null>(null);
  myRank = signal<PlayerRank | null>(null);

  ngOnInit() {
    this.loadSeason();
  }

  private async loadSeason() {
    try {
      const s = await firstValueFrom(
        this.http.get<SeasonInfo>('/api/seasons/current')
      );
      this.season.set(s);

      const rankings = await firstValueFrom(
        this.http.get<any[]>('/api/seasons/current/rankings', { headers: this.authHeaders() })
      );
      const me = rankings.find(r => r.is_me);
      if (me) this.myRank.set(me);
    } catch { /* not logged in / no season */ }
  }

  daysRemaining(): number {
    const s = this.season();
    if (!s?.end_date) return 0;
    const diff = new Date(s.end_date).getTime() - Date.now();
    return Math.max(0, Math.floor(diff / 86400000));
  }

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }
}
