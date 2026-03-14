import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SimulationService } from './simulation.service';
import { ApiKeyService } from './api-key.service';
import { MatIconModule } from '@angular/material/icon';
import { GoogleGenAI } from "@google/genai";

@Component({
  selector: 'app-prompt-terminal',
  standalone: true,
  imports: [CommonModule, FormsModule, MatIconModule],
  template: `
    <div class="w-full h-full bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
      <div class="p-3 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
        <h3 class="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Prompt Terminal</h3>
        <span class="text-[10px] font-mono text-indigo-500">
          {{ selectedNode() ? 'TARGET: ' + selectedNode()?.label : 'SELECT A NODE' }}
        </span>
      </div>
      
      <div class="flex-1 p-3 font-mono text-[11px] text-zinc-300 overflow-y-auto space-y-2">
        @for (log of logs(); track log) {
          <div [ngClass]="{'text-red-500': log.type === 'error', 'text-green-500': log.type === 'success'}">
            > {{ log.message }}
          </div>
        }
        @if (isProcessing()) {
          <div class="text-indigo-500 animate-pulse">> Processing neural payload...</div>
        }
      </div>
      
      <div class="p-3 border-t border-zinc-800">
        <input 
          [(ngModel)]="prompt"
          (keyup.enter)="submitPrompt()"
          [disabled]="!selectedNode() || isProcessing()"
          placeholder="Enter command (e.g., 'exploit Apache CVE')..."
          class="w-full bg-zinc-950 border border-zinc-700 p-2 rounded text-[11px] font-mono text-white outline-none focus:border-indigo-500 disabled:opacity-50"
        >
      </div>
    </div>
  `
})
export class PromptTerminalComponent {
  private simService = inject(SimulationService);
  private apiKeyService = inject(ApiKeyService);
  
  selectedNode = this.simService.selectedNode;
  prompt = '';
  logs = signal<{type: 'info' | 'error' | 'success', message: string}[]>([]);
  isProcessing = signal(false);

  async submitPrompt() {
    if (!this.prompt.trim() || !this.selectedNode() || this.isProcessing()) return;
    
    const key = this.apiKeyService.getKey();
    if (!key) {
      this.logs.update(l => [...l, { type: 'error', message: 'ERROR: API Key not found. Please re-initialize.' }]);
      return;
    }

    const node = this.selectedNode();
    const currentPrompt = this.prompt;
    this.prompt = '';
    this.isProcessing.set(true);
    
    this.logs.update(l => [...l, { type: 'info', message: `Executing: ${currentPrompt} on ${node?.label}` }]);
    
    try {
      const ai = new GoogleGenAI({ apiKey: key });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-latest",
        contents: `You are a Tier-1 Red Team agent in a cyberwar simulation. 
        Target Node: ${JSON.stringify(node)}
        Command: ${currentPrompt}
        
        Analyze the command and provide a brief, technical, "hacker-style" response about the success or failure of the action. 
        Keep it under 50 words.`
      });

      const text = response.text || "No response from neural core.";
      this.logs.update(l => [...l, { type: 'success', message: text }]);
      
      // Optionally push to simulation logs
      this.simService.addLog('RED', `Manual Action: ${currentPrompt}`, 'ATTACK', 'info');

    } catch (error: any) {
      console.error('GenAI Error:', error);
      this.logs.update(l => [...l, { type: 'error', message: `SYSTEM ERROR: ${error.message || 'Unknown failure'}` }]);
    } finally {
      this.isProcessing.set(false);
    }
  }
}
