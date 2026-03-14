import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen flex items-center justify-center bg-slate-950 font-sans">
      <div class="w-full max-w-md p-8 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl">
        <div class="flex flex-col items-center mb-8">
          <div class="w-16 h-16 bg-blue-500/20 border border-blue-500/50 rounded-lg flex items-center justify-center mb-4">
            <span class="text-blue-400 text-3xl font-bold">CT</span>
          </div>
          <h1 class="text-2xl font-bold text-slate-100 tracking-tight">CyberTwin Login</h1>
          <p class="text-slate-400 text-sm mt-2">Enter your credentials to access the range</p>
        </div>

        <form (submit)="login()" class="space-y-6">
          <div>
            <label for="token-input" class="block text-xs font-mono uppercase tracking-widest text-slate-500 mb-2">Access Token</label>
            <input 
              id="token-input"
              type="password" 
              [(ngModel)]="token" 
              name="token"
              class="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-3 text-slate-200 focus:outline-none focus:border-blue-500 transition-colors font-mono"
              placeholder="Enter JWT Token"
            >
          </div>

          @if (error()) {
            <p class="text-rose-500 text-xs font-mono">{{ error() }}</p>
          }

          <button 
            type="submit"
            class="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg transition-all shadow-[0_0_15px_rgba(37,99,235,0.3)]"
          >
            INITIALIZE SESSION
          </button>
        </form>

        <div class="mt-8 pt-6 border-t border-slate-800">
          <p class="text-[10px] font-mono text-slate-600 text-center uppercase tracking-tighter">
            System Role: Lead Cybersecurity Architect | Phase 6 Auth Active
          </p>
        </div>
      </div>
    </div>
  `
})
export class AuthComponent {
  private router = inject(Router);
  token = '';
  error = signal('');

  login() {
    if (this.token === 'cybertwin-admin-jwt-token') {
      localStorage.setItem('ct_token', this.token);
      this.router.navigate(['/dashboard']);
    } else {
      this.error.set('INVALID_TOKEN: ACCESS_DENIED');
    }
  }
}
