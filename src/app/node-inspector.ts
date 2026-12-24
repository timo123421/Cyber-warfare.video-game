import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SimulationService } from './simulation.service';
import { CyberdeckService } from './cyberdeck.service';
import { SoundService } from './sound.service';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-node-inspector',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    @if (node(); as n) {
      <div class="absolute top-2.5 right-2.5 z-30 w-72 max-h-[calc(100%-1.25rem)] flex flex-col bg-zinc-950/95 backdrop-blur border border-cyan-800/70 rounded-2xl shadow-[0_0_28px_rgba(6,182,212,0.2)] overflow-hidden font-mono">
        <!-- Header -->
        <div class="px-3.5 py-2 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/80 shrink-0">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              @if (n.mp_code) {
                <span class="px-1.5 py-0.2 rounded bg-cyan-950 border border-cyan-600/60 text-cyan-300 text-[10px] font-bold">
                  {{ n.mp_code }}
                </span>
              }
              <h3 class="text-xs font-bold text-white uppercase tracking-wider truncate">{{ n.label }}</h3>
            </div>
            <p class="text-[10px] text-zinc-500">{{ n.id }} · {{ (n.mp_role || n.type) | uppercase }}</p>
          </div>
          <button (click)="close()" class="text-zinc-500 hover:text-white transition">
            <mat-icon class="scale-75">close</mat-icon>
          </button>
        </div>

        <div class="p-3 space-y-2.5 text-xs text-zinc-300 flex-1 min-h-0 overflow-y-auto">
          <!-- Network Side & Engineering Context Banner -->
          <div class="rounded-lg px-2.5 py-1.5 bg-zinc-900 border border-zinc-800 flex items-center justify-between text-[10px]">
            <span class="font-bold uppercase tracking-wider"
                  [class]="n.network_side === 'WAN' ? 'text-orange-400' : n.network_side === 'DMZ' ? 'text-amber-300' : n.network_side === 'RESTRICTED' ? 'text-fuchsia-300' : 'text-sky-300'">
              {{ n.network_side || 'LAN' }} SIDE
            </span>
            <span class="text-zinc-400">{{ n.subnet || '10.20.20.0/24' }}{{ n.vlan ? ' · VLAN ' + n.vlan : '' }}</span>
          </div>

          @if (n.fog_visibility === 'discovered') {
            <div class="rounded-xl p-2.5 bg-amber-950/50 border border-amber-500/70 text-amber-200 text-[11px] space-y-1">
              <div class="font-bold">⚠ UNSCANNED CONTACT</div>
              <p class="text-[10px] text-amber-200/80">OS, ports, CVEs, and internal neighbors behind this gateway are hidden. Run <b>Sniffer</b> below to fingerprint &amp; discover deeper systems!</p>
            </div>
          }

          <!-- Midnight Protocol Tactical Status Strip -->
          <div class="grid grid-cols-3 gap-1.5 text-center">
            <div class="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5">
              <div class="text-[9px] text-zinc-500 uppercase">Credits</div>
              <div class="text-amber-300 font-bold">⚡ {{ n.credits_pool ?? 0 }}</div>
            </div>
            <div class="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5">
              <div class="text-[9px] text-zinc-500 uppercase">Cipher</div>
              <div [class]="(n.cipher_lock ?? 0) > 0 ? 'text-fuchsia-400 font-bold' : 'text-emerald-400 font-bold'">
                {{ (n.cipher_lock ?? 0) > 0 ? n.cipher_lock + '%' : 'OPEN' }}
              </div>
            </div>
            <div class="bg-zinc-900 border border-zinc-800 rounded-lg p-1.5">
              <div class="text-[9px] text-zinc-500 uppercase">Payload</div>
              <div [class]="n.data_extracted ? 'text-emerald-400 font-bold' : n.data_payload ? 'text-cyan-300 font-bold' : 'text-zinc-600'">
                {{ n.data_extracted ? 'EXTRACTED' : n.data_payload ? 'DATA' : 'NONE' }}
              </div>
            </div>
          </div>

          <!-- ICE Defense Readout -->
          @if (n.ice && n.ice.hp > 0) {
            <div class="rounded-xl p-2.5 border"
                 [class]="n.ice.concealed ? 'bg-amber-950/40 border-amber-600/60' : 'bg-rose-950/50 border-rose-600/60'">
              <div class="flex items-center justify-between text-[11px] font-bold">
                <span [class]="n.ice.concealed ? 'text-amber-300' : 'text-rose-300'">
                  {{ n.ice.concealed ? '⚠ CONCEALED ICE (?)' : '🛡 ICE: ' + n.ice.type.replace('_', ' ').toUpperCase() }}
                </span>
                @if (!n.ice.concealed) {
                  <span class="text-rose-200">{{ n.ice.hp }}/{{ n.ice.max_hp }} HP</span>
                }
              </div>
              @if (n.ice.concealed) {
                <p class="text-[10px] text-amber-200/80 mt-1">Run /sniffer to identify trap before moving in!</p>
              } @else {
                <div class="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden mt-1.5">
                  <div class="h-full bg-rose-500 transition-all" [style.width.%]="(n.ice.hp / n.ice.max_hp) * 100"></div>
                </div>
              }
            </div>
          }

          @if (n.kraken_here) {
            <div class="rounded-lg p-2 bg-red-950/80 border border-red-500 text-red-200 text-[11px] font-bold animate-pulse">
              ☠ KRAKEN HUNTER DAEMON HERE — Stun with /dagger!
            </div>
          }

          <!-- 1-Click Role-Aware Program Quick-Cast -->
          @if (deckSvc.activeMatchId()) {
            <div class="space-y-1.5">
              <div class="text-[10px] text-cyan-400 uppercase tracking-wider font-bold">
                {{ isDefender() ? 'Defensive Hunt & Eradicate' : 'Offensive Recon & Pivot' }} On {{ n.id }}
              </div>
              @if (isDefender()) {
                <div class="grid grid-cols-3 gap-1.5">
                  <button (click)="quickCast('/hunt', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-sky-950/80 hover:bg-sky-800 border border-sky-600/70 text-[10px] font-bold text-sky-200 transition disabled:opacity-40">
                    🔍 Hunt
                  </button>
                  <button (click)="quickCast('/eradicate', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-rose-950/80 hover:bg-rose-800 border border-rose-500/70 text-[10px] font-bold text-rose-200 transition disabled:opacity-40">
                    🧼 Eradicate
                  </button>
                  <button (click)="quickCast('/gatekeeper', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-blue-950/80 hover:bg-blue-800 border border-blue-500/70 text-[10px] font-bold text-blue-200 transition disabled:opacity-40">
                    🛡 Harden
                  </button>
                </div>
              } @else {
                <div class="grid grid-cols-3 gap-1.5">
                  <button (click)="quickCast('/sniffer', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-sky-950/80 hover:bg-sky-800 border border-sky-500/70 text-[10px] font-bold text-sky-200 transition disabled:opacity-40">
                    ◎ Recon
                  </button>
                  <button (click)="quickCast('/dagger', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-rose-950/80 hover:bg-rose-800 border border-rose-500/70 text-[10px] font-bold text-rose-200 transition disabled:opacity-40">
                    ⚡ Breach
                  </button>
                  <button (click)="quickCast('/move', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-zinc-800 hover:bg-cyan-900/70 border border-zinc-700 hover:border-cyan-500 text-[10px] font-bold text-cyan-200 transition disabled:opacity-40">
                    ➜ Pivot
                  </button>
                  <button (click)="quickCast('/leech', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-zinc-800 hover:bg-amber-900/70 border border-zinc-700 hover:border-amber-500 text-[10px] font-bold text-amber-200 transition disabled:opacity-40">
                    ₿ Leech
                  </button>
                  <button (click)="quickCast('/rainbow', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-zinc-800 hover:bg-fuchsia-900/70 border border-zinc-700 hover:border-fuchsia-500 text-[10px] font-bold text-fuchsia-200 transition disabled:opacity-40">
                    🔑 Crack
                  </button>
                  <button (click)="quickCast('/tunnel', n.id)" [disabled]="acting()"
                          class="py-1.5 px-1.5 rounded bg-zinc-800 hover:bg-indigo-900/70 border border-zinc-700 hover:border-indigo-500 text-[10px] font-bold text-indigo-200 transition disabled:opacity-40">
                    ⇄ Tunnel
                  </button>
                </div>
              }
              @if (feedback()) {
                <p class="text-[10px] text-cyan-300 bg-zinc-900 border border-zinc-800 rounded px-2 py-1">{{ feedback() }}</p>
              }
            </div>
          }

          <!-- Host Interfaces & Network Engineering Metadata -->
          @if (n.interfaces && n.interfaces.length > 0) {
            <div class="pt-1 border-t border-zinc-800/80 space-y-1">
              <div class="text-[9px] text-zinc-500 uppercase tracking-wider">Network Interfaces (NICs)</div>
              @for (iface of n.interfaces; track iface) {
                <div class="text-[10px] text-cyan-300/90 bg-zinc-900/80 border border-zinc-800 rounded px-2 py-0.5 truncate">{{ iface }}</div>
              }
            </div>
          }

          <div class="grid grid-cols-2 gap-1.5 text-[11px] pt-1 border-t border-zinc-800/80 text-zinc-400">
            <div><span class="text-zinc-600">Zone:</span> {{ n.building || 'Core' }}</div>
            <div><span class="text-zinc-600">State:</span> {{ n.status }}</div>
            <div><span class="text-zinc-600">IP:</span> {{ n.ip || '10.0.x.x' }}</div>
            <div><span class="text-zinc-600">GW:</span> {{ n.gateway || '—' }}</div>
            <div class="col-span-2"><span class="text-zinc-600">OS:</span> {{ n.os || 'Linux' }}</div>
          </div>

          @if (n.ports && n.ports.length > 0) {
            <div class="text-[11px]">
              <span class="text-zinc-600">Ports:</span>
              <span class="text-zinc-300 ml-1">{{ n.ports.join(', ') }}</span>
            </div>
          }

          @if (n.cves && n.cves.length > 0) {
            <div>
              <span class="text-zinc-600 text-[10px] uppercase">CVEs:</span>
              <div class="flex flex-wrap gap-1 mt-1">
                @for (cve of n.cves; track cve) {
                  <span class="px-1.5 py-0.5 bg-red-950/60 text-red-400 border border-red-800/60 rounded text-[10px]">{{ cve }}</span>
                }
              </div>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class NodeInspectorComponent {
  private simService = inject(SimulationService);
  deckSvc = inject(CyberdeckService);
  private sound = inject(SoundService);

  node = this.simService.selectedNode;
  acting = signal(false);
  feedback = signal('');

  isDefender(): boolean {
    return this.simService.fogMeta()?.viewer_role === 'defender';
  }

  close() {
    this.simService.selectedNodeId.set(null);
    this.feedback.set('');
  }

  async quickCast(cmdPrefix: string, nodeId: string) {
    const mid = this.deckSvc.activeMatchId();
    if (!mid || this.acting()) return;
    this.acting.set(true);
    this.feedback.set('');
    try {
      const res = await this.deckSvc.executeCommand(mid, `${cmdPrefix} ${nodeId}`, nodeId, 'inspector');
      this.sound.playSfx(res.sfx);
      this.feedback.set(res.summary ?? 'Executed');
      if (res.source_node_id && res.target_node_id && res.source_node_id !== res.target_node_id) {
        this.simService.triggerPacketFlow(res.source_node_id, res.target_node_id, res.flow_type || 'scan', cmdPrefix, res.flow_status || 'allowed');
      }
      if (res.level) {
        this.simService.applyGeneratedLevel(res.level);
      } else if (res.netrun_state?.level) {
        this.simService.applyGeneratedLevel(res.netrun_state.level);
      }
    } catch (e: any) {
      this.sound.playError();
      this.feedback.set(e?.error?.detail ?? 'Action failed');
    } finally {
      this.acting.set(false);
    }
  }
}
