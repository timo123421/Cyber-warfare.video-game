import { Component, inject, ElementRef, ViewChild, AfterViewInit, effect, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CommonModule } from '@angular/common';
import { SimulationService, SimulationStats } from './simulation.service';
import * as d3 from 'd3';

@Component({
  selector: 'app-metrics-dashboard',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="p-6 space-y-6 bg-zinc-900 text-zinc-100 h-full overflow-y-auto">
      <h2 class="text-2xl font-bold tracking-tight border-b border-zinc-800 pb-2 italic serif">Mission Control Metrics</h2>
      
      <div class="grid grid-cols-2 gap-4">
        <div class="bg-zinc-800 p-4 rounded-xl border border-zinc-700">
          <div class="text-xs uppercase tracking-widest text-zinc-500 mb-1">Compromised Nodes</div>
          <div class="text-4xl font-mono text-red-500">{{ stats().compromisedHosts }}</div>
        </div>
        <div class="bg-zinc-800 p-4 rounded-xl border border-zinc-700">
          <div class="text-xs uppercase tracking-widest text-zinc-500 mb-1">Secured Nodes</div>
          <div class="text-4xl font-mono text-emerald-500">{{ stats().securedHosts }}</div>
        </div>
      </div>

      <div class="bg-zinc-800 p-4 rounded-xl border border-zinc-700">
        <div class="text-xs uppercase tracking-widest text-zinc-500 mb-4">Kill Chain Progress</div>
        <div class="w-full bg-zinc-700 h-2 rounded-full overflow-hidden">
          <div class="bg-indigo-500 h-full transition-all duration-500" [style.width.%]="stats().killChainProgress"></div>
        </div>
        <div class="flex justify-between mt-2 text-[10px] font-mono text-zinc-500 uppercase">
          <span>Recon</span>
          <span>Exfil</span>
        </div>
      </div>

      <div class="bg-zinc-800 p-4 rounded-xl border border-zinc-700">
        <div class="text-xs uppercase tracking-widest text-zinc-500 mb-4">Threat Trend</div>
        <div #chartContainer class="w-full h-32"></div>
      </div>

      <div class="space-y-2">
        <div class="text-xs uppercase tracking-widest text-zinc-500">Active Agents</div>
        @for (agent of agents(); track agent.id) {
          <div class="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg border border-zinc-800">
            <div class="flex items-center gap-3">
              <div class="w-2 h-2 rounded-full" [ngClass]="{
                'bg-red-500': agent.id === 'red',
                'bg-blue-500': agent.id === 'blue',
                'bg-purple-500': agent.id === 'purple'
              }"></div>
              <span class="font-medium">{{ agent.name }}</span>
            </div>
            <span class="font-mono text-xs text-zinc-400">ELO: {{ agent.elo }}</span>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .serif { font-family: 'Georgia', serif; }
  `]
})
export class MetricsDashboardComponent implements AfterViewInit {
  @ViewChild('chartContainer') chartContainer!: ElementRef<HTMLDivElement>;
  private simulationService = inject(SimulationService);
  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);
  
  stats = this.simulationService.stats;
  agents = this.simulationService.agents;
  history = this.simulationService.historyStats;

  constructor() {
    effect(() => {
      const data = this.history();
      if (data.length > 1 && this.isBrowser) {
        this.drawChart(data);
      }
    });
  }

  ngAfterViewInit() {
    if (this.isBrowser) {
      this.drawChart(this.history());
    }
  }

  private drawChart(data: SimulationStats[]) {
    if (!this.chartContainer) return;
    const container = this.chartContainer.nativeElement;
    container.innerHTML = '';

    const width = container.clientWidth;
    const height = container.clientHeight;
    const margin = { top: 5, right: 5, bottom: 5, left: 5 };

    const svg = d3.select(container)
      .append('svg')
      .attr('width', width)
      .attr('height', height);

    const x = d3.scaleLinear()
      .domain([0, data.length - 1])
      .range([margin.left, width - margin.right]);

    const y = d3.scaleLinear()
      .domain([0, (d3.max(data, (d: any) => d.totalHosts) as number) || 100])
      .range([height - margin.bottom, margin.top]);

    const line = d3.line<SimulationStats>()
      .x((_: any, i: number) => x(i))
      .y((d: any) => y(d.compromisedHosts))
      .curve(d3.curveBasis);

    svg.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#ef4444')
      .attr('stroke-width', 2)
      .attr('d', line);
      
    const securedLine = d3.line<SimulationStats>()
      .x((_: any, i: number) => x(i))
      .y((d: any) => y(d.securedHosts))
      .curve(d3.curveBasis);

    svg.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', '#10b981')
      .attr('stroke-width', 2)
      .attr('d', securedLine);
  }
}
