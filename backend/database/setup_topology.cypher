// Phase 1: Base TOGAF/DoDAF Compliant Network Topology
// ---------------------------------------------------------

// 1. Clear existing data
MATCH (n) DETACH DELETE n;

// 2. Create Network Zones (Trust Boundaries)
CREATE (dmz:Zone {name: 'DMZ', security_level: 5, description: 'Public Facing Services'})
CREATE (internal:Zone {name: 'Internal', security_level: 10, description: 'Corporate Network'})
CREATE (ot:Zone {name: 'OT-ICS', security_level: 15, description: 'Industrial Control Systems - Air Gapped'})

// 3. Create Infrastructure Nodes
CREATE (dmz_router:Node:Router {
    id: 'dmz-router-01',
    name: 'DMZ Edge Router',
    ip: '10.0.1.1',
    os: 'Cisco IOS-XE',
    status: 'secure',
    zone: 'DMZ'
})

CREATE (int_switch:Node:Switch {
    id: 'int-switch-01',
    name: 'Core Internal Switch',
    ip: '10.0.2.1',
    os: 'Arista EOS',
    status: 'secure',
    zone: 'Internal'
})

// 4. Create Critical Assets
CREATE (ad_dc:Node:Server:DomainController {
    id: 'ad-dc-01',
    name: 'Primary Domain Controller',
    ip: '10.0.2.10',
    os: 'Windows Server 2022',
    status: 'secure',
    zone: 'Internal',
    pqc_compliant: false
})

CREATE (pqc_server:Node:Server {
    id: 'pqc-srv-01',
    name: 'Quantum-Safe File Server',
    ip: '10.0.2.20',
    os: 'Ubuntu 22.04 (OQS-Enabled)',
    status: 'secure',
    zone: 'Internal',
    pqc_compliant: true,
    encryption: 'Kyber-1024'
})

CREATE (ics_plc:Node:ICS:PLC {
    id: 'ics-plc-01',
    name: 'Refinery Pressure Controller',
    ip: '192.168.50.10',
    os: 'Siemens S7-1500',
    status: 'secure',
    zone: 'OT-ICS',
    air_gapped: true
})

// 5. Create Workstations
CREATE (ws01:Node:Workstation {
    id: 'ws-01',
    name: 'Admin Workstation',
    ip: '10.0.2.101',
    os: 'Windows 11',
    status: 'secure',
    zone: 'Internal'
})

// 6. Establish Relationships (Topology & Access)
// DMZ to Internal via Router
CREATE (dmz_router)-[:CONNECTS_TO {bandwidth: '10Gbps', latency: '1ms'}]->(int_switch)

// Internal Switch to Assets
CREATE (int_switch)-[:CONNECTS_TO]->(ad_dc)
CREATE (int_switch)-[:CONNECTS_TO]->(pqc_server)
CREATE (int_switch)-[:CONNECTS_TO]->(ws01)

// Access Controls (DoD Orange Book Logic)
CREATE (admin:User {id: 'u-admin', name: 'Network Admin', clearance: 'TOP_SECRET'})
CREATE (admin)-[:HAS_ACCESS {type: 'RDP', port: 3389}]->(ad_dc)
CREATE (admin)-[:HAS_ACCESS {type: 'SSH', port: 22}]->(pqc_server)

// Air-Gap Physics (No logical connection to OT-ICS)
// Proximity is defined for EMSEC/TEMPEST attacks later
SET ics_plc.physical_location = 'Sector-7G'
SET ws01.physical_location = 'Sector-7G' // ws01 is physically near the air-gapped PLC
