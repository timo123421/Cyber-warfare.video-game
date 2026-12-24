import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CyberNavComponent } from './cyber-nav';
import { CyberdeckService, FixerEmail, FixerChoice } from './cyberdeck.service';
import { SoundService } from './sound.service';

@Component({
  selector: 'app-inbox-contracts',
  standalone: true,
  imports: [CommonModule, MatIconModule, CyberNavComponent],
  template: `
    <div class="min-h-screen cyber-hex-bg font-mono flex flex-col text-zinc-100">
      <app-cyber-nav></app-cyber-nav>

      <div class="max-w-7xl w-full mx-auto p-5 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Left 5 Cols: Encrypted Inbox List -->
        <div class="lg:col-span-5 cyber-card rounded-2xl p-4 flex flex-col gap-2 max-h-[82vh] overflow-y-auto">
          <div class="flex items-center justify-between pb-2 border-b border-zinc-800">
            <h1 class="text-sm font-black tracking-widest text-cyan-300 uppercase flex items-center gap-2">
              <mat-icon class="text-cyan-400 text-base">mail</mat-icon>
              Encrypted Inbox
            </h1>
            <span class="text-[11px] text-zinc-400">{{ deckSvc.unreadCount() }} unread</span>
          </div>

          @for (mail of deckSvc.inbox(); track mail.id) {
            <button (click)="selectEmail(mail)"
                    [class]="selected()?.id === mail.id ? 'bg-cyan-950/60 border-cyan-500' : 'bg-zinc-950/80 border-zinc-800 hover:border-zinc-600'"
                    class="text-left p-3 rounded-xl border transition flex flex-col gap-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold flex items-center gap-1.5"
                      [class]="mail.read ? 'text-zinc-300' : 'text-white'">
                  @if (!mail.read) {
                    <span class="w-2 h-2 rounded-full bg-cyan-400 shrink-0"></span>
                  }
                  {{ mail.sender }}
                </span>
                <span class="text-[10px] text-zinc-500">{{ mail.timestamp_label }}</span>
              </div>
              <div class="text-xs truncate" [class]="mail.read ? 'text-zinc-400' : 'text-cyan-200 font-bold'">
                {{ mail.subject }}
              </div>
              <div class="flex items-center gap-2 text-[10px] pt-0.5">
                <span class="px-1.5 py-0.2 rounded bg-zinc-900 border border-zinc-700 text-amber-300">
                  ⚡ {{ mail.reward_credits }}
                </span>
                <span class="text-zinc-500">Tier {{ mail.tier }}</span>
                @if (mail.completed) {
                  <span class="ml-auto text-emerald-400 font-bold">✓ RESOLVED</span>
                }
              </div>
            </button>
          }
        </div>

        <!-- Right 7 Cols: Message Reader, Contract Jack-In & Moral Choices -->
        <div class="lg:col-span-7 cyber-card rounded-2xl p-6 flex flex-col gap-5">
          @if (selected(); as m) {
            <div class="border-b border-zinc-800 pb-4 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs text-cyan-400">{{ m.sender }} &lt;{{ m.handle }}&gt;</span>
                <span class="px-2 py-0.5 rounded bg-amber-950/70 border border-amber-600/50 text-amber-300 text-xs font-bold">
                  Contract Bounty: ⚡ {{ m.reward_credits }}
                </span>
              </div>
              <h2 class="text-lg font-black text-white">{{ m.subject }}</h2>
            </div>

            <!-- Encrypted Body -->
            <div class="bg-zinc-950/85 border border-zinc-800 rounded-xl p-4 text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
              {{ m.body }}
            </div>

            <!-- Launch Co-op / Solo Netrun Button -->
            <div class="flex flex-wrap gap-3">
              <button (click)="jackInContract(m)" [disabled]="launching()"
                      class="flex-1 py-3 px-4 rounded-xl bg-cyan-700 hover:bg-cyan-600 disabled:opacity-40 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-[0_0_20px_rgba(6,182,212,0.25)]">
                <mat-icon class="text-base">memory</mat-icon>
                {{ launching() ? 'Generating Grid…' : 'Jack In — Start Solo / Co-op Netrun (Tier ' + m.tier + ')' }}
              </button>
            </div>

            <!-- Moral Alignment Choices (White / Grey / Black Hat) -->
            <div class="space-y-2.5 pt-2 border-t border-zinc-800">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold uppercase tracking-widest text-purple-300">Moral Directive &amp; Alignment Payout</span>
                @if (m.choice_taken) {
                  <span class="text-xs text-emerald-400 font-bold">✓ Choice Locked</span>
                }
              </div>
              <div class="space-y-2">
                @for (c of m.choices; track c.key) {
                  <button (click)="chooseDilemma(m, c)" [disabled]="!!m.choice_taken || resolving()"
                          [class]="choiceClass(m, c)"
                          class="w-full text-left p-3.5 rounded-xl border transition disabled:cursor-not-allowed">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-white">{{ c.label }}</span>
                      <span class="text-[10px] px-2 py-0.5 rounded font-bold uppercase shrink-0"
                            [class]="alignBadge(c.alignment)">
                        {{ c.alignment }} hat
                      </span>
                    </div>
                    <p class="text-[11px] text-zinc-400 mt-1">{{ c.summary }}</p>
                  </button>
                }
              </div>
            </div>

            @if (statusMsg()) {
              <div class="px-4 py-2 rounded-xl bg-emerald-950/70 border border-emerald-600/60 text-emerald-300 text-xs font-bold">
                ★ {{ statusMsg() }}
              </div>
            }
          } @else {
            <div class="flex-1 flex flex-col items-center justify-center text-zinc-500 gap-2 py-20">
              <mat-icon class="text-4xl text-zinc-700">mark_email_unread</mat-icon>
              <p class="text-xs">Select an encrypted transmission to read its briefing and jack in.</p>
            </div>
          }
        </div>
      </div>
    </div>
  `,
})
export class InboxContractsComponent implements OnInit {
  deckSvc = inject(CyberdeckService);
  sound = inject(SoundService);
  private router = inject(Router);

  selected = signal<FixerEmail | null>(null);
  launching = signal(false);
  resolving = signal(false);
  statusMsg = signal('');

  async ngOnInit() {
    await this.deckSvc.loadInbox();
    const list = this.deckSvc.inbox();
    if (list.length > 0) {
      this.selectEmail(list[0]);
    }
  }

  selectEmail(mail: FixerEmail) {
    this.selected.set(mail);
    this.statusMsg.set('');
    this.sound.playClick();
    if (!mail.read) {
      this.deckSvc.markRead(mail.id).catch(() => {});
    }
  }

  async jackInContract(mail: FixerEmail) {
    this.launching.set(true);
    this.sound.playScan();
    try {
      const state = await this.deckSvc.launchContract(mail.id);
      this.router.navigate(['/netrun', state.match_id]);
    } catch {
      this.sound.playError();
      this.statusMsg.set('Failed to launch contract Netrun.');
    } finally {
      this.launching.set(false);
    }
  }

  async chooseDilemma(mail: FixerEmail, choice: FixerChoice) {
    if (mail.choice_taken || this.resolving()) return;
    this.resolving.set(true);
    try {
      await this.deckSvc.resolveContract(mail.id, choice.key);
      this.sound.playLevelUp();
      const refreshed = this.deckSvc.inbox().find(e => e.id === mail.id) ?? null;
      this.selected.set(refreshed);
      this.statusMsg.set(`Choice recorded: ${choice.summary}`);
    } catch (e: any) {
      this.sound.playError();
      this.statusMsg.set(e?.error?.detail ?? 'Already resolved');
    } finally {
      this.resolving.set(false);
    }
  }

  choiceClass(m: FixerEmail, c: FixerChoice): string {
    if (m.choice_taken === c.key) return 'bg-emerald-950/50 border-emerald-500';
    if (m.choice_taken) return 'bg-zinc-950/40 border-zinc-800 opacity-50';
    return 'bg-zinc-950/80 border-zinc-800 hover:border-cyan-500';
  }

  alignBadge(a: string): string {
    if (a === 'white') return 'bg-sky-950 text-sky-300 border border-sky-700/60';
    if (a === 'black') return 'bg-rose-950 text-rose-300 border border-rose-700/60';
    return 'bg-purple-950 text-purple-300 border border-purple-700/60';
  }
}
