"""
Static mission definitions and narrative choice registry for The Zero-Day War campaign.
All missions are pre-instantiated MissionBriefing objects so they can be imported
without a DB connection.
"""
from typing import Dict, Any
from .schemas import MissionBriefing, MissionObjective, NarrativeChoice

# ─── ACT 1 — The First Breach (Tier 1, 5 missions) ───────────────────────────

ACT1: list[MissionBriefing] = [
    MissionBriefing(
        mission_id="t1_m1_telecom",
        title="Silent Entry",
        type="infiltration",
        briefing_text=(
            "A regional telecom, NovaTel, holds subscriber metadata for 14 million citizens. "
            "Their VPN gateway runs an unpatched CVE. Slip in, exfiltrate the routing tables, "
            "and leave no trace. One alert and the hunt begins."
        ),
        objectives=[
            MissionObjective(id="o1", description="Exploit NovaTel VPN gateway (CVE-2024-1337)"),
            MissionObjective(id="o2", description="Exfiltrate subscriber routing table"),
            MissionObjective(id="o3", description="Maintain alert level below 50% throughout"),
        ],
        difficulty=1,
        reward_currency=300,
        reward_infamy=50,
        status="available",
        requires_flags=[],
        narrative_unlocks=["telecom_data_acquired"],
    ),
    MissionBriefing(
        mission_id="t1_m2_substation",
        title="Blackout Protocol",
        type="sabotage",
        briefing_text=(
            "The Meridian Grid substation feeds power to a government data center. "
            "A precisely timed overload will erase three months of surveillance logs. "
            "You have six minutes before physical security resets the breakers."
        ),
        objectives=[
            MissionObjective(id="o1", description="Breach SCADA control interface"),
            MissionObjective(id="o2", description="Overload substation transformers"),
            MissionObjective(id="o3", description="Exfil before 6-minute physical lockdown"),
        ],
        difficulty=2,
        reward_currency=450,
        reward_infamy=80,
        status="locked",
        requires_flags=["telecom_data_acquired"],
        narrative_unlocks=["grid_sabotage_known"],
    ),
    MissionBriefing(
        mission_id="t1_m3_retaliation",
        title="First Blood",
        type="defense",
        briefing_text=(
            "They found your first footprint. A corporate threat-hunting team has triangulated "
            "your relay chain and is burning through your anonymity layers. Hold the perimeter. "
            "Every second you survive buys time to shift your infrastructure."
        ),
        objectives=[
            MissionObjective(id="o1", description="Keep traceback progress below 100%"),
            MissionObjective(id="o2", description="Survive 5 incoming waves"),
            MissionObjective(id="o3", description="Deploy at least one Hunter-Killer drone"),
        ],
        difficulty=2,
        reward_currency=500,
        reward_infamy=100,
        status="locked",
        requires_flags=["grid_sabotage_known"],
        narrative_unlocks=["survived_first_hunt"],
    ),
    MissionBriefing(
        mission_id="t1_m4_senator",
        title="The Senator's Leverage",
        type="infiltration",
        briefing_text=(
            "Senator Hayes sits on the intelligence oversight committee. His private servers "
            "contain damning correspondence. You have two paths: blackmail him for server access, "
            "or exfiltrate the files and expose him. Choose wisely — both doors close after."
        ),
        objectives=[
            MissionObjective(id="o1", description="Breach Senator Hayes private mail server"),
            MissionObjective(id="o2", description="Exfiltrate correspondence archive"),
            MissionObjective(id="o3", description="Make narrative choice: leverage or expose"),
        ],
        difficulty=3,
        reward_currency=600,
        reward_infamy=150,
        status="locked",
        requires_flags=["survived_first_hunt"],
        narrative_unlocks=["senator_compromised"],
    ),
    MissionBriefing(
        mission_id="t1_m5_financial",
        title="Dark Liquidity",
        type="infiltration",
        briefing_text=(
            "The Arco Bank settlement layer processes $40B daily. A well-placed transaction "
            "ghost will fund your operation for the next six months. No violence — pure math."
        ),
        objectives=[
            MissionObjective(id="o1", description="Gain SWIFT gateway access via spear-phish"),
            MissionObjective(id="o2", description="Insert ghost transactions (under detection threshold)"),
            MissionObjective(id="o3", description="Cover tracks in audit log"),
        ],
        difficulty=3,
        reward_currency=1200,
        reward_infamy=200,
        status="locked",
        requires_flags=["senator_compromised"],
        narrative_unlocks=["act1_complete", "architect_first_contact"],
    ),
]

# ─── ACT 2 — The Geopolitical Web (Tier 2, 7 missions) ───────────────────────

ACT2: list[MissionBriefing] = [
    MissionBriefing(
        mission_id="t2_m1_satellite",
        title="Ghost Signal",
        type="infiltration",
        briefing_text=(
            "The Architect's network rides on a constellation of privately owned LEO satellites. "
            "Intercept the downlink beacon and map the C2 infrastructure without triggering "
            "the automated burn protocol."
        ),
        objectives=[
            MissionObjective(id="o1", description="Locate and lock onto target satellite downlink"),
            MissionObjective(id="o2", description="Passive intercept — no active probes"),
            MissionObjective(id="o3", description="Decode C2 beacon payload"),
        ],
        difficulty=3,
        reward_currency=800,
        reward_infamy=250,
        status="locked",
        requires_flags=["architect_first_contact"],
        narrative_unlocks=["architect_c2_mapped"],
    ),
    MissionBriefing(
        mission_id="t2_m2_hospital",
        title="Hippocratic Exploit",
        type="infiltration",
        briefing_text=(
            "A hospital network stores biometric data The Architect uses for deep-cover identity "
            "fabrication. Extract the database without disrupting patient care systems — a single "
            "flatline event will trigger a federal investigation."
        ),
        objectives=[
            MissionObjective(id="o1", description="Breach hospital network via medical IoT pivot"),
            MissionObjective(id="o2", description="Exfiltrate biometric DB without touching critical care systems"),
            MissionObjective(id="o3", description="Maintain zero patient impact"),
        ],
        difficulty=4,
        reward_currency=900,
        reward_infamy=300,
        status="locked",
        requires_flags=["architect_first_contact"],
        narrative_unlocks=["biometric_db_acquired"],
    ),
    MissionBriefing(
        mission_id="t2_m3_nation_state",
        title="False Flag",
        type="sabotage",
        briefing_text=(
            "Frame a rival nation-state for a coordinated infrastructure attack. Plant "
            "attribution artifacts in the target network that will hold up to forensic scrutiny "
            "for at least 72 hours — enough for the narrative to set."
        ),
        objectives=[
            MissionObjective(id="o1", description="Deploy attribution artifacts in 3 separate networks"),
            MissionObjective(id="o2", description="Artifacts must survive forensic scan"),
            MissionObjective(id="o3", description="Complete before global CTI feeds correlate"),
        ],
        difficulty=4,
        reward_currency=1100,
        reward_infamy=400,
        status="locked",
        requires_flags=["architect_c2_mapped"],
        narrative_unlocks=["false_flag_planted"],
    ),
    MissionBriefing(
        mission_id="t2_m4_rogue_ai",
        title="Model Poisoning",
        type="infiltration",
        briefing_text=(
            "A military AI risk-assessment model is feeding flawed intelligence upward. "
            "Poison its training data with a carefully crafted adversarial dataset — "
            "the model will confidently recommend the wrong targets for six months."
        ),
        objectives=[
            MissionObjective(id="o1", description="Access model training pipeline via MLOps endpoint"),
            MissionObjective(id="o2", description="Inject adversarial dataset (< 3% anomaly rate)"),
            MissionObjective(id="o3", description="Validate poisoning is undetected by eval suite"),
        ],
        difficulty=5,
        reward_currency=1500,
        reward_infamy=500,
        status="locked",
        requires_flags=["biometric_db_acquired"],
        narrative_unlocks=["ai_poisoned"],
    ),
    MissionBriefing(
        mission_id="t2_m5_blackmail_path",
        title="Political Leverage",
        type="infiltration",
        briefing_text=(
            "The blackmailed senator has outlived his usefulness — and he's starting to talk. "
            "Access the congressional committee's secure enclave and ensure the classified "
            "budget vote goes the right way. One wrong move and Hayes burns you publicly."
        ),
        objectives=[
            MissionObjective(id="o1", description="Breach congressional secure enclave"),
            MissionObjective(id="o2", description="Alter committee vote record"),
            MissionObjective(id="o3", description="Suppress Hayes leak attempt"),
        ],
        difficulty=4,
        reward_currency=1000,
        reward_infamy=350,
        status="locked",
        requires_flags=["blackmailed_politician"],
        narrative_unlocks=["vote_manipulated"],
    ),
    MissionBriefing(
        mission_id="t2_m6_expose_path",
        title="Public Record",
        type="sabotage",
        briefing_text=(
            "You chose to expose Hayes. His fall triggered a congressional investigation that "
            "inadvertently buried the Architect's surveillance program. Now leverage that "
            "bureaucratic chaos to delete the classified warrants targeting your network."
        ),
        objectives=[
            MissionObjective(id="o1", description="Access DOJ secure document management system"),
            MissionObjective(id="o2", description="Delete 12 classified surveillance warrants"),
            MissionObjective(id="o3", description="Leave no modification timestamp"),
        ],
        difficulty=4,
        reward_currency=1000,
        reward_infamy=350,
        status="locked",
        requires_flags=["senator_exposed"],
        narrative_unlocks=["warrants_deleted"],
    ),
    MissionBriefing(
        mission_id="t2_m7_architect_trap",
        title="The Honeypot",
        type="defense",
        briefing_text=(
            "The Architect has set a trap. An entire network segment appears vulnerable — "
            "it's bait. Navigate the honeynet, extract the real intelligence buried inside, "
            "and escape before the counter-trace completes and your identity is burned."
        ),
        objectives=[
            MissionObjective(id="o1", description="Identify real nodes vs honeypot nodes"),
            MissionObjective(id="o2", description="Extract Architect dossier fragment"),
            MissionObjective(id="o3", description="Escape before counter-trace reaches 100%"),
        ],
        difficulty=5,
        reward_currency=2000,
        reward_infamy=600,
        status="locked",
        requires_flags=["act1_complete"],
        narrative_unlocks=["act2_complete", "architect_identity_partial"],
    ),
]

# ─── ACT 3 — Endgame: Confront The Architect (Tier 3, 5 missions) ────────────

ACT3: list[MissionBriefing] = [
    MissionBriefing(
        mission_id="t3_m1_nuke_option",
        title="Dead Man's Switch",
        type="infiltration",
        briefing_text=(
            "The Architect's kill switch is a cryptographic dead-man's circuit distributed "
            "across 9 air-gapped nodes in 6 jurisdictions. Disable all 9 before the 90-second "
            "reset cycle or every piece of evidence you hold self-destructs."
        ),
        objectives=[
            MissionObjective(id="o1", description="Breach all 9 air-gapped nodes simultaneously"),
            MissionObjective(id="o2", description="Disable kill switch before reset cycle"),
            MissionObjective(id="o3", description="Preserve evidence chain integrity"),
        ],
        difficulty=5,
        reward_currency=3000,
        reward_infamy=800,
        status="locked",
        requires_flags=["act2_complete", "architect_identity_partial"],
        narrative_unlocks=["kill_switch_disabled"],
    ),
    MissionBriefing(
        mission_id="t3_m2_final_defense",
        title="Last Stand",
        type="defense",
        briefing_text=(
            "Every agency the Architect controls is burning your infrastructure simultaneously. "
            "This is a coordinated erasure operation. Survive 10 waves of elite hunter-killers "
            "while your extraction route is being prepared. No retreat."
        ),
        objectives=[
            MissionObjective(id="o1", description="Survive 10 elite hunter-killer waves"),
            MissionObjective(id="o2", description="Maintain at least 1 live relay node"),
            MissionObjective(id="o3", description="Keep traceback below 80% average"),
        ],
        difficulty=5,
        reward_currency=4000,
        reward_infamy=1000,
        status="locked",
        requires_flags=["kill_switch_disabled"],
        narrative_unlocks=["final_stand_survived"],
    ),
    MissionBriefing(
        mission_id="t3_m3_zero_day",
        title="Zero-Day Reckoning",
        type="infiltration",
        briefing_text=(
            "The Architect's personal command bunker runs a custom OS built on a zero-day "
            "no one else knows exists. You found the flaw buried in leaked source code from "
            "six years ago. One shot. One exploit. Make it count."
        ),
        objectives=[
            MissionObjective(id="o1", description="Weaponize the zero-day exploit"),
            MissionObjective(id="o2", description="Breach The Architect's personal command OS"),
            MissionObjective(id="o3", description="Maintain access for 60 seconds — enough to copy everything"),
        ],
        difficulty=5,
        reward_currency=5000,
        reward_infamy=1500,
        status="locked",
        requires_flags=["final_stand_survived"],
        narrative_unlocks=["architect_breached"],
    ),
    MissionBriefing(
        mission_id="t3_m4_evidence_burn",
        title="The Reckoning",
        type="sabotage",
        briefing_text=(
            "You're inside The Architect's world. Every dirty secret, every compromised official, "
            "every covert operation — it's all here. Do you burn it all in a global leak, "
            "or sell it to the highest bidder and vanish forever?"
        ),
        objectives=[
            MissionObjective(id="o1", description="Secure full archive copy"),
            MissionObjective(id="o2", description="Make final narrative choice: Leak or Sell"),
            MissionObjective(id="o3", description="Escape before containment lockdown"),
        ],
        difficulty=5,
        reward_currency=0,
        reward_infamy=2000,
        status="locked",
        requires_flags=["architect_breached"],
        narrative_unlocks=["endgame_choice_made"],
    ),
    MissionBriefing(
        mission_id="t3_m5_epilogue",
        title="Ghost Protocol",
        type="defense",
        briefing_text=(
            "Whatever you chose, the world is changing. But one last hunter knows your face. "
            "The Architect's personal security AI has your biometrics and will never stop. "
            "Destroy it. Permanently. Then disappear."
        ),
        objectives=[
            MissionObjective(id="o1", description="Locate the personal security AI node"),
            MissionObjective(id="o2", description="Defeat AI guardian in 3 phases"),
            MissionObjective(id="o3", description="Purge all identity records and vanish"),
        ],
        difficulty=5,
        reward_currency=10000,
        reward_infamy=3000,
        status="locked",
        requires_flags=["endgame_choice_made"],
        narrative_unlocks=["campaign_complete"],
    ),
]

# ─── Full mission list ────────────────────────────────────────────────────────

ALL_MISSIONS: list[MissionBriefing] = ACT1 + ACT2 + ACT3

# ─── Narrative choices registry ──────────────────────────────────────────────

NARRATIVE_CHOICES: Dict[str, Dict[str, str]] = {
    "blackmail_senator": {
        "key": "blackmail_senator",
        "label": "Blackmail Senator Hayes for server access",
        "consequence_hint": "Faster access. Public trust -20. Unlocks: Political Leverage arc.",
        "flag_set": "blackmailed_politician",
    },
    "expose_senator": {
        "key": "expose_senator",
        "label": "Exfiltrate files and expose Hayes publicly",
        "consequence_hint": "Burns a resource. Congressional chaos covers your tracks. Unlocks: Public Record arc.",
        "flag_set": "senator_exposed",
    },
    "leak_archive": {
        "key": "leak_archive",
        "label": "Release The Architect's archive to the public",
        "consequence_hint": "Maximum infamy. Global chaos. You become a legend — and a target.",
        "flag_set": "archive_leaked",
    },
    "sell_archive": {
        "key": "sell_archive",
        "label": "Sell the archive to the highest bidder and vanish",
        "consequence_hint": "+10,000 credits. Low infamy. You disappear into history.",
        "flag_set": "archive_sold",
    },
}
