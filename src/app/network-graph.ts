import { Component, ElementRef, ViewChild, AfterViewInit, inject, effect, computed, signal, OnDestroy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { SimulationService, NetworkNode, NetworkFlow, NetworkSegment } from './simulation.service';
import { CosmeticsService } from './cosmetics.service';
import { CyberdeckService } from './cyberdeck.service';
import { SoundService } from './sound.service';
import { NodeInspectorComponent } from './node-inspector';
import { renderVisioDiagram2D } from './network-topology-art';
import { buildHardwareNode3D, buildSegmentPlatforms3D, getHardwareTextureAtlas } from './network-3d-builder';
import * as d3 from 'd3';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

@Component({
  selector: 'app-network-graph',
  standalone: true,
  imports: [CommonModule, NodeInspectorComponent],
  template: `
    <div class="relative w-full h-full bg-zinc-950 border border-cyan-900/50 rounded-xl overflow-hidden shadow-[inset_0_0_40px_rgba(6,182,212,0.08)]">
      <!-- Top Tactical Controls & Asymmetric Fog-of-War HUD -->
      <div class="absolute top-2.5 left-2.5 right-2.5 z-10 flex flex-wrap items-center gap-1.5 pointer-events-none">
        <span class="pointer-events-auto px-2 py-1 text-[10px] font-mono font-bold uppercase tracking-widest bg-zinc-950/90 border border-cyan-800/60 text-cyan-300 rounded-md shadow">
          {{ viewMode() === '2d' ? 'Visio 2D Topology' : '3D Hardware Twin' }}
        </span>
        <button
          (click)="toggleView()"
          class="pointer-events-auto px-2.5 py-1 text-[10px] font-mono font-bold uppercase tracking-wider bg-cyan-950/90 border border-cyan-500/70 text-cyan-200 hover:bg-cyan-800 rounded-md transition-colors shadow">
          {{ viewMode() === '2d' ? 'Switch to 3D Hardware' : 'Switch to 2D Visio' }}
        </button>

        @if (fogMeta(); as fm) {
          @if (fm.viewer_role === 'attacker') {
            <span class="pointer-events-auto px-2 py-1 text-[10px] font-mono bg-amber-950/85 border border-amber-600/60 text-amber-200 rounded-md shadow">
              🛰️ RECON: {{ fm.discovered_nodes }}/{{ fm.total_nodes }} Systems · Pivots: {{ fm.pivots_count }}
            </span>
            @if (deckSvc.activeMatchId()) {
              <button
                (click)="quickAction('/sniffer')"
                [disabled]="acting()"
                title="Scan next perimeter/frontier host to map hidden internal LAN systems"
                class="pointer-events-auto px-2.5 py-1 text-[10px] font-mono font-bold bg-sky-900/90 hover:bg-sky-700 border border-sky-400/70 text-white rounded-md transition shadow disabled:opacity-40">
                ◎ Recon Frontier (/sniffer)
              </button>
            }
          } @else if (fm.viewer_role === 'defender') {
            <span class="pointer-events-auto px-2 py-1 text-[10px] font-mono bg-sky-950/90 border border-sky-500/60 text-sky-200 rounded-md shadow">
              🛡️ HUNT: {{ fm.swept_segments }}/{{ fm.total_segments }} Subnets · Threats: {{ fm.detected_threats }}
            </span>
            @if (deckSvc.activeMatchId()) {
              <button
                (click)="quickAction('/hunt')"
                [disabled]="acting()"
                title="Sweep dark subnet to illuminate hosts & uncover hidden attackers"
                class="pointer-events-auto px-2.5 py-1 text-[10px] font-mono font-bold bg-sky-700 hover:bg-sky-600 border border-sky-300/70 text-white rounded-md transition shadow disabled:opacity-40">
                🔍 Hunt Next Subnet (/hunt)
              </button>
              @if (fm.detected_threats > 0) {
                <button
                  (click)="quickAction('/eradicate')"
                  [disabled]="acting()"
                  title="Evict Red Team foothold, sever forward pivot & harden compromised host"
                  class="pointer-events-auto px-2.5 py-1 text-[10px] font-mono font-bold bg-rose-700 hover:bg-rose-600 border border-rose-300 text-white rounded-md transition shadow animate-pulse disabled:opacity-40">
                  🧼 Eradicate Threat (/eradicate)
                </button>
              }
            }
          } @else if (!deckSvc.activeMatchId()) {
            <!-- Sandbox-only Fog Perspective Simulator -->
            <div class="pointer-events-auto flex items-center gap-1 bg-zinc-950/90 border border-zinc-700 rounded-md px-1.5 py-0.5 text-[10px] font-mono">
              <span class="text-zinc-400">View:</span>
              <button (click)="simService.sandboxFogPreview.set('full')"
                      [class]="simService.sandboxFogPreview() === 'full' ? 'bg-cyan-700 text-white' : 'text-zinc-400 hover:text-white'"
                      class="px-1.5 py-0.5 rounded">Full</button>
              <button (click)="simService.sandboxFogPreview.set('attacker')"
                      [class]="simService.sandboxFogPreview() === 'attacker' ? 'bg-amber-700 text-white' : 'text-zinc-400 hover:text-white'"
                      class="px-1.5 py-0.5 rounded">Attacker Fog</button>
              <button (click)="simService.sandboxFogPreview.set('defender')"
                      [class]="simService.sandboxFogPreview() === 'defender' ? 'bg-sky-700 text-white' : 'text-zinc-400 hover:text-white'"
                      class="px-1.5 py-0.5 rounded">Defender Dark</button>
            </div>
          }
        }
      </div>

      <!-- Bottom Network Architecture Legend -->
      <div class="absolute bottom-2 left-2.5 z-10 hidden sm:flex flex-wrap items-center gap-2.5 px-3 py-1 rounded-lg bg-zinc-950/88 border border-zinc-800/80 font-mono text-[10px] text-zinc-400">
        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-orange-500"></span> WAN Side (Public)</span>
        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-amber-400"></span> DMZ (VLAN 10)</span>
        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-sky-400"></span> Internal LAN (VLAN 20)</span>
        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-fuchsia-400"></span> Restricted Vault (VLAN 99)</span>
        <span class="flex items-center gap-1"><span class="w-2 h-2 rounded-full bg-rose-500"></span> Compromised / ICE</span>
      </div>

      <!-- 2D Visio Enterprise Network Diagram Container -->
      <svg #svgContainer [class.hidden]="viewMode() === '3d'" class="w-full h-full"></svg>

      <!-- 3D Three.js Textured Hardware Twin Container -->
      <div #threeContainer [class.hidden]="viewMode() === '2d'" class="w-full h-full"></div>

      <!-- Interactive Tactical Node Inspector -->
      <app-node-inspector></app-node-inspector>
    </div>
  `,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    svg { cursor: grab; }
    svg:active { cursor: grabbing; }
  `]
})
export class NetworkGraphComponent implements AfterViewInit, OnDestroy {
  @ViewChild('svgContainer') svgContainer!: ElementRef<SVGSVGElement>;
  @ViewChild('threeContainer') threeContainer!: ElementRef<HTMLDivElement>;

  simService = inject(SimulationService);
  private cosmeticsService = inject(CosmeticsService);
  deckSvc = inject(CyberdeckService);
  private sound = inject(SoundService);
  private platformId = inject(PLATFORM_ID);

  viewMode = this.simService.viewMode;
  fogMeta = this.simService.fogMeta;
  acting = signal(false);

  // Effective displayed nodes/segments (applies sandbox Fog preview ONLY when outside a live match)
  private displayedState = computed(() => {
    const rawNodes = this.simService.nodes();
    const rawLinks = this.simService.links();
    const rawSegs = this.simService.segments();
    const fm = this.simService.fogMeta();
    const isMatch = this.deckSvc.activeMatchId() !== null;
    const preview = !isMatch ? this.simService.sandboxFogPreview() : 'full';

    if (isMatch || preview === 'full') {
      return {
        nodes: rawNodes,
        links: rawLinks,
        segments: rawSegs,
        viewerRole: (fm?.viewer_role ?? 'full') as 'attacker' | 'defender' | 'full',
      };
    }
    if (preview === 'defender') {
      return {
        nodes: [] as NetworkNode[],
        links: [],
        segments: rawSegs.map(s => ({ ...s, is_shrouded: true, visible_count: 0, swept: false })),
        viewerRole: 'defender' as const,
      };
    }
    // Attacker Fog preview in sandbox: show WAN + Edge Firewall only
    const attNodes = rawNodes
      .filter(n => n.network_side === 'WAN' || n.type === 'firewall')
      .map(n => ({
        ...n,
        fog_visibility: (n.network_side === 'WAN' ? 'scanned' : 'discovered') as 'scanned' | 'discovered',
      }));
    const visIds = new Set(attNodes.map(n => n.id));
    const attLinks = rawLinks.filter(l => visIds.has(l.source) && visIds.has(l.target));
    const attSegs: NetworkSegment[] = rawSegs.map(s => {
      const cnt = attNodes.filter(n => n.segment_id === s.id).length;
      return { ...s, visible_count: cnt, is_shrouded: cnt === 0, swept: cnt > 0 };
    });
    return {
      nodes: attNodes,
      links: attLinks,
      segments: attSegs,
      viewerRole: 'attacker' as const,
    };
  });

  // 2D D3 Visio state
  private svg!: d3.Selection<SVGSVGElement, unknown, null, undefined>;
  private g!: d3.Selection<SVGGElement, unknown, null, undefined>;
  private zoomBehavior!: d3.ZoomBehavior<SVGSVGElement, unknown>;
  private nodePositions = new Map<string, { x: number; y: number }>();
  private lastFittedSignature = '';

  // 3D Three.js Hardware Twin state
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private composer?: EffectComposer;
  private bloomPass?: UnrealBloomPass;
  private controls!: OrbitControls;
  private frameId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private topologyGroup?: THREE.Group;
  private nodeGroups: THREE.Group[] = [];
  private huntTargets: THREE.Mesh[] = [];
  private floorMesh?: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private threeClickHandler = (e: MouseEvent) => this.onThreeClick(e);

  constructor() {
    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        const state = this.displayedState();
        const sel = this.simService.selectedNodeId();
        const theme = this.cosmeticsService.uiTheme();
        void state; void sel; void theme;
        if (this.viewMode() === '2d') {
          this.updateGraph2D();
        } else if (this.scene) {
          this.updateThreeScene();
        }
      }
    });

    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        const flows = this.simService.activeFlows();
        if (flows.length > 0) {
          this.animateFlows(flows);
        }
      }
    });

    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        if (this.viewMode() === '3d') {
          setTimeout(() => this.initThree(), 0);
        } else {
          this.cleanupThree();
          setTimeout(() => {
            this.lastFittedSignature = '';
            this.updateGraph2D();
          }, 0);
        }
      }
    });
  }

  private nodeAccent(n: NetworkNode): string {
    if (n.status === 'infected' || n.threat_detected) return '#f43f5e';
    if (n.status === 'monitored') return '#38bdf8';
    if (n.fog_visibility === 'discovered') return '#f59e0b';
    switch (n.mp_role) {
      case 'entry': return '#06b6d4';
      case 'financial': return '#eab308';
      case 'data': return n.data_extracted ? '#22c55e' : '#10b981';
      case 'vault': return '#d946ef';
      case 'security': return '#f97316';
      default: break;
    }
    if (n.network_side === 'WAN') return '#f97316';
    if (n.type === 'firewall') return '#f97316';
    if (n.type === 'domain-controller') return '#f59e0b';
    if (n.type === 'database') return '#10b981';
    return '#38bdf8';
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.initGraph2D();
      this.updateGraph2D();
    }
  }

  ngOnDestroy() {
    if (isPlatformBrowser(this.platformId)) {
      this.cleanupThree();
    }
  }

  toggleView() {
    this.sound.playClick();
    this.simService.viewMode.update(v => (v === '2d' ? '3d' : '2d'));
  }

  async quickAction(cmd: string) {
    const mid = this.deckSvc.activeMatchId();
    if (!mid || this.acting()) return;
    this.acting.set(true);
    try {
      const res = await this.deckSvc.executeCommand(mid, cmd, null, 'inspector');
      this.sound.playSfx(res.sfx);
      if (res.source_node_id && res.target_node_id && res.source_node_id !== res.target_node_id) {
        this.simService.triggerPacketFlow(res.source_node_id, res.target_node_id, res.flow_type || 'scan', cmd, res.flow_status || 'allowed');
      }
      if (res.level) {
        this.simService.applyGeneratedLevel(res.level);
      } else if (res.netrun_state?.level) {
        this.simService.applyGeneratedLevel(res.netrun_state.level);
      }
    } catch {
      this.sound.playError();
    } finally {
      this.acting.set(false);
    }
  }

  private handleHuntSegment(segmentId: string) {
    if (this.deckSvc.activeMatchId()) {
      this.quickAction(`/hunt ${segmentId}`);
    } else {
      // In standalone sandbox preview, clicking Hunt reveals full diagram
      this.simService.sandboxFogPreview.set('full');
      this.sound.playScan();
    }
  }

  // ── 2D VISIO DIAGRAM ───────────────────────────────────────────────────────

  private initGraph2D() {
    const isLight = this.cosmeticsService.uiTheme() === 'light';
    this.svg = d3.select(this.svgContainer.nativeElement)
      .style('background', isLight ? '#f8fafc' : '#050a14');

    const defs = this.svg.append('defs');
    const filter = defs.append('filter').attr('id', 'neonGlow').attr('x', '-40%').attr('y', '-40%').attr('width', '180%').attr('height', '180%');
    filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'blur');
    const merge = filter.append('feMerge');
    merge.append('feMergeNode').attr('in', 'blur');
    merge.append('feMergeNode').attr('in', 'SourceGraphic');

    // Crisp Engineering Visio Grid Pattern
    const pat = defs.append('pattern')
      .attr('id', 'visioGridPat')
      .attr('width', 32)
      .attr('height', 32)
      .attr('patternUnits', 'userSpaceOnUse');
    pat.append('path')
      .attr('d', 'M 32 0 L 0 0 0 32')
      .attr('fill', 'none')
      .attr('stroke', 'rgba(56, 189, 248, 0.08)')
      .attr('stroke-width', 1);

    this.svg.append('rect')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('fill', 'url(#visioGridPat)')
      .attr('pointer-events', 'none');

    this.g = this.svg.append('g');
    this.zoomBehavior = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.22, 3.0])
      .on('zoom', (event) => this.g.attr('transform', event.transform));
    this.svg.call(this.zoomBehavior);
  }

  private updateGraph2D() {
    if (!this.g || !this.svg) return;
    const isLight = this.cosmeticsService.uiTheme() === 'light';
    this.svg.style('background', isLight ? '#f8fafc' : '#050a14');

    const { nodes, links, segments, viewerRole } = this.displayedState();
    const sig = `${this.simService.activeLevel()?.seed ?? 'sandbox'}:${segments.length}:${viewerRole}`;
    const shouldFit = sig !== this.lastFittedSignature;
    this.lastFittedSignature = sig;

    this.nodePositions = renderVisioDiagram2D({
      svg: this.svg,
      g: this.g,
      zoomBehavior: this.zoomBehavior,
      nodes,
      links,
      segments,
      viewerRole,
      selectedNodeId: this.simService.selectedNodeId(),
      isLight,
      fitViewport: shouldFit,
      onSelectNode: (id) => this.simService.selectedNodeId.set(id),
      onHuntSegment: (segId) => this.handleHuntSegment(segId),
    });
  }

  // ── 3D TEXTURED HARDWARE TWIN ──────────────────────────────────────────────

  private initThree() {
    if (this.renderer) return;
    const el = this.threeContainer.nativeElement;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (!width || !height) {
      setTimeout(() => this.initThree(), 100);
      return;
    }

    const isLight = this.cosmeticsService.uiTheme() === 'light';
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(isLight ? 0xe2e8f0 : 0x050a14);
    this.scene.fog = new THREE.FogExp2(isLight ? 0xe2e8f0 : 0x050a14, 0.0024);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 1600);
    this.camera.position.set(2, 58, 92);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    el.appendChild(this.renderer.domElement);

    // Subtle LED-only bloom so metal/server/monitor textures remain razor-sharp
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), isLight ? 0.0 : 0.22, 0.25, 0.72);
      this.composer.addPass(this.bloomPass);
    } catch {
      this.composer = undefined;
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        requestAnimationFrame(() => {
          if (!this.renderer) return;
          const w = el.clientWidth;
          const h = el.clientHeight;
          if (w && h) {
            this.camera.aspect = w / h;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(w, h);
            this.composer?.setSize(w, h);
          }
        });
      });
      this.resizeObserver.observe(el);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 2, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.update();

    // Realistic datacenter studio lighting
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(40, 85, 55);
    this.scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    fillLight.position.set(-55, 45, -35);
    this.scene.add(fillLight);

    // Textured Datacenter Raised-Tile Floor
    const atlas = getHardwareTextureAtlas();
    const floorGeo = new THREE.PlaneGeometry(260, 160);
    const floorMat = new THREE.MeshStandardMaterial({
      map: atlas.floorTile,
      roughness: 0.75,
      metalness: 0.22,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.35;
    this.scene.add(this.floorMesh);

    el.addEventListener('click', this.threeClickHandler);
    this.updateThreeScene();
    this.renderThree();
  }

  private updateThreeScene() {
    if (!this.scene) return;
    const isLight = this.cosmeticsService.uiTheme() === 'light';
    const bgHex = isLight ? 0xe2e8f0 : 0x050a14;
    (this.scene.background as THREE.Color).set(bgHex);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(bgHex);
    }

    if (this.topologyGroup) {
      this.scene.remove(this.topologyGroup);
      this.topologyGroup = undefined;
    }
    this.nodeGroups = [];
    this.huntTargets = [];

    const { nodes, links, segments, viewerRole } = this.displayedState();
    this.topologyGroup = new THREE.Group();
    this.scene.add(this.topologyGroup);

    // 1. Raised 3D Subnet Zone Platforms + WAN/DMZ/LAN/Vault Signboards + Fog Shrouds
    const { group: segGroup, huntClickTargets } = buildSegmentPlatforms3D(segments, viewerRole, isLight);
    this.topologyGroup.add(segGroup);
    this.huntTargets = huntClickTargets;

    // 2. Textured Multi-Part 3D Hardware Models
    const selectedId = this.simService.selectedNodeId();
    for (const n of nodes) {
      const grp = buildHardwareNode3D(n, this.nodeAccent(n), n.id === selectedId, isLight);
      this.topologyGroup.add(grp);
      this.nodeGroups.push(grp);
    }

    // 3. Physical Network Cable Conduits connecting visible hosts
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    for (const lk of links) {
      const s = nodeMap.get(lk.source);
      const t = nodeMap.get(lk.target);
      if (!s?.position || !t?.position) continue;
      const col = lk.type === 'c2' ? 0xf97316
        : lk.type === 'mtls' ? 0x22d3ee
        : lk.type === 'smb' ? 0x818cf8
        : lk.type === 'data' ? 0xfacc15
        : 0x38bdf8;
      const midX = (s.position.x + t.position.x) / 2;
      const pts = [
        new THREE.Vector3(s.position.x, 0.35, s.position.z),
        new THREE.Vector3(midX, 0.35, s.position.z),
        new THREE.Vector3(midX, 0.35, t.position.z),
        new THREE.Vector3(t.position.x, 0.35, t.position.z),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 16, lk.boundary_crossing ? 0.22 : 0.14, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.78 });
      this.topologyGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    // Center OrbitControls neatly over all segments
    if (segments.length > 0 && this.controls) {
      const minX = Math.min(...segments.map(s => s.x_min));
      const maxX = Math.max(...segments.map(s => s.x_max));
      this.controls.target.set((minX + maxX) / 2, 2, 0);
      this.controls.update();
    }
  }

  private onThreeClick(event: MouseEvent) {
    if (!this.camera || !this.scene) return;
    const rect = this.threeContainer.nativeElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);

    // 1. Check 3D Hardware Node clicks
    const nodeHits = this.raycaster.intersectObjects(this.nodeGroups, true);
    if (nodeHits.length > 0) {
      const nid = nodeHits[0].object.userData['nodeId'];
      if (nid) {
        this.simService.selectedNodeId.set(nid);
        return;
      }
    }

    // 2. Check Defender clickable 3D Fog-of-War Hunt Shroud clicks
    if (this.huntTargets.length > 0) {
      const huntHits = this.raycaster.intersectObjects(this.huntTargets, false);
      if (huntHits.length > 0) {
        const segId = huntHits[0].object.userData['huntSegmentId'];
        if (segId) {
          this.handleHuntSegment(segId);
          return;
        }
      }
    }

    this.simService.selectedNodeId.set(null);
  }

  private cleanupThree() {
    if (this.frameId) {
      cancelAnimationFrame(this.frameId);
      this.frameId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.threeContainer?.nativeElement?.removeEventListener('click', this.threeClickHandler);
    this.nodeGroups = [];
    this.huntTargets = [];
    if (this.renderer) {
      this.composer = undefined;
      this.renderer.dispose();
      this.renderer.domElement.remove();
      (this.renderer as unknown as null) = null;
    }
  }

  private renderThree() {
    this.frameId = requestAnimationFrame(() => this.renderThree());
    this.controls.update();
    if (this.composer && this.cosmeticsService.uiTheme() !== 'light') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ── LIVE PACKET FLOW ANIMATIONS (2D VISIO & 3D HARDWARE) ───────────────────

  private animateFlows(flows: NetworkFlow[]) {
    if (this.viewMode() === '2d') {
      this.animateFlows2D(flows);
    } else {
      this.animateFlows3D(flows);
    }
  }

  private animateFlows3D(flows: NetworkFlow[]) {
    if (!this.scene) return;
    const nodeMap = new Map(this.displayedState().nodes.map(n => [n.id, n]));
    flows.forEach(flow => {
      const s = nodeMap.get(flow.source);
      const t = nodeMap.get(flow.target);
      if (s?.position && t?.position) {
        const color = flow.status === 'blocked' ? 0xef4444
          : flow.type === 'exploit' ? 0xf43f5e
          : flow.type === 'scan' ? 0x38bdf8
          : flow.type === 'c2' ? 0x22d3ee
          : flow.type === 'data' ? 0xfacc15
          : 0x3b82f6;
        const packet = new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 10, 10),
          new THREE.MeshBasicMaterial({ color })
        );
        this.scene.add(packet);
        const start = new THREE.Vector3(s.position.x, 1.5, s.position.z);
        const end = new THREE.Vector3(t.position.x, 1.5, t.position.z);
        const startTime = Date.now();
        const duration = 1400;
        const step = () => {
          const p = (Date.now() - startTime) / duration;
          if (p < 1 && this.scene) {
            packet.position.lerpVectors(start, end, p);
            requestAnimationFrame(step);
          } else {
            this.scene?.remove(packet);
            packet.geometry.dispose();
            (packet.material as THREE.Material).dispose();
          }
        };
        step();
      }
    });
  }

  private animateFlows2D(flows: NetworkFlow[]) {
    if (!this.g) return;
    flows.forEach((flow: NetworkFlow) => {
      const s = this.nodePositions.get(flow.source);
      const t = this.nodePositions.get(flow.target);
      if (!s || !t) return;

      const color = flow.status === 'blocked' ? '#ef4444'
        : flow.type === 'exploit' ? '#f43f5e'
        : flow.type === 'scan' ? '#38bdf8'
        : flow.type === 'c2' ? '#22d3ee'
        : flow.type === 'data' ? '#facc15'
        : '#3b82f6';

      const packet = this.g.append('g').attr('class', 'packet-group');
      packet.append('circle')
        .attr('r', 5.5)
        .attr('fill', color)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 1.4)
        .attr('filter', 'url(#neonGlow)');
      packet.append('text')
        .attr('dy', -11)
        .attr('text-anchor', 'middle')
        .attr('fill', color)
        .attr('font-size', '9px')
        .attr('font-family', 'monospace')
        .attr('font-weight', 'bold')
        .text(`${flow.status === 'blocked' ? 'BLOCKED: ' : ''}${flow.payload}`);

      packet
        .attr('transform', `translate(${s.x},${s.y})`)
        .transition()
        .duration(1200)
        .ease(d3.easeCubicOut)
        .attr('transform', `translate(${t.x},${t.y})`)
        .on('end', () => {
          packet.select('circle')
            .transition()
            .duration(300)
            .attr('r', flow.status === 'blocked' ? 18 : 12)
            .attr('opacity', 0)
            .on('end', () => packet.remove());
        });
    });
  }
}
