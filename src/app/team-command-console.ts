import { Component, inject, signal, effect, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatchService, TeamProgression } from './match.service';
import { SimulationService } from './simulation.service';
import { CyberdeckService } from './cyberdeck.service';
import { SoundService } from './sound.service';

const WAR_SLASH_CMDS = [
  '/help', '/status', '/move', '/sniffer', '/dagger', '/leech',
  '/rainbow', '/hive', '/tunnel', '/spoon', '/gatekeeper',
  '/hunt', '/eradicate', '/mask', '/cloak', '/purge', '/slice', '/rollback', '/jackout',
];

interface ConsoleEntry {
  ts: Date;
  text: string;
  kind: 'sent' | 'ack' | 'tick' | 'score' | 'event' | 'system' | 'error' | 'win';
}

@Component({
  selector: 'app-team-command-console',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col bg-zinc-900 border rounded-xl overflow-hidden"
         [class]="borderClass()">

      <!-- Header -->
      <div class="px-4 py-2 border-b flex items-center gap-2 shrink-0" [class]="headerClass()">
        <span [class]="dotClass()" class="w-2 h-2 rounded-full animate-pulse"></span>
        <span class="font-mono font-bold text-sm uppercase tracking-wider">
          {{ matchSvc.myTeam() ?? '—' }} Command Console
        </span>
        <button
          (click)="showGuide.set(!showGuide())"
          class="ml-2 px-2 py-0.5 text-[10px] font-mono rounded border border-zinc-700 bg-zinc-800/80 text-zinc-300 hover:border-cyan-500 hover:text-cyan-300 transition">
          {{ showGuide() ? 'Hide Guide' : '? How to Prompt' }}
        </button>
        <span class="ml-auto font-mono text-xs opacity-60">
          {{ statusLabel() }}
          @if (matchSvc.latestTickId() > 0) {
            &nbsp;· Tick {{ matchSvc.latestTickId() }}/20
          }
        </span>
      </div>

      <!-- Live In-Match Leveling & Stacking Offensive/Defensive Bonus Bar -->
      @if (myProg(); as p) {
        <div class="px-3 py-2 bg-zinc-950/95 border-b border-zinc-800 font-mono text-[11px] space-y-1.5 shrink-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-600/60 text-amber-300 font-bold text-[10px]">
              LVL {{ p.level }}
            </span>
            <div class="flex-1 min-w-[70px] bg-zinc-800 rounded-full h-1.5 overflow-hidden">
              <div class="h-full bg-amber-400 transition-all duration-500"
                   [style.width.%]="xpPercent(p)"></div>
            </div>
            <span class="text-[10px] text-zinc-500 tabular-nums">{{ p.xp }}/{{ p.xp_to_next }} XP</span>
            <span class="text-[10px] text-rose-400 font-bold" title="Each stack: +5% attack/hunt roll & score multiplier (3+ = multi-node breach)">
              ⚔️x{{ p.offensive_stacks }}
            </span>
            <span class="text-[10px] text-cyan-400 font-bold" title="Each stack: +5% defense/block roll & -4% enemy breach (2+ = dual-node shield)">
              🛡️x{{ p.defensive_stacks }}
            </span>
            <span class="text-[10px] text-emerald-400">+{{ scoreBonusPct(p) }}% pts</span>
            <button
              (click)="toggleFocus(p)"
              title="Streak Momentum Focus: high-impact successful actions while prompting auto-stack this bonus"
              class="px-1.5 py-0.5 rounded border border-zinc-700 bg-zinc-900 hover:border-cyan-500 text-[10px] text-zinc-300 transition">
              Auto: {{ p.focus === 'offensive' ? '⚔️ Off' : '🛡️ Def' }}
            </button>
          </div>

          @if (p.unspent_points > 0) {
            <div class="flex items-center gap-2 pt-0.5">
              <span class="text-[10px] font-bold text-amber-300 animate-pulse">
                UPGRADE ({{ p.unspent_points }}):
              </span>
              <button
                (click)="spendUpgrade('offensive')"
                [disabled]="upgrading()"
                class="flex-1 py-1 px-2 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-600/60 text-rose-200 text-[10px] font-bold transition disabled:opacity-40">
                +⚔️ Stack Offense (+5% Atk / +12% Pts)
              </button>
              <button
                (click)="spendUpgrade('defensive')"
                [disabled]="upgrading()"
                class="flex-1 py-1 px-2 rounded bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-600/60 text-cyan-200 text-[10px] font-bold transition disabled:opacity-40">
                +🛡️ Stack Defense (+5% Def / Shield)
              </button>
            </div>
          }
        </div>
      }

      <!-- Collapsible In-Game Prompting Guide -->
      @if (showGuide() || log().length === 0) {
        <div class="px-3 py-2 bg-zinc-950/90 border-b border-zinc-800 font-mono text-[11px] text-zinc-300 space-y-1.5 shrink-0">
          <p class="text-cyan-400 font-bold uppercase tracking-wider text-[10px]">How to Play With Prompting</p>
          <p class="text-zinc-400 leading-snug">
            1. Every <span class="text-white">15 seconds</span>, all prompts from your teammates are combined to steer your team's Gemini AI agent.
          </p>
          <p class="text-zinc-400 leading-snug">
            2. <span class="text-white">Click any node</span> on the 2D/3D map to inspect its exact ID, IP, ports &amp; CVEs—then name that node, a MITRE ID, or CVE in your command!
          </p>
          <p class="text-zinc-400 leading-snug">
            3. <span class="text-yellow-400">Your Team Scoring:</span> {{ scoringHint() }}
          </p>
          <p class="text-zinc-400 leading-snug">
            4. <span class="text-amber-300">Leveling &amp; Stacks:</span> Successful actions earn XP &amp; Level-Ups! Stack <span class="text-rose-400">⚔️ Offense</span> or <span class="text-cyan-400">🛡️ Defense</span> above to boost combat rolls, unlock multi-node strikes/shields, and multiply points.
          </p>
        </div>
      }

      <!-- Log feed -->
      <div class="flex-1 overflow-y-auto p-3 flex flex-col gap-1 font-mono text-xs" #logContainer>
        @for (entry of log(); track $index) {
          <div class="flex gap-2 leading-relaxed" [class]="entryClass(entry.kind)">
            <span class="text-zinc-600 shrink-0 tabular-nums">{{ entry.ts | date:'HH:mm:ss' }}</span>
            <span class="break-all">{{ entry.text }}</span>
          </div>
        }
        @if (log().length === 0) {
          <p class="text-zinc-600 text-center mt-2 leading-relaxed">
            Click a Quick Prompt below or type your own directive once the match starts.
          </p>
        }
      </div>

      <!-- Score bar (shown when active) -->
      @if (matchSvc.matchStatus() === 'active' && hasDeltas()) {
        <div class="px-3 py-1.5 border-t border-zinc-800 flex gap-3 text-xs font-mono shrink-0">
          @for (team of ['red','blue','purple']; track team) {
            @if (delta(team) !== 0) {
              <span [class]="deltaClass(team)">
                {{ team.toUpperCase() }} {{ delta(team) > 0 ? '+' : '' }}{{ delta(team) }}
              </span>
            }
          }
        </div>
      }

      <!-- Level-Aware 1-Click Quick Prompt Chips -->
      @if (quickPrompts().length > 0) {
        <div class="px-3 pt-2 pb-1 border-t border-zinc-800/80 flex flex-wrap gap-1.5 shrink-0">
          @for (qp of quickPrompts(); track qp; let i = $index) {
            <button
              (click)="applyQuickPrompt(qp)"
              [title]="qp"
              class="px-2 py-1 text-[10px] font-mono rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 hover:border-cyan-500 text-zinc-300 truncate max-w-full transition text-left">
              ⚡ {{ qp.length > 52 ? (qp.slice(0, 52) + '…') : qp }}
            </button>
          }
        </div>
      }

      <!-- Input -->
      <div class="border-t p-2.5 flex items-center gap-2 shrink-0" [class]="inputBorderClass()">
        <input
          [(ngModel)]="draft"
          (keydown)="onInputKey($event)"
          [disabled]="!canInput()"
          [placeholder]="placeholder()"
          class="min-w-0 flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm font-mono
                 focus:outline-none disabled:opacity-40"
          [class]="focusClass()">
        <button
          (click)="send()"
          [disabled]="!canInput() || !draft.trim()"
          title="Type natural-language AI directives OR Midnight Protocol /commands (/dagger, /sniffer, /slice, /jackout)"
          class="shrink-0 px-3 py-2 rounded-lg font-mono font-bold text-sm transition-all disabled:opacity-40 flex items-center justify-center"
          [class]="btnClass()">
          <mat-icon class="text-base">send</mat-icon>
        </button>
      </div>
    </div>
  `,
})
export class TeamCommandConsoleComponent {
  matchSvc = inject(MatchService);
  simSvc = inject(SimulationService);
  private deckSvc = inject(CyberdeckService);
  private sound = inject(SoundService);

  draft = '';
  showGuide = signal<boolean>(false);
  upgrading = signal<boolean>(false);
  log = signal<ConsoleEntry[]>([]);
  private history: string[] = [];
  private historyIdx = -1;

  myProg = computed<TeamProgression | null>(() => {
    const team = this.matchSvc.myTeam();
    if (!team) return null;
    return this.matchSvc.progression()[team] ?? null;
  });

  constructor() {
    // React to new telemetry ticks
    effect(() => {
      const feed = this.matchSvc.telemetryFeed();
      if (feed.length === 0) return;
      const latest = feed[0];
      if (!latest?.tick_id) return;

      const entries: ConsoleEntry[] = [];

      entries.push({
        ts: new Date(),
        text: `━━ TICK ${latest.tick_id} · ${latest.kill_chain_stage ?? '—'} ━━`,
        kind: 'tick',
      });

      // Surface up to 4 events from this tick (including AI target node & summary)
      const events: any[] = latest.events ?? [];
      events.slice(0, 4).forEach(ev => {
        const icon = ev.success ? '✓' : '✗';
        const target = ev.cti_payload?.target_node_id ? ` -> ${ev.cti_payload.target_node_id}` : '';
        const summary = ev.cti_payload?.action_summary ? `: ${ev.cti_payload.action_summary}` : '';
        entries.push({
          ts: new Date(),
          text: `${icon} [${ev.framework}] ${ev.technique}${target}${summary}`,
          kind: 'event',
        });
      });
      if (events.length > 4) {
        entries.push({ ts: new Date(), text: `  … +${events.length - 4} more events`, kind: 'event' });
      }

      this.log.update(l => [...entries, ...l].slice(0, 200));
    });

    // React to score updates
    effect(() => {
      const deltas = this.matchSvc.lastTickDelta();
      if (!deltas || Object.keys(deltas).length === 0) return;
      const parts = Object.entries(deltas)
        .filter(([, v]) => v !== 0)
        .map(([team, v]) => `${team.toUpperCase()} ${v > 0 ? '+' : ''}${v}`)
        .join('  ');
      if (!parts) return;
      this.log.update(l => [{ ts: new Date(), text: `Score: ${parts}`, kind: 'score' }, ...l]);
    });

    // React to progression level-ups & momentum streaks
    effect(() => {
      const evs = this.matchSvc.progressionEvents();
      if (!evs || evs.length === 0) return;
      const entries: ConsoleEntry[] = evs.map(text => ({
        ts: new Date(),
        text: `★ ${text}`,
        kind: 'win',
      }));
      this.log.update(l => [...entries, ...l].slice(0, 200));
    }, { allowSignalWrites: true });

    // React to live Midnight Protocol Cyberdeck events from teammates
    effect(() => {
      const evs = this.matchSvc.deckEvents();
      if (evs.length === 0) return;
      const latest = evs[0];
      if (!latest?.summary) return;
      const tag = latest.callsign ? `[${latest.callsign}] ` : '';
      const pts = latest.scaled_score_delta ? ` (+${latest.scaled_score_delta} pts)` : '';
      const entryKind: ConsoleEntry['kind'] = latest.lockdown ? 'error' : 'ack';
      this.log.update(l => [{ ts: new Date(), text: `⚡ ${tag}${latest.summary}${pts}`, kind: entryKind }, ...l].slice(0, 200));
    }, { allowSignalWrites: true });

    // React to match status changes
    effect(() => {
      const status = this.matchSvc.matchStatus();
      if (status === 'active') {
        this.log.update(l => [{ ts: new Date(), text: 'Match started — submit prompts to guide your team', kind: 'system' }, ...l]);
      } else if (status === 'finished') {
        const winner = this.matchSvc.winner();
        const scores = this.matchSvc.finalScores();
        const scoreStr = scores
          ? Object.entries(scores).map(([t, s]) => `${t.toUpperCase()} ${s}`).join(' · ')
          : '';
        this.log.update(l => [
          { ts: new Date(), text: `Match over! Winner: ${winner?.toUpperCase() ?? '?'} · ${scoreStr}`, kind: 'win' },
          ...l,
        ]);
      }
    });
  }

  canSend(): boolean {
    return this.matchSvc.matchStatus() === 'active' && !!this.matchSvc.myTeam();
  }

  canInput(): boolean {
    return this.matchSvc.matchStatus() !== 'finished' && !!this.matchSvc.myTeam();
  }

  onInputKey(ev: KeyboardEvent) {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      this.send();
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      const raw = this.draft.trim();
      if (raw.startsWith('/') && !raw.includes(' ')) {
        const hit = WAR_SLASH_CMDS.find(c => c.startsWith(raw.toLowerCase()));
        if (hit) {
          this.draft = hit + ' ';
          this.sound.playClick();
        }
      } else if (raw.startsWith('/')) {
        const parts = raw.split(/\s+/);
        const last = parts[parts.length - 1].toLowerCase();
        const node = this.simSvc.nodes().find(n => n.id.toLowerCase().includes(last) || (n.mp_code ?? '').toLowerCase() === last);
        if (node) {
          parts[parts.length - 1] = node.id;
          this.draft = parts.join(' ');
          this.sound.playClick();
        }
      }
    } else if (ev.key === 'ArrowUp') {
      if (this.history.length > 0) {
        ev.preventDefault();
        this.historyIdx = Math.min(this.history.length - 1, this.historyIdx + 1);
        this.draft = this.history[this.historyIdx];
      }
    } else if (ev.key === 'ArrowDown') {
      if (this.historyIdx > 0) {
        ev.preventDefault();
        this.historyIdx--;
        this.draft = this.history[this.historyIdx];
      } else if (this.historyIdx === 0) {
        ev.preventDefault();
        this.historyIdx = -1;
        this.draft = '';
      }
    } else if (ev.key.length === 1) {
      this.sound.playKey();
    }
  }

  scoringHint(): string {
    const t = this.matchSvc.myTeam();
    if (t === 'red') return 'Attack success +10 · Kill chain +5 · Node compromised (>0.75) +20';
    if (t === 'blue') return 'Detection +5 · Attack blocked +10 · Node recovered +15';
    if (t === 'purple') return 'Sigma/YARA rule +10 · Gap found +5 · Caught Red attack +15';
    return 'Join Red, Blue, or Purple to steer your team AI.';
  }

  quickPrompts(): string[] {
    const team = this.matchSvc.myTeam();
    if (!team) return [];
    const levelPrompts = this.simSvc.activeLevel()?.suggested_prompts?.[team];
    if (levelPrompts && levelPrompts.length > 0) {
      return levelPrompts.slice(0, 3);
    }
    const fallbacks: Record<'red' | 'blue' | 'purple', string[]> = {
      red: [
        'Scan perimeter firewall for CVE exposure and establish foothold (MITRE T1190)',
        'Pivot laterally via SMB relay to core directory and dump credentials (T1003)',
        'Establish encrypted DNS-tunneled C2 beacon to bypass egress filters (T1071)',
      ],
      blue: [
        'Apply MITRE D3FEND D3-NI network isolation on exposed subnets and block C2 egress',
        'Revoke compromised Kerberos tickets and harden perimeter firewall ACLs (D3-CR)',
        'Contain infected endpoints and restore clean baseline configuration (D3-ER)',
      ],
      purple: [
        'Synthesize Sigma rule for lateral SMB/WinRM movement and YARA beacon signature (D3-NTF)',
        'Write Sysmon EventID 10 Sigma rule detecting credential access and privilege escalation',
        'Map detection gaps across perimeter and vault zones into MITRE D3FEND rules',
      ],
    };
    return fallbacks[team];
  }

  applyQuickPrompt(promptText: string) {
    this.draft = promptText;
  }

  xpPercent(p: TeamProgression): number {
    if (!p.xp_to_next) return 0;
    return Math.min(100, Math.round((p.xp / p.xp_to_next) * 100));
  }

  scoreBonusPct(p: TeamProgression): number {
    const team = this.matchSvc.myTeam();
    if (team === 'blue') {
      return p.defensive_stacks * 12 + p.offensive_stacks * 8;
    }
    return p.offensive_stacks * 12 + p.defensive_stacks * 8;
  }

  async spendUpgrade(bonusType: 'offensive' | 'defensive') {
    this.upgrading.set(true);
    try {
      await this.matchSvc.chooseUpgrade(bonusType, bonusType);
      this.log.update(l => [
        { ts: new Date(), text: `★ Stacked +1 ${bonusType.toUpperCase()} bonus for your team!`, kind: 'win' },
        ...l,
      ]);
    } catch {
      this.log.update(l => [{ ts: new Date(), text: '✗ Could not apply upgrade', kind: 'error' }, ...l]);
    } finally {
      this.upgrading.set(false);
    }
  }

  async toggleFocus(p: TeamProgression) {
    const nextFocus = p.focus === 'offensive' ? 'defensive' : 'offensive';
    try {
      await this.matchSvc.chooseUpgrade('focus_only', nextFocus);
    } catch { /* ignore */ }
  }

  placeholder(): string {
    const s = this.matchSvc.matchStatus();
    if (s === 'lobby') return 'Type /help or /slice cloak 3, or click Start Match…';
    if (s === 'finished') return 'Match finished';
    return `AI directive OR /dagger /sniffer /leech /jackout (Tab completes)…`;
  }

  statusLabel(): string {
    const s = this.matchSvc.matchStatus();
    return s === 'active' ? '● LIVE' : s === 'finished' ? '■ FINISHED' : '○ LOBBY';
  }

  hasDeltas(): boolean {
    return Object.values(this.matchSvc.lastTickDelta()).some(v => v !== 0);
  }

  delta(team: string): number {
    return this.matchSvc.lastTickDelta()[team] ?? 0;
  }

  async send() {
    const text = this.draft.trim();
    if (!text || !this.canInput()) return;
    this.draft = '';
    this.history.unshift(text);
    this.history = this.history.slice(0, 30);
    this.historyIdx = -1;
    this.log.update(l => [{ ts: new Date(), text: `> ${text}`, kind: 'sent' }, ...l]);

    // Instant Midnight Protocol Slash Command execution (zero 15s wait!)
    if (text.startsWith('/')) {
      const mid = this.matchSvc.matchId();
      if (!mid) return;
      try {
        const res = await this.deckSvc.executeCommand(mid, text, this.simSvc.selectedNodeId());
        this.sound.playSfx(res.sfx);
        for (const line of (res.logs ?? [res.summary])) {
          const lineKind: ConsoleEntry['kind'] = res.ok ? 'ack' : 'error';
          this.log.update(l => [{ ts: new Date(), text: String(line), kind: lineKind }, ...l].slice(0, 200));
        }
        if (res.level) this.simSvc.applyGeneratedLevel(res.level);
      } catch (e: any) {
        this.sound.playError();
        this.log.update(l => [{ ts: new Date(), text: `✗ ${e?.error?.detail ?? 'Command failed'}`, kind: 'error' }, ...l]);
      }
      return;
    }

    if (!this.canSend()) {
      this.log.update(l => [{ ts: new Date(), text: 'Match is in lobby — click Start Match for AI directives (or use /commands now!)', kind: 'system' }, ...l]);
      return;
    }
    try {
      await this.matchSvc.submitPrompt(text);
      this.sound.playClick();
      this.log.update(l => [{ ts: new Date(), text: '✓ Queued for next Gemini AI tick', kind: 'ack' }, ...l]);
    } catch {
      this.sound.playError();
      this.log.update(l => [{ ts: new Date(), text: '✗ Failed to send', kind: 'error' }, ...l]);
    }
  }

  private get team() { return this.matchSvc.myTeam() as string | null; }
  private lookup(map: Record<string, string>, fallback: string): string {
    return (this.team && map[this.team]) ? map[this.team] : fallback;
  }

  borderClass() {
    return this.lookup({ red: 'border-red-900/50', blue: 'border-blue-900/50', purple: 'border-purple-900/50' }, 'border-zinc-800');
  }
  headerClass() {
    return this.lookup(
      { red: 'border-red-900/40 bg-red-900/10 text-red-300', blue: 'border-blue-900/40 bg-blue-900/10 text-blue-300', purple: 'border-purple-900/40 bg-purple-900/10 text-purple-300' },
      'border-zinc-800 text-zinc-300'
    );
  }
  dotClass() {
    return this.lookup({ red: 'bg-red-500', blue: 'bg-blue-500', purple: 'bg-purple-500' }, 'bg-zinc-500');
  }
  inputBorderClass() {
    return this.lookup({ red: 'border-red-900/30', blue: 'border-blue-900/30', purple: 'border-purple-900/30' }, 'border-zinc-800');
  }
  focusClass() {
    return this.lookup({ red: 'focus:border-red-500', blue: 'focus:border-blue-500', purple: 'focus:border-purple-500' }, 'focus:border-zinc-500');
  }
  btnClass() {
    return this.lookup(
      { red: 'bg-red-700 hover:bg-red-600 text-white', blue: 'bg-blue-700 hover:bg-blue-600 text-white', purple: 'bg-purple-700 hover:bg-purple-600 text-white' },
      'bg-zinc-700 hover:bg-zinc-600 text-white'
    );
  }
  entryClass(kind: string): string {
    return {
      sent:   'text-zinc-200',
      ack:    'text-green-400',
      tick:   'text-cyan-500 font-bold',
      score:  'text-yellow-400',
      event:  'text-zinc-400',
      system: 'text-zinc-500 italic',
      error:  'text-red-400',
      win:    'text-yellow-300 font-bold',
    }[kind] ?? 'text-zinc-400';
  }
  deltaClass(team: string): string {
    return { red: 'text-red-400', blue: 'text-blue-400', purple: 'text-purple-400' }[team] ?? 'text-zinc-400';
  }
}
