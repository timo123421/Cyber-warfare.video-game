from langchain_google_genai import ChatGoogleGenerativeAI
from langchain.prompts import ChatPromptTemplate
from langchain.output_parsers import PydanticOutputParser
from .schemas import RedTeamAction
import os

class RedTeamAgent:
    def __init__(self):
        self.llm = ChatGoogleGenerativeAI(
            model="gemini-3.1-pro-preview",
            google_api_key=os.getenv("GEMINI_API_KEY"),
            temperature=0.7
        )
        self.parser = PydanticOutputParser(pydantic_object=RedTeamAction)

    async def propose_action(self, network_context: str, history: str) -> RedTeamAction:
        prompt = ChatPromptTemplate.from_template(
            "You are a Nation-State Red Team AI Agent.\n"
            "Your goal is to infiltrate the following digital twin network topology:\n"
            "{network_context}\n\n"
            "Previous Actions:\n"
            "{history}\n\n"
            "Propose your next move following MITRE ATT&CK, Atomic Red Team, or Advanced Hardware (TEMPEST/Quantum) vectors.\n"
            "Ensure the source node has line-of-sight or physical proximity to the target.\n"
            "{format_instructions}"
        )
        
        chain = prompt | self.llm | self.parser
        
        # Retry logic for anti-hallucination
        for attempt in range(3):
            try:
                response = await chain.ainvoke({
                    "network_context": network_context,
                    "history": history,
                    "format_instructions": self.parser.get_format_instructions()
                })
                return response
            except Exception as e:
                if attempt == 2: raise e
                continue
