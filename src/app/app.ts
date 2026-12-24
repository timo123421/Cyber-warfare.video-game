import { Component, effect, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CosmeticsService } from './cosmetics.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `
    <router-outlet></router-outlet>
  `,
  styles: [`
    :host { display: block; height: 100vh; }
  `]
})
export class App implements OnInit {
  cosmeticsService = inject(CosmeticsService);
  private router = inject(Router);
  private http = inject(HttpClient);

  toggleTheme() {
    this.cosmeticsService.setUiTheme(
      this.cosmeticsService.uiTheme() === 'light' ? 'cyber' : 'light'
    );
  }

  constructor() {
    effect(() => {
      const vars = this.cosmeticsService.themeVars();
      const root = document.documentElement;
      Object.entries(vars).forEach(([key, value]) => {
        root.style.setProperty(key, value);
      });
    });

    effect(() => {
      document.documentElement.setAttribute('data-theme', this.cosmeticsService.uiTheme());
    });
  }

  ngOnInit() {
    this.validateTokenOrClear();
    if (localStorage.getItem('cybertwin_token')) {
      this.cosmeticsService.fetchCosmetics();
    }
  }

  private validateTokenOrClear() {
    const token = localStorage.getItem('cybertwin_token');
    if (!token || token === 'mock_token' || !this.isJwt(token)) {
      localStorage.removeItem('cybertwin_token');
      this.router.navigate(['/login']);
    }
  }

  private isJwt(token: string): boolean {
    // A real JWT has 3 base64 parts separated by dots
    const parts = token.split('.');
    return parts.length === 3;
  }
}
