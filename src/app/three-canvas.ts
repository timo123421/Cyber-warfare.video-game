import { Component, ElementRef, ViewChild, AfterViewInit, OnDestroy, inject, effect, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SimulationService, NetworkNode, NetworkLink } from './simulation.service';
import { CosmeticsService } from './cosmetics.service';

@Component({
  selector: 'app-three-canvas',
  standalone: true,
  template: `<div #canvasContainer class="w-full h-full bg-black"></div>`,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
  `]
})
export class ThreeCanvasComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvasContainer') containerRef!: ElementRef<HTMLDivElement>;
  private simulationService = inject(SimulationService);
  private cosmeticsService = inject(CosmeticsService);
  private platformId = inject(PLATFORM_ID);
  private isBrowser = isPlatformBrowser(this.platformId);

  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private controls!: OrbitControls;
  private frameId: number | null = null;

  private nodeMeshes = new Map<string, THREE.Mesh>();
  private linkLines = new Map<string, THREE.Line>();

  constructor() {
    effect(() => {
      const nodes = this.simulationService.nodes();
      this.updateNodes(nodes);
    });

    effect(() => {
      const links = this.simulationService.links();
      this.updateLinks(links);
    });

    effect(() => {
      const bg = this.cosmeticsService.uiTheme() === 'light' ? 0xf8fafc : 0x050505;
      if (this.scene) (this.scene.background as THREE.Color).set(bg);
    });
  }

  ngAfterViewInit() {
    if (!this.isBrowser) return;
    this.initThree();
    // Sync state now that scene exists
    this.updateNodes(this.simulationService.nodes());
    this.updateLinks(this.simulationService.links());
    this.animate();

    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(() => this.onResize());
      resizeObserver.observe(this.containerRef.nativeElement);
    }
  }

  ngOnDestroy() {
    if (this.frameId && this.isBrowser) cancelAnimationFrame(this.frameId);
    if (this.renderer) this.renderer.dispose();
  }

  private initThree() {
    const container = this.containerRef.nativeElement;
    
    const sceneBg = this.cosmeticsService.uiTheme() === 'light' ? 0xf8fafc : 0x050505;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sceneBg);
    
    this.camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    this.camera.position.set(50, 50, 50);
    
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    if (this.isBrowser) {
      this.renderer.setPixelRatio(window.devicePixelRatio);
    }
    container.appendChild(this.renderer.domElement);
    
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    
    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);
    
    const pointLight = new THREE.PointLight(0xffffff, 1);
    pointLight.position.set(100, 100, 100);
    this.scene.add(pointLight);

    // Grid helper
    const grid = new THREE.GridHelper(200, 20, 0x334155, 0x1e293b);
    this.scene.add(grid);
  }

  private updateNodes(nodes: NetworkNode[]) {
    if (!this.scene) return;

    // Remove old nodes not in the list
    const nodeIds = new Set(nodes.map(n => n.id));
    for (const [id, mesh] of this.nodeMeshes.entries()) {
      if (!nodeIds.has(id)) {
        this.scene.remove(mesh);
        this.nodeMeshes.delete(id);
      }
    }

    // Add or update nodes
    nodes.forEach(node => {
      let mesh = this.nodeMeshes.get(node.id);
      const color = this.getNodeColor(node.status);
      
      if (!mesh) {
        const geometry = this.getNodeGeometry(node.type);
        const material = new THREE.MeshPhongMaterial({ color });
        mesh = new THREE.Mesh(geometry, material);
        this.scene.add(mesh);
        this.nodeMeshes.set(node.id, mesh);
      } else {
        (mesh.material as THREE.MeshPhongMaterial).color.set(color);
      }

      if (node.position) {
        mesh.position.set(node.position.x, node.position.y, node.position.z);
      }
    });
  }

  private updateLinks(links: NetworkLink[]) {
    if (!this.scene) return;

    // Clear old links
    this.linkLines.forEach(line => this.scene.remove(line));
    this.linkLines.clear();

    links.forEach(link => {
      const sourceMesh = this.nodeMeshes.get(link.source);
      const targetMesh = this.nodeMeshes.get(link.target);

      if (sourceMesh && targetMesh) {
        const points = [sourceMesh.position, targetMesh.position];
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const material = new THREE.LineBasicMaterial({ 
          color: 0x00ffff, 
          transparent: true, 
          opacity: 0.3 
        });
        const line = new THREE.Line(geometry, material);
        this.scene.add(line);
        this.linkLines.set(`${link.source}-${link.target}`, line);
      }
    });
  }

  private getNodeGeometry(type: NetworkNode['type']): THREE.BufferGeometry {
    switch (type) {
      case 'router': return new THREE.BoxGeometry(3, 1, 3);
      case 'firewall': return new THREE.BoxGeometry(4, 4, 1);
      case 'server': return new THREE.BoxGeometry(2, 4, 2);
      case 'domain-controller': return new THREE.BoxGeometry(3, 5, 3);
      case 'plc': return new THREE.CylinderGeometry(1, 1, 3, 8);
      default: return new THREE.SphereGeometry(1.5, 16, 16);
    }
  }

  private getNodeColor(status: NetworkNode['status']): number {
    switch (status) {
      case 'infected': return 0xff0000;
      case 'monitored': return 0x00ff00;
      default: return 0x0088ff;
    }
  }

  private animate() {
    this.frameId = requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private onResize() {
    const container = this.containerRef.nativeElement;
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }
}
