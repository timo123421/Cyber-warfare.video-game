from langchain_google_genai import ChatGoogleGenerativeAI
from langchain.prompts import ChatPromptTemplate
from langchain.output_parsers import PydanticOutputParser
from .schemas import BlueTeamResponse
import os

class BlueTeamAgent:
    def __init__(self):
        self.llm = ChatGoogleGenerativeAI(
            model="gemini-3.1-pro-preview",
            google_api_key=os.getenv("GEMINI_API_KEY"),
            temperature=0.2
        )
        self.parser = PydanticOutputParser(pydantic_object=BlueTeamResponse)

    async def analyze_and_respond(self, attack_event: str, network_context: str) -> BlueTeamResponse:
        prompt = ChatPromptTemplate.from_template(
            "You are the OAADF (Open-Source Advanced Automated Defense Framework) AI Agent.\n"
            "An attack has been detected in the digital twin environment:\n"
            "Attack Event: {attack_event}\n"
            "Network Context: {network_context}\n\n"
            "Analyze the attack against MITRE D3FEND. If the attack succeeded on an AWS/Azure/GCP node, "
            "generate a cross-cloud remediation payload (e.g., token revocation, security group update).\n"
            "Flag nodes for immunity if the remediation is permanent.\n"
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        
        try:
            response = await chain.ainvoke({
                "attack_event": attack_event,
                "network_context": network_context,
                "format_instructions": self.parser.get_format_instructions()
            })
            return response
        except Exception as e:
            # Fallback for parsing errors
            return BlueTeamResponse(
                action_type="Default Monitoring",
                oaadf_remediation_payload={},
                immunity_update=False,
                recommendation="Manual review required due to analysis error."
            )
