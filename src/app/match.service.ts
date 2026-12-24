import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { firstValueFrom } from 'rxjs';
import { SimulationService, GeneratedLevel } from './simulation.service';
import { CyberdeckService, OperatorState } from './cyberdeck.service';
import { SoundService } from './sound.service';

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

export interface TeamProgression {
  level: number;
  xp: number;
  xp_to_next: number;
  offensive_stacks: number;
  defensive_stacks: number;
  unspent_points: number;
  focus: 'offensive' | 'defensive';
}

export interface MultiplayerMessage {
  type?: string;          // 'LEVEL_GENERATED' | 'PROGRESSION_UPDATE' | 'MATCH_STARTED' | 'PLAYER_JOINED' | 'SCORE_UPDATE' | 'MATCH_FINISHED' | undefined (telemetry)
  tick_id?: number;
  kill_chain_stage?: string;
  events?: any[];
  match_id?: number;
  scenario_tier?: number;
  player_count?: number;
  level?: GeneratedLevel;
  progression?: Record<string, TeamProgression>;
  progression_events?: string[];
  deltas?: Record<string, number>;
  winner?: string;
  final_scores?: Record<string, number>;
  bots_enabled?: boolean;
  operator_state?: OperatorState;
  operators?: OperatorState[];
  command?: string;
  summary?: string;
  logs?: string[];
  sfx?: string;
  source_node_id?: string;
  target_node_id?: string;
  flow_type?: 'exploit' | 'scan' | 'c2' | 'data' | 'defense';
  flow_status?: 'allowed' | 'blocked';
  callsign?: string;
  team?: string;
  scaled_score_delta?: number;
  lockdown?: boolean;
}

@Injectable({ providedIn: 'root' })
export class MatchService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private simSvc = inject(SimulationService);
  private deckSvc = inject(CyberdeckService);
  private sound = inject(SoundService);

  // ── State signals ──────────────────────────────────────────────────────────
  matchId        = signal<number | null>(null);
  matchCode      = signal<string>('');
  matchStatus    = signal<'lobby' | 'active' | 'finished'>('lobby');
  myTeam         = signal<'red' | 'blue' | 'purple' | null>(null);
  scenarioTier   = signal<number>(1);
  rerollingLevel = signal<boolean>(false);
  botsEnabled    = signal<boolean>(true);
  deckEvents     = signal<MultiplayerMessage[]>([]);

  scores         = signal<ScoreboardEntry[]>([]);
  lastTickDelta  = signal<Record<string, number>>({});
  latestTickId   = signal<number>(0);
  telemetryFeed  = signal<MultiplayerMessage[]>([]);
  progression    = signal<Record<string, TeamProgression>>({});
  progressionEvents = signal<string[]>([]);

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

  async syncMatchState(matchId: number): Promise<void> {
    try {
      const state = await firstValueFrom(
        this.http.get<{
          match_id: number;
          match_code: string;
          status: 'lobby' | 'active' | 'finished';
          scenario_tier: number;
          my_team: 'red' | 'blue' | 'purple' | null;
          level?: GeneratedLevel | null;
          progression?: Record<string, TeamProgression> | null;
          bots_enabled?: boolean;
          my_operator?: OperatorState | null;
        }>(`${this.BASE}/api/matches/${matchId}/state`, { headers: this.headers() })
      );
      this.matchId.set(state.match_id);
      this.matchCode.set(state.match_code ?? '');
      this.matchStatus.set(state.status);
      this.scenarioTier.set(state.scenario_tier ?? 1);
      if (state.bots_enabled !== undefined) {
        this.botsEnabled.set(state.bots_enabled);
      }
      if (state.my_team) {
        this.myTeam.set(state.my_team);
      }
      if (state.level) {
        this.simSvc.applyGeneratedLevel(state.level);
      }
      if (state.progression) {
        this.progression.set(state.progression);
      }
      this.deckSvc.activeMatchId.set(matchId);
      if (state.my_operator) {
        this.deckSvc.liveOperator.set(state.my_operator);
      }
      this.deckSvc.loadCyberdeck();
    } catch {
      // Fall back to existing client state if state endpoint unavailable
    }
  }

  async toggleBots(enabled: boolean): Promise<void> {
    const id = this.matchId();
    if (!id) return;
    const res = await firstValueFrom(
      this.http.post<{ bots_enabled: boolean }>(
        `${this.BASE}/api/matches/${id}/bots`,
        { enabled },
        { headers: this.headers() }
      )
    );
    this.botsEnabled.set(res.bots_enabled);
  }

  async chooseUpgrade(
    bonusType: 'offensive' | 'defensive' | 'focus_only',
    focus?: 'offensive' | 'defensive'
  ): Promise<void> {
    const id = this.matchId();
    if (!id) return;
    const body: Record<string, string> = { bonus_type: bonusType };
    if (focus) body['focus'] = focus;
    const res = await firstValueFrom(
      this.http.post<{ team: string; progression: Record<string, TeamProgression> }>(
        `${this.BASE}/api/matches/${id}/upgrade`,
        body,
        { headers: this.headers() }
      )
    );
    if (res?.progression) {
      this.progression.set(res.progression);
    }
  }

  async rerollLevel(): Promise<void> {
    const id = this.matchId();
    if (!id || this.rerollingLevel()) return;
    this.rerollingLevel.set(true);
    try {
      const res = await firstValueFrom(
        this.http.post<{ match_id: number; level: GeneratedLevel }>(
          `${this.BASE}/api/matches/${id}/reroll-level`,
          {},
          { headers: this.headers() }
        )
      );
      if (res?.level) {
        this.simSvc.applyGeneratedLevel(res.level);
      }
    } finally {
      this.rerollingLevel.set(false);
    }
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
    const token = localStorage.getItem('cybertwin_token') ?? localStorage.getItem('ct_token') ?? '';
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const url = `${protocol}//${window.location.host}/ws/match/${matchId}${qs}`;

    this.socket$ = webSocket<MultiplayerMessage>(url);
    this.socket$.subscribe({
      next: (msg) => this.handleMessage(msg),
      error: () => setTimeout(() => this.connectToMatch(matchId), 3000),
    });
  }

  private handleMessage(msg: MultiplayerMessage): void {
    if (msg.type === 'LEVEL_GENERATED') {
      if (msg.level) {
        this.simSvc.applyGeneratedLevel(msg.level);
      }
    } else if (msg.type === 'BOTS_TOGGLED') {
      if (msg.bots_enabled !== undefined) {
        this.botsEnabled.set(msg.bots_enabled);
      }
    } else if (msg.type === 'DECK_EVENT') {
      if (msg.level) {
        this.simSvc.applyGeneratedLevel(msg.level);
      }
      if (msg.progression) {
        this.progression.set(msg.progression);
      }
      if (msg.progression_events && msg.progression_events.length > 0) {
        this.progressionEvents.set(msg.progression_events);
        this.sound.playLevelUp();
      }
      if (msg.source_node_id && msg.target_node_id && msg.source_node_id !== msg.target_node_id) {
        this.simSvc.triggerPacketFlow(
          msg.source_node_id,
          msg.target_node_id,
          msg.flow_type || 'scan',
          `/${msg.command ?? 'cmd'}`,
          msg.flow_status || 'allowed'
        );
      }
      this.deckEvents.update(list => [msg, ...list].slice(0, 40));
      if (msg.scaled_score_delta && msg.scaled_score_delta > 0) {
        this.fetchScoreboard();
      }
    } else if (msg.type === 'PROGRESSION_UPDATE') {
      if (msg.progression) {
        this.progression.set(msg.progression);
      }
    } else if (msg.type === 'MATCH_STARTED') {
      this.matchStatus.set('active');
      if (msg.scenario_tier) {
        this.scenarioTier.set(msg.scenario_tier);
      }
      if (msg.level && !this.simSvc.activeLevel()) {
        this.simSvc.applyGeneratedLevel(msg.level);
      }
      if (msg.progression) {
        this.progression.set(msg.progression);
      }
      this.fetchScoreboard();
    } else if (msg.type === 'PLAYER_JOINED') {
      this.fetchScoreboard();
    } else if (msg.type === 'SCORE_UPDATE') {
      if (this.matchStatus() === 'lobby') {
        this.matchStatus.set('active');
      }
      this.lastTickDelta.set(msg.deltas ?? {});
      if (msg.progression) {
        this.progression.set(msg.progression);
      }
      if (msg.progression_events && msg.progression_events.length > 0) {
        this.progressionEvents.set(msg.progression_events);
      }
      this.fetchScoreboard();   // refresh cumulative totals from DB
    } else if (msg.type === 'MATCH_FINISHED') {
      this.matchStatus.set('finished');
      this.winner.set(msg.winner ?? null);
      this.finalScores.set(msg.final_scores ?? null);
      this.fetchScoreboard();
    } else if (msg.tick_id) {
      // Standard telemetry frame
      if (this.matchStatus() === 'lobby') {
        this.matchStatus.set('active');
      }
      this.latestTickId.set(msg.tick_id);
      this.telemetryFeed.update(feed => [msg, ...feed].slice(0, 50));
      if (this.scores().length === 0) {
        this.fetchScoreboard();
      }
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
    this.progression.set({});
    this.progressionEvents.set([]);
    this.deckEvents.set([]);
    this.deckSvc.activeMatchId.set(null);
    this.deckSvc.liveOperator.set(null);
    this.simSvc.activeLevel.set(null);
  }
}
