import asyncio
import json
import redis.asyncio as redis
from datetime import datetime
from .schemas import TelemetryPayload, SimulationEvent, AnimationTrigger, PurpleTeamInsight
from .security_physics import SecurityPhysics
from .agents.red_team import RedTeamAgent
from .agents.blue_team import BlueTeamAgent
import os

class TickOrchestrator:
    def __init__(self):
        self.redis = redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"))
        self.physics = SecurityPhysics()
        self.red_agent = RedTeamAgent()
        self.blue_agent = BlueTeamAgent()
        self.tick_id = 0
        self.history = []

    async def run_tick(self):
        self.tick_id += 1
        timestamp = datetime.utcnow().isoformat()
        
        # 0. Get Network Context (Simplified for Phase 3)
        # In production, this would be a full Neo4j dump to STIX/JSON
        network_context = "DMZ_Router -> Internal_Switch -> [AD_DC, PQC_Server]. AirGapped_ICS is near Internal_Switch."

        # 1. Red Team Action Proposal
        history_str = json.dumps(self.history[-5:])
        red_action = await self.red_agent.propose_action(network_context, history_str)

        # 2. Physics & Orange Book Validation
        access_valid = self.physics.validate_access(
            red_action.source_node_id, 
            red_action.target_node_id, 
            red_action.vector_type
        )
        exploit_success = self.physics.calculate_cvss_success(red_action.cvss_score) if access_valid else False
        
        success = access_valid and exploit_success

        # 3. Generate Red Telemetry
        red_event = SimulationEvent(
            type="ATTACK",
            framework="Atomic Red Team",
            technique=red_action.technique,
            vector_type=red_action.vector_type,
            source_node_id=red_action.source_node_id,
            target_node_id=red_action.target_node_id,
            success=success,
            animation_trigger=AnimationTrigger(
                style=self._get_style(red_action.vector_type, success),
                speed="medium"
            )
        )

        # 4. Blue Team Reaction (OAADF)
        attack_summary = f"Technique: {red_action.technique_name}, Success: {success}, Vector: {red_action.vector_type}"
        blue_response = await self.blue_agent.analyze_and_respond(attack_summary, network_context)

        # OAADF Logic: Apply immunity if requested
        if blue_response.immunity_update and success:
            # Update Neo4j: SET n.oaadf_immune = True (Simplified here)
            pass

        blue_event = SimulationEvent(
            type="DEFENSE",
            framework="OAADF",
            technique=blue_response.action_type,
            vector_type="Network",
            source_node_id="OAADF_CORE",
            target_node_id=red_action.target_node_id,
            success=True,
            animation_trigger=AnimationTrigger(
                style="shield_blue",
                speed="fast"
            )
        )

        # 5. Construct Payload
        payload = TelemetryPayload(
            tick_id=self.tick_id,
            timestamp=timestamp,
            kill_chain_stage=red_action.stage,
            events=[red_event, blue_event],
            purple_team_insight=PurpleTeamInsight(
                detection_gap=not success,
                recommendation=blue_response.recommendation
            )
        )

        # 6. Update History & Broadcast
        self.history.append(red_action.dict())
        await self.redis.publish("telemetry", payload.json())
        return payload

    def _get_style(self, vector: str, success: bool) -> str:
        if not success: return "error_yellow"
        if vector == "Network": return "pulse_red"
        if vector == "RF": return "wave_amber"
        if vector == "Optical": return "laser_cyan"
        if vector == "Quantum": return "pulse_cyan"
        return "pulse_red"

    async def close(self):
        await self.redis.close()
        self.physics.close()
