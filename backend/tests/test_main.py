import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock, patch
from main import app, get_db, SimulationTick, TelemetryEvent

# Mocking the FastAPI client
client = TestClient(app)

# 1. TEST: Authentication Dev Bypass
def test_auth_dev_bypass():
    """Validates that the 'ENTER TEST MODE' logic returns a valid mock JWT."""
    response = client.post("/api/auth/guest")
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    # Ensure role is assigned correctly
    assert data["user"]["role"] in ["IAB", "SOC Analyst", "Commander"]

# 2. TEST: Pydantic Prompt Validation
def test_prompt_schema_validation():
    """Ensures the backend correctly validates incoming player prompts against the schema."""
    valid_payload = {
        "node_id": "Finance-DB",
        "tactic": "Credential Access",
        "prompt": "Agent, extract LSASS memory using a neural-obfuscated dump tool."
    }
    # This checks the Pydantic model used in the endpoint
    # Assuming an endpoint exists at /api/game/action
    response = client.post("/api/game/action", json=valid_payload, headers={"Authorization": "Bearer test-token"})
    assert response.status_code == 200

def test_prompt_schema_invalid():
    """Ensures malformed prompts are rejected before reaching the LLM."""
    invalid_payload = {
        "node_id": "Finance-DB",
        # Missing tactic
        "prompt": "hack it"
    }
    response = client.post("/api/game/action", json=invalid_payload)
    assert response.status_code == 422 # Unprocessable Entity

# 3. TEST: Graph Mutation Logic (Neo4j Mock)
@patch("main.neo4j_driver")
def test_graph_mutation_on_success(mock_driver):
    """Verifies that a successful attack triggers the correct Cypher query in Neo4j."""
    mock_session = MagicMock()
    mock_driver.session.return_value.__enter__.return_value = mock_session
    
    # Simulate a successful prompt evaluation
    # This logic would be inside the 'Tick' execution
    node_id = "Finance-DB"
    faction = "RED"
    
    # Execute the mock update
    from main import update_node_status
    update_node_status(node_id, faction)
    
    expected_query = "MATCH (n {id: $node_id}) SET n.status = 'COMPROMISED', n.controlled_by = $faction"
    mock_session.run.assert_called_with(expected_query, node_id=node_id, faction=faction)

# 4. TEST: WebSocket Broadcast (Redis Mock)
@pytest.mark.asyncio
async def test_websocket_broadcast_sync():
    """Tests if the tick data is correctly serialized and pushed to the Redis channel."""
    with patch("main.redis_client.publish", new_callable=AsyncMock) as mock_publish:
        test_event = TelemetryEvent(
            type="ATTACK",
            technique="T1003",
            success=True,
            source_node_id="IAB-Laptop",
            target_node_id="Finance-DC"
        )
        tick = SimulationTick(tick_id=1, events=[test_event])
        
        from main import broadcast_tick
        await broadcast_tick(tick)
        
        mock_publish.assert_called_once()
        published_data = mock_publish.call_args[0][1]
        assert '"tick_id":1' in published_data
