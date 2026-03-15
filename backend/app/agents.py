from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import PydanticOutputParser
import os

# --- AGENT OUTPUT SCHEMAS (Section 4) ---

class ExploitSynthesis(BaseModel):
    cve_id: str
    vulnerability_description: str
    synthesized_exploit_code: str = Field(description="Simulated exploit script/payload")
    obfuscation_technique: str = Field(description="Neural/Image/Nested obfuscation used")
    target_ring: int = Field(description="Target hardware ring (3, 0, -1, etc.)")

class DetectionSynthesis(BaseModel):
    threat_actor_technique: str
    sigma_rule: str = Field(description="On-the-fly generated Sigma rule")
    yara_rule: str = Field(description="On-the-fly generated YARA rule")
    mitre_d3fend_mapping: str

class AgentAction(BaseModel):
    persona: str = Field(pattern="^(Red|Blue|Purple|White)$")
    action_description: str
    technique_id: str
    framework: str
    success_probability: float
    exploit_data: Optional[ExploitSynthesis] = None
    detection_data: Optional[DetectionSynthesis] = None

# --- LANGCHAIN AGENT WRAPPERS ---

class CyberTwinAgents:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        self.parser = PydanticOutputParser(pydantic_object=AgentAction)
        if self.api_key:
            try:
                self.llm = ChatGoogleGenerativeAI(
                    model="gemini-1.5-pro",
                    google_api_key=self.api_key,
                    temperature=0.2
                )
            except Exception as e:
                print(f"[Agents] LLM init failed: {e} — running in mock mode")
                self.llm = None
        else:
            print("[Agents] No GEMINI_API_KEY set — running in mock mode (no AI calls)")
            self.llm = None

    async def get_red_team_action(self, scenario_tier: int, network_state: str, cti_context: Optional[str] = None) -> AgentAction:
        """Section 4.1: Red Team Nation-State Offense"""
        if not self.llm:
            raise RuntimeError("LLM not available")
        prompt = ChatPromptTemplate.from_template(
            "You are a Tier-1 Nation-State APT (Red Team). "
            "Scenario Tier: {tier}. Network State: {state}. CTI Context: {cti}. "
            "Propose an attack. If a new CVE is in context, synthesize an exploit. "
            "Enforce hardware ring physics and advanced obfuscation. "
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        return await chain.ainvoke({
            "tier": scenario_tier,
            "state": network_state,
            "cti": cti_context or "No active CTI alerts.",
            "format_instructions": self.parser.get_format_instructions()
        })

    async def get_blue_team_action(self, red_action: str, detection_context: Optional[DetectionSynthesis] = None) -> AgentAction:
        """Section 4.2: Blue Team OAADF & SOC Response"""
        if not self.llm:
            raise RuntimeError("LLM not available")
        prompt = ChatPromptTemplate.from_template(
            "You are a Blue Team SOC Lead implementing OAADF. "
            "Red Team Action: {red_action}. Detection Context: {detection}. "
            "Execute countermeasures using MITRE D3FEND. "
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        return await chain.ainvoke({
            "red_action": red_action,
            "detection": detection_context.model_dump_json() if detection_context else "No specific signature yet.",
            "format_instructions": self.parser.get_format_instructions()
        })

    async def get_purple_team_synthesis(self, red_action: str) -> AgentAction:
        """Section 4.3: Purple Team Detection Engineering"""
        if not self.llm:
            raise RuntimeError("LLM not available")
        prompt = ChatPromptTemplate.from_template(
            "You are a Purple Team Detection Engineer. "
            "Analyze the Red Team Action: {red_action}. "
            "Synthesize real-time Sigma and YARA rules. "
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        return await chain.ainvoke({
            "red_action": red_action,
            "format_instructions": self.parser.get_format_instructions()
        })

    async def get_white_team_arbitration(self, red_success: bool, blue_detection: bool, tier: int) -> AgentAction:
        """Section 4.4: White Team Geopolitical Arbitration"""
        if not self.llm:
            raise RuntimeError("LLM not available")
        prompt = ChatPromptTemplate.from_template(
            "You are the White Team Geopolitical Game Master. "
            "Red Success: {red_success}. Blue Detection: {blue_detection}. Tier: {tier}. "
            "Audit GRC compliance (NIST, GDPR, DORA) and manage conflict level. "
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        return await chain.ainvoke({
            "red_success": red_success,
            "blue_detection": blue_detection,
            "tier": tier,
            "format_instructions": self.parser.get_format_instructions()
        })

agents_orchestrator = CyberTwinAgents()
