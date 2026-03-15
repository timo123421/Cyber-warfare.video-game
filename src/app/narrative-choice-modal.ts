import { Component, inject, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { CampaignService, NarrativeChoiceDef } from './campaign.service';

@Component({
  selector: 'app-narrative-choice-modal',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    @if (choices().length > 0) {
      <div class="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
        <div class="bg-zinc-900 border border-yellow-700/50 rounded-2xl p-6 max-w-md w-full shadow-2xl">
          <div class="flex items-center gap-3 mb-4">
            <mat-icon class="text-yellow-400">fork_right</mat-icon>
            <h2 class="text-yellow-400 font-bold font-mono text-lg uppercase tracking-widest">Decision Point</h2>
          </div>
          <p class="text-zinc-400 text-sm mb-5">
            A critical fork has been reached. Your choice will permanently alter the narrative arc of this campaign.
          </p>

          <div class="space-y-3">
            @for (choice of choices(); track choice.key) {
              <button
                (click)="pick(choice)"
                [disabled]="submitting()"
                class="w-full text-left p-4 border border-zinc-700 bg-zinc-800/50 hover:border-yellow-600 hover:bg-yellow-900/10 rounded-xl transition-all disabled:opacity-40">
                <p class="text-white font-bold text-sm mb-1">{{ choice.label }}</p>
                <p class="text-zinc-500 text-xs">{{ choice.consequence_hint }}</p>
              </button>
            }
          </div>

          @if (submitting()) {
            <p class="text-center text-yellow-400 text-xs mt-4 animate-pulse font-mono">Applying choice…</p>
          }
        </div>
      </div>
    }
  `,
})
export class NarrativeChoiceModalComponent {
  private campSvc = inject(CampaignService);

  submitting = signal(false);

  choices = computed<NarrativeChoiceDef[]>(() => {
    const state = this.campSvc.missionState();
    return (state?.pending_choices as NarrativeChoiceDef[]) ?? [];
  });

  async pick(choice: NarrativeChoiceDef) {
    this.submitting.set(true);
    try {
      await this.campSvc.submitChoice(choice.key);
      // Clear pending choices from state by re-reading
      const current = this.campSvc.missionState();
      if (current) {
        this.campSvc.missionState.set({ ...current, pending_choices: [] });
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
