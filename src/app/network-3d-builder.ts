/**
 * Realistic Textured 3D Hardware & Datacenter Topology Builder (Three.js).
 *
 * Procedurally generates crisp high-DPI CanvasTextures (diffuse + emissive + bump)
 * with ZERO external network asset dependencies so 3D topology looks like real
 * enterprise networking hardware standing on WAN / DMZ / LAN / Restricted floor pads:
 * - 42U Server Rack Cabinets with perforated mesh, hot-swap drive bays & blinking LEDs
 * - Desktop Workstations with glowing LCD OS screen, stand, keyboard & PC tower
 * - Brick-accented NGFW Firewall Appliances & perimeter barrier panes
 * - Cisco-style Routers (directional arrow medallion) & 48-port L3 Switches
 * - 3-Tier Enterprise SAN Database Drums & Vault core rings
 * - Industrial OT/PLC Cabinets & SCADA HMI consoles
 * - WAN Field C2 Laptop & Satellite Uplink Dish
 * - Raised Datacenter Floor Tiles, Zone Signboards & Clickable Fog-of-War Shrouds
 */

import * as THREE from 'three';
import { NetworkNode, NetworkSegment } from './simulation.service';

export interface HardwareTextureAtlas {
  floorTile: THREE.CanvasTexture;
  serverRackFront: THREE.CanvasTexture;
  serverRackEmissive: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  workstationScreen: THREE.CanvasTexture;
  kaliScreen: THREE.CanvasTexture;
  scadaScreen: THREE.CanvasTexture;
  switchFaceplate: THREE.CanvasTexture;
  routerTopArrows: THREE.CanvasTexture;
  firewallBrick: THREE.CanvasTexture;
  firewallAppliance: THREE.CanvasTexture;
  databaseSan: THREE.CanvasTexture;
  plcIndustrial: THREE.CanvasTexture;
}

let cachedAtlas: HardwareTextureAtlas | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function createFloorTileTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0a1222';
  ctx.fillRect(0, 0, 512, 512);
  // 4x4 datacenter raised floor tiles
  const step = 128;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x = gx * step;
      const y = gy * step;
      ctx.fillStyle = (gx + gy) % 2 === 0 ? '#0d172a' : '#101c33';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
      // Perforated cooling dots in tile center
      ctx.fillStyle = '#060c18';
      for (let dx = 22; dx <= step - 22; dx += 14) {
        for (let dy = 22; dy <= step - 22; dy += 14) {
          ctx.fillRect(x + dx, y + dy, 4, 4);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  return tex;
}

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 26 + ((y * 17) % 18);
    ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 20})`;
    ctx.fillRect(0, y, 256, 1);
  }
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 252);
  return new THREE.CanvasTexture(c);
}

function createServerRackTextures(): { front: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(512, 1024);
  const [ec, ectx] = makeCanvas(512, 1024);

  ctx.fillStyle = '#0c111d';
  ctx.fillRect(0, 0, 512, 1024);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 1024);

  // Outer rack cabinet steel rails
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 28, 1024);
  ctx.fillRect(484, 0, 28, 1024);
  ctx.fillRect(0, 0, 512, 28);
  ctx.fillRect(0, 996, 512, 28);

  // 10 realistic 2U/4U server blades with hot-swap SAS drive caddies & glowing LEDs
  for (let u = 0; u < 10; u++) {
    const y = 36 + u * 96;
    ctx.fillStyle = u % 3 === 0 ? '#182235' : '#131b2b';
    ctx.fillRect(32, y, 448, 86);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, y, 448, 86);

    // 6 drive bay caddies per blade
    for (let d = 0; d < 6; d++) {
      const dx = 46 + d * 56;
      ctx.fillStyle = '#0a0f1a';
      ctx.fillRect(dx, y + 14, 48, 56);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dx, y + 14, 48, 56);
      // Perforated vent slits
      ctx.fillStyle = '#1e293b';
      for (let vy = y + 22; vy < y + 60; vy += 8) {
        ctx.fillRect(dx + 6, vy, 28, 3);
      }
      // Silver caddy latch
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(dx + 38, y + 20, 6, 40);
      // Tiny green drive activity LED
      const ledColor = (u + d) % 7 === 0 ? '#f59e0b' : '#22c55e';
      ctx.fillStyle = ledColor;
      ctx.fillRect(dx + 8, y + 62, 6, 4);
      ectx.fillStyle = ledColor;
      ectx.fillRect(dx + 8, y + 62, 6, 4);
    }

    // Right status panel (power + NIC + health LEDs)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(390, y + 14, 78, 56);
    const sColors = ['#22c55e', '#38bdf8', u === 2 ? '#f59e0b' : '#22c55e'];
    sColors.forEach((col, li) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(408 + li * 20, y + 42, 6, 0, Math.PI * 2);
      ctx.fill();
      ectx.fillStyle = col;
      ectx.beginPath();
      ectx.arc(408 + li * 20, y + 42, 6, 0, Math.PI * 2);
      ectx.fill();
    });
  }

  return { front: new THREE.CanvasTexture(c), emissive: new THREE.CanvasTexture(ec) };
}

function createScreenTexture(mode: 'workstation' | 'kali' | 'scada'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 288);
  ctx.fillStyle = mode === 'kali' ? '#040812' : mode === 'scada' ? '#061a14' : '#0b1526';
  ctx.fillRect(0, 0, 512, 288);

  // Top OS taskbar
  ctx.fillStyle = mode === 'kali' ? '#1e1b4b' : mode === 'scada' ? '#064e3b' : '#1e293b';
  ctx.fillRect(0, 0, 512, 28);
  ctx.fillStyle = mode === 'kali' ? '#f43f5e' : mode === 'scada' ? '#34d399' : '#38bdf8';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(
    mode === 'kali' ? 'KALI // OFFENSIVE C2 TERMINAL' : mode === 'scada' ? 'SCADA HMI // PROCESS TELEMETRY' : 'ENTERPRISE WORKSTATION OS',
    14, 19
  );

  if (mode === 'scada') {
    // Process waveform + pressure gauges
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(24, 180);
    for (let x = 24; x < 340; x += 22) {
      ctx.lineTo(x, 150 + Math.sin(x * 0.06) * 45);
    }
    ctx.stroke();
    // Circular industrial gauge
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(425, 145, 52, Math.PI * 0.75, Math.PI * 2.1);
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('94%', 403, 152);
  } else {
    // Terminal / desktop windows
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(16, 44, 300, 224);
    ctx.strokeStyle = mode === 'kali' ? '#f43f5e' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 44, 300, 224);

    const lines = mode === 'kali'
      ? ['root@c2:~# nmap -sV 203.0.113.2', 'PORT    STATE SERVICE', '443/tcp open  ssl/https', '8443/tcp open https-alt', 'root@c2:~# /sniffer Edge_Firewall', '[*] Mapping DMZ VLAN 10...', '[+] C2 Tunnel Ready']
      : ['C:\\Users\\Admin> ipconfig /all', 'IPv4 Address : 10.20.20.10', 'Subnet Mask  : 255.255.255.0', 'Default GW   : 10.20.20.1', 'Domain       : CORP.LOCAL', 'EDR Sensor   : ACTIVE', 'Status       : ONLINE'];
    ctx.font = '14px monospace';
    lines.forEach((ln, idx) => {
      ctx.fillStyle = idx === 0 ? '#22d3ee' : (mode === 'kali' ? '#4ade80' : '#cbd5e1');
      ctx.fillText(ln, 28, 72 + idx * 27);
    });

    // Side metrics card
    ctx.fillStyle = '#111827';
    ctx.fillRect(332, 44, 164, 224);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(332, 44, 164, 224);
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b % 2 === 0 ? '#38bdf8' : '#22c55e';
      ctx.fillRect(348, 72 + b * 36, 65 + ((b * 37) % 70), 16);
    }
  }
  return new THREE.CanvasTexture(c);
}

function createSwitchFaceplateTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#1b2434';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 156);

  // Left brand stripe
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(14, 22, 68, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('L3-SW', 22, 86);

  // 2x12 RJ45 copper port matrix
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      const px = 98 + col * 24;
      const py = 30 + row * 56;
      ctx.fillStyle = '#070b14';
      ctx.fillRect(px, py, 18, 28);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, 18, 28);
      // Link activity LED
      ctx.fillStyle = (col + row) % 5 === 0 ? '#f59e0b' : '#22c55e';
      ctx.fillRect(px + 3, py - 9, 12, 5);
    }
  }

  // 4 SFP+ 10GbE Fiber uplink cages on right
  for (let s = 0; s < 4; s++) {
    const sx = 402 + (s % 2) * 46;
    const sy = 30 + Math.floor(s / 2) * 56;
    ctx.fillStyle = '#020617';
    ctx.fillRect(sx, sy, 36, 36);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, sy, 36, 36);
  }
  return new THREE.CanvasTexture(c);
}

function createRouterTopArrowsTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, 512, 512);
  // Concentric brushed disc ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Classic Cisco 4-arrow router medallion
  ctx.strokeStyle = '#f8fafc';
  ctx.fillStyle = '#f8fafc';
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  const drawArrow = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 36 * Math.cos(ang - 0.5), y2 - 36 * Math.sin(ang - 0.5));
    ctx.lineTo(x2 - 36 * Math.cos(ang + 0.5), y2 - 36 * Math.sin(ang + 0.5));
    ctx.closePath();
    ctx.fill();
  };
  drawArrow(110, 150, 225, 225);
  drawArrow(402, 150, 287, 225);
  drawArrow(225, 287, 110, 362);
  drawArrow(287, 287, 402, 362);
  return new THREE.CanvasTexture(c);
}

function createFirewallBrickTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(0, 0, 512, 256);
  const bw = 64;
  const bh = 32;
  for (let row = 0; row < 8; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 9; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#b91c1c' : '#991b1b';
      ctx.fillRect(col * bw + offset + 3, row * bh + 3, bw - 6, bh - 6);
    }
  }
  return new THREE.CanvasTexture(c);
}

function createFirewallApplianceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 512, 160);
  // Signature NGFW orange/crimson security stripe
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('NGFW // WAN <-> DMZ SECURITY GATEWAY', 18, 17);
  // LCD status panel
  ctx.fillStyle = '#042f2e';
  ctx.fillRect(20, 44, 150, 86);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 44, 150, 86);
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('NAT: ACTIVE', 32, 74);
  ctx.fillText('DPI: 10GbE', 32, 102);
  // Ports
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(196 + i * 36, 56, 26, 36);
    ctx.strokeStyle = '#f97316';
    ctx.strokeRect(196 + i * 36, 56, 26, 36);
    ctx.fillStyle = i < 2 ? '#f97316' : '#22c55e';
    ctx.fillRect(202 + i * 36, 42, 14, 6);
  }
  return new THREE.CanvasTexture(c);
}

function createDatabaseSanTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 512);
  // Metallic horizontal storage platter rings & vertical RAID columns
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, y, 512, 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, y + 12, 512, 3);
  }
  for (let x = 20; x < 500; x += 48) {
    ctx.fillStyle = '#030712';
    ctx.fillRect(x, 24, 34, 464);
    for (let ly = 40; ly < 480; ly += 64) {
      ctx.fillStyle = (x + ly) % 3 === 0 ? '#d946ef' : '#22c55e';
      ctx.fillRect(x + 8, ly, 18, 6);
    }
  }
  return new THREE.CanvasTexture(c);
}

function createPlcIndustrialTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 0, 512, 512);
  // Caution hazard stripe top
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 512, 56);
  ctx.fillStyle = '#111827';
  for (let x = -40; x < 540; x += 56) {
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + 28, 0); ctx.lineTo(x + 4, 56); ctx.lineTo(x - 24, 56);
    ctx.closePath();
    ctx.fill();
  }
  // Backlit PLC green LCD readout
  ctx.fillStyle = '#052e16';
  ctx.fillRect(48, 96, 416, 148);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 96, 416, 148);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('PLC // MODBUS :502', 74, 154);
  ctx.fillText('RUN: OK  VALVE: OPEN', 74, 206);
  // Green Phoenix I/O terminal blocks
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = '#15803d';
    ctx.fillRect(42 + i * 54, 310, 42, 130);
    ctx.fillStyle = '#d1d5db';
    ctx.beginPath();
    ctx.arc(63 + i * 54, 350, 10, 0, Math.PI * 2);
    ctx.arc(63 + i * 54, 405, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

export function getHardwareTextureAtlas(): HardwareTextureAtlas {
  if (cachedAtlas) return cachedAtlas;
  const rack = createServerRackTextures();
  cachedAtlas = {
    floorTile: createFloorTileTexture(),
    serverRackFront: rack.front,
    serverRackEmissive: rack.emissive,
    brushedMetal: createBrushedMetalTexture(),
    workstationScreen: createScreenTexture('workstation'),
    kaliScreen: createScreenTexture('kali'),
    scadaScreen: createScreenTexture('scada'),
    switchFaceplate: createSwitchFaceplateTexture(),
    routerTopArrows: createRouterTopArrowsTexture(),
    firewallBrick: createFirewallBrickTexture(),
    firewallAppliance: createFirewallApplianceTexture(),
    databaseSan: createDatabaseSanTexture(),
    plcIndustrial: createPlcIndustrialTexture(),
  };
  return cachedAtlas;
}

function tagNodeId(obj: THREE.Object3D, nodeId: string): void {
  obj.userData['nodeId'] = nodeId;
  obj.traverse((child) => {
    child.userData['nodeId'] = nodeId;
  });
}

function makeSpriteLabel(line1: string, line2: string, accentHex: string, isLight: boolean): THREE.Sprite {
  const [c, ctx] = makeCanvas(512, 112);
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(2, 6, 23, 0.88)';
  ctx.fillRect(4, 4, 504, 104);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 104);
  ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(line1.slice(0, 26), 256, 46);
  ctx.fillStyle = isLight ? '#334155' : '#94a3b8';
  ctx.font = '21px monospace';
  ctx.fillText(line2.slice(0, 32), 256, 84);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })
  );
  sprite.scale.set(11.5, 2.5, 1);
  return sprite;
}

/**
 * Build a realistic multi-part textured 3D hardware group positioned at floor level (y=0).
 */
export function buildHardwareNode3D(
  node: NetworkNode,
  accentHex: string,
  isSelected: boolean,
  isLight: boolean,
): THREE.Group {
  const atlas = getHardwareTextureAtlas();
  const group = new THREE.Group();
  const pos = node.position || { x: 0, y: 0, z: 0 };
  group.position.set(pos.x, pos.y, pos.z);

  const accentColor = new THREE.Color(isSelected ? '#ffffff' : accentHex);
  const metalMat = new THREE.MeshStandardMaterial({
    map: atlas.brushedMetal,
    roughness: 0.42,
    metalness: 0.65,
  });

  const unscanned = node.fog_visibility === 'discovered';
  let labelHeight = 7.4;

  if (unscanned) {
    // Translucent amber wireframe contact silhouette until Attacker runs /sniffer
    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 4.4, 3.2),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.85 })
    );
    ghost.position.y = 2.2;
    group.add(ghost);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 4.0, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, transparent: true, opacity: 0.35 })
    );
    core.position.y = 2.2;
    group.add(core);
    labelHeight = 6.2;
  } else {
    const isSwitch = node.type === 'router' && node.label.toLowerCase().includes('switch');

    switch (node.type) {
      case 'server':
      case 'domain-controller': {
        // Realistic 42U Server Rack Cabinet (dual-rack for Domain Controller)
        const w = node.type === 'domain-controller' ? 4.4 : 3.4;
        const h = 6.4;
        const d = 3.4;
        const frontMat = new THREE.MeshStandardMaterial({
          map: atlas.serverRackFront,
          emissiveMap: atlas.serverRackEmissive,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.9,
          roughness: 0.38,
          metalness: 0.55,
        });
        const mats = [metalMat, metalMat, metalMat, metalMat, frontMat, metalMat];
        const rack = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
        rack.position.y = h / 2;
        group.add(rack);
        // Glowing top status strip
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.1, 0.25, d + 0.1),
          new THREE.MeshBasicMaterial({ color: accentColor })
        );
        strip.position.y = h + 0.15;
        group.add(strip);
        labelHeight = 8.4;
        break;
      }

      case 'workstation':
      case 'kiosk': {
        // Desk platform + Widescreen LCD Monitor + Keyboard + Desktop PC Tower
        const desk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 3.4), metalMat);
        desk.position.y = 1.6;
        group.add(desk);
        // Desk legs
        for (const lx of [-2.4, 2.4]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.6, 2.8), metalMat);
          leg.position.set(lx, 0.8, 0);
          group.add(leg);
        }
        // Monitor stand & screen bezel
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, 0.45), metalMat);
        stand.position.set(-0.6, 2.2, -0.5);
        group.add(stand);
        const screenMat = new THREE.MeshStandardMaterial({
          map: atlas.workstationScreen,
          emissiveMap: atlas.workstationScreen,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.65,
          roughness: 0.2,
        });
        const monitor = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 2.1, 0.28),
          [metalMat, metalMat, metalMat, metalMat, screenMat, metalMat]
        );
        monitor.position.set(-0.6, 3.4, -0.4);
        group.add(monitor);
        // Keyboard
        const kb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.85), metalMat);
        kb.position.set(-0.6, 1.85, 0.85);
        group.add(kb);
        // PC Tower beside monitor
        const tower = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.6, 2.3), metalMat);
        tower.position.set(1.85, 3.05, -0.15);
        group.add(tower);
        const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: accentColor }));
        powerLed.position.set(1.85, 3.9, 1.02);
        group.add(powerLed);
        labelHeight = 6.2;
        break;
      }

      case 'firewall': {
        // Textured NGFW Rack Appliance + Flanking Brick Security Barrier Wings
        const brickMat = new THREE.MeshStandardMaterial({ map: atlas.firewallBrick, roughness: 0.72, metalness: 0.15 });
        const appMat = new THREE.MeshStandardMaterial({ map: atlas.firewallAppliance, roughness: 0.35, metalness: 0.55 });
        const wall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 1.1), brickMat);
        wall.position.set(0, 1.6, -0.7);
        group.add(wall);
        const chassis = new THREE.Mesh(
          new THREE.BoxGeometry(4.8, 1.8, 2.4),
          [metalMat, metalMat, metalMat, metalMat, appMat, metalMat]
        );
        chassis.position.set(0, 0.9, 0.6);
        group.add(chassis);
        // Translucent security inspection barrier crest
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(5.8, 1.2, 0.25),
          new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.35 })
        );
        glass.position.set(0, 3.8, -0.7);
        group.add(glass);
        labelHeight = 6.2;
        break;
      }

      case 'router': {
        if (isSwitch) {
          // Stacked 48-Port Core L3 Switch Chassis
          const faceMat = new THREE.MeshStandardMaterial({ map: atlas.switchFaceplate, roughness: 0.35, metalness: 0.55 });
          for (let s = 0; s < 2; s++) {
            const unit = new THREE.Mesh(
              new THREE.BoxGeometry(5.2, 1.35, 3.2),
              [metalMat, metalMat, metalMat, metalMat, faceMat, metalMat]
            );
            unit.position.y = 0.7 + s * 1.48;
            group.add(unit);
          }
          labelHeight = 5.4;
        } else {
          // Cisco-style Enterprise Router Puck Cylinder with Crossed Arrows Top Medallion
          const topMat = new THREE.MeshStandardMaterial({ map: atlas.routerTopArrows, roughness: 0.3, metalness: 0.4 });
          const sideMat = new THREE.MeshStandardMaterial({ map: atlas.switchFaceplate, roughness: 0.4, metalness: 0.5 });
          const puck = new THREE.Mesh(
            new THREE.CylinderGeometry(2.7, 2.7, 1.9, 32),
            [sideMat, topMat, metalMat]
          );
          puck.position.y = 0.95;
          group.add(puck);
          labelHeight = 4.6;
        }
        break;
      }

      case 'database': {
        // 3-Tier Enterprise SAN Storage Cylinder Stack
        const sanMat = new THREE.MeshStandardMaterial({ map: atlas.databaseSan, roughness: 0.32, metalness: 0.65 });
        for (let t = 0; t < 3; t++) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.55, 28), [sanMat, metalMat, metalMat]);
          drum.position.y = 0.85 + t * 1.85;
          group.add(drum);
          const glowRing = new THREE.Mesh(
            new THREE.TorusGeometry(2.45, 0.1, 8, 32),
            new THREE.MeshBasicMaterial({ color: accentColor })
          );
          glowRing.rotation.x = Math.PI / 2;
          glowRing.position.y = 1.65 + t * 1.85;
          group.add(glowRing);
        }
        labelHeight = 7.4;
        break;
      }

      case 'attacker': {
        // Dark-Ops Field Desk + Angled Kali C2 Laptop + WAN Uplink Dish
        const table = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.35, 3.0), metalMat);
        table.position.y = 1.4;
        group.add(table);
        const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.0), metalMat);
        laptopBase.position.set(-0.6, 1.7, 0.2);
        group.add(laptopBase);
        const kaliMat = new THREE.MeshStandardMaterial({
          map: atlas.kaliScreen,
          emissiveMap: atlas.kaliScreen,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.85,
        });
        const lid = new THREE.Mesh(
          new THREE.BoxGeometry(2.8, 1.85, 0.16),
          [metalMat, metalMat, metalMat, metalMat, kaliMat, metalMat]
        );
        lid.position.set(-0.6, 2.6, -0.75);
        lid.rotation.x = -0.2;
        group.add(lid);
        // WAN Uplink Transceiver Dish
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.6, 12), metalMat);
        mast.position.set(1.8, 2.7, -0.4);
        group.add(mast);
        const dish = new THREE.Mesh(
          new THREE.ConeGeometry(1.15, 0.7, 18, 1, true),
          new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.3 })
        );
        dish.position.set(1.8, 4.0, -0.4);
        dish.rotation.z = -0.7;
        group.add(dish);
        labelHeight = 6.2;
        break;
      }

      case 'scada': {
        // Dual-Monitor Industrial SCADA Control Console
        const consoleBase = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.2, 2.8), metalMat);
        consoleBase.position.y = 1.1;
        group.add(consoleBase);
        const scadaMat = new THREE.MeshStandardMaterial({
          map: atlas.scadaScreen,
          emissiveMap: atlas.scadaScreen,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.75,
        });
        for (const sx of [-1.35, 1.35]) {
          const mon = new THREE.Mesh(
            new THREE.BoxGeometry(2.4, 1.7, 0.25),
            [metalMat, metalMat, metalMat, metalMat, scadaMat, metalMat]
          );
          mon.position.set(sx, 3.15, -0.35);
          group.add(mon);
        }
        labelHeight = 5.8;
        break;
      }

      case 'plc':
      case 'iot-sensor':
      case 'atm':
      default: {
        // Industrial PLC Cabinet with Caution Stripe + Status Stack Light
        const plcMat = new THREE.MeshStandardMaterial({ map: atlas.plcIndustrial, roughness: 0.45, metalness: 0.45 });
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 4.2, 2.6),
          [metalMat, metalMat, metalMat, metalMat, plcMat, metalMat]
        );
        box.position.y = 2.1;
        group.add(box);
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 1.0, 12),
          new THREE.MeshBasicMaterial({ color: accentColor })
        );
        beacon.position.set(1.1, 4.7, 0);
        group.add(beacon);
        labelHeight = 6.4;
        break;
      }
    }
  }

  // Floor status base ring (selected / infected / pivot / operator)
  const ringColor = isSelected ? 0xffffff
    : (node.status === 'infected' || node.threat_detected) ? 0xf43f5e
    : (node.operators_here && node.operators_here.length > 0) ? 0x22d3ee
    : accentColor.getHex();
  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(3.1, 3.65, 32),
    new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: isSelected ? 0.95 : 0.65 })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.08;
  group.add(baseRing);

  // Floating 3D Engineering Nameplate above device (includes compact ICE tag without spinning 3D cages)
  const iceTag = (!unscanned && node.ice && node.ice.hp > 0)
    ? (node.ice.concealed ? ' [?ICE]' : ` [ICE ${node.ice.hp}]`)
    : '';
  const titleLine = (node.mp_code ? `[${node.mp_code}] ${node.label}` : node.label) + iceTag;
  const subLine = unscanned
    ? `${node.wan_ip || node.ip || 'PERIMETER'} · RUN /SNIFFER`
    : (node.wan_ip && node.network_side === 'DMZ' ? `WAN ${node.wan_ip} <-> ${node.ip}` : `${node.ip || ''} ${node.vlan ? '· V' + node.vlan : ''}`);
  const nameplate = makeSpriteLabel(titleLine, subLine, accentHex, isLight);
  nameplate.position.set(0, labelHeight, 0);
  group.add(nameplate);

  tagNodeId(group, node.id);
  return group;
}

/**
 * Build raised 3D Subnet Zone Pads (WAN / DMZ / LAN / RESTRICTED), Signboards,
 * and clickable Fog-of-War Shroud Enclosures matching the 2D Visio swimlanes 1:1.
 */
export function buildSegmentPlatforms3D(
  segments: NetworkSegment[],
  viewerRole: 'attacker' | 'defender' | 'full',
  isLight: boolean,
): { group: THREE.Group; huntClickTargets: THREE.Mesh[] } {
  const group = new THREE.Group();
  const huntClickTargets: THREE.Mesh[] = [];

  const sideHex: Record<string, number> = {
    WAN: 0xf97316,
    DMZ: 0xf59e0b,
    LAN: 0x38bdf8,
    RESTRICTED: 0xd946ef,
  };

  for (const seg of segments) {
    const w = Math.max(18, seg.x_max - seg.x_min + 3);
    const d = Math.max(26, (seg.z_max ?? 18) - (seg.z_min ?? -18) + 6);
    const cx = (seg.x_min + seg.x_max) / 2;
    const cz = ((seg.z_min ?? -18) + (seg.z_max ?? 18)) / 2;
    const colHex = sideHex[seg.side] ?? 0x38bdf8;
    const isShrouded = !!seg.is_shrouded;

    // Raised Subnet Floor Pad
    const padGeo = new THREE.BoxGeometry(w, 0.32, d);
    const padMat = new THREE.MeshStandardMaterial({
      color: isShrouded ? (isLight ? 0xcbd5e1 : 0x0f172a) : (isLight ? 0xe2e8f0 : 0x111c33),
      roughness: 0.7,
      metalness: 0.25,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(cx, -0.16, cz);
    group.add(pad);

    // Glowing Zone Perimeter Border Frame
    const edges = new THREE.EdgesGeometry(padGeo);
    const wire = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: isShrouded ? 0x475569 : colHex, transparent: true, opacity: 0.85 })
    );
    wire.position.copy(pad.position);
    group.add(wire);

    // 3D Zone Header Signboard at back edge of platform
    const [sc, sctx] = makeCanvas(640, 128);
    sctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(2, 6, 23, 0.90)';
    sctx.fillRect(0, 0, 640, 128);
    sctx.strokeStyle = '#' + colHex.toString(16).padStart(6, '0');
    sctx.lineWidth = 6;
    sctx.strokeRect(3, 3, 634, 122);
    sctx.fillStyle = '#' + colHex.toString(16).padStart(6, '0');
    sctx.font = 'bold 26px monospace';
    sctx.textAlign = 'center';
    const topBanner = `${seg.side} SIDE · ${(isShrouded && viewerRole === 'attacker') ? 'UNMAPPED SUBNET' : seg.name.toUpperCase()}`;
    sctx.fillText(topBanner.slice(0, 38), 320, 48);
    sctx.fillStyle = isLight ? '#0f172a' : '#e2e8f0';
    sctx.font = 'bold 22px monospace';
    const subBanner = (isShrouded && viewerRole === 'attacker')
      ? 'FOG OF WAR — SCAN & PIVOT UPSTREAM GATEWAY'
      : `${seg.cidr}${seg.vlan ? ` · VLAN ${seg.vlan}` : ' · PUBLIC'} · GW ${seg.gateway}`;
    sctx.fillText(subBanner.slice(0, 44), 320, 96);

    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sc), transparent: true }));
    sign.position.set(cx, 10.5, cz - d / 2 + 1.5);
    sign.scale.set(22, 4.4, 1);
    group.add(sign);

    // 3D Fog-of-War Frosted Shroud Volume for hidden/unswept subnets
    if (isShrouded) {
      const shroudGeo = new THREE.BoxGeometry(w - 1, 7.2, d - 1);
      const shroudMat = new THREE.MeshStandardMaterial({
        color: viewerRole === 'defender' ? 0x0c4a6e : 0x1e293b,
        transparent: true,
        opacity: 0.42,
        roughness: 0.4,
      });
      const shroud = new THREE.Mesh(shroudGeo, shroudMat);
      shroud.position.set(cx, 3.6, cz);
      if (viewerRole === 'defender') {
        shroud.userData['huntSegmentId'] = seg.id;
        huntClickTargets.push(shroud);
      }
      group.add(shroud);

      const sEdges = new THREE.LineSegments(
        new THREE.EdgesGeometry(shroudGeo),
        new THREE.LineBasicMaterial({ color: viewerRole === 'defender' ? 0x38bdf8 : 0xf59e0b, transparent: true, opacity: 0.75 })
      );
      sEdges.position.copy(shroud.position);
      group.add(sEdges);

      const badge = makeSpriteLabel(
        viewerRole === 'defender' ? `CLICK TO HUNT ${seg.side}` : `LOCKED ${seg.side} FOG`,
        viewerRole === 'defender' ? 'Dark Telemetry · /hunt ' + seg.side.toLowerCase() : 'Recon & Pivot Upstream Gateway',
        viewerRole === 'defender' ? '#38bdf8' : '#f59e0b',
        isLight
      );
      badge.position.set(cx, 5.2, cz);
      badge.scale.set(15, 3.2, 1);
      group.add(badge);
    }
  }

  return { group, huntClickTargets };
}
