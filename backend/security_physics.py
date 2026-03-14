import math
from neo4j import GraphDatabase
import os

class SecurityPhysics:
    def __init__(self):
        self.driver = GraphDatabase.driver(
            os.getenv("NEO4J_URI", "bolt://localhost:7687"),
            auth=(os.getenv("NEO4J_USER", "neo4j"), os.getenv("NEO4J_PASSWORD", "password"))
        )

    def close(self):
        self.driver.close()

    def validate_access(self, source_id: str, target_id: str, vector_type: str) -> bool:
        """
        Validates access based on DoD Orange Book (DAC/MAC) and physical proximity.
        """
        if vector_type == "Network":
            return self._check_network_access(source_id, target_id)
        elif vector_type in ["RF", "Optical"]:
            return self._check_physical_proximity(source_id, target_id)
        elif vector_type == "Quantum":
            return self._check_quantum_feasibility(target_id)
        return False

    def _check_network_access(self, source_id: str, target_id: str) -> bool:
        with self.driver.session() as session:
            # Check for direct or routed logical paths with ALLOW ACL
            query = """
            MATCH (s:Node {id: $source_id}), (t:Node {id: $target_id})
            MATCH path = shortestPath((s)-[:ROUTED_TO|CONNECTED_TO*]-(t))
            WHERE all(r IN relationships(path) WHERE r.acl = 'ALLOW')
            RETURN path
            """
            result = session.run(query, source_id=source_id, target_id=target_id)
            return result.single() is not None

    def _check_physical_proximity(self, source_id: str, target_id: str) -> bool:
        with self.driver.session() as session:
            # Check for physical proximity for air-gap bridging (TEMPEST/RF)
            query = """
            MATCH (s:Node {id: $source_id})-[r:PHYSICALLY_PROXIMATE]-(t:Node {id: $target_id})
            RETURN r.distance_meters as distance, r.wall_material as material
            """
            result = session.run(query, source_id=source_id, target_id=target_id)
            record = result.single()
            if record:
                # Physics logic: RF bridging fails if distance > 5m or material is lead-shielded
                if record["distance"] <= 5.0 and record["material"] != "lead":
                    return True
            return False

    def _check_quantum_feasibility(self, target_id: str) -> bool:
        with self.driver.session() as session:
            # Quantum attacks succeed if node is NOT PQC compliant
            query = """
            MATCH (t:Node {id: $target_id})
            RETURN t.pqc_compliant as pqc
            """
            result = session.run(query, target_id=target_id)
            record = result.single()
            return record and not record["pqc"]

    def calculate_cvss_success(self, base_score: float) -> bool:
        """
        Determines success based on CVSS v3.1 probability.
        """
        # Simple probability mapping: Score 10.0 = 90% success, 1.0 = 10%
        import random
        threshold = base_score / 11.0
        return random.random() < threshold
