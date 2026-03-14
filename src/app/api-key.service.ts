import { Injectable, signal } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class ApiKeyService {
  private key = signal<string | null>(null);

  setKey(key: string) {
    this.key.set(key);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cybertwin_gemini_key', key);
    }
  }

  getKey(): string | null {
    if (!this.key() && typeof window !== 'undefined') {
      const saved = localStorage.getItem('cybertwin_gemini_key');
      if (saved) this.key.set(saved);
    }
    return this.key();
  }

  hasKey(): boolean {
    return !!this.getKey();
  }

  clearKey() {
    this.key.set(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('cybertwin_gemini_key');
    }
  }
}
