import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GridsterModule, GridsterConfig } from 'angular-gridster2';
import { MatIconModule } from '@angular/material/icon';
import { NetworkGraphComponent } from './network-graph';
import { PromptTerminalComponent } from './prompt-terminal';
import { LiveThreatFeedComponent } from './live-threat-feed';
import { MetricsDashboardComponent } from './metrics-dashboard';
import { GeopoliticalDashboardComponent } from './geopolitical-dashboard';
import { ScenarioSelectorComponent } from './scenario-selector';
import { AdminControlsComponent } from './admin-controls';
import { ApiKeyService } from './api-key.service';

@Component({
  selector: 'app-war-room',
  standalone: true,
  imports: [
    CommonModule, 
    FormsModule,
    GridsterModule, 
    MatIconModule, 
    NetworkGraphComponent, 
    PromptTerminalComponent, 
    LiveThreatFeedComponent,
    MetricsDashboardComponent,
    GeopoliticalDashboardComponent,
    ScenarioSelectorComponent,
    AdminControlsComponent
  ],
  template: `
    <div class="h-screen bg-slate-950 p-4 relative">
      <!-- API Key Modal -->
      @if (showKeyModal()) {
        <div class="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div class="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-2xl">
            <div class="flex items-center gap-3 mb-6">
              <div class="p-2 bg-indigo-500/10 rounded-lg">
                <mat-icon class="text-indigo-500">vpn_key</mat-icon>
              </div>
              <div>
                <h2 class="text-xl font-bold text-white">Authentication Required</h2>
                <p class="text-xs text-zinc-500 uppercase tracking-widest">Provide your Gemini API Key to proceed</p>
              </div>
            </div>
            
            <p class="text-sm text-zinc-400 mb-6 leading-relaxed">
              To ensure decentralized compute costs, each player provides their own Gemini API key. 
              Your key is stored locally in your browser and is never sent to our servers.
            </p>

            <div class="space-y-4">
              <div class="space-y-2">
                <label class="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Gemini API Key</label>
                <input 
                  [(ngModel)]="tempKey"
                  type="password"
                  placeholder="AIzaSy..."
                  class="w-full bg-zinc-950 border border-zinc-800 p-3 rounded-xl text-sm text-white outline-none focus:border-indigo-500 transition-colors"
                >
              </div>
              
              <button 
                (click)="saveKey()"
                [disabled]="!tempKey"
                class="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-indigo-500/20"
              >
                Initialize Command Center
              </button>
              
              <p class="text-[10px] text-center text-zinc-600">
                Don't have a key? Get one at <a href="https://aistudio.google.com/app/apikey" target="_blank" class="text-indigo-400 hover:underline">Google AI Studio</a>
              </p>
            </div>
          </div>
        </div>
      }

      <gridster [options]="options">
        <!-- Main Viewport -->
        <gridster-item [item]="{cols: 4, rows: 4, y: 0, x: 0}">
          <app-network-graph></app-network-graph>
        </gridster-item>

        <!-- Right Sidebar (Top) -->
        <gridster-item [item]="{cols: 2, rows: 2, y: 0, x: 4}">
          <app-prompt-terminal></app-prompt-terminal>
        </gridster-item>
        <gridster-item [item]="{cols: 2, rows: 2, y: 0, x: 6}">
          <app-live-threat-feed></app-live-threat-feed>
        </gridster-item>

        <!-- Right Sidebar (Bottom) -->
        <gridster-item [item]="{cols: 2, rows: 2, y: 2, x: 4}">
          <app-metrics-dashboard></app-metrics-dashboard>
        </gridster-item>
        <gridster-item [item]="{cols: 2, rows: 2, y: 2, x: 6}">
          <app-geopolitical-dashboard></app-geopolitical-dashboard>
        </gridster-item>

        <!-- Bottom Controls -->
        <gridster-item [item]="{cols: 2, rows: 2, y: 4, x: 0}">
          <app-scenario-selector></app-scenario-selector>
        </gridster-item>
        <gridster-item [item]="{cols: 2, rows: 2, y: 4, x: 2}">
          <app-admin-controls></app-admin-controls>
        </gridster-item>
      </gridster>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100vh; }
    .gridster { background: transparent; }
  `]
})
export class WarRoomComponent implements OnInit {
  private apiKeyService = inject(ApiKeyService);
  
  showKeyModal = signal(false);
  tempKey = '';

  options: GridsterConfig = {
    gridType: 'fit',
    displayGrid: 'onDrag&Resize',
    pushItems: true,
    draggable: { enabled: true },
    resizable: { enabled: true },
    margin: 10,
    outerMargin: true,
    minCols: 8,
    maxCols: 8,
    minRows: 6,
    maxRows: 6,
  };

  dashboard: any[] = [];
  currentUser = { role: 'User' };

  ngOnInit() {
    if (!this.apiKeyService.hasKey()) {
      this.showKeyModal.set(true);
    }
    this.dashboard = [{ component: 'ThreeCanvasWidget' }];
  }

  saveKey() {
    if (this.tempKey) {
      this.apiKeyService.setKey(this.tempKey);
      this.showKeyModal.set(false);
    }
  }

  handleTickUpdate(data: Record<string, any>): void {
    // Implementation to be added
  }
  updateGraphNodeColor(nodeId: string, color: string): void {
    // Implementation to be added
  }
  enterTestMode(): void {
    localStorage.setItem('jwt_token', 'eyJmocktoken');
    this.currentUser.role = 'Admin';
  }
}
