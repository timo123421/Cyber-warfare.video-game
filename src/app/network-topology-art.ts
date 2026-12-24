/**
 * Visio-Style 2D Enterprise Network Diagram Renderer (D3 + Technical Vector Hardware Art).
 *
 * Uses the exact same canonical Left-to-Right coordinates (position.x, position.z) as the
 * 3D Hardware Digital Twin so 2D Visio and 3D Datacenter views match 1:1.
 *
 * Features:
 * - Structured Visio Subnet Swimlanes: WAN / Public Internet -> Perimeter DMZ -> Internal LAN -> Restricted Vault
 * - Explicit WAN vs. LAN boundary walls, CIDR, VLAN, Gateway & Trust Level headers
 * - Multi-path drawn Visio-style SVG computers, servers, brick firewalls, routers, L3 switches,
 *   database drums, PLCs, SCADA HMIs, and WAN clouds
 * - Asymmetric Fog-of-War swimlane shrouds (Attacker locked subnets + Defender clickable Hunt zones)
 */

import * as d3 from 'd3';
import { NetworkLink, NetworkNode, NetworkSegment } from './simulation.service';

export const VISIO_SCALE_X = 16.5;
export const VISIO_SCALE_Y = 16.0;

export function toVisioXY(pos?: { x: number; y?: number; z?: number }, diag?: { x: number; y: number }): { x: number; y: number } {
  if (diag) {
    return { x: diag.x * VISIO_SCALE_X, y: diag.y * VISIO_SCALE_Y };
  }
  if (pos) {
    return { x: pos.x * VISIO_SCALE_X, y: (pos.z ?? 0) * VISIO_SCALE_Y };
  }
  return { x: 0, y: 0 };
}

export function segmentPalette(side: string, isLight: boolean): {
  stroke: string;
  headerBg: string;
  fill: string;
  badgeText: string;
  badgeBg: string;
  sideTag: string;
} {
  switch (side) {
    case 'WAN':
      return {
        stroke: isLight ? '#ea580c' : '#f97316',
        headerBg: isLight ? '#ffedd5' : 'rgba(124, 45, 18, 0.55)',
        fill: isLight ? 'rgba(255, 247, 237, 0.72)' : 'rgba(41, 18, 10, 0.28)',
        badgeText: isLight ? '#9a3412' : '#fdba74',
        badgeBg: isLight ? '#fed7aa' : 'rgba(154, 52, 18, 0.55)',
        sideTag: 'WAN SIDE · UNTRUSTED',
      };
    case 'DMZ':
      return {
        stroke: isLight ? '#d97706' : '#f59e0b',
        headerBg: isLight ? '#fef3c7' : 'rgba(120, 53, 15, 0.5)',
        fill: isLight ? 'rgba(255, 251, 235, 0.72)' : 'rgba(42, 26, 7, 0.28)',
        badgeText: isLight ? '#92400e' : '#fcd34d',
        badgeBg: isLight ? '#fde68a' : 'rgba(146, 64, 14, 0.5)',
        sideTag: 'PERIMETER DMZ',
      };
    case 'RESTRICTED':
      return {
        stroke: isLight ? '#9333ea' : '#d946ef',
        headerBg: isLight ? '#f3e8ff' : 'rgba(88, 28, 135, 0.5)',
        fill: isLight ? 'rgba(250, 245, 255, 0.72)' : 'rgba(38, 12, 56, 0.30)',
        badgeText: isLight ? '#6b21a8' : '#f0abfc',
        badgeBg: isLight ? '#e9d5ff' : 'rgba(107, 33, 168, 0.55)',
        sideTag: 'RESTRICTED CORE / VAULT',
      };
    default:
      return {
        stroke: isLight ? '#0284c7' : '#38bdf8',
        headerBg: isLight ? '#e0f2fe' : 'rgba(12, 74, 110, 0.52)',
        fill: isLight ? 'rgba(240, 249, 255, 0.72)' : 'rgba(8, 28, 48, 0.30)',
        badgeText: isLight ? '#075985' : '#7dd3fc',
        badgeBg: isLight ? '#bae6fd' : 'rgba(7, 89, 133, 0.55)',
        sideTag: 'INTERNAL LAN SIDE',
      };
  }
}

/**
 * Draw authentic multi-path Visio-style technical hardware icons centered at (0, 0)
 * inside the given SVG `<g>` group (approx 56x46 px footprint).
 */
export function appendVisioHardwareIcon(
  group: d3.Selection<SVGGElement, any, any, any>,
  node: NetworkNode,
  accent: string,
  isLight: boolean,
): void {
  const unscanned = node.fog_visibility === 'discovered';
  const chassisDark = isLight ? '#334155' : '#1e293b';
  const chassisMid = isLight ? '#475569' : '#334155';
  const chassisLight = isLight ? '#cbd5e1' : '#64748b';
  const screenBg = isLight ? '#0f172a' : '#020617';
  const isSwitch = node.type === 'router' && node.label.toLowerCase().includes('switch');

  const iconG = group.append('g')
    .attr('class', 'visio-icon')
    .attr('opacity', unscanned ? 0.65 : 1);

  if (unscanned) {
    // Unfingerprinted recon silhouette (dashed wireframe box + radar '?')
    iconG.append('rect')
      .attr('x', -24).attr('y', -20).attr('width', 48).attr('height', 40).attr('rx', 6)
      .attr('fill', isLight ? 'rgba(226,232,240,0.75)' : 'rgba(15,23,42,0.85)')
      .attr('stroke', '#f59e0b').attr('stroke-width', 2).attr('stroke-dasharray', '5,3');
    iconG.append('text')
      .attr('y', 2).attr('text-anchor', 'middle').attr('dominant-baseline', 'central')
      .attr('fill', '#fbbf24').attr('font-size', '18px').attr('font-weight', 'bold').attr('font-family', 'monospace')
      .text('?');
    return;
  }

  switch (node.type) {
    case 'attacker': {
      // WAN Cloud behind + Dark-Ops Laptop in front
      iconG.append('path')
        .attr('d', 'M -25 -4 C -29 -4 -31 -12 -24 -14 C -24 -22 -12 -25 -6 -19 C -2 -25 12 -24 14 -16 C 23 -17 28 -10 24 -4 Z')
        .attr('fill', isLight ? '#fed7aa' : 'rgba(249,115,22,0.22)')
        .attr('stroke', '#f97316').attr('stroke-width', 1.6);
      // Laptop screen
      iconG.append('rect')
        .attr('x', -16).attr('y', -9).attr('width', 32).attr('height', 20).attr('rx', 2.5)
        .attr('fill', screenBg).attr('stroke', '#22d3ee').attr('stroke-width', 1.8);
      // Terminal prompt on laptop screen
      iconG.append('text')
        .attr('x', -11).attr('y', 3).attr('fill', '#22c55e').attr('font-size', '9px').attr('font-family', 'monospace').attr('font-weight', 'bold')
        .text('>_C2');
      // Laptop keyboard base
      iconG.append('polygon')
        .attr('points', '-22,11 22,11 26,18 -26,18')
        .attr('fill', chassisMid).attr('stroke', '#22d3ee').attr('stroke-width', 1.2);
      break;
    }

    case 'firewall': {
      // Classic Visio Brick-Wall Security Barrier + 1U Rack NGFW Appliance
      iconG.append('rect')
        .attr('x', -24).attr('y', -20).attr('width', 48).attr('height', 28).attr('rx', 3)
        .attr('fill', isLight ? '#dc2626' : '#991b1b').attr('stroke', accent).attr('stroke-width', 1.8);
      // Horizontal mortar lines
      for (const y of [-13, -6, 1]) {
        iconG.append('line').attr('x1', -24).attr('y1', y).attr('x2', 24).attr('y2', y)
          .attr('stroke', isLight ? '#fecaca' : '#fca5a5').attr('stroke-width', 1).attr('opacity', 0.7);
      }
      // Vertical staggered brick joints
      for (const [x, y1, y2] of [[-8, -20, -13], [8, -20, -13], [-16, -13, -6], [0, -13, -6], [16, -13, -6], [-8, -6, 1], [8, -6, 1], [-16, 1, 8], [0, 1, 8], [16, 1, 8]]) {
        iconG.append('line').attr('x1', x).attr('y1', y1).attr('x2', x).attr('y2', y2)
          .attr('stroke', isLight ? '#fecaca' : '#fca5a5').attr('stroke-width', 1).attr('opacity', 0.7);
      }
      // 1U NGFW Rack Appliance base with port LEDs
      iconG.append('rect')
        .attr('x', -26).attr('y', 8).attr('width', 52).attr('height', 11).attr('rx', 2)
        .attr('fill', chassisDark).attr('stroke', accent).attr('stroke-width', 1.5);
      for (let i = 0; i < 6; i++) {
        iconG.append('rect').attr('x', -21 + i * 6).attr('y', 11).attr('width', 4).attr('height', 5)
          .attr('fill', i < 4 ? '#22c55e' : '#f59e0b').attr('rx', 0.6);
      }
      iconG.append('circle').attr('cx', 20).attr('cy', 13.5).attr('r', 2.2).attr('fill', '#38bdf8');
      break;
    }

    case 'router': {
      if (isSwitch) {
        // Visio L3 Managed Multi-Port Switch (3D isometric box + opposing arrows + RJ45 port row)
        iconG.append('polygon')
          .attr('points', '-22,-16 22,-16 28,-4 -28,-4')
          .attr('fill', isLight ? '#0284c7' : '#0c4a6e').attr('stroke', accent).attr('stroke-width', 1.5);
        // Switching arrows on top plane
        iconG.append('path')
          .attr('d', 'M -12 -12 L 10 -12 M 6 -15 L 11 -12 L 6 -9 M 12 -7 L -10 -7 M -6 -10 L -11 -7 L -6 -4')
          .attr('fill', 'none').attr('stroke', '#e0f2fe').attr('stroke-width', 1.5).attr('stroke-linecap', 'round');
        // Front 24-port faceplate
        iconG.append('rect')
          .attr('x', -28).attr('y', -4).attr('width', 56).attr('height', 19).attr('rx', 2)
          .attr('fill', chassisDark).attr('stroke', accent).attr('stroke-width', 1.6);
        for (let col = 0; col < 8; col++) {
          iconG.append('rect').attr('x', -24 + col * 5.8).attr('y', 0).attr('width', 4).attr('height', 4.5).attr('fill', '#0f172a').attr('stroke', '#64748b').attr('stroke-width', 0.7);
          iconG.append('rect').attr('x', -24 + col * 5.8).attr('y', 6.5).attr('width', 4).attr('height', 4.5).attr('fill', '#0f172a').attr('stroke', '#64748b').attr('stroke-width', 0.7);
          iconG.append('circle').attr('cx', -22 + col * 5.8).attr('cy', -1.8).attr('r', 1.1).attr('fill', col % 3 === 0 ? '#f59e0b' : '#22c55e');
        }
      } else {
        // Classic Cisco/Visio 3D Router Puck Cylinder with 4 Crossed Routing Arrows
        iconG.append('path')
          .attr('d', 'M -24 -4 L -24 10 A 24 10 0 0 0 24 10 L 24 -4 Z')
          .attr('fill', isLight ? '#0369a1' : '#0e4166').attr('stroke', accent).attr('stroke-width', 1.6);
        iconG.append('ellipse')
          .attr('cx', 0).attr('cy', -4).attr('rx', 24).attr('ry', 10)
          .attr('fill', isLight ? '#0ea5e9' : '#0284c7').attr('stroke', '#bae6fd').attr('stroke-width', 1.5);
        // 4 directional arrows on top disc
        iconG.append('path')
          .attr('d', 'M -14 -8 L -4 -5 M 14 -8 L 4 -5 M -14 0 L -4 -3 M 14 0 L 4 -3')
          .attr('stroke', '#ffffff').attr('stroke-width', 2).attr('stroke-linecap', 'round');
        iconG.append('circle').attr('cx', 0).attr('cy', -4).attr('r', 2.4).attr('fill', '#ffffff');
      }
      break;
    }

    case 'workstation':
    case 'kiosk': {
      // Drawn Visio Desktop Monitor + Mini-Tower PC + Keyboard
      // Mini-tower PC to the right
      iconG.append('rect')
        .attr('x', 13).attr('y', -13).attr('width', 13).attr('height', 28).attr('rx', 2)
        .attr('fill', chassisMid).attr('stroke', accent).attr('stroke-width', 1.3);
      iconG.append('line').attr('x1', 16).attr('y1', -8).attr('x2', 23).attr('y2', -8).attr('stroke', chassisLight).attr('stroke-width', 1.5);
      iconG.append('circle').attr('cx', 19.5).attr('cy', 8).attr('r', 1.8).attr('fill', '#22c55e');
      // Monitor outer bezel
      iconG.append('rect')
        .attr('x', -26).attr('y', -18).attr('width', 36).attr('height', 24).attr('rx', 3)
        .attr('fill', chassisDark).attr('stroke', accent).attr('stroke-width', 1.8);
      // Monitor screen
      iconG.append('rect')
        .attr('x', -23).attr('y', -15).attr('width', 30).attr('height', 18).attr('rx', 1)
        .attr('fill', screenBg);
      // UI window bars on screen
      iconG.append('rect').attr('x', -20).attr('y', -12).attr('width', 12).attr('height', 3).attr('fill', '#38bdf8').attr('opacity', 0.85);
      iconG.append('rect').attr('x', -20).attr('y', -7).attr('width', 22).attr('height', 2).attr('fill', '#94a3b8').attr('opacity', 0.7);
      iconG.append('rect').attr('x', -20).attr('y', -3).attr('width', 16).attr('height', 2).attr('fill', '#22c55e').attr('opacity', 0.8);
      // Stand & keyboard
      iconG.append('rect').attr('x', -11).attr('y', 6).attr('width', 6).attr('height', 5).attr('fill', chassisLight);
      iconG.append('polygon').attr('points', '-23,12 7,12 10,17 -26,17').attr('fill', chassisMid).attr('stroke', chassisLight).attr('stroke-width', 0.9);
      break;
    }

    case 'database': {
      // Classic Visio 3-Tier Stacked Cylinder Drum Storage Array
      const drumFill = node.mp_role === 'vault'
        ? (isLight ? '#a21caf' : '#581c87')
        : (isLight ? '#047857' : '#064e3b');
      iconG.append('path')
        .attr('d', 'M -20 -13 L -20 13 A 20 7 0 0 0 20 13 L 20 -13 Z')
        .attr('fill', drumFill).attr('stroke', accent).attr('stroke-width', 1.8);
      // Tier bands
      iconG.append('path').attr('d', 'M -20 -4 A 20 7 0 0 0 20 -4').attr('fill', 'none').attr('stroke', accent).attr('stroke-width', 1.3);
      iconG.append('path').attr('d', 'M -20 5 A 20 7 0 0 0 20 5').attr('fill', 'none').attr('stroke', accent).attr('stroke-width', 1.3);
      // Top cap ellipse
      iconG.append('ellipse')
        .attr('cx', 0).attr('cy', -13).attr('rx', 20).attr('ry', 7)
        .attr('fill', isLight ? '#f5d0fe' : '#1e1b4b').attr('stroke', accent).attr('stroke-width', 1.8);
      // LED activity dots
      for (const y of [-1, 8]) {
        iconG.append('circle').attr('cx', -11).attr('cy', y).attr('r', 1.6).attr('fill', '#22c55e');
        iconG.append('circle').attr('cx', -5).attr('cy', y).attr('r', 1.6).attr('fill', '#38bdf8');
      }
      if (node.mp_role === 'vault') {
        iconG.append('rect').attr('x', 5).attr('y', -3).attr('width', 10).attr('height', 8).attr('rx', 1.5).attr('fill', '#facc15');
        iconG.append('path').attr('d', 'M 7 -3 L 7 -6 A 3 3 0 0 1 13 -6 L 13 -3').attr('fill', 'none').attr('stroke', '#facc15').attr('stroke-width', 1.6);
      }
      break;
    }

    case 'domain-controller':
    case 'server': {
      // Drawn Visio 3-Blade Enterprise Rack Server Chassis (+ AD Key badge on Domain Controller)
      iconG.append('rect')
        .attr('x', -19).attr('y', -21).attr('width', 38).attr('height', 40).attr('rx', 3)
        .attr('fill', chassisDark).attr('stroke', accent).attr('stroke-width', 1.8);
      for (let b = 0; b < 3; b++) {
        const by = -17 + b * 12;
        iconG.append('rect')
          .attr('x', -15).attr('y', by).attr('width', 30).attr('height', 9).attr('rx', 1.5)
          .attr('fill', chassisMid).attr('stroke', '#475569').attr('stroke-width', 0.9);
        // Drive bay slots
        for (let d = 0; d < 3; d++) {
          iconG.append('rect').attr('x', -12 + d * 6).attr('y', by + 2.2).attr('width', 4.5).attr('height', 4.5).attr('fill', '#0f172a');
        }
        // Status LEDs
        iconG.append('circle').attr('cx', 9).attr('cy', by + 4.5).attr('r', 1.5).attr('fill', '#22c55e');
        iconG.append('circle').attr('cx', 13).attr('cy', by + 4.5).attr('r', 1.5).attr('fill', accent);
      }
      if (node.type === 'domain-controller') {
        iconG.append('circle').attr('cx', 17).attr('cy', -17).attr('r', 6.5).attr('fill', '#f59e0b').attr('stroke', '#0f172a').attr('stroke-width', 1.2);
        iconG.append('text').attr('x', 17).attr('y', -14).attr('text-anchor', 'middle').attr('fill', '#0f172a').attr('font-size', '8px').attr('font-weight', 'bold').attr('font-family', 'monospace').text('AD');
      }
      break;
    }

    case 'plc':
    case 'scada':
    case 'iot-sensor':
    case 'atm':
    default: {
      // Industrial OT/PLC/SCADA Control Cabinet with caution stripe + HMI screen + terminal pins
      iconG.append('rect')
        .attr('x', -21).attr('y', -19).attr('width', 42).attr('height', 36).attr('rx', 3)
        .attr('fill', chassisMid).attr('stroke', accent).attr('stroke-width', 1.8);
      // Hazard industrial accent bar
      iconG.append('rect').attr('x', -21).attr('y', -19).attr('width', 42).attr('height', 6).attr('rx', 2).attr('fill', '#eab308');
      // HMI readout screen
      iconG.append('rect').attr('x', -16).attr('y', -9).attr('width', 32).attr('height', 15).attr('rx', 1.5).attr('fill', '#052e16').attr('stroke', '#22c55e').attr('stroke-width', 1);
      iconG.append('path').attr('d', 'M -13 1 L -6 -4 L 0 2 L 6 -5 L 13 -1').attr('fill', 'none').attr('stroke', '#4ade80').attr('stroke-width', 1.5);
      // Green terminal block pins along bottom
      for (let p = 0; p < 6; p++) {
        iconG.append('rect').attr('x', -16 + p * 5.8).attr('y', 10).attr('width', 3.5).attr('height', 4.5).attr('fill', '#22c55e');
      }
      break;
    }
  }
}

export interface VisioRenderOptions {
  svg: d3.Selection<SVGSVGElement, unknown, null, undefined>;
  g: d3.Selection<SVGGElement, unknown, null, undefined>;
  zoomBehavior: d3.ZoomBehavior<SVGSVGElement, unknown>;
  nodes: NetworkNode[];
  links: NetworkLink[];
  segments: NetworkSegment[];
  viewerRole: 'attacker' | 'defender' | 'full';
  selectedNodeId: string | null;
  isLight: boolean;
  fitViewport: boolean;
  onSelectNode: (nodeId: string | null) => void;
  onHuntSegment: (segmentId: string) => void;
}

export function renderVisioDiagram2D(opts: VisioRenderOptions): Map<string, { x: number; y: number }> {
  const {
    svg, g, zoomBehavior, nodes, links, segments, viewerRole,
    selectedNodeId, isLight, fitViewport, onSelectNode, onHuntSegment,
  } = opts;

  g.selectAll('*').remove();
  const posMap = new Map<string, { x: number; y: number }>();

  // ── 1. DRAW VISIO SUBNET SWIMLANES & WAN/LAN SECURITY BOUNDARIES ──
  const swimLayer = g.append('g').attr('class', 'visio-swimlanes');
  let minBoundX = Infinity;
  let maxBoundX = -Infinity;
  let minBoundY = Infinity;
  let maxBoundY = -Infinity;

  const trackBounds = (x1: number, x2: number, y1: number, y2: number) => {
    if (x1 < minBoundX) minBoundX = x1;
    if (x2 > maxBoundX) maxBoundX = x2;
    if (y1 < minBoundY) minBoundY = y1;
    if (y2 > maxBoundY) maxBoundY = y2;
  };

  segments.forEach((seg, idx) => {
    const pal = segmentPalette(seg.side, isLight);
    const sx1 = seg.x_min * VISIO_SCALE_X - 36;
    const sx2 = seg.x_max * VISIO_SCALE_X + 36;
    const sy1 = (seg.z_min ?? -18) * VISIO_SCALE_Y - 70;
    const sy2 = (seg.z_max ?? 18) * VISIO_SCALE_Y + 60;
    const sw = sx2 - sx1;
    const sh = sy2 - sy1;
    trackBounds(sx1, sx2, sy1, sy2);

    const sg = swimLayer.append('g');
    const isShrouded = !!seg.is_shrouded;

    // Outer Visio Subnet Box
    sg.append('rect')
      .attr('x', sx1).attr('y', sy1).attr('width', sw).attr('height', sh).attr('rx', 14)
      .attr('fill', isShrouded ? (isLight ? 'rgba(226,232,240,0.88)' : 'rgba(9,13,24,0.86)') : pal.fill)
      .attr('stroke', isShrouded ? (viewerRole === 'defender' ? '#38bdf8' : '#475569') : pal.stroke)
      .attr('stroke-width', isShrouded ? 1.8 : 2)
      .attr('stroke-dasharray', isShrouded ? '8,5' : 'none');

    // Top Visio Header Strip inside Subnet Box
    sg.append('rect')
      .attr('x', sx1).attr('y', sy1).attr('width', sw).attr('height', 54).attr('rx', 14)
      .attr('fill', isShrouded ? (isLight ? '#cbd5e1' : 'rgba(15,23,42,0.95)') : pal.headerBg);
    sg.append('line')
      .attr('x1', sx1).attr('y1', sy1 + 54).attr('x2', sx2).attr('y2', sy1 + 54)
      .attr('stroke', isShrouded ? '#334155' : pal.stroke).attr('stroke-width', 1.2).attr('opacity', 0.7);

    // Side Tag Badge (WAN SIDE / PERIMETER DMZ / INTERNAL LAN / RESTRICTED CORE)
    sg.append('rect')
      .attr('x', sx1 + 12).attr('y', sy1 + 8).attr('width', Math.min(sw - 24, 178)).attr('height', 16).attr('rx', 4)
      .attr('fill', pal.badgeBg);
    sg.append('text')
      .attr('x', sx1 + 18).attr('y', sy1 + 19.5)
      .attr('fill', pal.badgeText).attr('font-size', '9.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
      .text(pal.sideTag);

    // Subnet Name
    const segTitle = (isShrouded && viewerRole === 'attacker')
      ? `UNMAPPED ${seg.side} SEGMENT`
      : seg.name.toUpperCase();
    sg.append('text')
      .attr('x', sx1 + 12).attr('y', sy1 + 37)
      .attr('fill', isLight ? '#0f172a' : '#f8fafc').attr('font-size', '11.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
      .text(segTitle.length > 30 ? segTitle.slice(0, 29) + '…' : segTitle);

    // CIDR + VLAN + Gateway line
    const netMeta = (isShrouded && viewerRole === 'attacker')
      ? 'CIDR: ???.???.???.0/24 · RECON REQUIRED'
      : `${seg.cidr}${seg.vlan ? ` · VLAN ${seg.vlan}` : ' · PUBLIC'} · GW ${seg.gateway}`;
    sg.append('text')
      .attr('x', sx1 + 12).attr('y', sy1 + 49)
      .attr('fill', isLight ? '#334155' : '#94a3b8').attr('font-size', '9.5px').attr('font-family', 'monospace')
      .text(netMeta);

    // Shrouded Fog-of-War Interactive Overlay inside Swimlane
    if (isShrouded) {
      const cx = (sx1 + sx2) / 2;
      const cy = sy1 + 54 + (sh - 54) / 2;
      if (viewerRole === 'defender') {
        const huntBtn = sg.append('g')
          .style('cursor', 'pointer')
          .on('click', (ev: MouseEvent) => {
            ev.stopPropagation();
            onHuntSegment(seg.id);
          });
        huntBtn.append('rect')
          .attr('x', cx - 122).attr('y', cy - 52).attr('width', 244).attr('height', 104).attr('rx', 12)
          .attr('fill', isLight ? 'rgba(224,242,254,0.95)' : 'rgba(8,47,73,0.88)')
          .attr('stroke', '#38bdf8').attr('stroke-width', 2);
        huntBtn.append('text')
          .attr('x', cx).attr('y', cy - 22).attr('text-anchor', 'middle')
          .attr('fill', '#38bdf8').attr('font-size', '12px').attr('font-weight', 'bold').attr('font-family', 'monospace')
          .text('DARK TELEMETRY ZONE');
        huntBtn.append('text')
          .attr('x', cx).attr('y', cy - 4).attr('text-anchor', 'middle')
          .attr('fill', isLight ? '#334155' : '#cbd5e1').attr('font-size', '10px').attr('font-family', 'monospace')
          .text('No sensors active · Threats hidden');
        huntBtn.append('rect')
          .attr('x', cx - 98).attr('y', cy + 12).attr('width', 196).attr('height', 28).attr('rx', 7)
          .attr('fill', '#0284c7').attr('stroke', '#7dd3fc').attr('stroke-width', 1.2);
        huntBtn.append('text')
          .attr('x', cx).attr('y', cy + 30).attr('text-anchor', 'middle')
          .attr('fill', '#ffffff').attr('font-size', '11px').attr('font-weight', 'bold').attr('font-family', 'monospace')
          .text(`HUNT ${seg.side} SUBNET`);
      } else {
        sg.append('rect')
          .attr('x', cx - 122).attr('y', cy - 42).attr('width', 244).attr('height', 84).attr('rx', 12)
          .attr('fill', isLight ? 'rgba(241,245,249,0.95)' : 'rgba(15,23,42,0.92)')
          .attr('stroke', '#64748b').attr('stroke-width', 1.5).attr('stroke-dasharray', '4,4');
        sg.append('text')
          .attr('x', cx).attr('y', cy - 12).attr('text-anchor', 'middle')
          .attr('fill', '#f59e0b').attr('font-size', '12px').attr('font-weight', 'bold').attr('font-family', 'monospace')
          .text('FOG OF WAR — HIDDEN');
        sg.append('text')
          .attr('x', cx).attr('y', cy + 8).attr('text-anchor', 'middle')
          .attr('fill', '#94a3b8').attr('font-size', '9.5px').attr('font-family', 'monospace')
          .text('Run /sniffer & breach upstream');
        sg.append('text')
          .attr('x', cx).attr('y', cy + 23).attr('text-anchor', 'middle')
          .attr('fill', '#94a3b8').attr('font-size', '9.5px').attr('font-family', 'monospace')
          .text('gateway to pivot into this zone');
      }
    }

    // Vertical WAN / DMZ / LAN Security Boundary Divider between adjacent segments
    if (seg.boundary_label && idx < segments.length - 1) {
      const nextSeg = segments[idx + 1];
      const bx = (sx2 + (nextSeg.x_min * VISIO_SCALE_X - 36)) / 2;
      sg.append('line')
        .attr('x1', bx).attr('y1', sy1 + 10).attr('x2', bx).attr('y2', sy2 - 10)
        .attr('stroke', seg.side === 'WAN' ? '#f97316' : '#38bdf8')
        .attr('stroke-width', 2).attr('stroke-dasharray', '6,6').attr('opacity', 0.65);
      sg.append('rect')
        .attr('x', bx - 72).attr('y', sy1 - 24).attr('width', 144).attr('height', 18).attr('rx', 5)
        .attr('fill', isLight ? '#0f172a' : '#020617')
        .attr('stroke', seg.side === 'WAN' ? '#f97316' : '#38bdf8').attr('stroke-width', 1.2);
      sg.append('text')
        .attr('x', bx).attr('y', sy1 - 12).attr('text-anchor', 'middle')
        .attr('fill', seg.side === 'WAN' ? '#fdba74' : '#7dd3fc')
        .attr('font-size', '9px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text(seg.boundary_label);
    }
  });

  // Compute canonical Visio (x, y) for every visible node
  for (const n of nodes) {
    const pt = toVisioXY(n.position, n.diagram_pos);
    posMap.set(n.id, pt);
    trackBounds(pt.x - 80, pt.x + 80, pt.y - 60, pt.y + 70);
  }

  // ── 2. DRAW VISIO NETWORK CABLES & PROTOCOL CALLOUTS ──
  const linkLayer = g.append('g').attr('class', 'visio-links');
  for (const lk of links) {
    const srcId = typeof lk.source === 'string' ? lk.source : (lk.source as any).id;
    const dstId = typeof lk.target === 'string' ? lk.target : (lk.target as any).id;
    const p1 = posMap.get(srcId);
    const p2 = posMap.get(dstId);
    if (!p1 || !p2) continue;

    const strokeColor = lk.type === 'c2' ? '#f97316'
      : lk.type === 'mtls' ? '#22d3ee'
      : lk.type === 'smb' ? '#818cf8'
      : lk.type === 'http' ? '#38bdf8'
      : lk.type === 'data' ? '#eab308'
      : '#64748b';

    // Crisp Visio smooth orthogonal-bezier cable
    const midX = (p1.x + p2.x) / 2;
    const pathD = `M ${p1.x} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x} ${p2.y}`;

    linkLayer.append('path')
      .attr('d', pathD)
      .attr('fill', 'none')
      .attr('stroke', strokeColor)
      .attr('stroke-width', lk.boundary_crossing ? 2.6 : 1.9)
      .attr('stroke-opacity', isLight ? 0.85 : 0.72)
      .attr('stroke-dasharray', lk.type === 'c2' ? '6,4' : 'none');

    // Protocol label pill on boundary crossings & major trunks
    if (lk.protocol_label && (lk.boundary_crossing || lk.type === 'c2')) {
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2 - 8;
      const txt = lk.protocol_label;
      const pw = Math.max(54, txt.length * 5.6 + 10);
      linkLayer.append('rect')
        .attr('x', mx - pw / 2).attr('y', my - 8).attr('width', pw).attr('height', 15).attr('rx', 4)
        .attr('fill', isLight ? '#ffffff' : '#020617')
        .attr('stroke', strokeColor).attr('stroke-width', 1);
      linkLayer.append('text')
        .attr('x', mx).attr('y', my + 2.5).attr('text-anchor', 'middle')
        .attr('fill', isLight ? '#0f172a' : strokeColor)
        .attr('font-size', '8.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text(txt);
    }
  }

  // ── 3. DRAW VISIO HARDWARE NODES & ENGINEERING CALLOUT PLATES ──
  const nodeLayer = g.append('g').attr('class', 'visio-nodes');

  const nodeAccent = (n: NetworkNode): string => {
    if (n.status === 'infected' || n.threat_detected) return '#f43f5e';
    if (n.status === 'monitored') return '#38bdf8';
    if (n.fog_visibility === 'discovered') return '#f59e0b';
    if (n.mp_role === 'vault') return '#d946ef';
    if (n.mp_role === 'financial') return '#eab308';
    if (n.mp_role === 'data') return '#10b981';
    if (n.network_side === 'WAN') return '#f97316';
    return '#38bdf8';
  };

  for (const n of nodes) {
    const pt = posMap.get(n.id);
    if (!pt) continue;
    const accent = nodeAccent(n);
    const isSel = selectedNodeId === n.id;

    const ng = nodeLayer.append('g')
      .attr('transform', `translate(${pt.x}, ${pt.y})`)
      .style('cursor', 'pointer')
      .on('click', (ev: MouseEvent) => {
        ev.stopPropagation();
        onSelectNode(n.id);
      });

    ng.append('title').text(
      `${n.mp_code ? `[${n.mp_code}] ` : ''}${n.label} (${n.id}) · ${n.network_side ?? 'LAN'} · IP: ${n.ip ?? '?'}${n.wan_ip ? ` · WAN: ${n.wan_ip}` : ''}`
    );

    // Selection / Infection / Pivot Halo
    if (isSel || n.status === 'infected' || n.is_pivot) {
      ng.append('rect')
        .attr('x', -34).attr('y', -28).attr('width', 68).attr('height', 56).attr('rx', 10)
        .attr('fill', n.status === 'infected' ? 'rgba(244,63,94,0.14)' : 'rgba(34,211,238,0.09)')
        .attr('stroke', isSel ? '#ffffff' : (n.status === 'infected' ? '#f43f5e' : '#22d3ee'))
        .attr('stroke-width', isSel ? 2.6 : 1.8)
        .attr('stroke-dasharray', n.is_pivot && !isSel ? '5,3' : 'none')
        .attr('class', n.status === 'infected' ? 'animate-pulse' : '');
    }

    // Drawn Visio Hardware Illustration
    appendVisioHardwareIcon(ng, n, accent, isLight);

    // Top-right ICE / Alert badge
    if (n.ice && n.ice.hp > 0) {
      const iceLabel = n.ice.concealed ? '? ICE' : `🛡 ${n.ice.hp}`;
      ng.append('rect')
        .attr('x', 12).attr('y', -27).attr('width', 36).attr('height', 13).attr('rx', 4)
        .attr('fill', n.ice.concealed ? '#78350f' : '#881337')
        .attr('stroke', n.ice.concealed ? '#f59e0b' : '#fb7185').attr('stroke-width', 1);
      ng.append('text')
        .attr('x', 30).attr('y', -18).attr('text-anchor', 'middle')
        .attr('fill', n.ice.concealed ? '#fde68a' : '#fecdd3')
        .attr('font-size', '8.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text(iceLabel);
    }

    // Operator / Kraken / Infected Threat Tag above device
    if (n.kraken_here) {
      ng.append('text')
        .attr('y', -31).attr('text-anchor', 'middle')
        .attr('fill', '#f43f5e').attr('font-size', '9.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text('☠ KRAKEN DAEMON');
    } else if (n.operators_here && n.operators_here.length > 0) {
      ng.append('text')
        .attr('y', -31).attr('text-anchor', 'middle')
        .attr('fill', '#22d3ee').attr('font-size', '9.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text('▸ ' + n.operators_here.map(o => o.callsign).join(', '));
    } else if (n.status === 'infected') {
      ng.append('text')
        .attr('y', -31).attr('text-anchor', 'middle')
        .attr('fill', '#fb7185').attr('font-size', '9px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text(viewerRole === 'defender' ? '⚠ IMPLANT DETECTED' : '★ PIVOT FOOTHOLD');
    }

    // Visio Technical Callout Plate (Name + IP/WAN + Role/Loot)
    const shortName = n.label.length > 18 ? n.label.slice(0, 17) + '…' : n.label;
    const titleStr = n.mp_code ? `[${n.mp_code}] ${shortName}` : shortName;
    const ipStr = n.wan_ip && n.network_side === 'DMZ'
      ? `WAN ${n.wan_ip} ⇄ ${n.ip}`
      : (n.ip ? `${n.ip}${n.vlan ? ` · V${n.vlan}` : ''}` : '');

    const plateW = Math.max(96, Math.max(titleStr.length * 6.0, ipStr.length * 5.2) + 14);
    ng.append('rect')
      .attr('x', -plateW / 2).attr('y', 23).attr('width', plateW).attr('height', 31).attr('rx', 5)
      .attr('fill', isLight ? 'rgba(255,255,255,0.94)' : 'rgba(2,6,23,0.92)')
      .attr('stroke', isSel ? '#ffffff' : accent).attr('stroke-width', isSel ? 1.5 : 0.9);

    ng.append('text')
      .attr('y', 34).attr('text-anchor', 'middle')
      .attr('fill', isLight ? '#0f172a' : '#f8fafc')
      .attr('font-size', '9.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
      .text(titleStr);

    ng.append('text')
      .attr('y', 45).attr('text-anchor', 'middle')
      .attr('fill', n.fog_visibility === 'discovered' ? '#fbbf24' : (isLight ? '#334155' : '#94a3b8'))
      .attr('font-size', '8.2px').attr('font-family', 'monospace')
      .text(n.fog_visibility === 'discovered' ? `${ipStr || 'PERIMETER'} · RUN /SNIFFER` : ipStr);

    // Optional Credits / Cipher / Data strip below plate
    const metaBits: string[] = [];
    if ((n.credits_pool ?? 0) > 0) metaBits.push(`⚡${n.credits_pool}`);
    if ((n.cipher_lock ?? 0) > 0) metaBits.push(`🔒${n.cipher_lock}%`);
    if (n.data_payload && !n.data_extracted) metaBits.push('DATA');
    if (metaBits.length > 0 && n.fog_visibility !== 'discovered') {
      ng.append('text')
        .attr('y', 63).attr('text-anchor', 'middle')
        .attr('fill', '#facc15').attr('font-size', '8.5px').attr('font-weight', 'bold').attr('font-family', 'monospace')
        .text(metaBits.join(' · '));
    }
  }

  svg.on('click', () => onSelectNode(null));

  // Auto-fit entire Visio network topology cleanly into viewport
  if (fitViewport && isFinite(minBoundX) && isFinite(maxBoundX)) {
    const svgEl = svg.node();
    const w = svgEl?.clientWidth || 800;
    const h = svgEl?.clientHeight || 500;
    const padL = 24;
    const padR = 24;
    const padT = 58;
    const padB = 46;
    const availW = Math.max(120, w - padL - padR);
    const availH = Math.max(120, h - padT - padB);
    const spanX = Math.max(180, maxBoundX - minBoundX);
    const spanY = Math.max(180, maxBoundY - minBoundY);
    const scale = Math.max(0.28, Math.min(1.05, Math.min(availW / spanX, availH / spanY)));
    const cx = (minBoundX + maxBoundX) / 2;
    const cy = (minBoundY + maxBoundY) / 2;
    const tx = padL + availW / 2 - cx * scale;
    const ty = padT + availH / 2 - cy * scale;
    svg.call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }

  return posMap;
}
