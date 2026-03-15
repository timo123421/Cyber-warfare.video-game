import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface ThemeVars {
  '--terminal-bg': string;
  '--terminal-text': string;
  '--terminal-accent': string;
  '--terminal-border': string;
  '--terminal-glow': string;
}

export interface ThemeItem {
  key: string;
  name: string;
  unlock_cost: number;
  colors: Record<string, string>;
  owned: boolean;
  active: boolean;
  can_afford: boolean;
}

export interface AudioItem {
  key: string;
  name: string;
  unlock_cost: number;
  owned: boolean;
  active: boolean;
  can_afford: boolean;
}

export type UiThemeKey = 'cyber' | 'light';

@Injectable({ providedIn: 'root' })
export class CosmeticsService {
  private http = inject(HttpClient);

  activeTheme = signal<string>('cyberpunk_blue');
  activeAudioPack = signal<string>('default');
  unlockedThemes = signal<string[]>(['cyberpunk_blue']);
  unlockedAudioPacks = signal<string[]>(['default']);
  themes = signal<ThemeItem[]>([]);
  audioPacks = signal<AudioItem[]>([]);

  /** Local UI theme — persisted to localStorage, applied as data-theme on <html> */
  uiTheme = signal<UiThemeKey>(
    (localStorage.getItem('ct_ui_theme') as UiThemeKey) ?? 'cyber'
  );

  setUiTheme(key: UiThemeKey) {
    localStorage.setItem('ct_ui_theme', key);
    this.uiTheme.set(key);
  }

  /** CSS variable map derived from active theme's colors */
  themeVars = computed((): ThemeVars => {
    const theme = this.themes().find(t => t.key === this.activeTheme());
    const c = theme?.colors ?? {};
    return {
      '--terminal-bg':     c['bg']     ?? '#000000',
      '--terminal-text':   c['text']   ?? '#4ade80',
      '--terminal-accent': c['accent'] ?? '#22c55e',
      '--terminal-border': c['border'] ?? '#14532d',
      '--terminal-glow':   c['glow']   ?? '#16a34a',
    };
  });

  private authHeaders(): HttpHeaders {
    const token = localStorage.getItem('cybertwin_token') ?? '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  async fetchCosmetics(): Promise<void> {
    try {
      const data = await firstValueFrom(
        this.http.get<any>('/api/cosmetics', { headers: this.authHeaders() })
      );
      this.activeTheme.set(data.active_theme);
      this.activeAudioPack.set(data.active_audio_pack);
      this.unlockedThemes.set(data.unlocked_themes ?? []);
      this.unlockedAudioPacks.set(data.unlocked_audio_packs ?? []);
      this.themes.set(data.themes ?? []);
      this.audioPacks.set(data.audio_packs ?? []);
    } catch { /* not logged in yet */ }
  }

  async unlockItem(type: 'theme' | 'audio', key: string): Promise<void> {
    await firstValueFrom(
      this.http.post<any>(
        `/api/cosmetics/unlock?item_type=${type}&key=${key}`,
        {},
        { headers: this.authHeaders() }
      )
    );
    await this.fetchCosmetics();
  }

  async equipItem(type: 'theme' | 'audio', key: string): Promise<{ css_vars?: Record<string, string> }> {
    const res = await firstValueFrom(
      this.http.post<any>(
        `/api/cosmetics/equip?item_type=${type}&key=${key}`,
        {},
        { headers: this.authHeaders() }
      )
    );
    await this.fetchCosmetics();
    return res;
  }
}
