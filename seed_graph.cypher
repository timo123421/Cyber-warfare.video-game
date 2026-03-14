// --- TIER 1: SME INFRASTRUCTURE ---
CREATE (sme_router:Router {id: 'sme_r1', tier: 1, label: 'SME Edge Router', status: 'online'})
CREATE (sme_switch:Switch {id: 'sme_sw1', tier: 1, label: 'SME Core Switch', status: 'online'})
CREATE (sme_dc:Server {id: 'sme_dc1', tier: 1, label: 'SME Domain Controller', type: 'domain-controller', os: 'Windows Server 2019'})
CREATE (sme_ws1:Workstation {id: 'sme_ws1', tier: 1, label: 'SME Admin PC', os: 'Windows 10'})
CREATE (sme_ws2:Workstation {id: 'sme_ws2', tier: 1, label: 'SME Finance PC', os: 'Windows 10'})

CREATE (sme_router)-[:CONNECTED]->(sme_switch)
CREATE (sme_switch)-[:CONNECTED]->(sme_dc)
CREATE (sme_switch)-[:CONNECTED]->(sme_ws1)
CREATE (sme_switch)-[:CONNECTED]->(sme_ws2)

// --- TIER 2: GLOBAL ENTERPRISE (ZERO TRUST & DMZ) ---
CREATE (ent_dmz_fw:Firewall {id: 'ent_fw_dmz', tier: 2, label: 'DMZ Firewall', policy: 'Strict'})
CREATE (ent_web:Server {id: 'ent_web1', tier: 2, label: 'Public Web Server', type: 'web', zone: 'DMZ'})
CREATE (ent_app:Server {id: 'ent_app1', tier: 2, label: 'Internal App Server', type: 'app', zone: 'Internal'})
CREATE (ent_db:Server {id: 'ent_db1', tier: 2, label: 'Customer DB', type: 'database', zone: 'Secure'})

CREATE (ent_dmz_fw)-[:PROTECTS]->(ent_web)
CREATE (ent_web)-[:API_CALL {protocol: 'mTLS'}]->(ent_app)
CREATE (ent_app)-[:QUERIES]->(ent_db)

// --- TIER 3: NATION-STATE (CRITICAL INFRASTRUCTURE) ---
// BGP Peers
CREATE (bgp_as1:BGP_Peer {id: 'bgp_as1', tier: 3, label: 'Tier 1 ISP AS1', asn: 65001})
CREATE (bgp_as2:BGP_Peer {id: 'bgp_as2', tier: 3, label: 'National Backbone AS2', asn: 65002})
CREATE (bgp_as1)-[:BGP_SESSION {status: 'established'}]->(bgp_as2)

// Satellite Ground Station
CREATE (sat_ground:GroundStation {id: 'sat_gs1', tier: 3, label: 'SATCOM Uplink Alpha'})
CREATE (sat_orbit:Satellite {id: 'sat_v1', tier: 3, label: 'Geo-Orbit Comms Sat'})
CREATE (sat_ground)-[:UPLINK {frequency: 'Ku-band'}]->(sat_orbit)

// SCADA/ICS (Refinery)
CREATE (ics_plc1:PLC {id: 'ics_plc1', tier: 3, label: 'Pressure Control PLC', ring: 0})
CREATE (ics_scada:SCADA_Master {id: 'ics_scada1', tier: 3, label: 'Refinery HMI/SCADA', ring: 3})
CREATE (ics_scada)-[:MODBUS_TCP]->(ics_plc1)

// Submarine Cable
CREATE (sub_cable:SubmarineCable {id: 'sub_c1', tier: 3, label: 'Trans-Atlantic Fiber 1', capacity: '100Tbps'})
CREATE (bgp_as1)-[:PHYSICAL_LINK]->(sub_cable)
