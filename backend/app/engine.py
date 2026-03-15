import asyncio
from datetime import datetime
from typing import List, Dict, Any, Optional
import redis.asyncio as redis
import json
import os
from .schemas import TelemetryData, SimulationEvent, WhiteTeamState, GRCImpact, RedTeamState, SOCState, AnimationTrigger
from .agents import agents_orchestrator, AgentAction

class SimulationEngine:
    def __init__(self):
        self.tick_id = 0
        self.is_running = False
        self.current_tier = 1
        self.conflict_level = "Peace"
        self.tiber_eu_phase = "Prep"
        self.redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
        self.redis = None
        self.cti_stream: List[Dict[str, Any]] = []
        self.history: List[TelemetryData] = []

    async def initialize(self):
        self.redis = await redis.from_url(self.redis_url)
        # Start background listener for CTI updates
        asyncio.create_task(self.listen_for_cti())

    async def listen_for_cti(self):
        """Knowledge Bridge: Listen for CTI updates from workers"""
        pubsub = self.redis.pubsub()
        await pubsub.subscribe("cti_inbound")
        async for message in pubsub.listen():
            if message["type"] == "message":
                try:
                    cti_data = json.loads(message["data"])
                    await self.inject_cti(cti_data)
                except Exception as e:
                    print(f"Error processing CTI message: {e}")

    async def set_scenario(self, tier: int):
        self.current_tier = tier
        if tier == 3:
            self.conflict_level = "Gray Zone"
        else:
            self.conflict_level = "Peace"

    async def inject_cti(self, cti_data: Dict[str, Any]):
        self.cti_stream.append(cti_data)
        await self.broadcast_event("CTI_UPDATE", cti_data)

    async def run_tick(self, external_telemetry: Optional[Dict[str, Any]] = None):
        """Core Simulation Loop (Section 3) - Now supports external telemetry from frontend"""
        self.tick_id += 1
        timestamp = datetime.utcnow()
        
        if external_telemetry:
            # Use telemetry provided by frontend (which used the user's API key)
            # We trust the frontend in this simulation context for agent results
            try:
                # Ensure tick_id and timestamp are consistent
                external_telemetry['tick_id'] = self.tick_id
                external_telemetry['timestamp'] = timestamp.isoformat()
                
                # Broadcast the received telemetry
                if self.redis:
                    await self.redis.publish("telemetry", json.dumps(external_telemetry))
                
                # Update history
                # Note: In a real app we'd validate the schema here
                return
            except Exception as e:
                print(f"Error processing external telemetry: {e}")

        # Fallback or default behavior if no external telemetry is provided
        # (e.g., if we still want a heartbeat or basic state update)
        # But we MUST NOT call LLMs here anymore.

        # Map agent outputs to Telemetry Schema
        events = [
            SimulationEvent(
                type="ATTACK",
                framework=red_action.framework,
                technique=red_action.technique_id,
                vector_type="Network", # Simplified for now
                success=red_action.success_probability > 0.5,
                cti_payload={
                    "synthesized_exploit": red_action.exploit_data.synthesized_exploit_code if red_action.exploit_data else ""
                },
                white_team_state=WhiteTeamState(
                    tiber_eu_phase=self.tiber_eu_phase,
                    conflict_level=self.conflict_level,
                    grc_impact=GRCImpact(violated_frameworks=[], simulated_fines_usd=0.0)
                ),
                red_team_state=RedTeamState(stealth_level="High", active_c2_nodes=1),
                soc_state=SOCState(ticket_status="Alert", phase="Detection"),
                animation_trigger=AnimationTrigger(style="pulse_red", speed="fast")
            ),
            SimulationEvent(
                type="DEFENSE",
                framework=blue_action.framework,
                technique=blue_action.technique_id,
                vector_type="Network",
                success=blue_action.success_probability > 0.5,
                cti_payload={
                    "synthesized_detection": purple_synthesis.detection_data.sigma_rule if purple_synthesis.detection_data else ""
                },
                white_team_state=WhiteTeamState(
                    tiber_eu_phase=self.tiber_eu_phase,
                    conflict_level=self.conflict_level,
                    grc_impact=GRCImpact(violated_frameworks=[], simulated_fines_usd=0.0)
                ),
                red_team_state=RedTeamState(stealth_level="High", active_c2_nodes=1),
                soc_state=SOCState(ticket_status="Mitigated", phase="Response"),
                animation_trigger=AnimationTrigger(style="shield_blue", speed="normal")
            )
        ]

        telemetry = TelemetryData(
            tick_id=self.tick_id,
            timestamp=timestamp,
            kill_chain_stage=red_action.action_description[:50], # Dynamic stage
            events=events
        )

        self.history.append(telemetry)
        await self.broadcast_telemetry(telemetry)

    @staticmethod
    def _mock_agent_action(persona: str, seed: int = 0) -> AgentAction:
        """Return a deterministic-ish mock AgentAction when the LLM is unavailable."""
        import random as _r
        from .agents import ExploitSynthesis, DetectionSynthesis

        rng = _r.Random(seed)
        techniques = ["T1059", "T1078", "T1190", "T1046", "T1562", "T1027", "T1105"]
        frameworks = ["MITRE ATT&CK", "OWASP", "NIST CSF", "CIS Controls"]
        descriptions = {
            "Red":    ["Lateral movement via SMB relay", "Credential dumping via LSASS", "Spear-phishing payload delivery", "C2 beacon via DNS tunneling"],
            "Blue":   ["Isolating compromised host", "Revoking stolen credentials", "Deploying honeypot decoy", "Blocking C2 egress at firewall"],
            "Purple": ["Writing Sigma rule for SMB relay", "Generating YARA rule for payload", "Mapping detection gap in MITRE", "Updating SIEM detection logic"],
        }
        desc = rng.choice(descriptions.get(persona, ["No-op action"]))
        success_prob = rng.uniform(0.3, 0.95)
        exploit = None
        detect = None
        if persona == "Red" and success_prob > 0.6:
            exploit = ExploitSynthesis(
                cve_id=f"CVE-2024-{rng.randint(1000, 9999)}",
                vulnerability_description="Simulated buffer overflow in target service",
                synthesized_exploit_code="# mock exploit payload",
                obfuscation_technique="Base64 polyglot",
                target_ring=3,
            )
        if persona == "Purple":
            detect = DetectionSynthesis(
                threat_actor_technique=desc,
                sigma_rule="title: Mock Rule\ndetection:\n  keywords: [mock]\ncondition: keywords",
                yara_rule='rule MockRule { strings: $a = "mock" condition: $a }',
                mitre_d3fend_mapping="D3-NTF",
            )
        return AgentAction(
            persona=persona,
            action_description=desc,
            technique_id=rng.choice(techniques),
            framework=rng.choice(frameworks),
            success_probability=success_prob,
            exploit_data=exploit,
            detection_data=detect,
        )

    async def run_tick_multiplayer(
        self,
        match_id: int,
        prompt_contexts: Dict[str, str],
        redis_channel: str,
    ) -> Dict[str, bool]:
        """
        Multiplayer tick: calls AI agents with player prompt context injected,
        publishes telemetry to a match-scoped Redis channel, and returns a
        tick_outcomes dict for scoring.
        """
        self.tick_id += 1
        timestamp = datetime.utcnow()

        # Build a brief network state summary from recent history
        recent = self.history[-3:] if self.history else []
        network_state = (
            f"Tick {self.tick_id}. Conflict: {self.conflict_level}. "
            f"Recent ticks: {len(recent)}."
        )

        # --- Inject player prompts into agent context ---
        # Red: player directives go into the existing {cti} slot
        red_cti = prompt_contexts.get("red") or None

        try:
            red_action = await agents_orchestrator.get_red_team_action(
                scenario_tier=self.current_tier,
                network_state=network_state,
                cti_context=red_cti,
            )
        except Exception as e:
            print(f"[Engine] Red agent error (tick {self.tick_id}): {e}")
            red_action = self._mock_agent_action("Red", seed=self.tick_id)

        # Purple: synthesise detection rules, influenced by purple player directives
        purple_context_suffix = ""
        if prompt_contexts.get("purple"):
            purple_context_suffix = f" | Purple player directives: {prompt_contexts['purple']}"

        try:
            purple_synthesis = await agents_orchestrator.get_purple_team_synthesis(
                red_action=red_action.action_description + purple_context_suffix,
            )
        except Exception as e:
            print(f"[Engine] Purple agent error (tick {self.tick_id}): {e}")
            purple_synthesis = self._mock_agent_action("Purple", seed=self.tick_id + 100)

        # Blue: respond to the attack, influenced by blue player directives
        blue_context_suffix = ""
        if prompt_contexts.get("blue"):
            blue_context_suffix = f" | Blue player directives: {prompt_contexts['blue']}"

        try:
            blue_action = await agents_orchestrator.get_blue_team_action(
                red_action=red_action.action_description + blue_context_suffix,
                detection_context=purple_synthesis.detection_data,
            )
        except Exception as e:
            print(f"[Engine] Blue agent error (tick {self.tick_id}): {e}")
            blue_action = self._mock_agent_action("Blue", seed=self.tick_id + 200)

        # --- Determine scoreable outcomes ---
        red_succeeded = red_action.success_probability > 0.5
        blue_blocked = blue_action.success_probability > 0.5 and not red_succeeded

        tick_outcomes: Dict[str, bool] = {
            "red_attack_succeeded":   red_succeeded,
            "node_was_compromised":   red_succeeded and red_action.success_probability > 0.75,
            "kill_chain_advanced":    red_succeeded,
            "attack_was_blocked":     blue_blocked,
            "node_recovered":         blue_blocked and blue_action.success_probability > 0.7,
            "detection_fired":        blue_action.success_probability > 0.4,
            "sigma_rule_generated":   purple_synthesis.detection_data is not None,
            "detection_gap_found":    purple_synthesis.success_probability > 0.6,
            "purple_rule_caught_red": (
                purple_synthesis.detection_data is not None and red_succeeded
            ),
        }

        # --- Build telemetry payload ---
        events = [
            SimulationEvent(
                type="ATTACK",
                framework=red_action.framework,
                technique=red_action.technique_id,
                vector_type="Network",
                success=red_succeeded,
                cti_payload={
                    "exploit": red_action.exploit_data.synthesized_exploit_code
                    if red_action.exploit_data else ""
                },
                white_team_state=WhiteTeamState(
                    tiber_eu_phase=self.tiber_eu_phase,
                    conflict_level=self.conflict_level,
                    grc_impact=GRCImpact(violated_frameworks=[], simulated_fines_usd=0.0),
                ),
                red_team_state=RedTeamState(stealth_level="High", active_c2_nodes=1),
                soc_state=SOCState(ticket_status="Alert", phase="Detection"),
                animation_trigger=AnimationTrigger(style="pulse_red", speed="fast"),
            ),
            SimulationEvent(
                type="DEFENSE",
                framework=blue_action.framework,
                technique=blue_action.technique_id,
                vector_type="Network",
                success=blue_action.success_probability > 0.5,
                cti_payload={
                    "sigma": purple_synthesis.detection_data.sigma_rule
                    if purple_synthesis.detection_data else ""
                },
                white_team_state=WhiteTeamState(
                    tiber_eu_phase=self.tiber_eu_phase,
                    conflict_level=self.conflict_level,
                    grc_impact=GRCImpact(violated_frameworks=[], simulated_fines_usd=0.0),
                ),
                red_team_state=RedTeamState(stealth_level="High", active_c2_nodes=1),
                soc_state=SOCState(ticket_status="Mitigated", phase="Response"),
                animation_trigger=AnimationTrigger(style="shield_blue", speed="normal"),
            ),
        ]

        telemetry = TelemetryData(
            tick_id=self.tick_id,
            timestamp=timestamp,
            kill_chain_stage=red_action.action_description[:50],
            events=events,
        )

        # Publish to match-scoped Redis channel (not global "telemetry")
        if self.redis:
            payload = telemetry.model_dump_json()
            await self.redis.publish(redis_channel, payload)

        self.history.append(telemetry)
        return tick_outcomes

    async def broadcast_telemetry(self, telemetry: TelemetryData):
        if self.redis:
            await self.redis.publish("telemetry", telemetry.model_dump_json())

    async def broadcast_event(self, event_type: str, data: Dict[str, Any]):
        if self.redis:
            message = {"type": event_type, "data": data}
            await self.redis.publish("events", json.dumps(message))

    def generate_report(self) -> Dict[str, Any]:
        """Phase 7: GRC Post-Mortem Report Generation"""
        total_events = sum(len(t.events) for t in self.history)
        successful_attacks = sum(1 for t in self.history for e in t.events if e.type == "ATTACK" and e.success)
        mitigated_threats = sum(1 for t in self.history for e in t.events if e.type == "DEFENSE" and e.success)
        
        return {
            "simulation_id": f"SIM-{datetime.utcnow().strftime('%Y%m%d-%H%M')}",
            "summary": {
                "total_ticks": len(self.history),
                "total_events": total_events,
                "successful_attacks": successful_attacks,
                "mitigated_threats": mitigated_threats,
                "final_conflict_level": self.conflict_level
            },
            "tactical_timeline": [
                {
                    "tick": t.tick_id,
                    "stage": t.kill_chain_stage,
                    "events": [
                        {"type": e.type, "technique": e.technique, "success": e.success}
                        for e in t.events
                    ]
                } for t in self.history[-10:] # Last 10 ticks
            ],
            "grc_compliance": {
                "tiber_eu_status": "Compliant" if self.tiber_eu_phase == "Closure" else "In Progress",
                "dora_resilience_score": 0.85 if mitigated_threats > successful_attacks else 0.45,
                "nist_csf_alignment": ["Identify", "Protect", "Detect", "Respond"]
            }
        }

engine = SimulationEngine()
