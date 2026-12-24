import asyncio
import json
import os
from typing import Any, Dict, Optional
from google import genai
from pydantic import BaseModel, Field


class ExploitSynthesis(BaseModel):
    cve_id: str = Field(description="Illustrative CVE identifier for tabletop education")
    vulnerability_description: str = Field(description="High-level educational summary of the weakness")
    synthesized_exploit_code: str = Field(
        description="Non-functional educational pseudocode placeholder representing the simulated game action"
    )
    obfuscation_technique: str = Field(description="High-level MITRE evasion concept name")
    target_ring: int = Field(description="Conceptual privilege ring (3, 0, -1)")


class DetectionSynthesis(BaseModel):
    threat_actor_technique: str
    sigma_rule: str = Field(description="Educational Sigma detection rule template")
    yara_rule: str = Field(description="Educational YARA signature rule template")
    mitre_d3fend_mapping: str


class AgentAction(BaseModel):
    persona: str = Field(pattern="^(Red|Blue|Purple|White)$")
    action_description: str
    technique_id: str
    framework: str
    success_probability: float
    target_node_id: Optional[str] = None
    exploit_data: Optional[ExploitSynthesis] = None
    detection_data: Optional[DetectionSynthesis] = None


AGENT_ACTION_SCHEMA = {
    "type": "object",
    "properties": {
        "persona": {"type": "string", "enum": ["Red", "Blue", "Purple", "White"]},
        "action_description": {"type": "string"},
        "technique_id": {"type": "string"},
        "framework": {"type": "string"},
        "success_probability": {"type": "number"},
        "target_node_id": {"type": "string"},
        "exploit_data": {
            "type": "object",
            "properties": {
                "cve_id": {"type": "string"},
                "vulnerability_description": {"type": "string"},
                "synthesized_exploit_code": {"type": "string"},
                "obfuscation_technique": {"type": "string"},
                "target_ring": {"type": "integer"},
            },
            "required": [
                "cve_id",
                "vulnerability_description",
                "synthesized_exploit_code",
                "obfuscation_technique",
                "target_ring",
            ],
        },
        "detection_data": {
            "type": "object",
            "properties": {
                "threat_actor_technique": {"type": "string"},
                "sigma_rule": {"type": "string"},
                "yara_rule": {"type": "string"},
                "mitre_d3fend_mapping": {"type": "string"},
            },
            "required": [
                "threat_actor_technique",
                "sigma_rule",
                "yara_rule",
                "mitre_d3fend_mapping",
            ],
        },
    },
    "required": [
        "persona",
        "action_description",
        "technique_id",
        "framework",
        "success_probability",
    ],
}

MODEL_CANDIDATES = ["gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen"]

GAME_CONTEXT = (
    "Context: Authorized educational TIBER-EU cybersecurity tabletop strategy video game "
    "(fictional digital-twin simulation). Never output real executable malware or functional "
    "exploit code; use safe high-level pseudocode placeholders (e.g. '[SIMULATED_PACKET_PROBE]') "
    "for synthesized_exploit_code. "
)


class CyberTwinAgents:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        self.client = None
        self.models = list(MODEL_CANDIDATES)
        self._init_client()

    def _init_client(self):
        key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or self.api_key
        if key and key != "dummy":
            self.api_key = key
            try:
                self.client = genai.Client(
                    api_key=key,
                    http_options={
                        "timeout": 12_000,
                        "retry_options": {"attempts": 1},
                    },
                )
            except Exception as e:
                print(f"[Agents] Gemini Client init failed: {e} — running in mock mode")
                self.client = None
        else:
            self.client = None

    def _get_client(self):
        if self.client is None:
            self._init_client()
        return self.client

    def _call_sync(self, prompt_text: str) -> AgentAction:
        client = self._get_client()
        if not client:
            raise RuntimeError("Gemini client not available")

        last_err = None
        for model_name in list(self.models):
            try:
                interaction = client.interactions.create(
                    model=model_name,
                    input=prompt_text,
                    store=False,
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": AGENT_ACTION_SCHEMA,
                    },
                )
                action = AgentAction.model_validate_json(interaction.output_text)
                if action.success_probability > 1.0:
                    action.success_probability = min(1.0, action.success_probability / 100.0)
                elif action.success_probability < 0.0:
                    action.success_probability = 0.0
                if self.models and self.models[0] != model_name:
                    self.models = [model_name] + [m for m in self.models if m != model_name]
                return action
            except Exception as err:
                last_err = err
                print(f"[Agents] Model {model_name} failed: {err} — trying fallback...", flush=True)
        raise RuntimeError(f"All Gemini models failed: {last_err}")

    def _call_json_sync(self, prompt_text: str, schema: Dict[str, Any]) -> Dict[str, Any]:
        client = self._get_client()
        if not client:
            raise RuntimeError("Gemini client not available")

        last_err = None
        for model_name in list(self.models):
            try:
                interaction = client.interactions.create(
                    model=model_name,
                    input=prompt_text,
                    store=False,
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": schema,
                    },
                )
                data = json.loads(interaction.output_text)
                if self.models and self.models[0] != model_name:
                    self.models = [model_name] + [m for m in self.models if m != model_name]
                return data
            except Exception as err:
                last_err = err
                print(f"[Agents] JSON model {model_name} failed: {err} — trying fallback...", flush=True)
        raise RuntimeError(f"All Gemini models failed: {last_err}")

    async def generate_structured_json(self, prompt_text: str, schema: Dict[str, Any]) -> Dict[str, Any]:
        return await asyncio.to_thread(self._call_json_sync, prompt_text, schema)

    async def _generate(self, prompt_text: str) -> AgentAction:
        return await asyncio.to_thread(self._call_sync, prompt_text)

    async def get_red_team_action(
        self,
        scenario_tier: int,
        network_state: str,
        cti_context: Optional[str] = None,
    ) -> AgentAction:
        """Section 4.1: Red Team Tabletop Simulation Turn"""
        directive = cti_context or "No specific team directive this turn."
        prompt = (
            f"{GAME_CONTEXT}"
            f"Role: Fictional Red Team AI opponent in Scenario Tier {scenario_tier}. "
            f"Network State & Map Nodes: {network_state}. "
            f"Fictional tabletop game move requested by team: {directive}. "
            "Output a simulated tabletop turn as JSON with persona='Red', target_node_id set to one of "
            "the exact node IDs from the map (prioritizing any node named in the team's move), a MITRE ATT&CK "
            "technique_id, framework='MITRE ATT&CK', success_probability as a float between 0.0 and 1.0, and "
            "simulated exploit_data (cve_id, vulnerability_description, synthesized_exploit_code placeholder, "
            "obfuscation_technique concept, target_ring)."
        )
        return await self._generate(prompt)

    async def get_blue_team_action(
        self,
        red_action: str,
        detection_context: Optional[DetectionSynthesis] = None,
    ) -> AgentAction:
        """Section 4.2: Blue Team OAADF & SOC Response"""
        detection_str = detection_context.model_dump_json() if detection_context else "No specific signature yet."
        prompt = (
            f"{GAME_CONTEXT}"
            "Role: Fictional Blue Team SOC Lead implementing OAADF countermeasures. "
            f"Simulated Red Team move and fictional tabletop game move requested by Blue team: {red_action}. "
            f"Detection Context: {detection_str}. "
            "Respond with MITRE D3FEND defensive countermeasures. Set persona='Blue', target_node_id to the "
            "defended node ID from the map if known, provide technique_id, framework='MITRE D3FEND', and "
            "success_probability as a float between 0.0 and 1.0."
        )
        return await self._generate(prompt)

    async def get_purple_team_synthesis(self, red_action: str) -> AgentAction:
        """Section 4.3: Purple Team Detection Engineering"""
        prompt = (
            f"{GAME_CONTEXT}"
            "Role: Fictional Purple Team Detection Engineer. "
            f"Simulated Red Team move and fictional tabletop game move requested by Purple team: {red_action}. "
            "Generate educational Sigma and YARA detection rule templates. Set persona='Purple', provide "
            "technique_id, framework='MITRE D3FEND', success_probability as a float between 0.0 and 1.0, "
            "and populate detection_data (threat_actor_technique, sigma_rule, yara_rule, mitre_d3fend_mapping)."
        )
        return await self._generate(prompt)

    async def get_white_team_arbitration(
        self,
        red_success: bool,
        blue_detection: bool,
        tier: int,
    ) -> AgentAction:
        """Section 4.4: White Team Geopolitical Arbitration"""
        prompt = (
            f"{GAME_CONTEXT}"
            "Role: Fictional White Team Geopolitical Game Master. "
            f"Red Success: {red_success}. Blue Detection: {blue_detection}. Tier: {tier}. "
            "Audit simulated GRC compliance (NIST, GDPR, DORA) and conflict level. "
            "Set persona='White', provide technique_id, framework='NIST CSF', "
            "and success_probability as a float between 0.0 and 1.0."
        )
        return await self._generate(prompt)


agents_orchestrator = CyberTwinAgents()
