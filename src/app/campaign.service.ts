import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface MissionObjective {
  id: string;
  description: string;
  completed: boolean;
}

export interface MissionBriefing {
  mission_id: string;
  title: string;
  type: 'infiltration' | 'sabotage' | 'defense';
  briefing_text: string;
  objectives: MissionObjective[];
  difficulty: number;
  reward_currency: number;
  reward_infamy: number;
  status: 'locked' | 'available' | 'completed' | 'failed';
  requires_flags: string[];
  narrative_unlocks: string[];
}

export interface NarrativeChoiceDef {
  key: string;
  label: string;
  consequence_hint: string;
  flag_set: string;
}

export interface CampaignState {
  campaign_id: number;
  faction: string;
  hub_level: number;
  currency: number;
  infamy: number;
  narrative_flags: Record<string, boolean>;
  available_missions: MissionBriefing[];
}

export interface MissionTickResult {
  mission_id: string;
  mission_type: string;
  tick: number;
  alert_level: number;
  completed_objectives: string[];
  failed: boolean;
  succeeded: boolean;
  pending_choices: NarrativeChoiceDef[];
  countdown_remaining: number;
  damage_meters: Record<string, number>;
  current_wave: number;
  total_waves: number;
  traceback_pct: number;
  enemies_in_wave: number;
  event?: string;
  reason?: string;
}

@Injectable({ providedIn: 'root' })
export class CampaignService {
  private http = inject(HttpClient);
  private readonly BASE = '';

  // ── State signals ─────────────────────────────────────────────────────────
  campaignId      = signal<number | null>(null);
  faction         = signal<string>('');
  hubLevel        = signal<number>(1);
  currency        = signal<number>(0);
  infamy          = signal<number>(0);
  narrativeFlags  = signal<Record<string, boolean>>({});
  availableMissions = signal<MissionBriefing[]>([]);
  activeMission   = signal<MissionBriefing | null>(null);
  missionState    = signal<MissionTickResult | null>(null);

  // ── Auth helper ───────────────────────────────────────────────────────────
  private headers(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  private applyState(s: CampaignState) {
    this.campaignId.set(s.campaign_id);
    this.faction.set(s.faction);
    this.hubLevel.set(s.hub_level);
    this.currency.set(s.currency);
    this.infamy.set(s.infamy);
    this.narrativeFlags.set(s.narrative_flags);
    this.availableMissions.set(s.available_missions);
  }

  // ── Campaign lifecycle ────────────────────────────────────────────────────
  async createCampaign(faction: string): Promise<CampaignState> {
    const state = await firstValueFrom(
      this.http.post<CampaignState>(`${this.BASE}/api/campaign`, { faction }, { headers: this.headers() })
    );
    this.applyState(state);
    return state;
  }

  async loadCampaign(id: number): Promise<CampaignState> {
    const state = await firstValueFrom(
      this.http.get<CampaignState>(`${this.BASE}/api/campaign/${id}`, { headers: this.headers() })
    );
    this.applyState(state);
    return state;
  }

  async refreshMissions(): Promise<void> {
    const id = this.campaignId();
    if (!id) return;
    const missions = await firstValueFrom(
      this.http.get<MissionBriefing[]>(`${this.BASE}/api/campaign/${id}/missions`, { headers: this.headers() })
    );
    this.availableMissions.set(missions);
  }

  // ── Mission actions ───────────────────────────────────────────────────────
  async startMission(missionId: string): Promise<MissionTickResult> {
    const id = this.campaignId();
    if (!id) throw new Error('No active campaign');
    const result = await firstValueFrom(
      this.http.post<MissionTickResult>(
        `${this.BASE}/api/campaign/${id}/missions/${missionId}/start`,
        {},
        { headers: this.headers() }
      )
    );
    const mission = this.availableMissions().find(m => m.mission_id === missionId) ?? null;
    this.activeMission.set(mission);
    this.missionState.set(result);
    return result;
  }

  async submitAction(actionType: string, target?: string): Promise<MissionTickResult> {
    const id = this.campaignId();
    const m = this.activeMission();
    if (!id || !m) throw new Error('No active mission');
    const result = await firstValueFrom(
      this.http.post<MissionTickResult>(
        `${this.BASE}/api/campaign/${id}/missions/${m.mission_id}/action`,
        { action_type: actionType, target },
        { headers: this.headers() }
      )
    );
    this.missionState.set(result);
    if (result.succeeded || result.failed) {
      this.activeMission.set(null);
      await this.loadCampaign(id);
    }
    return result;
  }

  async submitChoice(choiceKey: string): Promise<void> {
    const id = this.campaignId();
    const m = this.activeMission();
    if (!id || !m) return;
    const result = await firstValueFrom(
      this.http.post<{ flags: Record<string, boolean> }>(
        `${this.BASE}/api/campaign/${id}/missions/${m.mission_id}/choice`,
        { choice_key: choiceKey },
        { headers: this.headers() }
      )
    );
    this.narrativeFlags.set(result.flags);
  }

  async upgradeHub(): Promise<void> {
    const id = this.campaignId();
    if (!id) return;
    const result = await firstValueFrom(
      this.http.post<{ hub_level: number; currency: number }>(
        `${this.BASE}/api/campaign/${id}/hub/upgrade`,
        {},
        { headers: this.headers() }
      )
    );
    this.hubLevel.set(result.hub_level);
    this.currency.set(result.currency);
  }
}
