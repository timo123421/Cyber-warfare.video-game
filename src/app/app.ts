import { ChangeDetectionStrategy, Component, effect, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CosmeticsService } from './cosmetics.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet></router-outlet>`,
  styles: [`
    :host { display: block; height: 100vh; }
  `]
})
export class App implements OnInit {
  private cosmeticsService = inject(CosmeticsService);

  constructor() {
    // Reactively apply CSS variables to :root whenever themeVars changes
    effect(() => {
      const vars = this.cosmeticsService.themeVars();
      const root = document.documentElement;
      Object.entries(vars).forEach(([key, value]) => {
        root.style.setProperty(key, value);
      });
    });
  }

  ngOnInit() {
    // Load cosmetics on app start so theme is applied immediately
    this.cosmeticsService.fetchCosmetics();
  }
}
