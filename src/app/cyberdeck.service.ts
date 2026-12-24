import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface DeckChassis {
  key: string;
  name: string;
  max_slices: number;
  cost: number;
  effective_cost: number;
  discounted: boolean;
  discount_rule?: { axis: string; min: number; label: string } | null;
  perk: string;
  description: string;
  accent: string;
  owned: boolean;
  equipped: boolean;
  can_afford: boolean;
}

export interface DeckProgram {
  key: string;
  name: string;
  command: string;
  category: string;
  icon: string;
  color: string;
  uses_slices: boolean;
  summary: string;
  alignment_hint: string;
  level: number;
  owned: boolean;
  equipped: boolean;
  maxed: boolean;
  next_cost: number;
  can_afford: boolean;
}

export interface AlignmentInfo {
  white_hat: number;
  grey_hat: number;
  black_hat: number;
  label: string;
  color: string;
}

export interface CyberdeckSnapshot {
  callsign: string;
  credits: number;
  infamy: number;
  equipped_deck: string;
  equipped_deck_name: string;
  max_slices: number;
  equipped_programs: string[];
  max_slots: number;
  netruns_completed: number;
  alignment: AlignmentInfo;
  decks: DeckChassis[];
  programs: DeckProgram[];
  ice_catalog: Record<string, any>;
}

export interface OperatorState {
  user_id: number;
  callsign: string;
  team: string;
  node_id: string;
  trace: number;
  max_slices: number;
  allocated_slices: Record<string, number>;
  poisoned_slices: number;
  unbanked_credits: number;
  banked_credits: number;
  mask_turns: number;
  rollback_charges: number;
  equipped_programs: string[];
  program_levels: Record<string, number>;
  deck_key: string;
  jacked_out: boolean;
  actions_taken: number;
}

export interface FixerChoice {
  key: string;
  label: string;
  alignment: 'white' | 'grey' | 'black';
  rep_delta: number;
  bonus_credits: number;
  summary: string;
}

export interface FixerEmail {
  id: string;
  sender: string;
  handle: string;
  subject: string;
  timestamp_label: string;
  tier: number;
  reward_credits: number;
  contract_preset: string;
  body: string;
  choices: FixerChoice[];
  read: boolean;
  completed: boolean;
  choice_taken?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CyberdeckService {
  private http = inject(HttpClient);

  snapshot = signal<CyberdeckSnapshot | null>(null);
  inbox = signal<FixerEmail[]>([]);
  unreadCount = signal<number>(0);

  /** Live in-match operator cyberdeck state (synced in War Room & Midnight Netrun) */
  activeMatchId = signal<number | null>(null);
  liveOperator = signal<OperatorState | null>(null);
  lastCommandEvent = signal<{ matchId: number; command: string; source: 'cli' | 'hud' | 'inspector'; res: any; seq: number } | null>(null);
  private cmdSeq = 0;

  credits = computed(() => this.snapshot()?.credits ?? 0);
  callsign = computed(() => this.snapshot()?.callsign ?? 'DATA');
  alignment = computed(() => this.snapshot()?.alignment ?? {
    white_hat: 10, grey_hat: 15, black_hat: 10, label: 'Grey Hat', color: '#a78bfa'
  });

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  async loadCyberdeck(): Promise<CyberdeckSnapshot | null> {
    try {
      const data = await firstValueFrom(
        this.http.get<CyberdeckSnapshot>('/api/cyberdeck', { headers: this.authHeaders() })
      );
      this.snapshot.set(data);
      return data;
    } catch {
      return null;
    }
  }

  async buyItem(itemType: 'deck' | 'program', key: string): Promise<CyberdeckSnapshot> {
    const data = await firstValueFrom(
      this.http.post<CyberdeckSnapshot>(
        '/api/cyberdeck/buy',
        { item_type: itemType, key },
        { headers: this.authHeaders() }
      )
    );
    this.snapshot.set(data);
    return data;
  }

  async equipLoadout(equippedDeck?: string, equippedPrograms?: string[]): Promise<CyberdeckSnapshot> {
    const body: any = {};
    if (equippedDeck !== undefined) body.equipped_deck = equippedDeck;
    if (equippedPrograms !== undefined) body.equipped_programs = equippedPrograms;
    const data = await firstValueFrom(
      this.http.post<CyberdeckSnapshot>('/api/cyberdeck/equip', body, { headers: this.authHeaders() })
    );
    this.snapshot.set(data);
    return data;
  }

  async updateCallsign(callsign: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<{ callsign: string }>(
        '/api/cyberdeck/callsign',
        { callsign },
        { headers: this.authHeaders() }
      )
    );
    this.snapshot.update(s => (s ? { ...s, callsign: res.callsign } : s));
  }

  async loadInbox(): Promise<void> {
    try {
      const data = await firstValueFrom(
        this.http.get<{ emails: FixerEmail[]; unread_count: number; credits: number; alignment: AlignmentInfo }>(
          '/api/inbox',
          { headers: this.authHeaders() }
        )
      );
      this.inbox.set(data.emails);
      this.unreadCount.set(data.unread_count);
    } catch { /* ignore if unauth */ }
  }

  async markRead(emailId: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`/api/inbox/${emailId}/read`, {}, { headers: this.authHeaders() })
    );
    this.inbox.update(list => list.map(e => (e.id === emailId ? { ...e, read: true } : e)));
    this.unreadCount.set(this.inbox().filter(e => !e.read).length);
  }

  async resolveContract(emailId: string, choiceKey: string): Promise<any> {
    const res = await firstValueFrom(
      this.http.post<any>(
        `/api/inbox/${emailId}/resolve`,
        { choice_key: choiceKey },
        { headers: this.authHeaders() }
      )
    );
    await Promise.all([this.loadInbox(), this.loadCyberdeck()]);
    return res;
  }

  async launchContract(emailId: string): Promise<any> {
    return firstValueFrom(
      this.http.post<any>(`/api/inbox/${emailId}/launch`, {}, { headers: this.authHeaders() })
    );
  }

  async createNetrun(scenarioTier = 1): Promise<any> {
    return firstValueFrom(
      this.http.post<any>(
        '/api/netrun/create',
        { scenario_tier: scenarioTier, vs_bot: true },
        { headers: this.authHeaders() }
      )
    );
  }

  async executeCommand(
    matchId: number,
    command: string,
    targetNodeId?: string | null,
    source: 'cli' | 'hud' | 'inspector' = 'cli',
  ): Promise<any> {
    const res = await firstValueFrom(
      this.http.post<any>(
        `/api/matches/${matchId}/deck/command`,
        { command, target_node_id: targetNodeId ?? null },
        { headers: this.authHeaders() }
      )
    );
    if (res.operator_state) {
      this.liveOperator.set(res.operator_state);
    }
    this.lastCommandEvent.set({ matchId, command, source, res, seq: ++this.cmdSeq });
    if (res.jacked_out || res.netrun_state?.victory) {
      this.loadCyberdeck();
    }
    return res;
  }
}
