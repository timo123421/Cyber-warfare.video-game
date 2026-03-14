import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GridsterComponent, GridsterItemComponent, GridsterConfig, GridsterItem } from 'angular-gridster2';
import { WidgetRedTeamC2Component } from './widget-red-team-c2';
import { ThreeCanvasComponent } from './three-canvas';
import { MetricsDashboardComponent } from './metrics-dashboard';
import { TelemetryTerminalComponent } from './telemetry-terminal';
import { GeopoliticalDashboardComponent } from './geopolitical-dashboard';
import { LiveThreatFeedComponent } from './live-threat-feed';
import { ScenarioSelectorComponent } from './scenario-selector';

interface WorkspaceItem extends GridsterItem {
  id: string;
}

@Component({
  selector: 'app-workspace-manager',
  standalone: true,
  imports: [
    CommonModule, 
    GridsterComponent,
    GridsterItemComponent,
    WidgetRedTeamC2Component, 
    ThreeCanvasComponent, 
    MetricsDashboardComponent,
    TelemetryTerminalComponent,
    GeopoliticalDashboardComponent,
    LiveThreatFeedComponent,
    ScenarioSelectorComponent
  ],
  template: `
    <div class="h-full w-full bg-slate-950 p-4 overflow-hidden">
      <gridster [options]="options" class="bg-transparent">
        @for (item of dashboard; track item.id) {
          <gridster-item [item]="item">
            <div class="h-full w-full relative group">
              <!-- Widget Content -->
              @switch (item.id) {
                @case ('canvas') { <app-three-canvas></app-three-canvas> }
                @case ('metrics') { <app-metrics-dashboard></app-metrics-dashboard> }
                @case ('terminal') { <app-telemetry-terminal></app-telemetry-terminal> }
                @case ('red-team') { <app-widget-red-team-c2></app-widget-red-team-c2> }
                @case ('geopolitical') { <app-geopolitical-dashboard></app-geopolitical-dashboard> }
                @case ('geopolitical-2') { <app-geopolitical-dashboard></app-geopolitical-dashboard> }
                @case ('threat-feed') { <app-live-threat-feed></app-live-threat-feed> }
                @case ('scenario') { <app-scenario-selector></app-scenario-selector> }
              }

              <!-- Resize Handle Overlay (Visual indicator) -->
              <div class="absolute bottom-1 right-1 w-3 h-3 border-r-2 border-b-2 border-slate-700/50 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
            </div>
          </gridster-item>
        }
      </gridster>
    </div>
  `,
  styles: [`
    :host { display: block; height: 100%; width: 100%; }
    gridster {
      background: radial-gradient(circle at 2px 2px, rgba(255,255,255,0.03) 1px, transparent 0);
      background-size: 30px 30px;
    }
    ::ng-deep gridster-item {
      background: transparent !important;
      box-shadow: none !important;
    }
  `]
})
export class WorkspaceManagerComponent implements OnInit {
  options!: GridsterConfig;
  dashboard!: WorkspaceItem[];

  ngOnInit() {
    this.options = {
      gridType: 'fit',
      displayGrid: 'onDrag&Resize',
      pushItems: true,
      draggable: {
        enabled: true,
        ignoreContent: true,
        dragHandleClass: 'drag-handle',
      },
      resizable: {
        enabled: true,
      },
      minCols: 12,
      maxCols: 12,
      minRows: 12,
      maxRows: 12,
      margin: 16,
      outerMargin: true,
    };

    this.dashboard = [
      { id: 'scenario', cols: 3, rows: 4, y: 0, x: 0 },
      { id: 'canvas', cols: 6, rows: 8, y: 0, x: 3 },
      { id: 'geopolitical', cols: 3, rows: 4, y: 0, x: 9 },
      { id: 'metrics', cols: 3, rows: 4, y: 4, x: 0 },
      { id: 'threat-feed', cols: 3, rows: 4, y: 4, x: 9 },
      { id: 'red-team', cols: 3, rows: 4, y: 8, x: 0 },
      { id: 'terminal', cols: 6, rows: 4, y: 8, x: 3 },
      { id: 'geopolitical-2', cols: 3, rows: 4, y: 8, x: 9 },
    ];
  }
}
