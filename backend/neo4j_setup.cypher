// 1. Corporate HQ - Active Directory Environment
CREATE (dc:Node:DomainController {
    id: 'DC_01', 
    label: 'Primary DC', 
    os: 'Windows Server 2022', 
    zone: 'INTERNAL', 
    ip: '10.0.1.5',
    hardware_rings: ['Ring 3', 'Ring 0', 'Ring -1', 'Ring -2', 'Ring -3'],
    pqc_enabled: false
})
CREATE (ws:Node:Workstation {
    id: 'WS_01', 
    label: 'Finance Workstation', 
    os: 'Windows 11', 
    zone: 'INTERNAL', 
    ip: '10.0.1.50',
    hardware_rings: ['Ring 3', 'Ring 0']
})
CREATE (ws)-[:MEMBER_OF_DOMAIN]->(dc)

// 2. Virtualization Layer (Hypervisors)
CREATE (hv:Node:Hypervisor {
    id: 'HV_01', 
    label: 'ESXi Host 01', 
    type: 'Type 1', 
    zone: 'SERVER_FARM',
    hardware_rings: ['Ring 3', 'Ring 0', 'Ring -1']
})
CREATE (srv_vm:Node:Server {
    id: 'VM_SRV_01', 
    label: 'Web Server VM', 
    os: 'Ubuntu 22.04', 
    zone: 'DMZ'
})
CREATE (srv_vm)-[:HOSTED_ON {interface: 'Hypercall'}]->(hv)

// 3. Air-Gapped ICS/SCADA Segment
CREATE (plc:Node:PLC {
    id: 'PLC_01', 
    label: 'Refinery PLC', 
    firmware: 'RTOS', 
    zone: 'OT', 
    air_gapped: true,
    hardware_bus: ['SPI', 'UART']
})
CREATE (hmi:Node:Server {
    id: 'HMI_01', 
    label: 'SCADA HMI', 
    os: 'Embedded Linux', 
    zone: 'OT', 
    air_gapped: true
})
CREATE (hmi)-[:PHYSICALLY_CONNECTED]->(plc)

// 4. PQC Hardened Nodes
CREATE (pqc_vault:Node:Server {
    id: 'PQC_VAULT', 
    label: 'Quantum-Secure Vault', 
    encryption: 'Dilithium/Kyber', 
    zone: 'SECURE',
    pqc_enabled: true
})

// 5. Network Infrastructure
CREATE (fw:Node:Firewall {id: 'FW_01', label: 'Edge Firewall', zone: 'DMZ', type: 'SPI'})
CREATE (fw)-[:PROTECTS]->(dc)
CREATE (fw)-[:PROTECTS]->(ws)
CREATE (fw)-[:PROTECTS]->(hv)

// 6. Attacker Entry Point
CREATE (attacker:Node:Attacker {id: 'RED_TEAM_C2', label: 'External C2', zone: 'INTERNET'})
CREATE (attacker)-[:TARGETS {vector: 'Network'}]->(fw)
