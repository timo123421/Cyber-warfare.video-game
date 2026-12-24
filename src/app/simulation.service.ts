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

export interface NetworkSegment {
  id: string;
  name: string;
  side: 'WAN' | 'DMZ' | 'LAN' | 'RESTRICTED';
  trust: string;
  cidr: string;
  vlan?: number | null;
  gateway: string;
  x_min: number;
  x_max: number;
  z_min: number;
  z_max: number;
  boundary_label?: string | null;
  total_count?: number;
  visible_count?: number;
  is_shrouded?: boolean;
  swept?: boolean;
  threats_found?: number;
}

export interface FogMeta {
  viewer_role: 'attacker' | 'defender' | 'full';
  discovered_nodes: number;
  total_nodes: number;
  pivots_count: number;
  swept_segments: number;
  total_segments: number;
  detected_threats: number;
}

export interface GeneratedLevel {
  seed?: string;
  source?: string;
  scenario_tier?: number;
  operation_name: string;
  facility_name: string;
  mission_briefing: string;
  primary_target_id: string;
  primary_target_label: string;
  red_objective: string;
  blue_objective: string;
  purple_objective: string;
  suggested_prompts: Record<'red' | 'blue' | 'purple', string[]>;
  segments?: NetworkSegment[];
  fog_meta?: FogMeta;
  nodes: NetworkNode[];
  links: NetworkLink[];
}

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
  network_side?: 'WAN' | 'DMZ' | 'LAN' | 'RESTRICTED';
  segment_id?: string;
  position?: { x: number, y: number, z: number };
  diagram_pos?: { x: number, y: number };
  cves?: string[];
  ip?: string;
  wan_ip?: string | null;
  mac?: string;
  vlan?: number | null;
  subnet?: string;
  gateway?: string;
  interfaces?: string[];
  securityRules?: string[];
  // Fog-of-War state
  fog_visibility?: 'scanned' | 'discovered';
  is_pivot?: boolean;
  threat_detected?: boolean;
  // Midnight Protocol node metadata
  mp_role?: 'entry' | 'financial' | 'data' | 'vault' | 'security' | 'relay';
  mp_code?: string;
  credits_pool?: number;
  data_payload?: boolean;
  data_extracted?: boolean;
  cipher_lock?: number;
  ice?: { type: string; hp: number; max_hp: number; concealed: boolean } | null;
  operators_here?: { user_id: number; callsign: string; team: string; trace: number }[];
  kraken_here?: boolean;
}

export interface NetworkLink {
  source: string;
  target: string;
  type: 'smb' | 'http' | 'mtls' | 'dns' | 'c2' | 'data';
  protocol_label?: string;
  bandwidth?: string;
  boundary_crossing?: boolean;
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
  activeLevel = signal<GeneratedLevel | null>(null);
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
  segments = signal<NetworkSegment[]>([]);
  fogMeta = signal<FogMeta | null>(null);
  sandboxFogPreview = signal<'full' | 'attacker' | 'defender'>('full');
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
    const token = localStorage.getItem('cybertwin_token') ?? localStorage.getItem('ct_token') ?? '';
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const wsUrl = `${protocol}//${window.location.host}/ws/match/${matchId}${qs}`;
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

  applyGeneratedLevel(level: GeneratedLevel) {
    if (!level || !Array.isArray(level.nodes)) return;
    const prevSeed = this.activeLevel()?.seed;
    const isNewLevel = !prevSeed || prevSeed !== level.seed;
    this.activeLevel.set(level);
    this.nodes.set(level.nodes);
    this.links.set(level.links ?? []);
    this.segments.set(level.segments ?? []);
    this.fogMeta.set(level.fog_meta ?? null);

    // Preserve currently inspected node across live recon/hunt updates if still visible
    const currSel = this.selectedNodeId();
    if (isNewLevel || (currSel && !level.nodes.some(n => n.id === currSel))) {
      this.selectedNodeId.set(null);
    }

    if (isNewLevel) {
      this.killChain.set([
        { id: 'recon', name: 'Reconnaissance', status: 'active', description: 'Adversary is gathering information.' },
        { id: 'weaponization', name: 'Weaponization', status: 'pending', description: 'Coupling exploit with backdoor.' },
        { id: 'delivery', name: 'Delivery', status: 'pending', description: 'Delivering weaponized bundle.' },
        { id: 'exploitation', name: 'Exploitation', status: 'pending', description: 'Exploiting a vulnerability.' },
        { id: 'installation', name: 'Installation', status: 'pending', description: 'Installing malware on the asset.' },
        { id: 'c2', name: 'Command & Control', status: 'pending', description: 'Establishing C2 channel.' },
        { id: 'actions', name: 'Actions on Objectives', status: 'pending', description: 'Exfiltration, encryption, etc.' }
      ]);
      const tag = level.source === 'gemini' ? 'GEMINI AI' : 'PROCEDURAL';
      this.addLog('SYSTEM', `[${tag}] ${level.operation_name} — ${level.facility_name} (Target: ${level.primary_target_label})`, 'SYSTEM', 'info');
      this.activeInjects.update(prev => [
        { timestamp: new Date(), message: `[${level.operation_name}] ${level.mission_briefing}` },
        ...prev,
      ].slice(0, 8));
    }
    this.updateStats();
  }

  private handleTelemetry(payload: TelemetryPayload) {
    const flows: NetworkFlow[] = [];
    const currentNodes = this.nodes();
    const targetCandidates = currentNodes.filter(n => n.type !== 'attacker');
    const attackerNode = currentNodes.find(n => n.type === 'attacker');
    const entryNode = currentNodes.find(n => n.type === 'firewall') ?? targetCandidates[0];

    payload.events.forEach((event, idx) => {
      const level = event.success ? (event.type === 'ATTACK' ? 'critical' : 'success') : 'info';
      const detail = event.cti_payload?.['action_summary'] || `${event.framework}: ${event.technique}`;
      this.addLog(event.type, detail, event.type as LogEntry['type'], level as LogEntry['level'], event.technique);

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
        this.activeInjects.update((prev) => [{ timestamp: new Date(), message }, ...prev].slice(0, 8));
      }

      // Update Red Team State
      if (event.red_team_state) {
        this.redTeamCampaigns.update((camps) => camps.map((c) => ({ ...c, stealthLevel: event.red_team_state.stealth_level as RedTeamCampaign['stealthLevel'] })));
      }

      // Animate network map packets & update exact AI-targeted node states
      // Respect Defender Fog-of-War: never leak un-hunted Red infections to Defenders!
      const isDefenderFog = this.fogMeta()?.viewer_role === 'defender';
      if (targetCandidates.length > 0 && entryNode && !isDefenderFog) {
        const requestedId = event.cti_payload?.['target_node_id'];
        const matchedTarget = requestedId
          ? targetCandidates.find(n => n.id.toLowerCase() === requestedId.toLowerCase() || n.label.toLowerCase() === requestedId.toLowerCase())
          : undefined;
        const targetNode = matchedTarget ?? targetCandidates[(payload.tick_id + idx) % targetCandidates.length];
        const srcAttackerId = attackerNode ? attackerNode.id : entryNode.id;

        if (event.type === 'ATTACK') {
          if (srcAttackerId !== entryNode.id) {
            flows.push({
              source: srcAttackerId,
              target: entryNode.id,
              payload: event.technique || 'ATTACK',
              status: event.success ? 'allowed' : 'blocked',
              type: 'exploit',
            });
          }
          if (entryNode.id !== targetNode.id) {
            flows.push({
              source: entryNode.id,
              target: targetNode.id,
              payload: `${event.framework} ${event.technique}`,
              status: event.success ? 'allowed' : 'blocked',
              type: 'exploit',
            });
          }

          if (event.success) {
            const offStacks = Number(event.cti_payload?.['off_stacks'] ?? 0);
            const extraVictim = offStacks >= 3
              ? targetCandidates.find(n => n.id !== targetNode.id && n.status !== 'infected')
              : undefined;
            this.nodes.update(list =>
              list.map(n =>
                (n.id === targetNode.id || (extraVictim && n.id === extraVictim.id))
                  ? { ...n, status: 'infected' }
                  : n
              )
            );
            this.killChain.update(stages => {
              const activeIdx = stages.findIndex(s => s.status === 'active' || s.status === 'pending');
              if (activeIdx === -1) return stages;
              return stages.map((s, i) => {
                if (i === activeIdx) return { ...s, status: 'completed' };
                if (i === activeIdx + 1 && s.status === 'pending') return { ...s, status: 'active' };
                return s;
              });
            });
          }
        } else if (event.type === 'DEFENSE') {
          const defTarget = matchedTarget ?? currentNodes.find(n => n.status === 'infected') ?? targetNode;
          if (entryNode.id !== defTarget.id) {
            flows.push({
              source: entryNode.id,
              target: defTarget.id,
              payload: `DEFEND ${event.technique}`,
              status: 'allowed',
              type: 'defense',
            });
          }
          if (event.success) {
            const defStacks = Number(event.cti_payload?.['def_stacks'] ?? 0);
            const extraShield = defStacks >= 2
              ? targetCandidates.find(n => n.id !== defTarget.id && n.status === 'infected') ??
                targetCandidates.find(n => n.id !== defTarget.id && n.status === 'clean')
              : undefined;
            this.nodes.update(list =>
              list.map(n =>
                (n.id === defTarget.id || (extraShield && n.id === extraShield.id))
                  ? { ...n, status: 'monitored' }
                  : n
              )
            );
          }
        }
      }
    });

    if (flows.length > 0) {
      this.activeFlows.set(flows);
    }

    if (payload.kill_chain_stage) {
      const summary = `[Tick ${payload.tick_id}] ${payload.kill_chain_stage}`;
      this.activeInjects.update(prev => [{ timestamp: new Date(), message: summary }, ...prev].slice(0, 8));
    }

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

  // Realistic 4-segment enterprise topology for solo sandbox dashboard (matches 2D Visio & 3D Hardware Twin 1:1)
  generateScenario(type: ScenarioType) {
    this.currentScenario.set(type);
    this.addLog('SYSTEM', `Initializing ${type.toUpperCase()} realistic WAN/DMZ/LAN/Vault digital twin...`, 'SYSTEM', 'info');

    const facilityName = type === 'refinery' ? 'OT Refinery Core' : type === 'airport' ? 'National Control Hub' : 'Corporate Enterprise LAN';
    const segments: NetworkSegment[] = [
      { id: 'seg_wan', name: 'WAN / Public Internet', side: 'WAN', trust: 'Untrusted Public WAN', cidr: '203.0.113.0/24', vlan: null, gateway: '203.0.113.1', x_min: -62, x_max: -38, z_min: -18, z_max: 18, boundary_label: 'WAN / NAT BOUNDARY', total_count: 2, visible_count: 2, is_shrouded: false, swept: true },
      { id: 'seg_dmz', name: 'Perimeter DMZ', side: 'DMZ', trust: 'Semi-Trusted DMZ', cidr: '172.16.10.0/24', vlan: 10, gateway: '172.16.10.1', x_min: -28, x_max: -4, z_min: -18, z_max: 18, boundary_label: 'DMZ / INTERNAL TRUNK', total_count: 3, visible_count: 3, is_shrouded: false, swept: true },
      { id: 'seg_lan', name: facilityName, side: 'LAN', trust: 'Trusted Corporate LAN', cidr: '10.20.20.0/24', vlan: 20, gateway: '10.20.20.1', x_min: 6, x_max: 30, z_min: -18, z_max: 18, boundary_label: 'ZERO-TRUST SEGMENT WALL', total_count: 4, visible_count: 4, is_shrouded: false, swept: true },
      { id: 'seg_restricted', name: 'Restricted Vault / OT', side: 'RESTRICTED', trust: 'High-Security Zero-Trust Core', cidr: '10.99.99.0/24', vlan: 99, gateway: '10.99.99.1', x_min: 40, x_max: 64, z_min: -18, z_max: 18, boundary_label: null, total_count: 2, visible_count: 2, is_shrouded: false, swept: true },
    ];

    const nodes: NetworkNode[] = [
      { id: 'External_Attacker', label: 'Threat Actor C2', type: 'attacker', status: 'clean', building: 'WAN / Public Internet', network_side: 'WAN', segment_id: 'seg_wan', ip: '185.10.22.4', wan_ip: '185.10.22.4', subnet: '0.0.0.0/0', gateway: '203.0.113.1', interfaces: ['tun0 (WAN): 185.10.22.4'], os: 'Kali Offensive C2', ports: [443, 8443], mp_role: 'entry', mp_code: 'a0', fog_visibility: 'scanned', position: { x: -56, y: 0, z: 0 }, diagram_pos: { x: -56, y: 0 } },
      { id: 'ISP_Edge_Router', label: 'ISP Border Router', type: 'router', status: 'monitored', building: 'WAN / Public Internet', network_side: 'WAN', segment_id: 'seg_wan', ip: '203.0.113.1', wan_ip: '203.0.113.1', subnet: '203.0.113.0/24', gateway: '203.0.113.1', interfaces: ['xe-0/0/0 (BGP AS64512): 203.0.113.1/24'], os: 'Cisco IOS-XR 7.9', ports: [179, 443], mp_role: 'relay', mp_code: 'w1', fog_visibility: 'scanned', position: { x: -43, y: 0, z: 0 }, diagram_pos: { x: -43, y: 0 } },
      { id: 'DMZ_Firewall', label: 'Edge Firewall (NAT)', type: 'firewall', status: 'monitored', building: 'Perimeter DMZ', network_side: 'DMZ', segment_id: 'seg_dmz', ip: '172.16.10.1', wan_ip: '203.0.113.2', subnet: '172.16.10.0/24', gateway: '172.16.10.1', vlan: 10, interfaces: ['eth0 (WAN): 203.0.113.2/24', 'eth1 (DMZ VLAN 10): 172.16.10.1/24'], os: 'PAN-OS 11 NGFW', ports: [80, 443, 8443], mp_role: 'security', mp_code: 's1', fog_visibility: 'scanned', position: { x: -22.5, y: 0, z: 0 }, diagram_pos: { x: -22.5, y: 0 } },
      { id: 'Web_Gateway', label: 'Public API Gateway', type: 'server', status: 'clean', building: 'Perimeter DMZ', network_side: 'DMZ', segment_id: 'seg_dmz', ip: '172.16.10.10', subnet: '172.16.10.0/24', gateway: '172.16.10.1', vlan: 10, interfaces: ['eth0 (VLAN 10): 172.16.10.10/24'], os: 'Nginx / Ubuntu 22.04', ports: [80, 443], mp_role: 'data', mp_code: 'd1', fog_visibility: 'scanned', position: { x: -10, y: 0, z: -7 }, diagram_pos: { x: -10, y: -7 } },
      { id: 'VPN_Concentrator', label: 'Remote VPN Hub', type: 'server', status: 'clean', building: 'Perimeter DMZ', network_side: 'DMZ', segment_id: 'seg_dmz', ip: '172.16.10.11', subnet: '172.16.10.0/24', gateway: '172.16.10.1', vlan: 10, interfaces: ['eth0 (VLAN 10): 172.16.10.11/24'], os: 'Pulse VPN Appliance', ports: [443, 1194], mp_role: 'relay', mp_code: 'r1', fog_visibility: 'scanned', position: { x: -10, y: 0, z: 7 }, diagram_pos: { x: -10, y: 7 } },
      { id: 'Internal_Switch', label: 'Core L3 Switch', type: 'router', status: 'clean', building: facilityName, network_side: 'LAN', segment_id: 'seg_lan', ip: '10.20.20.1', subnet: '10.20.20.0/24', gateway: '10.20.20.1', vlan: 20, interfaces: ['gi0/1 (DMZ Trunk): 172.16.10.254', 'vlan20 (LAN): 10.20.20.1/24'], os: 'Cisco NX-OS 10', ports: [22, 445], mp_role: 'relay', mp_code: 'r2', fog_visibility: 'scanned', position: { x: 11.5, y: 0, z: 0 }, diagram_pos: { x: 11.5, y: 0 } },
      { id: 'Workstation_01', label: 'Admin Workstation 1', type: 'workstation', status: 'clean', building: facilityName, network_side: 'LAN', segment_id: 'seg_lan', ip: '10.20.20.10', subnet: '10.20.20.0/24', gateway: '10.20.20.1', vlan: 20, interfaces: ['eth0 (VLAN 20): 10.20.20.10/24'], os: 'Windows 11 Enterprise', ports: [445, 5985], mp_role: 'data', mp_code: 'd2', fog_visibility: 'scanned', position: { x: 24, y: 0, z: -10 }, diagram_pos: { x: 24, y: -10 } },
      { id: 'AD_Domain_Controller', label: 'AD Domain Ctrl', type: 'domain-controller', status: 'clean', building: facilityName, network_side: 'LAN', segment_id: 'seg_lan', ip: '10.20.20.11', subnet: '10.20.20.0/24', gateway: '10.20.20.1', vlan: 20, interfaces: ['eth0 (VLAN 20): 10.20.20.11/24'], os: 'Windows Server 2022', ports: [88, 389, 445], mp_role: 'financial', mp_code: 'f1', fog_visibility: 'scanned', position: { x: 24, y: 0, z: 0 }, diagram_pos: { x: 24, y: 0 } },
      { id: 'Workstation_02', label: 'Analyst Workstation 2', type: 'workstation', status: 'clean', building: facilityName, network_side: 'LAN', segment_id: 'seg_lan', ip: '10.20.20.12', subnet: '10.20.20.0/24', gateway: '10.20.20.1', vlan: 20, interfaces: ['eth0 (VLAN 20): 10.20.20.12/24'], os: 'Windows 11 Enterprise', ports: [445, 3389], mp_role: 'relay', mp_code: 'r3', fog_visibility: 'scanned', position: { x: 24, y: 0, z: 10 }, diagram_pos: { x: 24, y: 10 } },
      { id: 'ICS_PLC', label: 'Enclave OT/PLC Gate', type: 'plc', status: 'clean', building: 'Restricted Vault / OT', network_side: 'RESTRICTED', segment_id: 'seg_restricted', ip: '10.99.99.1', subnet: '10.99.99.0/24', gateway: '10.99.99.1', vlan: 99, interfaces: ['eth0 (VLAN 99): 10.99.99.1/24'], os: 'Siemens S7-1500 RTOS', ports: [502, 102], mp_role: 'security', mp_code: 's2', fog_visibility: 'scanned', position: { x: 45.5, y: 0, z: 0 }, diagram_pos: { x: 45.5, y: 0 } },
      { id: 'Core_Database', label: 'Crown Vault DB', type: 'database', status: 'clean', building: 'Restricted Vault / OT', network_side: 'RESTRICTED', segment_id: 'seg_restricted', ip: '10.99.99.10', subnet: '10.99.99.0/24', gateway: '10.99.99.1', vlan: 99, interfaces: ['eth0 (VLAN 99): 10.99.99.10/24'], os: 'Hardened PostgreSQL 16', ports: [5432, 8443], mp_role: 'vault', mp_code: 'v0', fog_visibility: 'scanned', position: { x: 58, y: 0, z: 0 }, diagram_pos: { x: 58, y: 0 } },
    ];

    const links: NetworkLink[] = [
      { source: 'External_Attacker', target: 'ISP_Edge_Router', type: 'c2', protocol_label: 'WAN Fiber / BGP', bandwidth: '10GbE', boundary_crossing: false },
      { source: 'ISP_Edge_Router', target: 'DMZ_Firewall', type: 'http', protocol_label: 'HTTPS :443 / NAT', bandwidth: '10GbE', boundary_crossing: true },
      { source: 'DMZ_Firewall', target: 'Web_Gateway', type: 'http', protocol_label: 'HTTPS :443', bandwidth: '1GbE', boundary_crossing: false },
      { source: 'DMZ_Firewall', target: 'VPN_Concentrator', type: 'mtls', protocol_label: 'IPsec :1194', bandwidth: '1GbE', boundary_crossing: false },
      { source: 'DMZ_Firewall', target: 'Internal_Switch', type: 'mtls', protocol_label: '802.1Q Trunk', bandwidth: '10GbE', boundary_crossing: true },
      { source: 'Web_Gateway', target: 'Internal_Switch', type: 'mtls', protocol_label: 'mTLS :8443', bandwidth: '1GbE', boundary_crossing: true },
      { source: 'Internal_Switch', target: 'Workstation_01', type: 'smb', protocol_label: 'SMB :445', bandwidth: '1GbE', boundary_crossing: false },
      { source: 'Internal_Switch', target: 'AD_Domain_Controller', type: 'smb', protocol_label: 'Kerberos :88', bandwidth: '1GbE', boundary_crossing: false },
      { source: 'Internal_Switch', target: 'Workstation_02', type: 'smb', protocol_label: 'SMB :445', bandwidth: '1GbE', boundary_crossing: false },
      { source: 'Internal_Switch', target: 'ICS_PLC', type: 'mtls', protocol_label: 'Zero-Trust :8443', bandwidth: '10GbE', boundary_crossing: true },
      { source: 'ICS_PLC', target: 'Core_Database', type: 'data', protocol_label: 'SQL mTLS :5432', bandwidth: '10GbE', boundary_crossing: false },
    ];

    this.killChain.set([
      { id: 'recon', name: 'Reconnaissance', status: 'active', description: 'Adversary is gathering information.' },
      { id: 'weaponization', name: 'Weaponization', status: 'pending', description: 'Coupling exploit with backdoor.' },
      { id: 'delivery', name: 'Delivery', status: 'pending', description: 'Delivering weaponized bundle.' },
      { id: 'exploitation', name: 'Exploitation', status: 'pending', description: 'Exploiting a vulnerability.' },
      { id: 'installation', name: 'Installation', status: 'pending', description: 'Installing malware on the asset.' },
      { id: 'c2', name: 'Command & Control', status: 'pending', description: 'Establishing C2 channel.' },
      { id: 'actions', name: 'Actions on Objectives', status: 'pending', description: 'Exfiltration, encryption, etc.' }
    ]);

    this.segments.set(segments);
    this.fogMeta.set({
      viewer_role: 'full',
      discovered_nodes: nodes.length,
      total_nodes: nodes.length,
      pivots_count: 0,
      swept_segments: segments.length,
      total_segments: segments.length,
      detected_threats: 0,
    });
    this.nodes.set(nodes);
    this.links.set(links);
    this.updateStats();
  }

  triggerPacketFlow(
    source: string,
    target: string,
    type: 'exploit' | 'scan' | 'c2' | 'data' | 'defense',
    payload: string,
    status: 'allowed' | 'blocked' = 'allowed'
  ) {
    this.activeFlows.set([
      {
        id: Math.random().toString(36).slice(2, 9),
        timestamp: new Date(),
        source,
        target,
        payload,
        status,
        type,
      },
    ]);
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
