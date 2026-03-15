import { Injectable, signal, computed, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, of, tap } from 'rxjs';
import { AgentOrchestratorService } from './agent-orchestrator.service';

export interface Agent {
  id: 'red' | 'blue' | 'purple';
  name: string;
  elo: number;
  status: 'idle' | 'active' | 'compromised' | 'alert';
  lastAction: string;
}

export type ScenarioType = 'corporate' | 'refinery' | 'bank' | 'airport' | 'train_network';

export interface KillChainStage {
  id: string;
  name: string;
  status: 'pending' | 'active' | 'completed' | 'blocked';
  description: string;
}

export interface NetworkNode {
  id: string;
  label: string;
  type: 'workstation' | 'server' | 'domain-controller' | 'firewall' | 'attacker' | 'database' | 'ou' | 'plc' | 'scada' | 'iot-sensor' | 'atm' | 'kiosk' | 'router';
  status: 'clean' | 'infected' | 'monitored';
  ports?: number[];
  os?: string;
  building?: string;
  room?: string;
  position?: { x: number, y: number, z: number };
  cves?: string[];
  ip?: string;
  mac?: string;
  vlan?: number;
  subnet?: string;
  gateway?: string;
  securityRules?: string[];
}

export interface NetworkLink {
  source: string;
  target: string;
  type: 'smb' | 'http' | 'mtls' | 'dns' | 'c2' | 'data';
}

export interface LogEntry {
  timestamp: Date;
  source: string;
  message: string;
  type: 'ATTACK' | 'DEFENSE' | 'SYSTEM' | 'ERROR';
  level: 'info' | 'warning' | 'critical' | 'success';
  mitreId?: string;
  technique?: string;
}

export interface NetworkFlow {
  id?: string;
  timestamp?: Date;
  source: string;
  target: string;
  payload: string;
  status: 'allowed' | 'blocked';
  type: 'exploit' | 'scan' | 'c2' | 'data' | 'defense';
  protocol?: string;
  sourcePort?: number;
  targetPort?: number;
  osiLayer?: number;
}

export interface TelemetryPayload {
  tick_id: number;
  timestamp: string;
  kill_chain_stage: string;
  events: SimulationEvent[];
}

export interface SimulationEvent {
  type: 'ATTACK' | 'DEFENSE' | 'INJECT' | 'TUNE' | 'CTI_UPDATE' | 'ERROR' | 'SYSTEM';
  framework: string;
  technique: string;
  vector_type: string;
  success: boolean;
  cti_payload: Record<string, string>;
  white_team_state: {
    tiber_eu_phase: string;
    conflict_level: string;
    grc_impact: { violated_frameworks: string[], simulated_fines_usd: number };
  };
  red_team_state: { stealth_level: string, active_c2_nodes: number };
  soc_state: { ticket_status: string, phase: string };
  animation_trigger: { style: string, speed: string };
}

export interface SimulationStats {
  totalHosts: number;
  compromisedHosts: number;
  securedHosts: number;
  activeThreats: number;
  topCVEs: { cve: string, count: number }[];
  killChainProgress: number;
}

export interface RedTeamCampaign {
  id: string;
  name: string;
  status: 'planning' | 'active' | 'burned' | 'completed';
  phase: string;
  stealthLevel: 'high' | 'medium' | 'noisy';
  startTime: Date;
}

export interface C2Node {
  id: string;
  label: string;
  ip: string;
  status: 'online' | 'offline';
  connectedAgents: number;
}

@Injectable({
  providedIn: 'root'
})
export class SimulationService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);
  private socket$: WebSocketSubject<TelemetryPayload> | null = null;

  currentMatchId = signal<number | null>(null);
  currentScenario = signal<ScenarioType>('corporate');
  conflictLevel = signal<string>('Peace');
  tiberPhase = signal<string>('Preparation');
  grcFines = signal<number>(0);
  violatedFrameworks = signal<string[]>([]);
  activeInjects = signal<{ timestamp: Date, message: string }[]>([]);
  
  selectedNodeId = signal<string | null>(null);
  selectedNode = computed(() => {
    const id = this.selectedNodeId();
    if (!id) return null;
    return this.nodes().find(n => n.id === id) || null;
  });

  killChain = signal<KillChainStage[]>([
    { id: 'recon', name: 'Reconnaissance', status: 'active', description: 'Adversary is gathering information.' },
    { id: 'weaponization', name: 'Weaponization', status: 'pending', description: 'Coupling exploit with backdoor.' },
    { id: 'delivery', name: 'Delivery', status: 'pending', description: 'Delivering weaponized bundle.' },
    { id: 'exploitation', name: 'Exploitation', status: 'pending', description: 'Exploiting a vulnerability.' },
    { id: 'installation', name: 'Installation', status: 'pending', description: 'Installing malware on the asset.' },
    { id: 'c2', name: 'Command & Control', status: 'pending', description: 'Establishing C2 channel.' },
    { id: 'actions', name: 'Actions on Objectives', status: 'pending', description: 'Exfiltration, encryption, etc.' }
  ]);

  stats = signal<SimulationStats>({
    totalHosts: 0,
    compromisedHosts: 0,
    securedHosts: 0,
    activeThreats: 0,
    topCVEs: [],
    killChainProgress: 0
  });

  historyStats = signal<SimulationStats[]>([]);
  viewMode = signal<'2d' | '3d'>('3d');

  redTeamCampaigns = signal<RedTeamCampaign[]>([
    { id: 'camp_01', name: 'Operation Cobalt Strike', status: 'active', phase: 'Lateral Movement', stealthLevel: 'medium', startTime: new Date() }
  ]);
  
  c2Nodes = signal<C2Node[]>([
    { id: 'c2_01', label: 'Primary C2 (External)', ip: '185.10.22.4', status: 'online', connectedAgents: 3 }
  ]);

  agents = signal<Agent[]>([
    { id: 'red', name: 'Kali Red', elo: 1200, status: 'idle', lastAction: 'Awaiting MITRE-aligned objective...' },
    { id: 'blue', name: 'Kali Blue', elo: 1200, status: 'idle', lastAction: 'Zeek DPI engine initialized...' },
    { id: 'purple', name: 'Kali Purple', elo: 1200, status: 'idle', lastAction: 'Mitigation strategies active...' }
  ]);

  nodes = signal<NetworkNode[]>([]);
  links = signal<NetworkLink[]>([]);
  logs = signal<LogEntry[]>([
    { timestamp: new Date(), source: 'RED', message: 'Beacon established from workstation-04 to c2_01', type: 'ATTACK', level: 'critical', mitreId: 'T1071.001' },
    { timestamp: new Date(), source: 'RED', message: 'Scanning subnet 10.0.2.0/24 for SMB vulnerabilities', type: 'ATTACK', level: 'info', mitreId: 'T1046' },
    { timestamp: new Date(), source: 'RED', message: 'Credential harvesting initiated on DC-01', type: 'ATTACK', level: 'warning', mitreId: 'T1003' }
  ]);
  activeFlows = signal<NetworkFlow[]>([]);
  showReportModal = signal(false);
  isSimulating = signal(false);
  isAutoRunning = signal(false);
  private autoTickInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (this.isBrowser) {
      this.connectWebSocket();
    }
  }

  isAuthenticated(): boolean {
    return true;
  }

  logout() {
    if (this.isBrowser) {
      localStorage.removeItem('cybertwin_token');
    }
    this.router.navigate(['/login']);
  }

  private connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;

    this.socket$ = webSocket(wsUrl);

    this.socket$.subscribe({
      next: (payload: TelemetryPayload) => this.handleTelemetry(payload),
      error: (err: any) => {
        console.error('WebSocket error:', err);
        setTimeout(() => this.connectWebSocket(), 5000); // Reconnect after 5s
      },
      complete: () => console.log('WebSocket connection closed')
    });
  }

  connectToMatchWebSocket(matchId: number): void {
    if (this.socket$) {
      this.socket$.complete();
      this.socket$ = null;
    }
    this.currentMatchId.set(matchId);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/match/${matchId}`;
    this.socket$ = webSocket<any>(wsUrl);
    this.socket$.subscribe({
      next: (payload: any) => {
        if (payload.tick_id) {
          this.handleTelemetry(payload as TelemetryPayload);
        }
      },
      error: () => setTimeout(() => this.connectToMatchWebSocket(matchId), 5000),
    });
  }

  private handleTelemetry(payload: TelemetryPayload) {
    payload.events.forEach(event => {
      const level = event.success ? (event.type === 'ATTACK' ? 'critical' : 'success') : 'info';
      this.addLog(event.type, `${event.framework}: ${event.technique}`, event.type as LogEntry['type'], level as LogEntry['level'], event.technique);
      
      // Update Geopolitical State
      if (event.white_team_state) {
        this.conflictLevel.set(event.white_team_state.conflict_level);
        this.tiberPhase.set(event.white_team_state.tiber_eu_phase);
        this.grcFines.set(event.white_team_state.grc_impact.simulated_fines_usd);
        this.violatedFrameworks.set(event.white_team_state.grc_impact.violated_frameworks);
      }

      // Handle CTI Injects
      if (event.type === 'INJECT' || event.type === 'CTI_UPDATE') {
        const message = event.cti_payload['message'] || event.cti_payload['description'] || 'New intelligence received.';
        this.activeInjects.update((prev) => [{ timestamp: new Date(), message }, ...prev].slice(0, 5));
      }

      // Update Red Team State
      if (event.red_team_state) {
        this.redTeamCampaigns.update((camps) => camps.map((c) => ({ ...c, stealthLevel: event.red_team_state.stealth_level as RedTeamCampaign['stealthLevel'] })));
      }
    });

    this.updateStats();
  }

  addLog(source: string, message: string, type: LogEntry['type'] = 'SYSTEM', level: LogEntry['level'] = 'info', mitreId?: string, technique?: string) {
    this.logs.update((prev) => [{ timestamp: new Date(), source, message, type, level, mitreId, technique }, ...prev].slice(0, 100));
  }

  updateStats() {
    const nodes = this.nodes();
    const total = nodes.length;
    const compromised = nodes.filter(n => n.status === 'infected').length;
    const secured = nodes.filter(n => n.status === 'monitored').length;

    const kc = this.killChain();
    const completedStages = kc.filter(s => s.status === 'completed').length;
    const progress = (completedStages / kc.length) * 100;

    const newStats = {
      ...this.stats(),
      totalHosts: total,
      compromisedHosts: compromised,
      securedHosts: secured,
      killChainProgress: progress
    };
    this.stats.set(newStats);
    this.historyStats.update((prev: any[]) => [...prev, newStats].slice(-20));
  }

  runSimulationStep() {
    return this.triggerTick();
  }

  startSimulation() {
    this.startAutoSimulation();
  }

  stopSimulation() {
    this.stopAutoSimulation();
  }

  toggleAutoSimulation() {
    if (this.isAutoRunning()) {
      this.stopAutoSimulation();
    } else {
      this.startAutoSimulation();
    }
  }

  private startAutoSimulation() {
    if (this.autoTickInterval) return;
    this.isAutoRunning.set(true);
    this.autoTickInterval = setInterval(() => {
      this.triggerTick();
    }, 5000);
  }

  private stopAutoSimulation() {
    if (this.autoTickInterval) {
      clearInterval(this.autoTickInterval);
      this.autoTickInterval = null;
    }
    this.isAutoRunning.set(true);
    this.isAutoRunning.set(false);
  }

  private agentOrchestrator = inject(AgentOrchestratorService);

  async triggerTick(manualTelemetry?: TelemetryPayload) {
    const token = localStorage.getItem('cybertwin_token');
    if (!token) {
      this.router.navigate(['/login']);
      return;
    }

    this.isSimulating.set(true);
    
    try {
      let telemetry: TelemetryPayload;
      
      if (manualTelemetry) {
        telemetry = manualTelemetry;
        this.addLog('SYSTEM', 'Manual telemetry override injected.', 'SYSTEM', 'warning');
      } else {
        // 1. Run the agents on the frontend using the user's API key
        telemetry = await this.agentOrchestrator.runFullTick(1, "Network active. Zero-Trust enabled.");
      }
      
      // 2. Send the results to the backend to be broadcasted
      this.http.post('/simulate/tick', telemetry, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).pipe(
        tap(() => this.isSimulating.set(false)),
        catchError((err: any) => {
          console.error('Tick trigger failed:', err);
          this.isSimulating.set(false);
          if (err.status === 401) this.router.navigate(['/login']);
          return of(null);
        })
      ).subscribe();
    } catch (error) {
      console.error('Agent orchestration failed:', error);
      this.isSimulating.set(false);
    }
  }

  // Temporary mock topology generation until Neo4j integration is fully wired
  generateScenario(type: ScenarioType) {
    this.currentScenario.set(type);
    this.addLog('SYSTEM', `Initializing ${type.toUpperCase()} digital twin...`, 'SYSTEM', 'info');
    
    // For now, we still use mock topology but it will be updated by real telemetry
    const nodes: NetworkNode[] = [
      { id: 'DMZ_Router', label: 'DMZ Router', type: 'router', status: 'clean', position: { x: -20, y: 0, z: 0 } },
      { id: 'Internal_Switch', label: 'Internal Switch', type: 'router', status: 'clean', position: { x: 0, y: 0, z: 0 } },
      { id: 'AD_Domain_Controller', label: 'AD DC', type: 'domain-controller', status: 'clean', position: { x: 20, y: 0, z: -10 } },
      { id: 'PQC_Secure_Server', label: 'PQC Server', type: 'server', status: 'clean', position: { x: 20, y: 0, z: 10 } },
      { id: 'AirGapped_ICS', label: 'ICS PLC', type: 'plc', status: 'clean', position: { x: 40, y: 0, z: 0 } }
    ];

    const links: NetworkLink[] = [
      { source: 'DMZ_Router', target: 'Internal_Switch', type: 'mtls' },
      { source: 'Internal_Switch', target: 'AD_Domain_Controller', type: 'smb' },
      { source: 'Internal_Switch', target: 'PQC_Secure_Server', type: 'mtls' }
    ];

    this.nodes.set(nodes);
    this.links.set(links);
    this.updateStats();
  }

  getReport() {
    const token = localStorage.getItem('cybertwin_token');
    return this.http.get<any>('/simulate/report', {
      headers: { 'Authorization': `Bearer ${token}` }
    }).pipe(
      catchError((err: any) => {
        console.error('Failed to fetch report:', err);
        return of(null);
      })
    );
  }
}
