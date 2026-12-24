import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="min-h-screen bg-black flex items-center justify-center p-4">
      <div class="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-2xl">
        <div class="flex flex-col items-center mb-8">
          <div class="w-16 h-16 bg-indigo-600/20 rounded-2xl flex items-center justify-center border border-indigo-500/30 mb-4">
            <mat-icon class="text-indigo-500 scale-150">security</mat-icon>
          </div>
          <h1 class="text-2xl font-bold text-white italic serif">CyberTwin // Midnight Protocol</h1>
          <p class="text-cyan-400/90 text-xs font-mono uppercase tracking-widest mt-2">Multiplayer Cyber Warfare OS</p>
        </div>

        <div class="space-y-4">
          <button (click)="login()" [disabled]="loading()" class="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2">
            <mat-icon>{{ loading() ? 'hourglass_empty' : 'login' }}</mat-icon>
            {{ loading() ? 'Connecting…' : 'Enter Simulation Environment' }}
          </button>
          @if (error()) {
            <p class="text-red-400 text-xs text-center">{{ error() }}</p>
          }
          <p class="text-center text-[11px] text-zinc-400 uppercase tracking-wider">
            Authorized Personnel Only • TIBER-EU Compliant Session
          </p>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .serif { font-family: 'Georgia', serif; }
  `]
})
export class LoginComponent {
  private router = inject(Router);
  private http = inject(HttpClient);

  loading = signal(false);
  error = signal('');

  async login() {
    this.loading.set(true);
    this.error.set('');
    try {
      const res = await firstValueFrom(
        this.http.post<{ access_token: string; token_type: string }>('/api/auth/guest', {}).pipe(
          timeout(8000)
        )
      );
      localStorage.setItem('cybertwin_token', res.access_token);
      this.router.navigate(['/lobby']);
    } catch (err: any) {
      const msg = err?.name === 'TimeoutError'
        ? 'Server did not respond — is the backend running on port 8000?'
        : (err?.error?.detail ?? err?.message ?? 'Could not connect to server.');
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }
}
