import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { CyberNavComponent } from './cyber-nav';
import { CyberdeckService, DeckProgram, DeckChassis } from './cyberdeck.service';
import { SoundService } from './sound.service';

@Component({
  selector: 'app-black-market-deck',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule, CyberNavComponent],
  template: `
    <div class="min-h-screen cyber-hex-bg font-mono flex flex-col text-zinc-100">
      <app-cyber-nav></app-cyber-nav>

      <div class="max-w-7xl w-full mx-auto p-5 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Left 4 Cols: Active Cyberdeck Workbench & Hat Reputation -->
        <div class="lg:col-span-4 flex flex-col gap-4">
          @if (deckSvc.snapshot(); as snap) {
            <!-- Callsign & Active Rig -->
            <div class="cyber-card rounded-2xl p-5 space-y-4">
              <div class="flex items-center justify-between">
                <span class="text-xs uppercase tracking-widest text-cyan-400 font-bold">Active Cyberdeck</span>
                <span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/50 text-amber-300 text-xs font-bold">
                  ⚡ {{ snap.credits | number }} Credits
                </span>
              </div>

              <!-- Callsign Editor -->
              <div class="flex gap-2">
                <input [(ngModel)]="callsignDraft" maxlength="20" placeholder="DATA"
                       class="flex-1 bg-zinc-950 border border-zinc-700 focus:border-cyan-500 rounded-lg px-3 py-1.5 text-sm font-bold text-cyan-300 uppercase focus:outline-none">
                <button (click)="saveCallsign()" class="px-3 py-1.5 rounded-lg bg-cyan-800 hover:bg-cyan-700 text-xs font-bold text-white transition">
                  Set Handle
                </button>
              </div>

              <!-- Hardware Chassis Readout -->
              <div class="bg-zinc-950/90 border border-cyan-800/60 rounded-xl p-3.5 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-white text-sm">{{ snap.equipped_deck_name }}</span>
                  <span class="text-xs font-bold text-cyan-300">{{ snap.max_slices }} SLICES</span>
                </div>
                <div class="flex gap-1">
                  @for (i of sliceRange(snap.max_slices); track i) {
                    <div class="h-2.5 flex-1 rounded-sm bg-cyan-400 shadow-[0_0_8px_#22d3ee]"></div>
                  }
                </div>
                <p class="text-[11px] text-zinc-400">Netruns completed: <span class="text-emerald-400 font-bold">{{ snap.netruns_completed }}</span></p>
              </div>

              <!-- Active 5 Program Loadout Slots -->
              <div>
                <div class="flex items-center justify-between mb-2">
                  <span class="text-[11px] uppercase tracking-widest text-zinc-400">Equipped Deck Slots</span>
                  <span class="text-[11px] text-cyan-400 font-bold">{{ snap.equipped_programs.length }}/{{ snap.max_slots }}</span>
                </div>
                <div class="space-y-1.5">
                  @for (key of snap.equipped_programs; track key) {
                    @if (findProgram(key); as p) {
                      <div class="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-950/80 border"
                           [style.border-color]="p.color + '66'">
                        <div class="flex items-center gap-2 min-w-0">
                          <mat-icon class="text-base" [style.color]="p.color">{{ p.icon }}</mat-icon>
                          <div class="min-w-0">
                            <span class="text-xs font-bold text-white">{{ p.name }}</span>
                            <span class="text-[10px] text-zinc-500 ml-1.5">v{{ p.level }} · {{ p.command }}</span>
                          </div>
                        </div>
                        <button (click)="toggleEquip(p)" [disabled]="snap.equipped_programs.length <= 1 || busy()"
                                class="text-[10px] px-2 py-0.5 rounded bg-zinc-800 hover:bg-rose-900/70 text-zinc-300 hover:text-rose-200 disabled:opacity-30 transition">
                          Unequip
                        </button>
                      </div>
                    }
                  }
                </div>
              </div>
            </div>

            <!-- 3-Axis Midnight Protocol Reputation -->
            <div class="cyber-card rounded-2xl p-5 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs uppercase tracking-widest text-purple-300 font-bold">Hacker Alignment</span>
                <span class="px-2 py-0.5 rounded text-xs font-bold border"
                      [style.color]="snap.alignment.color"
                      [style.border-color]="snap.alignment.color + '88'">
                  {{ snap.alignment.label }}
                </span>
              </div>

              <div class="space-y-2 text-xs">
                <div>
                  <div class="flex justify-between mb-1">
                    <span class="text-sky-300">White Hat (Protective / DigiSec)</span>
                    <span class="font-bold">{{ snap.alignment.white_hat }}</span>
                  </div>
                  <div class="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div class="h-full bg-sky-400" [style.width.%]="Math.min(100, snap.alignment.white_hat)"></div>
                  </div>
                </div>
                <div>
                  <div class="flex justify-between mb-1">
                    <span class="text-purple-300">Grey Hat (Notoriety / Skill)</span>
                    <span class="font-bold">{{ snap.alignment.grey_hat }}</span>
                  </div>
                  <div class="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div class="h-full bg-purple-400" [style.width.%]="Math.min(100, snap.alignment.grey_hat)"></div>
                  </div>
                </div>
                <div>
                  <div class="flex justify-between mb-1">
                    <span class="text-rose-400">Black Hat (Ruthless / Siphon)</span>
                    <span class="font-bold">{{ snap.alignment.black_hat }}</span>
                  </div>
                  <div class="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div class="h-full bg-rose-500" [style.width.%]="Math.min(100, snap.alignment.black_hat)"></div>
                  </div>
                </div>
              </div>
              <p class="text-[11px] text-zinc-500">
                Complete Fixer Inbox dilemmas &amp; Netruns to unlock Alignment Hardware discounts!
              </p>
            </div>
          }
        </div>

        <!-- Right 8 Cols: TheWire.org Black Market -->
        <div class="lg:col-span-8 flex flex-col gap-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl font-black tracking-widest text-cyan-300 uppercase">TheWire.org — Black Market</h1>
              <p class="text-xs text-zinc-400">Purchase &amp; upgrade Midnight Protocol programs (v1 → v3) and high-Slice cyberdecks.</p>
            </div>

            <div class="flex gap-2">
              <button (click)="tab.set('programs'); sound.playClick()"
                      [class]="tab() === 'programs' ? 'bg-cyan-800 border-cyan-400 text-white' : 'bg-zinc-900 border-zinc-700 text-zinc-400'"
                      class="px-4 py-1.5 rounded-lg border text-xs font-bold transition">
                Software Programs (12)
              </button>
              <button (click)="tab.set('decks'); sound.playClick()"
                      [class]="tab() === 'decks' ? 'bg-purple-800 border-purple-400 text-white' : 'bg-zinc-900 border-zinc-700 text-zinc-400'"
                      class="px-4 py-1.5 rounded-lg border text-xs font-bold transition">
                Cyberdeck Hardware (4)
              </button>
            </div>
          </div>

          @if (toast()) {
            <div class="px-4 py-2 rounded-xl bg-cyan-950/90 border border-cyan-500/60 text-cyan-200 text-xs font-bold">
              ▸ {{ toast() }}
            </div>
          }

          @if (deckSvc.snapshot(); as snap) {
            <!-- Programs Tab -->
            @if (tab() === 'programs') {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                @for (p of snap.programs; track p.key) {
                  <div class="cyber-card rounded-xl p-4 flex flex-col gap-2.5">
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-lg flex items-center justify-center border"
                             [style.border-color]="p.color + '88'"
                             [style.background]="p.color + '18'">
                          <mat-icon [style.color]="p.color">{{ p.icon }}</mat-icon>
                        </div>
                        <div>
                          <div class="flex items-center gap-2">
                            <span class="font-bold text-white text-sm">{{ p.name }}</span>
                            <span class="text-[10px] px-1.5 py-0.2 rounded bg-zinc-800 text-cyan-300">{{ p.command }}</span>
                          </div>
                          <div class="text-[10px] uppercase tracking-wider text-zinc-500">
                            {{ p.category }} · {{ p.owned ? 'Owned v' + p.level + '/3' : 'Locked' }}
                          </div>
                        </div>
                      </div>

                      @if (p.equipped) {
                        <span class="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/60 text-emerald-300 text-[10px] font-bold">
                          EQUIPPED
                        </span>
                      }
                    </div>

                    <p class="text-xs text-zinc-400 leading-relaxed flex-1">{{ p.summary }}</p>

                    <div class="flex items-center gap-2 pt-1">
                      @if (!p.maxed) {
                        <button (click)="buy('program', p.key)" [disabled]="!p.can_afford || busy()"
                                class="flex-1 py-1.5 rounded-lg text-xs font-bold transition disabled:opacity-40"
                                [class]="p.can_afford ? 'bg-amber-700 hover:bg-amber-600 text-white' : 'bg-zinc-800 text-zinc-500'">
                          {{ p.owned ? 'Upgrade v' + (p.level + 1) : 'Unlock' }} (⚡ {{ p.next_cost }})
                        </button>
                      } @else {
                        <span class="flex-1 text-center py-1.5 rounded-lg bg-zinc-900 border border-emerald-800/50 text-emerald-400 text-xs font-bold">
                          MAXED (v3)
                        </span>
                      }

                      @if (p.owned) {
                        <button (click)="toggleEquip(p)" [disabled]="busy()"
                                class="px-3 py-1.5 rounded-lg text-xs font-bold border transition"
                                [class]="p.equipped ? 'bg-zinc-800 border-zinc-600 text-zinc-300 hover:border-rose-500' : 'bg-cyan-900/70 border-cyan-500 text-cyan-200 hover:bg-cyan-800'">
                          {{ p.equipped ? 'Unequip' : 'Equip' }}
                        </button>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            <!-- Hardware Decks Tab -->
            @if (tab() === 'decks') {
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                @for (d of snap.decks; track d.key) {
                  <div class="cyber-card rounded-2xl p-5 flex flex-col gap-3"
                       [style.border-color]="d.equipped ? d.accent : ''">
                    <div class="flex items-center justify-between">
                      <span class="font-black text-base text-white">{{ d.name }}</span>
                      <span class="px-2.5 py-0.5 rounded font-bold text-xs border"
                            [style.color]="d.accent" [style.border-color]="d.accent + '88'">
                        {{ d.max_slices }} SLICES
                      </span>
                    </div>

                    <div class="flex gap-1">
                      @for (i of sliceRange(d.max_slices); track i) {
                        <div class="h-2 flex-1 rounded-sm" [style.background]="d.accent"></div>
                      }
                    </div>

                    <p class="text-xs font-bold text-cyan-300">{{ d.perk }}</p>
                    <p class="text-xs text-zinc-400 flex-1">{{ d.description }}</p>

                    @if (d.discounted && d.discount_rule) {
                      <span class="text-[11px] text-emerald-400 font-bold">
                        ★ {{ d.discount_rule.label }} active! ({{ d.cost }} → {{ d.effective_cost }} ⚡)
                      </span>
                    }

                    @if (d.equipped) {
                      <div class="py-2 text-center rounded-xl bg-emerald-950/70 border border-emerald-600/60 text-emerald-300 text-xs font-bold">
                        EQUIPPED CHASSIS
                      </div>
                    } @else if (d.owned) {
                      <button (click)="equipDeck(d)" [disabled]="busy()"
                              class="py-2 rounded-xl bg-cyan-800 hover:bg-cyan-700 text-white text-xs font-bold transition">
                        Equip Rig
                      </button>
                    } @else {
                      <button (click)="buy('deck', d.key)" [disabled]="!d.can_afford || busy()"
                              class="py-2 rounded-xl text-xs font-bold transition disabled:opacity-40"
                              [class]="d.can_afford ? 'bg-amber-700 hover:bg-amber-600 text-white' : 'bg-zinc-800 text-zinc-500'">
                        Purchase Chassis (⚡ {{ d.effective_cost }})
                      </button>
                    }
                  </div>
                }
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
})
export class BlackMarketDeckComponent implements OnInit {
  deckSvc = inject(CyberdeckService);
  sound = inject(SoundService);
  Math = Math;

  tab = signal<'programs' | 'decks'>('programs');
  busy = signal(false);
  toast = signal('');
  callsignDraft = 'DATA';

  async ngOnInit() {
    const snap = await this.deckSvc.loadCyberdeck();
    if (snap) this.callsignDraft = snap.callsign;
  }

  sliceRange(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  findProgram(key: string): DeckProgram | undefined {
    return this.deckSvc.snapshot()?.programs.find(p => p.key === key);
  }

  async saveCallsign() {
    if (!this.callsignDraft.trim()) return;
    await this.deckSvc.updateCallsign(this.callsignDraft);
    this.sound.playClick();
    this.notify(`Handle updated to ${this.callsignDraft.toUpperCase()}`);
  }

  async buy(type: 'deck' | 'program', key: string) {
    this.busy.set(true);
    try {
      await this.deckSvc.buyItem(type, key);
      this.sound.playCredits();
      this.notify(`Purchased ${key.toUpperCase()}!`);
    } catch (e: any) {
      this.sound.playError();
      this.notify(e?.error?.detail ?? 'Purchase failed');
    } finally {
      this.busy.set(false);
    }
  }

  async equipDeck(d: DeckChassis) {
    this.busy.set(true);
    try {
      await this.deckSvc.equipLoadout(d.key, undefined);
      this.sound.playShield();
      this.notify(`Equipped ${d.name} (${d.max_slices} Slices)`);
    } finally {
      this.busy.set(false);
    }
  }

  async toggleEquip(p: DeckProgram) {
    const snap = this.deckSvc.snapshot();
    if (!snap) return;
    let list = [...snap.equipped_programs];
    if (list.includes(p.key)) {
      if (list.length <= 1) return;
      list = list.filter(k => k !== p.key);
    } else {
      if (list.length >= snap.max_slots) {
        this.sound.playError();
        this.notify(`All ${snap.max_slots} deck slots are full — unequip one program first.`);
        return;
      }
      list.push(p.key);
    }
    this.busy.set(true);
    try {
      await this.deckSvc.equipLoadout(undefined, list);
      this.sound.playClick();
      this.notify(`${p.name} ${list.includes(p.key) ? 'equipped' : 'unequipped'}.`);
    } finally {
      this.busy.set(false);
    }
  }

  private notify(msg: string) {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3500);
  }
}
