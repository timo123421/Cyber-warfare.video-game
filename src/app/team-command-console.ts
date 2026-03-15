import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatchService } from './match.service';

interface ConsoleEntry {
  ts: Date;
  text: string;
  kind: 'sent' | 'ack' | 'error';
}

@Component({
  selector: 'app-team-command-console',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="h-full flex flex-col bg-zinc-900 border rounded-xl overflow-hidden"
         [class]="borderClass()">
      <!-- Header -->
      <div class="px-4 py-2 border-b flex items-center gap-2" [class]="headerClass()">
        <span [class]="dotClass()" class="w-2 h-2 rounded-full"></span>
        <span class="font-mono font-bold text-sm uppercase">
          {{ matchSvc.myTeam() ?? '—' }} Team Command Console
        </span>
        <span class="ml-auto text-xs font-mono opacity-60">{{ statusLabel() }}</span>
      </div>

      <!-- Log -->
      <div class="flex-1 overflow-y-auto p-3 flex flex-col-reverse gap-1 font-mono text-xs">
        @for (entry of log(); track entry.ts) {
          <div [class]="entryClass(entry.kind)" class="flex gap-2">
            <span class="text-zinc-600 shrink-0">{{ entry.ts | date:'HH:mm:ss' }}</span>
            <span>{{ entry.text }}</span>
          </div>
        }
        @if (log().length === 0) {
          <p class="text-zinc-700 text-center mt-4">No prompts sent yet.<br>Commands influence AI agents on next tick.</p>
        }
      </div>

      <!-- Input -->
      <div class="border-t p-3 flex gap-2" [class]="inputBorderClass()">
        <input
          [(ngModel)]="draft"
          (keydown.enter)="send()"
          [disabled]="!canSend()"
          placeholder="{{ placeholder() }}"
          class="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm font-mono focus:outline-none focus:border-opacity-100 disabled:opacity-40"
          [class]="focusClass()">
        <button
          (click)="send()"
          [disabled]="!canSend() || !draft.trim()"
          [title]="'Prompts are aggregated across your team and influence the AI agents on next tick'"
          class="px-4 py-2 rounded-lg font-mono font-bold text-sm transition-all disabled:opacity-40"
          [class]="btnClass()">
          <mat-icon class="text-base">send</mat-icon>
        </button>
      </div>
    </div>
  `,
})
export class TeamCommandConsoleComponent {
  matchSvc = inject(MatchService);

  draft = '';
  log = signal<ConsoleEntry[]>([]);

  canSend(): boolean {
    return this.matchSvc.matchStatus() === 'active' && !!this.matchSvc.myTeam();
  }

  placeholder(): string {
    if (this.matchSvc.matchStatus() !== 'active') return 'Match not active';
    return `Direct your ${this.matchSvc.myTeam() ?? ''} team…`;
  }

  statusLabel(): string {
    const s = this.matchSvc.matchStatus();
    return s === 'active' ? 'LIVE' : s === 'finished' ? 'FINISHED' : 'LOBBY';
  }

  async send() {
    const text = this.draft.trim();
    if (!text || !this.canSend()) return;
    this.draft = '';
    this.log.update(l => [{ ts: new Date(), text, kind: 'sent' }, ...l]);
    try {
      await this.matchSvc.submitPrompt(text);
      this.log.update(l => [{ ts: new Date(), text: 'Prompt queued for next tick', kind: 'ack' }, ...l]);
    } catch {
      this.log.update(l => [{ ts: new Date(), text: 'Failed to send prompt', kind: 'error' }, ...l]);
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
    return this.lookup({ red: 'border-red-900/40 bg-red-900/10 text-red-300', blue: 'border-blue-900/40 bg-blue-900/10 text-blue-300', purple: 'border-purple-900/40 bg-purple-900/10 text-purple-300' }, 'border-zinc-800 text-zinc-300');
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
    return this.lookup({ red: 'bg-red-700 hover:bg-red-600 text-white', blue: 'bg-blue-700 hover:bg-blue-600 text-white', purple: 'bg-purple-700 hover:bg-purple-600 text-white' }, 'bg-zinc-700 hover:bg-zinc-600 text-white');
  }

  entryClass(kind: string) {
    return { sent: 'text-zinc-200', ack: 'text-green-400', error: 'text-red-400' }[kind] ?? 'text-zinc-400';
  }
}
