import { Injectable, inject } from '@angular/core';
import { GoogleGenAI, Type } from "@google/genai";
import { ApiKeyService } from './api-key.service';

export interface SimulationEvent {
  type: 'ATTACK' | 'DEFENSE';
  framework: string;
  technique: string;
  vector_type: string;
  success: boolean;
  cti_payload: Record<string, any>;
  white_team_state: {
    tiber_eu_phase: string;
    conflict_level: string;
    grc_impact: {
      violated_frameworks: string[];
      simulated_fines_usd: number;
    };
  };
  red_team_state: {
    stealth_level: string;
    active_c2_nodes: number;
  };
  soc_state: {
    ticket_status: string;
    phase: string;
  };
  animation_trigger: {
    style: string;
    speed: string;
  };
}

export interface SimulationTickResult {
  tick_id: number;
  timestamp: string;
  kill_chain_stage: string;
  events: SimulationEvent[];
}

@Injectable({
  providedIn: 'root'
})
export class AgentOrchestratorService {
  private apiKeyService = inject(ApiKeyService);

  async runFullTick(tier: number, networkState: string): Promise<SimulationTickResult> {
    const key = this.apiKeyService.getKey();
    if (!key) throw new Error('API Key not found');

    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-latest",
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tick_id: { type: Type.NUMBER },
            timestamp: { type: Type.STRING },
            kill_chain_stage: { type: Type.STRING },
            events: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING, enum: ["ATTACK", "DEFENSE"] },
                  framework: { type: Type.STRING },
                  technique: { type: Type.STRING },
                  vector_type: { type: Type.STRING },
                  success: { type: Type.BOOLEAN },
                  cti_payload: { type: Type.OBJECT },
                  white_team_state: {
                    type: Type.OBJECT,
                    properties: {
                      tiber_eu_phase: { type: Type.STRING },
                      conflict_level: { type: Type.STRING },
                      grc_impact: {
                        type: Type.OBJECT,
                        properties: {
                          violated_frameworks: { type: Type.ARRAY, items: { type: Type.STRING } },
                          simulated_fines_usd: { type: Type.NUMBER }
                        }
                      }
                    }
                  },
                  red_team_state: {
                    type: Type.OBJECT,
                    properties: {
                      stealth_level: { type: Type.STRING },
                      active_c2_nodes: { type: Type.NUMBER }
                    }
                  },
                  soc_state: {
                    type: Type.OBJECT,
                    properties: {
                      ticket_status: { type: Type.STRING },
                      phase: { type: Type.STRING }
                    }
                  },
                  animation_trigger: {
                    type: Type.OBJECT,
                    properties: {
                      style: { type: Type.STRING },
                      speed: { type: Type.STRING }
                    }
                  }
                }
              }
            }
          }
        }
      },
      contents: `You are the CyberTwin Simulation Orchestrator. 
      Scenario Tier: ${tier}
      Network State: ${networkState}
      
      Generate a simulation tick with at least one ATTACK event and one DEFENSE event.
      Ensure the events are technically realistic and follow MITRE ATT&CK/D3FEND frameworks.
      Include a tick_id (integer) and timestamp (ISO string).`
    });

    return JSON.parse(response.text || '{}');
  }
}
