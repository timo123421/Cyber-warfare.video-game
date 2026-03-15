import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { firstValueFrom } from 'rxjs';

export interface ScoreboardEntry {
  team: 'red' | 'blue' | 'purple';
  total_score: number;
  player_count: number;
}

export interface MatchInfo {
  match_id: number;
  match_code: string;
  status: 'lobby' | 'active' | 'finished';
  scenario_tier: number;
  player_count: number;
  team_counts: Record<string, number>;
}

export interface MultiplayerMessage {
  type?: string;          // 'SCORE_UPDATE' | 'MATCH_FINISHED' | undefined (telemetry)
  tick_id?: number;
  kill_chain_stage?: string;
  events?: any[];
  match_id?: number;
  deltas?: Record<string, number>;
  winner?: string;
  final_scores?: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class MatchService {
  private http = inject(HttpClient);
  private router = inject(Router);

  // ── State signals ──────────────────────────────────────────────────────────
  matchId        = signal<number | null>(null);
  matchCode      = signal<string>('');
  matchStatus    = signal<'lobby' | 'active' | 'finished'>('lobby');
  myTeam         = signal<'red' | 'blue' | 'purple' | null>(null);
  scenarioTier   = signal<number>(1);

  scores         = signal<ScoreboardEntry[]>([]);
  lastTickDelta  = signal<Record<string, number>>({});
  latestTickId   = signal<number>(0);
  telemetryFeed  = signal<MultiplayerMessage[]>([]);

  // Winner set when match finishes
  winner         = signal<string | null>(null);
  finalScores    = signal<Record<string, number> | null>(null);

  // Derived: sorted scoreboard
  sortedScores = computed(() =>
    [...this.scores()].sort((a, b) => b.total_score - a.total_score)
  );

  private socket$: WebSocketSubject<MultiplayerMessage> | null = null;
  private readonly BASE = '';  // same origin

  // ── Auth header helper ─────────────────────────────────────────────────────
  private headers(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? localStorage.getItem('ct_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  // ── Match lifecycle ────────────────────────────────────────────────────────
  async createMatch(tier: number): Promise<MatchInfo> {
    const info = await firstValueFrom(
      this.http.post<MatchInfo>(
        `${this.BASE}/api/matches`,
        { scenario_tier: tier },
        { headers: this.headers() }
      )
    );
    this.matchId.set(info.match_id);
    this.matchCode.set(info.match_code);
    this.matchStatus.set('lobby');
    this.scenarioTier.set(info.scenario_tier);
    return info;
  }

  async joinMatch(code: string, team: 'red' | 'blue' | 'purple'): Promise<MatchInfo> {
    const info = await firstValueFrom(
      this.http.post<MatchInfo>(
        `${this.BASE}/api/matches/join`,
        { match_code: code.toUpperCase(), team },
        { headers: this.headers() }
      )
    );
    this.matchId.set(info.match_id);
    this.matchCode.set(info.match_code);
    this.matchStatus.set(info.status as any);
    this.myTeam.set(team);
    this.scenarioTier.set(info.scenario_tier);
    this.connectToMatch(info.match_id);
    return info;
  }

  async startMatch(): Promise<void> {
    const id = this.matchId();
    if (!id) return;
    await firstValueFrom(
      this.http.post(`${this.BASE}/api/matches/${id}/start`, {}, { headers: this.headers() })
    );
    this.matchStatus.set('active');
  }

  async submitPrompt(text: string): Promise<void> {
    const id = this.matchId();
    if (!id) throw new Error('No active match');
    await firstValueFrom(
      this.http.post(
        `${this.BASE}/api/matches/${id}/prompt`,
        { prompt_text: text },
        { headers: this.headers() }
      )
    );
  }

  async fetchScoreboard(): Promise<void> {
    const id = this.matchId();
    if (!id) return;
    const entries = await firstValueFrom(
      this.http.get<ScoreboardEntry[]>(
        `${this.BASE}/api/matches/${id}/scoreboard`,
        { headers: this.headers() }
      )
    );
    this.scores.set(entries);
  }

  // ── WebSocket ──────────────────────────────────────────────────────────────
  connectToMatch(matchId: number): void {
    if (this.socket$) {
      this.socket$.complete();
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws/match/${matchId}`;

    this.socket$ = webSocket<MultiplayerMessage>(url);
    this.socket$.subscribe({
      next: (msg) => this.handleMessage(msg),
      error: () => setTimeout(() => this.connectToMatch(matchId), 3000),
    });
  }

  private handleMessage(msg: MultiplayerMessage): void {
    if (msg.type === 'SCORE_UPDATE') {
      this.lastTickDelta.set(msg.deltas ?? {});
      this.fetchScoreboard();   // refresh cumulative totals from DB
    } else if (msg.type === 'MATCH_FINISHED') {
      this.matchStatus.set('finished');
      this.winner.set(msg.winner ?? null);
      this.finalScores.set(msg.final_scores ?? null);
      this.fetchScoreboard();
    } else if (msg.tick_id) {
      // Standard telemetry frame
      this.latestTickId.set(msg.tick_id);
      this.telemetryFeed.update(feed => [msg, ...feed].slice(0, 50));
    }
  }

  disconnect(): void {
    this.socket$?.complete();
    this.socket$ = null;
  }

  // ── Reset (for leaving a match / returning to lobby) ──────────────────────
  reset(): void {
    this.disconnect();
    this.matchId.set(null);
    this.matchCode.set('');
    this.matchStatus.set('lobby');
    this.myTeam.set(null);
    this.scores.set([]);
    this.lastTickDelta.set({});
    this.latestTickId.set(0);
    this.telemetryFeed.set([]);
    this.winner.set(null);
    this.finalScores.set(null);
  }
}
