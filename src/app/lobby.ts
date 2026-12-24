import { Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';
import { MatchService } from './match.service';
import { CampaignService } from './campaign.service';
import { CyberdeckService } from './cyberdeck.service';
import { SoundService } from './sound.service';
import { CyberNavComponent } from './cyber-nav';
import { SeasonPanelComponent } from './season-panel';

interface OpenRoom {
  match_id: number;
  match_code: string;
  mode: string;
  title: string;
  status: string;
  scenario_tier: number;
  player_count: number;
  max_players: number;
  route: string;
}

@Component({
  selector: 'app-lobby',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule, CyberNavComponent, SeasonPanelComponent],
  template: `
    <div class="min-h-screen cyber-hex-bg text-white flex flex-col font-mono">
      <app-cyber-nav></app-cyber-nav>

      <main class="max-w-7xl w-full mx-auto p-5 flex flex-col gap-6">
        <!-- Hero Banner + Universal Friend Join Bar -->
        <section class="cyber-card rounded-2xl p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          <div class="space-y-1.5">
            <div class="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-cyan-950/90 border border-cyan-600/60 text-[10px] text-cyan-300 font-bold uppercase tracking-widest">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              7 Playable Modes · Midnight Protocol Cyberdeck · Gemini Procedural Grids
            </div>
            <h1 class="text-2xl sm:text-3xl font-black tracking-widest text-white">
              CYBERTWIN <span class="text-cyan-400">//</span> MIDNIGHT PROTOCOL
            </h1>
            <p class="text-xs text-zinc-400 max-w-2xl">
              Jack in solo or with friends on LAN/Wi-Fi. Customize your 8-14 Slice Cyberdeck, crack hidden ICE with
              <span class="text-cyan-300">/dagger /sniffer /leech /rainbow</span>, level up mid-match, and bank Credits before Trace hits 100%.
            </p>
          </div>

          <!-- Universal Join ANY Room by 6-Char Code -->
          <div class="w-full lg:w-96 bg-zinc-950/90 border border-purple-700/60 rounded-xl p-3.5 space-y-2.5 shrink-0">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-bold uppercase tracking-widest text-purple-300 flex items-center gap-1">
                <mat-icon class="text-sm">group_add</mat-icon> Join Friend's Room (Any Mode)
              </span>
              <div class="flex gap-1">
                @for (t of teams; track t.id) {
                  <button (click)="joinTeam.set(t.id); sound.playClick()"
                          [class]="joinTeam() === t.id ? teamActiveClass(t.id) : 'bg-zinc-900 border-zinc-700 text-zinc-500'"
                          class="px-1.5 py-0.5 rounded border text-[10px] font-bold transition">
                    {{ t.label }}
                  </button>
                }
              </div>
            </div>
            <div class="flex gap-2">
              <input [(ngModel)]="joinCode" (keydown.enter)="joinAnyRoom()" maxlength="6" placeholder="6-CHAR CODE"
                     class="flex-1 bg-zinc-900 border border-zinc-700 focus:border-purple-400 rounded-lg px-3 py-2 text-sm font-bold uppercase tracking-widest text-white focus:outline-none">
              <button (click)="joinAnyRoom()" [disabled]="joining() || joinCode.trim().length < 6"
                      class="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-600 disabled:opacity-40 text-xs font-bold text-white transition">
                {{ joining() ? '…' : 'JOIN' }}
              </button>
            </div>
            @if (joinError()) {
              <p class="text-rose-400 text-[11px]">{{ joinError() }}</p>
            }
          </div>
        </section>

        <!-- Live Open Rooms Browser + Season Widget -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-8 cyber-card rounded-2xl p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <h2 class="text-xs font-bold uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                Live Open Rooms (1-Click Join With Friends)
              </h2>
              <button (click)="refreshOpenRooms()" class="text-[11px] text-zinc-400 hover:text-cyan-300 flex items-center gap-1">
                <mat-icon class="text-xs">refresh</mat-icon> Refresh
              </button>
            </div>

            @if (openRooms().length > 0) {
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                @for (rm of openRooms(); track rm.match_id) {
                  <div class="bg-zinc-950/90 border border-zinc-800 hover:border-emerald-500/60 rounded-xl p-3 flex items-center justify-between gap-2 transition">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span class="px-1.5 py-0.2 rounded bg-cyan-950 border border-cyan-700/60 text-cyan-300 text-[10px] font-bold">
                          {{ rm.match_code }}
                        </span>
                        <span class="text-[10px] text-amber-300 uppercase">{{ modeLabel(rm.mode) }}</span>
                      </div>
                      <p class="text-xs font-bold text-white truncate mt-1">{{ rm.title }}</p>
                      <p class="text-[10px] text-zinc-500">{{ rm.player_count }}/{{ rm.max_players }} players · {{ rm.status }}</p>
                    </div>
                    <button (click)="quickJoinRoom(rm)" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold shrink-0 transition">
                      JOIN
                    </button>
                  </div>
                }
              </div>
            } @else {
              <p class="text-xs text-zinc-500 py-2">
                No active rooms yet — host any mode below and it will instantly appear here for your friends!
              </p>
            }
          </div>

          <div class="lg:col-span-4 flex flex-col gap-3">
            <app-season-panel></app-season-panel>
            <div class="grid grid-cols-2 gap-2">
              <a routerLink="/deck" (click)="sound.playClick()"
                 class="cyber-card rounded-xl p-3 flex flex-col gap-1 hover:border-amber-500 transition">
                <span class="text-xs font-bold text-amber-300 flex items-center gap-1">
                  <mat-icon class="text-sm">developer_board</mat-icon> Cyberdeck
                </span>
                <span class="text-[10px] text-zinc-400">12 Programs · 4 Rigs</span>
              </a>
              <a routerLink="/inbox" (click)="sound.playClick()"
                 class="cyber-card rounded-xl p-3 flex flex-col gap-1 hover:border-cyan-500 transition">
                <span class="text-xs font-bold text-cyan-300 flex items-center gap-1">
                  <mat-icon class="text-sm">mail</mat-icon> Fixer Inbox
                </span>
                <span class="text-[10px] text-zinc-400">10 Contracts · Hat Rep</span>
              </a>
            </div>
          </div>
        </section>

        <!-- Primary Featured Modes: Cyber War Room & Midnight Netrun -->
        <section class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <!-- MODE 1: 64-Player War Room -->
          <div class="cyber-card rounded-2xl p-5 flex flex-col gap-4 border-cyan-800/60">
            <div class="flex items-start justify-between">
              <div>
                <span class="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 text-[10px] font-bold uppercase">Flagship · 1-64 Players</span>
                <h2 class="text-lg font-black text-white mt-1 flex items-center gap-2">
                  <mat-icon class="text-cyan-400">public</mat-icon> Cyber War Room (Red vs Blue vs Purple)
                </h2>
                <p class="text-xs text-zinc-400 mt-1">
                  Gemini AI generates a unique facility every game. Level up, stack Offense/Defense bonuses, cast Cyberdeck /commands instantly, and steer team AI every 15s!
                </p>
              </div>
            </div>

            <div class="grid grid-cols-3 gap-2">
              @for (t of [1, 2, 3]; track t) {
                <button (click)="selectedTier.set(t); sound.playClick()"
                        [class]="selectedTier() === t ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'"
                        class="py-1.5 rounded-lg border text-xs font-bold transition">
                  Tier {{ t }}
                </button>
              }
            </div>
            <p class="text-[11px] text-zinc-500 -mt-2">{{ tierDesc() }}</p>

            <div class="grid grid-cols-3 gap-2">
              @for (team of teams; track team.id) {
                <button (click)="hostTeam.set(team.id); sound.playClick()"
                        [class]="hostTeam() === team.id ? teamActiveClass(team.id) : 'border-zinc-700 bg-zinc-900 text-zinc-400'"
                        class="py-1.5 rounded-lg border text-xs font-bold transition">
                  Host as {{ team.label }}
                </button>
              }
            </div>

            @if (createdCode()) {
              <div class="bg-zinc-950 border border-cyan-500/50 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <span class="text-[10px] text-zinc-500 block">ROOM CODE (SHARE WITH FRIENDS)</span>
                  <span class="text-2xl font-black text-cyan-300 tracking-widest">{{ createdCode() }}</span>
                </div>
                <button (click)="enterCreatedWarRoom()" [disabled]="busyMode() === 'war_room'"
                        class="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition">
                  Enter War Room →
                </button>
              </div>
            } @else {
              <button (click)="hostWarRoom()" [disabled]="busyMode() !== ''"
                      class="w-full py-3 rounded-xl bg-cyan-700 hover:bg-cyan-600 disabled:opacity-40 text-white font-bold text-sm transition shadow-[0_0_18px_rgba(6,182,212,0.25)]">
                {{ busyMode() === 'war_room' ? 'Generating Gemini Level…' : 'Host Cyber War Room (AI Bots Enabled)' }}
              </button>
            }
          </div>

          <!-- MODE 2: Midnight Protocol Tactical Netrun -->
          <div class="cyber-card rounded-2xl p-5 flex flex-col gap-4 border-fuchsia-800/60">
            <div>
              <span class="px-2 py-0.5 rounded bg-fuchsia-950 text-fuchsia-300 text-[10px] font-bold uppercase">Midnight Protocol · 1-4P Co-op / Solo</span>
              <h2 class="text-lg font-black text-white mt-1 flex items-center gap-2">
                <mat-icon class="text-fuchsia-400">memory</mat-icon> Midnight Netrun (Deckbuilder Heist)
              </h2>
              <p class="text-xs text-zinc-400 mt-1">
                Pure tactical cyberspace netrunning! Allocate 8-14 Slices, Sniff hidden Icewall/Hangman/Scorpion/Crow ICE, evade the patrolling Kraken Daemon, crack Vault v0, and /jackout with Credits!
              </p>
            </div>

            <div class="grid grid-cols-3 gap-2">
              @for (t of [1, 2, 3]; track t) {
                <button (click)="netrunTier.set(t); sound.playClick()"
                        [class]="netrunTier() === t ? 'border-fuchsia-400 bg-fuchsia-950/60 text-fuchsia-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'"
                        class="py-1.5 rounded-lg border text-xs font-bold transition">
                  Security {{ t }}
                </button>
              }
            </div>

            <div class="text-[11px] text-zinc-400 bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 space-y-1">
              <div>▸ Solo OR Co-op (up to 4 friends join live with your room code)</div>
              <div>▸ Earns persistent <span class="text-amber-300 font-bold">⚡ Credits</span> for the Black Market &amp; <span class="text-purple-300 font-bold">Hat Reputation</span></div>
            </div>

            <button (click)="launchNetrun()" [disabled]="busyMode() !== ''"
                    class="mt-auto w-full py-3 rounded-xl bg-fuchsia-700 hover:bg-fuchsia-600 disabled:opacity-40 text-white font-bold text-sm transition shadow-[0_0_18px_rgba(217,70,239,0.25)]">
              {{ busyMode() === 'netrun' ? 'Booting Cyberdeck…' : 'Jack In — Start Midnight Netrun' }}
            </button>
          </div>
        </section>

        <!-- All 5 Additional Multiplayer & Co-op Arcade Modes -->
        <section>
          <h2 class="text-xs font-bold uppercase tracking-widest text-zinc-400 mb-3">
            More Multiplayer &amp; Co-op Operations
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <!-- MODE 3: Server Siege -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-orange-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">fort</mat-icon> Server Siege
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-orange-950 text-orange-300">1v1 / 2v2</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Asymmetric fortress duel: Defender builds Firewalls, Honeypots &amp; ICE Tripwires before Attacker tries to breach the Vault!
              </p>
              <div class="grid grid-cols-2 gap-2">
                <button (click)="launchSiege('defender')" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-blue-800 hover:bg-blue-700 text-white text-xs font-bold transition">
                  Play Defender
                </button>
                <button (click)="launchSiege('attacker')" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-red-800 hover:bg-red-700 text-white text-xs font-bold transition">
                  Play Attacker
                </button>
              </div>
            </div>

            <!-- MODE 4: Darknet Race -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-emerald-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">scatter_plot</mat-icon> Darknet Race
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-950 text-emerald-300">2-8P FFA</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Fast-paced 70-node city botnet war! Infect civilian &amp; 3x corporate servers and steal nodes from friends &amp; AI rivals.
              </p>
              <button (click)="launchRace()" [disabled]="busyMode() !== ''"
                      class="py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition">
                {{ busyMode() === 'race' ? 'Spawning 70 Nodes…' : 'Launch Botnet Race (+3 AI Rivals)' }}
              </button>
            </div>

            <!-- MODE 5: Syndicate Heists -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-amber-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">security</mat-icon> Syndicate Heists
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-amber-950 text-amber-300">1-4P Co-op</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Pick Scrapper, Ghost, or Overwatch roles and coordinate multi-stage raids against high-security datacenters!
              </p>
              <div class="grid grid-cols-2 gap-2">
                <button (click)="launchHeist('nsa_datacenter')" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-amber-700 hover:bg-amber-600 text-white text-[11px] font-bold transition">
                  NSA Datacenter
                </button>
                <button (click)="launchHeist('omnicorp_mainframe')" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-amber-800 hover:bg-amber-700 text-white text-[11px] font-bold transition">
                  OmniCorp Core
                </button>
              </div>
            </div>

            <!-- MODE 6: Endless Horde -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-rose-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">crisis_alert</mat-icon> Endless Horde
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-rose-950 text-rose-300">1-4P Survival</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Defend the 100 HP Central Server against endless waves of Worms, APT Agents, and Boss raids using Cyberdeck countermeasures.
              </p>
              <button (click)="launchHorde()" [disabled]="busyMode() !== ''"
                      class="py-2 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-xs font-bold transition">
                {{ busyMode() === 'horde' ? 'Spawning Wave 1…' : 'Defend Central Server' }}
              </button>
            </div>

            <!-- MODE 7: Ghost in the Machine -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3">
              <div class="flex items-center justify-between">
                <span class="font-bold text-green-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">radar</mat-icon> Ghost in the Machine
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-green-950 text-green-300">Blind 1v1</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Hidden hex-IP duel! Scan your rival 3 times to unmask their Ghost Address and launch devastating direct strikes.
              </p>
              <div class="grid grid-cols-2 gap-2">
                <button (click)="launchGhost(true)" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-green-800 hover:bg-green-700 text-white text-[11px] font-bold transition">
                  Duel Kraken AI
                </button>
                <button (click)="launchGhost(false)" [disabled]="busyMode() !== ''"
                        class="py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-green-700/60 text-green-300 text-[11px] font-bold transition">
                  Host Friend 1v1
                </button>
              </div>
            </div>

            <!-- Single-Player Story Campaign -->
            <div class="cyber-card rounded-2xl p-4 flex flex-col gap-3 border-yellow-800/50">
              <div class="flex items-center justify-between">
                <span class="font-bold text-yellow-300 text-sm flex items-center gap-1.5">
                  <mat-icon class="text-base">military_tech</mat-icon> The Zero-Day War
                </span>
                <span class="text-[10px] px-2 py-0.5 rounded bg-yellow-950 text-yellow-300">17 Missions</span>
              </div>
              <p class="text-xs text-zinc-400 flex-1">
                Branching solo campaign with adaptive AI retaliation, upgradable 5-tier Safehouse Hub, and dark-web faction choices.
              </p>
              <button (click)="enterCampaign()" [disabled]="startingCampaign()"
                      class="py-2 rounded-lg bg-yellow-700 hover:bg-yellow-600 text-white text-xs font-bold transition">
                {{ startingCampaign() ? 'Loading…' : 'Open Story Campaign' }}
              </button>
            </div>
          </div>

          @if (showFactionPicker()) {
            <div class="mt-4 cyber-card rounded-2xl p-4 border-yellow-600/50 space-y-3">
              <p class="text-xs font-bold uppercase tracking-widest text-yellow-300">Choose Your Campaign Faction</p>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                @for (f of factions; track f.id) {
                  <button (click)="createCampaign(f.id)"
                          class="p-3 bg-zinc-950 border border-zinc-700 hover:border-yellow-500 rounded-xl text-left transition">
                    <p class="font-bold text-white text-sm">{{ f.label }}</p>
                    <p class="text-zinc-500 text-xs mt-1">{{ f.desc }}</p>
                  </button>
                }
              </div>
            </div>
          }
          @if (modeError()) {
            <p class="text-rose-400 text-xs mt-3 text-center">{{ modeError() }}</p>
          }
        </section>

        <!-- Footer Solo Sandbox Link -->
        <div class="flex items-center justify-center pb-4">
          <button (click)="router.navigate(['/dashboard'])" class="text-zinc-500 hover:text-cyan-300 text-xs flex items-center gap-1.5 transition">
            <mat-icon class="text-sm">person</mat-icon> Solo Telemetry Sandbox Dashboard
          </button>
        </div>
      </main>
    </div>
  `,
})
export class LobbyComponent implements OnInit, OnDestroy {
  router = inject(Router);
  private http = inject(HttpClient);
  private matchSvc = inject(MatchService);
  private campSvc = inject(CampaignService);
  private deckSvc = inject(CyberdeckService);
  sound = inject(SoundService);

  selectedTier = signal<number>(1);
  netrunTier = signal<number>(1);
  hostTeam = signal<'red' | 'blue' | 'purple'>('red');
  joinTeam = signal<'red' | 'blue' | 'purple'>('red');
  createdCode = signal<string>('');
  joinCode = '';
  joining = signal(false);
  joinError = signal('');
  busyMode = signal('');
  modeError = signal('');
  openRooms = signal<OpenRoom[]>([]);

  startingCampaign = signal(false);
  showFactionPicker = signal(false);

  teams = [
    { id: 'red' as const, label: 'Red' },
    { id: 'blue' as const, label: 'Blue' },
    { id: 'purple' as const, label: 'Purple' },
  ];

  factions = [
    { id: 'shadow_broker',    label: 'Shadow Broker',    desc: 'Information is power.' },
    { id: 'liberation_front', label: 'Liberation Front', desc: 'The people\'s cipher.' },
    { id: 'ghost_protocol',   label: 'Ghost Protocol',   desc: 'No name. No trace.' },
  ];

  private pollHandle: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.refreshOpenRooms();
    this.pollHandle = setInterval(() => this.refreshOpenRooms(), 6000);
  }

  ngOnDestroy() {
    if (this.pollHandle) clearInterval(this.pollHandle);
  }

  private headers(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  async refreshOpenRooms() {
    try {
      const res = await firstValueFrom(
        this.http.get<{ rooms: OpenRoom[] }>('/api/rooms/open', { headers: this.headers() })
      );
      this.openRooms.set(res.rooms ?? []);
    } catch { /* ignore */ }
  }

  modeLabel(mode: string): string {
    return {
      standard_64: 'War Room',
      midnight_netrun: 'Netrun',
      siege_1v1: 'Siege',
      darknet_race: 'Botnet Race',
      syndicate_heist: 'Heist',
      endless_horde: 'Horde',
      ghost_machine: 'Ghost 1v1',
    }[mode] ?? mode;
  }

  tierDesc() {
    return ['', 'Corporate espionage — phishing, ICE & lateral movement', 'Critical infrastructure — OT/ICS & Scorpion ICE', 'Nation-state — orbital relays & Kraken Hunter'][this.selectedTier()];
  }

  teamActiveClass(t: string): string {
    return {
      red: 'border-red-500 bg-red-950/70 text-red-200',
      blue: 'border-blue-500 bg-blue-950/70 text-blue-200',
      purple: 'border-purple-500 bg-purple-950/70 text-purple-200',
    }[t] ?? 'border-cyan-500 text-cyan-200';
  }

  async hostWarRoom() {
    this.busyMode.set('war_room');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const info = await this.matchSvc.createMatch(this.selectedTier());
      this.createdCode.set(info.match_code);
      await this.refreshOpenRooms();
    } catch (e: any) {
      this.sound.playError();
      this.modeError.set(e?.error?.detail ?? 'Failed to create War Room');
    } finally {
      this.busyMode.set('');
    }
  }

  async enterCreatedWarRoom() {
    this.busyMode.set('war_room');
    try {
      const info = await this.matchSvc.joinMatch(this.createdCode(), this.hostTeam());
      this.sound.playClick();
      this.router.navigate(['/match', info.match_id]);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to enter War Room');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchNetrun() {
    this.busyMode.set('netrun');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const st = await this.deckSvc.createNetrun(this.netrunTier());
      this.router.navigate(['/netrun', st.match_id]);
    } catch (e: any) {
      this.sound.playError();
      this.modeError.set(e?.error?.detail ?? 'Failed to launch Midnight Netrun');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchSiege(role: 'defender' | 'attacker') {
    this.busyMode.set('siege');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const res = await firstValueFrom(
        this.http.post<any>('/api/siege/create', { scenario_tier: 2, vs_bot: true, role }, { headers: this.headers() })
      );
      this.router.navigate(['/siege', res.match_id]);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create Siege');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchRace() {
    this.busyMode.set('race');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const res = await firstValueFrom(
        this.http.post<any>('/api/race/create', { scenario_tier: 1, vs_bot: true }, { headers: this.headers() })
      );
      this.router.navigate(['/race', res.match_id]);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create Darknet Race');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchHeist(heistId: string) {
    this.busyMode.set('heist');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const res = await firstValueFrom(
        this.http.post<any>(`/api/heists/${heistId}/create`, {}, { headers: this.headers() })
      );
      this.router.navigate(['/heist', res.match_id], { queryParams: { heist: heistId } });
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create Heist');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchHorde() {
    this.busyMode.set('horde');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const res = await firstValueFrom(
        this.http.post<any>('/api/horde/create', { scenario_tier: 2, vs_bot: true }, { headers: this.headers() })
      );
      this.router.navigate(['/horde', res.match_id]);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create Horde');
    } finally {
      this.busyMode.set('');
    }
  }

  async launchGhost(vsBot: boolean) {
    this.busyMode.set('ghost');
    this.modeError.set('');
    this.sound.playScan();
    try {
      const res = await firstValueFrom(
        this.http.post<any>('/api/ghost/create', { scenario_tier: 1, vs_bot: vsBot }, { headers: this.headers() })
      );
      this.router.navigate(['/ghost', res.match_id]);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create Ghost Duel');
    } finally {
      this.busyMode.set('');
    }
  }

  async joinAnyRoom() {
    const code = this.joinCode.trim().toUpperCase();
    if (code.length < 6) return;
    this.joining.set(true);
    this.joinError.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ match_id: number; mode: string; route: string }>(
          '/api/rooms/join-code',
          { match_code: code, team: this.joinTeam() },
          { headers: this.headers() }
        )
      );
      this.sound.playScan();
      this.router.navigateByUrl(res.route);
    } catch (e: any) {
      this.sound.playError();
      this.joinError.set(e?.error?.detail ?? 'Room not found');
    } finally {
      this.joining.set(false);
    }
  }

  async quickJoinRoom(rm: OpenRoom) {
    this.joinCode = rm.match_code;
    await this.joinAnyRoom();
  }

  async enterCampaign() {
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
    try {
      const state = await this.campSvc.createCampaign(faction);
      localStorage.setItem('ct_campaign_id', String(state.campaign_id));
      this.showFactionPicker.set(false);
      this.router.navigate(['/campaign']);
    } catch (e: any) {
      this.modeError.set(e?.error?.detail ?? 'Failed to create campaign');
    } finally {
      this.startingCampaign.set(false);
    }
  }
}
