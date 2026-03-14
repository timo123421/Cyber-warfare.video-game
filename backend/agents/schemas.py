from pydantic import BaseModel, Field
from typing import List, Optional

class RedTeamAction(BaseModel):
    technique: str = Field(description="MITRE ATT&CK Technique ID (e.g., T1003)")
    technique_name: str = Field(description="Name of the technique")
    vector_type: str = Field(description="Network | RF | Optical | Quantum")
    source_node_id: str = Field(description="ID of the source node")
    target_node_id: str = Field(description="ID of the target node")
    cvss_score: float = Field(description="Base CVSS v3.1 score for the exploit")
    stage: str = Field(description="Kill chain stage")
    payload_description: str = Field(description="Brief description of the simulated payload")

class BlueTeamResponse(BaseModel):
    action_type: str = Field(description="MITRE D3FEND Countermeasure (e.g., Endpoint Isolation)")
    oaadf_remediation_payload: Optional[dict] = Field(description="Cross-cloud remediation payload (AWS/Azure/GCP)")
    immunity_update: bool = Field(description="Whether to flag the node as oaadf_immune = True")
    recommendation: str = Field(description="Purple Team recommendation")
