import {
  Component, inject, signal, OnInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { CyberNavComponent } from './cyber-nav';
import { CosmeticsService, ThemeItem, AudioItem } from './cosmetics.service';

@Component({
  selector: 'app-cosmetics-shop',
  standalone: true,
  imports: [CommonModule, MatIconModule, CyberNavComponent],
  template: `
    <div class="min-h-screen cyber-hex-bg font-mono flex flex-col">
      <app-cyber-nav></app-cyber-nav>
      <div class="p-5 max-w-6xl w-full mx-auto">

      <div class="flex items-center gap-3 mb-6">
        <button (click)="router.navigate(['/lobby'])" class="text-zinc-600 hover:text-zinc-400">
          <mat-icon class="text-base">arrow_back</mat-icon>
        </button>
        <mat-icon class="text-purple-400">palette</mat-icon>
        <h1 class="text-purple-400 font-bold tracking-widest text-lg">TERMINAL CUSTOMIZATION</h1>
      </div>

      <!-- Themes grid -->
      <p class="text-xs text-zinc-600 uppercase tracking-widest mb-3">Terminal Themes</p>
      <div class="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
        @for (theme of cosmeticsService.themes(); track theme.key) {
          <div
            class="relative rounded-xl border p-4 cursor-pointer transition-all"
            [class]="themeCardClass(theme)"
            (mouseenter)="previewTheme(theme)"
            (mouseleave)="clearPreview()">

            <!-- Color swatches -->
            <div class="flex gap-1 mb-3">
              @for (color of swatchColors(theme); track color) {
                <div class="w-6 h-6 rounded" [style.background]="color"></div>
              }
            </div>

            <p class="text-sm font-bold text-white mb-1">{{ theme.name }}</p>
            <p class="text-xs text-zinc-500 mb-3">
              {{ theme.unlock_cost === 0 ? 'Free' : theme.unlock_cost + ' infamy' }}
            </p>

            <!-- Action button -->
            @if (theme.active) {
              <span class="text-xs text-green-400 font-bold">EQUIPPED</span>
            } @else if (theme.owned) {
              <button (click)="equip('theme', theme.key)" [disabled]="acting()"
                class="text-xs bg-zinc-700 hover:bg-zinc-600 px-3 py-1 rounded text-white transition-all disabled:opacity-40">
                EQUIP
              </button>
            } @else if (theme.can_afford) {
              <button (click)="unlock('theme', theme.key)" [disabled]="acting()"
                class="text-xs bg-purple-800 hover:bg-purple-700 px-3 py-1 rounded text-white transition-all disabled:opacity-40">
                UNLOCK ({{ theme.unlock_cost }})
              </button>
            } @else {
              <span class="text-xs text-zinc-700">Need {{ theme.unlock_cost }} infamy</span>
            }

            @if (theme.active) {
              <div class="absolute top-2 right-2 w-2 h-2 rounded-full bg-green-400"></div>
            }
          </div>
        }
      </div>

      <!-- Audio packs -->
      <p class="text-xs text-zinc-600 uppercase tracking-widest mb-3">Audio Packs</p>
      <div class="flex flex-col gap-2">
        @for (pack of cosmeticsService.audioPacks(); track pack.key) {
          <div class="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3">
            <div class="flex items-center gap-3">
              <mat-icon [class]="pack.active ? 'text-green-400' : 'text-zinc-600'">music_note</mat-icon>
              <div>
                <p class="text-sm text-white font-bold">{{ pack.name }}</p>
                <p class="text-xs text-zinc-600">{{ pack.unlock_cost === 0 ? 'Free' : pack.unlock_cost + ' infamy' }}</p>
              </div>
            </div>
            @if (pack.active) {
              <span class="text-xs text-green-400 font-bold">ACTIVE</span>
            } @else if (pack.owned) {
              <button (click)="equip('audio', pack.key)" [disabled]="acting()"
                class="text-xs bg-zinc-700 hover:bg-zinc-600 px-3 py-1.5 rounded text-white transition-all disabled:opacity-40">
                EQUIP
              </button>
            } @else if (pack.can_afford) {
              <button (click)="unlock('audio', pack.key)" [disabled]="acting()"
                class="text-xs bg-purple-800 hover:bg-purple-700 px-3 py-1.5 rounded text-white transition-all disabled:opacity-40">
                UNLOCK ({{ pack.unlock_cost }})
              </button>
            } @else {
              <span class="text-xs text-zinc-700">Need {{ pack.unlock_cost }} infamy</span>
            }
          </div>
        }
      </div>

      @if (message()) {
        <div class="fixed bottom-4 right-4 bg-zinc-800 border border-zinc-700 rounded-xl px-4 py-2 text-sm text-white">
          {{ message() }}
        </div>
      }
      </div>
    </div>
  `,
})
export class CosmeticsShopComponent implements OnInit {
  router = inject(Router);
  cosmeticsService = inject(CosmeticsService);

  acting = signal(false);
  message = signal<string | null>(null);
  private previewTimeout: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    this.cosmeticsService.fetchCosmetics();
  }

  previewTheme(theme: ThemeItem) {
    // Temporarily apply CSS vars for preview
    const root = document.documentElement;
    const c = theme.colors;
    root.style.setProperty('--terminal-bg', c['bg'] ?? '');
    root.style.setProperty('--terminal-text', c['text'] ?? '');
    root.style.setProperty('--terminal-accent', c['accent'] ?? '');
    root.style.setProperty('--terminal-border', c['border'] ?? '');
    root.style.setProperty('--terminal-glow', c['glow'] ?? '');
  }

  clearPreview() {
    const vars = this.cosmeticsService.themeVars();
    const root = document.documentElement;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  }

  async unlock(type: 'theme' | 'audio', key: string) {
    this.acting.set(true);
    try {
      await this.cosmeticsService.unlockItem(type, key);
      this.showMessage(`Unlocked ${key}!`);
    } catch (e: any) {
      this.showMessage(e?.error?.detail ?? 'Unlock failed');
    } finally {
      this.acting.set(false);
    }
  }

  async equip(type: 'theme' | 'audio', key: string) {
    this.acting.set(true);
    try {
      const res = await this.cosmeticsService.equipItem(type, key);
      if (res.css_vars && type === 'theme') {
        const root = document.documentElement;
        const c = res.css_vars;
        root.style.setProperty('--terminal-bg', c['bg'] ?? '');
        root.style.setProperty('--terminal-text', c['text'] ?? '');
        root.style.setProperty('--terminal-accent', c['accent'] ?? '');
        root.style.setProperty('--terminal-border', c['border'] ?? '');
        root.style.setProperty('--terminal-glow', c['glow'] ?? '');
      }
      this.showMessage(`Equipped ${key}`);
    } catch (e: any) {
      this.showMessage(e?.error?.detail ?? 'Equip failed');
    } finally {
      this.acting.set(false);
    }
  }

  themeCardClass(theme: ThemeItem): string {
    if (theme.active) return 'border-green-600/60 bg-zinc-900';
    if (theme.owned) return 'border-zinc-700 bg-zinc-900 hover:border-zinc-500';
    if (theme.can_afford) return 'border-purple-800/40 bg-zinc-900 hover:border-purple-600/60';
    return 'border-zinc-800 bg-zinc-950 opacity-60';
  }

  swatchColors(theme: ThemeItem): string[] {
    const c = theme.colors;
    return [c['bg'] ?? '#000', c['text'] ?? '#fff', c['accent'] ?? '#fff', c['border'] ?? '#666', c['glow'] ?? '#fff'];
  }

  private showMessage(msg: string) {
    this.message.set(msg);
    setTimeout(() => this.message.set(null), 3000);
  }
}
