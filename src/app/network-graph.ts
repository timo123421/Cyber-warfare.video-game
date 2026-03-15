import { Component, ElementRef, ViewChild, AfterViewInit, inject, effect, OnDestroy, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { SimulationService, NetworkNode, NetworkFlow } from './simulation.service';
import { CosmeticsService } from './cosmetics.service';
import * as d3 from 'd3';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

interface GraphNode extends NetworkNode, d3.SimulationNodeDatum {
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: string;
}

@Component({
  selector: 'app-network-graph',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="relative w-full h-full bg-zinc-950 border border-zinc-800 rounded-lg overflow-hidden">
      <div class="absolute top-2 left-2 z-10 flex gap-2">
        <span class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-zinc-900/80 border border-zinc-700 text-zinc-400">Tactical Infrastructure Map</span>
        <button
          (click)="toggleView()"
          class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-cyan-950 border border-cyan-800 text-cyan-400 hover:bg-cyan-900 transition-colors"
        >
          Switch to {{ viewMode() === '2d' ? '3D Building View' : '2D Topology' }}
        </button>
      </div>
      
      <!-- 2D D3 Container -->
      <svg #svgContainer [class.hidden]="viewMode() === '3d'" class="w-full h-full"></svg>
      
      <!-- 3D Three.js Container -->
      <div #threeContainer [class.hidden]="viewMode() === '2d'" class="w-full h-full"></div>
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
  
  private simService = inject(SimulationService);
  private cosmeticsService = inject(CosmeticsService);
  private platformId = inject(PLATFORM_ID);
  viewMode = this.simService.viewMode;
  
  // 2D D3
  private simulation!: d3.Simulation<GraphNode, GraphLink>;
  private svg!: d3.Selection<SVGSVGElement, unknown, null, undefined>;
  private g!: d3.Selection<SVGGElement, unknown, null, undefined>;

  // 3D Three.js
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private composer!: EffectComposer;
  private controls!: OrbitControls;
  private frameId: number | null = null;
  
  private instancedMeshes = new Map<string, THREE.InstancedMesh>();
  private nodeIndexMap = new Map<string, { type: string, index: number }>();
  private linesMesh?: THREE.LineSegments;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private buildingGroup?: THREE.Group;

  constructor() {
    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        this.updateGraph();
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
          setTimeout(() => this.updateGraph(), 0);
        }
      }
    });

    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        this.updateThreeNodeColors();
      }
    });

    effect(() => {
      if (isPlatformBrowser(this.platformId)) {
        this.update2DHighlight();
      }
    });

    effect(() => {
      const isLight = this.cosmeticsService.uiTheme() === 'light';
      const bg = isLight ? 0xf8fafc : 0x09090b;
      if (this.scene) {
        (this.scene.background as THREE.Color).set(bg);
      }
      if (this.svg) {
        this.svg.style('background', isLight ? '#f8fafc' : '#09090b');
      }
    });
  }

  private update2DHighlight() {
    if (!this.g) return;
    const selectedId = this.simService.selectedNodeId();
    const nodesCount = this.simService.nodes().length;
    
    this.g.selectAll('circle')
      .attr('stroke', (d: any) => {
        const node = d as GraphNode;
        if (selectedId === node.id) return '#000';
        if (node.type === 'domain-controller') return '#f59e0b';
        if (node.type === 'attacker') return '#dc2626';
        if (node.type === 'database') return '#10b981';
        return '#3b82f6';
      })
      .attr('stroke-width', (d: any) => {
        const node = d as GraphNode;
        return selectedId === node.id ? 4 : (nodesCount > 300 ? 1 : 2);
      });
  }

  private updateThreeNodeColors() {
    if (!this.scene) return;
    const selectedId = this.simService.selectedNodeId();
    const color = new THREE.Color();

    this.instancedMeshes.forEach((instancedMesh: THREE.InstancedMesh, type: string) => {
        const nodes = this.simService.nodes().filter((n: NetworkNode) => n.type === type);
        nodes.forEach((n: NetworkNode, i: number) => {
            if (n.id === selectedId) {
                color.setHex(0xffffff); // Highlight selected
            } else if (n.status === 'infected') {
                color.setHex(0xef4444);
            } else if (n.status === 'monitored') {
                color.setHex(0x22c55e);
            } else if (n.type === 'attacker') {
                color.setHex(0xdc2626);
            } else if (n.type === 'firewall') {
                color.setHex(0xf59e0b);
            } else if (n.type === 'database') {
                color.setHex(0x10b981);
            } else {
                color.setHex(0x94a3b8);
            }
            instancedMesh.setColorAt(i, color);
        });
        if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
    });
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.initGraph();
      this.updateGraph();
    }
  }

  ngOnDestroy() {
    if (isPlatformBrowser(this.platformId)) {
      this.cleanupThree();
    }
  }

  toggleView() {
    this.simService.viewMode.update(v => v === '2d' ? '3d' : '2d');
  }

  private initThree() {
    if (this.renderer) return;

    const width = this.threeContainer.nativeElement.clientWidth;
    const height = this.threeContainer.nativeElement.clientHeight;

    if (!width || !height) {
      setTimeout(() => this.initThree(), 100);
      return;
    }

    const sceneBg = this.cosmeticsService.uiTheme() === 'light' ? 0xf8fafc : 0x09090b;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sceneBg);
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
    this.camera.position.set(10, 50, 80);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.threeContainer.nativeElement.appendChild(this.renderer.domElement);

    // Resize when container changes
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        if (!this.renderer) return;
        const w = this.threeContainer.nativeElement.clientWidth;
        const h = this.threeContainer.nativeElement.clientHeight;
        if (w && h) {
          this.camera.aspect = w / h;
          this.camera.updateProjectionMatrix();
          this.renderer.setSize(w, h);
        }
      }).observe(this.threeContainer.nativeElement);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(10, 0, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.update();

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(30, 60, 40);
    this.scene.add(dirLight);

    const dirLight2 = new THREE.DirectionalLight(0x8888ff, 0.4);
    dirLight2.position.set(-30, 20, -20);
    this.scene.add(dirLight2);

    // Grid
    const gridHelper = new THREE.GridHelper(200, 50, 0x334155, 0x1e293b);
    (gridHelper.material as THREE.Material).opacity = 0.7;
    (gridHelper.material as THREE.Material).transparent = true;
    this.scene.add(gridHelper);

    this.threeContainer.nativeElement.addEventListener('click', this.onThreeClick.bind(this));

    this.renderThree();
    this.updateThreeNodes();
  }

  onThreeClick(event: MouseEvent) {
      if (!this.camera || !this.scene) return;
      const rect = this.threeContainer.nativeElement.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      
      const meshes = Array.from(this.instancedMeshes.values());
      const intersects = this.raycaster.intersectObjects(meshes);

      if (intersects.length > 0) {
          const instanceId = intersects[0].instanceId;
          const mesh = intersects[0].object as THREE.InstancedMesh;
          let selectedNodeId = null;
          for (const [id, info] of this.nodeIndexMap.entries()) {
              if (this.instancedMeshes.get(info.type) === mesh && info.index === instanceId) {
                  selectedNodeId = id;
                  break;
              }
          }
          if (selectedNodeId) {
              this.simService.selectedNodeId.set(selectedNodeId);
          }
      } else {
          this.simService.selectedNodeId.set(null);
      }
  }

  private cleanupThree() {
    if (this.frameId) cancelAnimationFrame(this.frameId);
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      (this.renderer as unknown as null) = null;
    }
  }

  private renderThree() {
    this.frameId = requestAnimationFrame(() => this.renderThree());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private updateThreeNodes() {
    if (!this.scene) return;

    // Clear existing
    this.instancedMeshes.forEach((m: THREE.InstancedMesh) => {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        this.scene.remove(m);
    });
    this.instancedMeshes.clear();
    this.nodeIndexMap.clear();

    if (this.buildingGroup) {
        this.scene.remove(this.buildingGroup);
    }
    this.buildingGroup = new THREE.Group();
    this.scene.add(this.buildingGroup);

    const nodes = this.simService.nodes();
    const buildings = new Set(nodes.map(n => n.building).filter(b => !!b));

    // Create buildings
    buildings.forEach((bName: string | undefined) => {
      if (!bName) return;
      const bNodes = nodes.filter((n: NetworkNode) => n.building === bName);
      if (bNodes.length === 0) return;
      
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxY = -Infinity;
      bNodes.forEach((n: NetworkNode) => {
          if (n.position) {
              minX = Math.min(minX, n.position.x);
              maxX = Math.max(maxX, n.position.x);
              minZ = Math.min(minZ, n.position.z);
              maxZ = Math.max(maxZ, n.position.z);
              maxY = Math.max(maxY, n.position.y);
          }
      });

      const width = Math.max(10, maxX - minX + 4);
      const depth = Math.max(10, maxZ - minZ + 4);
      const height = Math.max(8, maxY + 2);
      const centerX = (minX + maxX) / 2;
      const centerZ = (minZ + maxZ) / 2;

      // Building Glass Shell
      const geo = new THREE.BoxGeometry(width, height, depth);
      const mat = new THREE.MeshPhysicalMaterial({ 
        color: 0xeeeeee, 
        transparent: true, 
        opacity: 0.15, 
        roughness: 0.1,
        metalness: 0.2,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(centerX, height / 2, centerZ);
      this.buildingGroup!.add(mesh);

      // Floors
      const numFloors = Math.ceil(height / 4);
      const floorGeo = new THREE.BoxGeometry(width - 0.2, 0.1, depth - 0.2);
      const floorMat = new THREE.MeshPhongMaterial({ color: 0xdddddd, transparent: true, opacity: 0.5 });
      for (let i = 0; i < numFloors; i++) {
          const floorMesh = new THREE.Mesh(floorGeo, floorMat);
          floorMesh.position.set(centerX, i * 4, centerZ);
          this.buildingGroup!.add(floorMesh);
      }

      // Label
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      canvas.width = 512;
      canvas.height = 128;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#333333';
      ctx.font = 'bold 48px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bName!, 256, 64);
      const tex = new THREE.CanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: tex });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(centerX, height + 2, centerZ);
      sprite.scale.set(10, 2.5, 1);
      this.buildingGroup!.add(sprite);
    });

    // Group nodes by type
    const nodesByType = new Map<string, NetworkNode[]>();
    nodes.forEach(n => {
        const t = n.type;
        if (!nodesByType.has(t)) nodesByType.set(t, []);
        nodesByType.get(t)!.push(n);
    });

    const dummy = new THREE.Object3D();

    nodesByType.forEach((typeNodes: NetworkNode[], type: string) => {
        let geo: THREE.BufferGeometry;
        if (type === 'server' || type === 'domain-controller') {
            geo = new THREE.BoxGeometry(3, 6, 3);
        } else if (type === 'database') {
            geo = new THREE.CylinderGeometry(2, 2, 5, 16);
        } else if (type === 'plc' || type === 'scada') {
            geo = new THREE.BoxGeometry(2, 3, 2);
        } else if (type === 'firewall') {
            geo = new THREE.BoxGeometry(5, 4, 1.5);
        } else if (type === 'router' || type === 'switch') {
            geo = new THREE.BoxGeometry(4, 1, 3);
        } else if (type === 'attacker') {
            geo = new THREE.SphereGeometry(2.5, 16, 16);
        } else {
            geo = new THREE.BoxGeometry(2.5, 2, 1.5);
        }

        const mat = new THREE.MeshPhongMaterial({
            color: 0xffffff,
            shininess: 60,
        });
        const instancedMesh = new THREE.InstancedMesh(geo, mat, typeNodes.length);
        instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (instancedMesh.instanceColor) instancedMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

        typeNodes.forEach((n: NetworkNode, i: number) => {
            const pos = n.position || { x: 0, y: 0, z: 0 };
            dummy.position.set(pos.x, pos.y + 0.5, pos.z);
            dummy.updateMatrix();
            instancedMesh.setMatrixAt(i, dummy.matrix);
            this.nodeIndexMap.set(n.id, { type, index: i });
        });

        instancedMesh.instanceMatrix.needsUpdate = true;
        this.scene.add(instancedMesh);
        this.instancedMeshes.set(type, instancedMesh);
    });
    
    this.updateThreeNodeColors();
    this.drawThreeLinks();
  }

  private drawThreeLinks() {
      if (this.linesMesh) {
          this.scene.remove(this.linesMesh);
          this.linesMesh.geometry.dispose();
          (this.linesMesh.material as THREE.Material).dispose();
      }
      
      const links = this.simService.links();
      const nodes = this.simService.nodes();
      const nodeMap = new Map(nodes.map(n => [n.id, n]));

      const points: number[] = [];
      links.forEach((l: any) => {
          const s = nodeMap.get(l.source);
          const t = nodeMap.get(l.target);
          if (s && t && s.position && t.position) {
              points.push(s.position.x, s.position.y + 0.5, s.position.z);
              points.push(t.position.x, t.position.y + 0.5, t.position.z);
          }
      });

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.6 });
      this.linesMesh = new THREE.LineSegments(geo, mat);
      this.scene.add(this.linesMesh);
  }

  private animateFlows(flows: NetworkFlow[]) {
    if (this.viewMode() === '2d') {
      this.animateFlows2D(flows);
    } else {
      this.animateFlows3D(flows);
    }
  }

  private animateFlows3D(flows: NetworkFlow[]) {
    if (!this.scene) return;

    const nodes = this.simService.nodes();
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    flows.forEach(flow => {
      const sourceNode = nodeMap.get(flow.source);
      const targetNode = nodeMap.get(flow.target);

      if (sourceNode && targetNode && sourceNode.position && targetNode.position) {
        const color = flow.status === 'blocked' ? 0xef4444 : 
                     flow.type === 'exploit' ? 0xdc2626 :
                     flow.type === 'scan' ? 0xeab308 :
                     flow.type === 'c2' ? 0x06b6d4 : 0x22c55e;

        const geo = new THREE.SphereGeometry(0.1, 8, 8);
        const mat = new THREE.MeshBasicMaterial({ color });
        const packet = new THREE.Mesh(geo, mat);
        this.scene.add(packet);

        const start = new THREE.Vector3(sourceNode.position.x, sourceNode.position.y + 0.5, sourceNode.position.z);
        const end = new THREE.Vector3(targetNode.position.x, targetNode.position.y + 0.5, targetNode.position.z);
        
        const duration = 3000; // Slower as requested
        const startTime = Date.now();

        const animate = () => {
          const now = Date.now();
          const p = (now - startTime) / duration;

          if (p < 1) {
            packet.position.lerpVectors(start, end, p);
            requestAnimationFrame(animate);
          } else {
            this.scene.remove(packet);
            packet.geometry.dispose();
            (packet.material as THREE.Material).dispose();
          }
        };
        animate();
      }
    });
  }

  private animateFlows2D(flows: NetworkFlow[]) {
    if (!this.g) return;

    const nodes = this.simulation.nodes();
    
    flows.forEach((flow: NetworkFlow) => {
      const sourceNode = nodes.find((n: GraphNode) => n.id === flow.source);
      const targetNode = nodes.find((n: GraphNode) => n.id === flow.target);

      if (sourceNode && targetNode) {
        const packet = this.g.append('g')
          .attr('class', 'packet-group');

        const color = flow.status === 'blocked' ? '#ef4444' : 
                     flow.type === 'exploit' ? '#dc2626' :
                     flow.type === 'scan' ? '#eab308' :
                     flow.type === 'c2' ? '#06b6d4' : '#22c55e';

        // Packet circle
        packet.append('circle')
          .attr('r', 4)
          .attr('fill', color)
          .attr('stroke', '#fff')
          .attr('stroke-width', 1);

        // Payload label
        packet.append('text')
          .attr('dy', -10)
          .attr('text-anchor', 'middle')
          .attr('fill', color)
          .attr('font-size', '8px')
          .attr('font-family', 'monospace')
          .attr('font-weight', 'bold')
          .text(`${flow.status === 'blocked' ? 'BLOCKED: ' : ''}${flow.payload}`);

        // Animation
        const duration = 2000;
        packet
          .attr('transform', `translate(${sourceNode.x},${sourceNode.y})`)
          .transition()
          .duration(duration)
          .ease(d3.easeLinear)
          .attr('transform', `translate(${targetNode.x},${targetNode.y})`)
          .on('end', () => {
            if (flow.status === 'blocked') {
              // Show "blocked" explosion
              packet.select('circle')
                .transition()
                .duration(500)
                .attr('r', 15)
                .attr('opacity', 0)
                .remove();
              packet.select('text')
                .transition()
                .duration(500)
                .attr('opacity', 0)
                .remove();
            } else {
              packet.remove();
            }
          });
      }
    });
  }

  private initGraph() {
    const width = this.svgContainer.nativeElement.clientWidth || 800;
    const height = this.svgContainer.nativeElement.clientHeight || 600;

    this.svg = d3.select(this.svgContainer.nativeElement);
    this.g = this.svg.append('g');

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.1, 4])
      .on('zoom', (event) => {
        this.g.attr('transform', event.transform);
      });

    this.svg.call(zoom);

    this.simulation = d3.forceSimulation<GraphNode>()
      .force('link', d3.forceLink<GraphNode, GraphLink>().id((d: any) => d.id).distance(100))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2));
  }

  private updateGraph() {
    if (!this.g) return;

    const nodes: GraphNode[] = this.simService.nodes().map((n: NetworkNode) => ({ ...n }));
    const links: GraphLink[] = this.simService.links().map((l: any) => ({ ...l }));

    // Clear previous
    this.g.selectAll('*').remove();

    const width = this.svgContainer.nativeElement.clientWidth || 800;
    const height = this.svgContainer.nativeElement.clientHeight || 600;

    if (nodes.length > 300) {
        // Static layout based on 3D positions
        const minX = Math.min(...nodes.map((n: GraphNode) => n.position?.x || 0));
        const maxX = Math.max(...nodes.map((n: GraphNode) => n.position?.x || 0));
        const minZ = Math.min(...nodes.map((n: GraphNode) => n.position?.z || 0));
        const maxZ = Math.max(...nodes.map((n: GraphNode) => n.position?.z || 0));
        
        const scaleX = width / (maxX - minX || 1) * 0.8;
        const scaleZ = height / (maxZ - minZ || 1) * 0.8;

        nodes.forEach((n: GraphNode) => {
            n.x = width/2 + ((n.position?.x || 0) - (minX+maxX)/2) * scaleX;
            n.y = height/2 + ((n.position?.z || 0) - (minZ+maxZ)/2) * scaleZ;
            n.fx = n.x;
            n.fy = n.y;
        });
    }

    // Links
    const link = this.g.append('g')
      .selectAll('line')
      .data(links)
      .enter().append('line')
      .attr('stroke', (d: any) => {
        switch(d.type) {
          case 'smb': return '#94a3b8';
          case 'mtls': return '#22c55e';
          case 'dns': return '#3b82f6';
          default: return '#cbd5e1';
        }
      })
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', (d: any) => d.type === 'mtls' ? '4,2' : 'none');

    // Nodes
    const node = this.g.append('g')
      .selectAll('g')
      .data(nodes)
      .enter().append('g');

    if (nodes.length <= 300) {
      node.call(d3.drag<SVGGElement, GraphNode>()
        .on('start', (event, d) => {
          if (!event.active) this.simulation.alphaTarget(0.3).restart();
          d.fx = d.x;
          d.fy = d.y;
        })
        .on('drag', (event, d) => {
          d.fx = event.x;
          d.fy = event.y;
        })
        .on('end', (event, d) => {
          if (!event.active) this.simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        })
      );
    }

    node.append('circle')
      .attr('r', nodes.length > 300 ? 5 : 18)
      .attr('fill', (d: any) => {
        if (d.status === 'infected') return '#ef4444';
        if (d.status === 'monitored') return '#22c55e';
        return '#ffffff';
      })
      .attr('stroke', (d: any) => {
        if (this.simService.selectedNodeId() === d.id) return '#000';
        if (d.type === 'domain-controller') return '#f59e0b';
        if (d.type === 'attacker') return '#dc2626';
        if (d.type === 'database') return '#10b981';
        return '#3b82f6';
      })
      .attr('stroke-width', (d: any) => this.simService.selectedNodeId() === d.id ? 4 : (nodes.length > 300 ? 1 : 2))
      .attr('class', (d: any) => d.status === 'infected' ? 'animate-pulse' : '')
      .on('click', (event: any, d: any) => {
        event.stopPropagation();
        this.simService.selectedNodeId.set(d.id);
      });

    this.svg.on('click', () => {
      this.simService.selectedNodeId.set(null);
    });

    if (nodes.length <= 300) {
      node.append('text')
        .attr('class', 'material-icons')
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'central')
        .attr('fill', (d: any) => d.status === 'infected' || d.status === 'monitored' ? '#fff' : '#475569')
        .attr('font-size', '20px')
        .text((d: any) => {
          switch(d.type) {
            case 'firewall': return 'security';
            case 'domain-controller': return 'dns';
            case 'workstation': return 'laptop';
            case 'server': return 'storage';
            case 'database': return 'dataset';
            case 'attacker': return 'terminal';
            case 'ou': return 'account_tree';
            case 'plc': return 'settings_input_component';
            case 'scada': return 'precision_manufacturing';
            case 'iot-sensor': return 'sensors';
            case 'atm': return 'atm';
            case 'kiosk': return 'smart_display';
            case 'router': return 'router';
            default: return 'help';
          }
        });

      node.append('text')
        .attr('dy', 35)
        .attr('text-anchor', 'middle')
        .attr('fill', '#334155')
        .attr('font-size', '10px')
        .attr('font-weight', 'bold')
        .attr('font-family', 'monospace')
        .text((d: any) => d.label);

      node.append('text')
        .attr('dy', 48)
        .attr('text-anchor', 'middle')
        .attr('fill', '#64748b')
        .attr('font-size', '8px')
        .attr('font-family', 'monospace')
        .text((d: any) => {
          const details = [];
          if (d.ip) details.push(d.ip);
          if (d.vlan) details.push(`VLAN${d.vlan}`);
          if (d.subnet) details.push(d.subnet);
          return details.join(' | ');
        });
        
      node.append('text')
        .attr('dy', 58)
        .attr('text-anchor', 'middle')
        .attr('fill', '#94a3b8')
        .attr('font-size', '7px')
        .attr('font-family', 'monospace')
        .text((d: any) => d.ports ? `PORTS: ${d.ports.join(',')}` : '');
    }

    if (nodes.length > 300) {
      // Static placement
      link
        .attr('x1', (d: any) => {
            const source = nodes.find((n: GraphNode) => n.id === (typeof d.source === 'object' ? (d.source as { id: string }).id : d.source));
            return source ? source.x! : 0;
        })
        .attr('y1', (d: any) => {
            const source = nodes.find((n: GraphNode) => n.id === (typeof d.source === 'object' ? (d.source as { id: string }).id : d.source));
            return source ? source.y! : 0;
        })
        .attr('x2', (d: any) => {
            const target = nodes.find((n: GraphNode) => n.id === (typeof d.target === 'object' ? (d.target as { id: string }).id : d.target));
            return target ? target.x! : 0;
        })
        .attr('y2', (d: any) => {
            const target = nodes.find((n: GraphNode) => n.id === (typeof d.target === 'object' ? (d.target as { id: string }).id : d.target));
            return target ? target.y! : 0;
        });

      node.attr('transform', (d: any) => `translate(${d.x || 0},${d.y || 0})`);
    } else {
      this.simulation.nodes(nodes);
      (this.simulation.force('link') as d3.ForceLink<GraphNode, GraphLink>).links(links);
      this.simulation.alpha(1).restart();

      this.simulation.on('tick', () => {
        link
          .attr('x1', (d: any) => (d.source as GraphNode).x || 0)
          .attr('y1', (d: any) => (d.source as GraphNode).y || 0)
          .attr('x2', (d: any) => (d.target as GraphNode).x || 0)
          .attr('y2', (d: any) => (d.target as GraphNode).y || 0);

        node
          .attr('transform', (d: any) => `translate(${d.x || 0},${d.y || 0})`);
      });
    }
  }
}
