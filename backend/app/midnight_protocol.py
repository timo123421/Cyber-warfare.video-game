"""
Midnight Protocol Gameplay Engine:
- Hardware Cyberdecks (8-14 Slices)
- 12 Upgradable Programs (Dagger, Cloak, Mask, Sniffer, Leech, Hive, Tunnel,
  Rainbow, Spoon, Gatekeeper, Purge, Rollback)
- 6 Authentic ICE & SysOp Daemons (Icewall, Hangman, Scorpion, Crow Tracer,
  Euler Gate, Kraken Hunter Daemon)
- 10 Encrypted Fixer Inbox Contracts with White / Grey / Black Hat Alignment
- Shared Slash-Command Parser & Real-Time Execution for War Room + Co-op Netrun
"""
from __future__ import annotations

import hashlib
import random
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from . import models

# ─── HARDWARE CYBERDECKS ──────────────────────────────────────────────────────

DECK_CHASSIS: List[Dict[str, Any]] = [
    {
        "key": "mk1_homebrew",
        "name": "Data's Homebrew Rig",
        "max_slices": 8,
        "cost": 0,
        "discount_cost": 0,
        "discount_rule": None,
        "perk": "Balanced starter deck (8 Processing Slices)",
        "description": "Custom-soldered cyberdeck salvaged after DigiSec raided your safehouse. Reliable, quiet, and endlessly moddable.",
        "accent": "#06b6d4",
        "bonuses": {},
    },
    {
        "key": "predictive_processor",
        "name": "Predictive Processor",
        "max_slices": 10,
        "cost": 400,
        "discount_cost": 300,
        "discount_rule": {"axis": "grey_hat", "min": 25, "label": "Grey Hat 25+ Discount"},
        "perk": "10 Slices · +20% Sniffer/Rainbow & -10% Trace gain",
        "description": "Pre-computes network routing tables and cipher keyspaces two hops ahead of the SysOp.",
        "accent": "#22c55e",
        "bonuses": {"recon": 0.20, "trace_mult": 0.90},
    },
    {
        "key": "overclock_blade",
        "name": "Kraken Overclock Blade",
        "max_slices": 12,
        "cost": 900,
        "discount_cost": 700,
        "discount_rule": {"axis": "black_hat", "min": 25, "label": "Black Hat 25+ Discount"},
        "perk": "12 Slices · +25% Dagger/Hive breach & +15% Leech credits",
        "description": "Liquid-cooled dark-market blade ripped from a Syndicate bot-farm. Melts Icewalls and drains treasuries fast.",
        "accent": "#ef4444",
        "bonuses": {"breach": 0.25, "siphon": 0.15},
    },
    {
        "key": "digisec_phantom",
        "name": "DigiSec Phantom Neural",
        "max_slices": 14,
        "cost": 1400,
        "discount_cost": 1100,
        "discount_rule": {"axis": "white_hat", "min": 35, "label": "White Hat 35+ Discount"},
        "perk": "14 Slices · -25% Trace gain & +25% Gatekeeper armor",
        "description": "Classified federal counter-intrusion chassis. Ghost-level stealth paired with fortress-grade firewall synthesis.",
        "accent": "#a855f7",
        "bonuses": {"trace_mult": 0.75, "shield": 0.25},
    },
]

DECK_BY_KEY = {d["key"]: d for d in DECK_CHASSIS}

# ─── 12 AUTHENTIC MIDNIGHT PROTOCOL PROGRAMS ──────────────────────────────────

PROGRAM_CATALOG: List[Dict[str, Any]] = [
    {
        "key": "dagger",
        "name": "Dagger",
        "command": "/dagger",
        "category": "offense",
        "icon": "bolt",
        "color": "#f43f5e",
        "uses_slices": True,
        "upgrade_costs": [0, 250, 500],
        "alignment_hint": "black",
        "summary": "High-precision ICE breaker. Punches through Firewalls, Icewalls, Hangman, and stuns Kraken Daemons.",
    },
    {
        "key": "cloak",
        "name": "Cloak",
        "command": "/cloak",
        "category": "stealth",
        "icon": "visibility_off",
        "color": "#38bdf8",
        "uses_slices": True,
        "upgrade_costs": [0, 250, 500],
        "alignment_hint": "grey",
        "summary": "Passive stealth daemon. Every allocated Slice suppresses Trace buildup across all network actions.",
    },
    {
        "key": "mask",
        "name": "Mask",
        "command": "/mask",
        "category": "stealth",
        "icon": "masks",
        "color": "#818cf8",
        "uses_slices": True,
        "upgrade_costs": [200, 350, 600],
        "alignment_hint": "grey",
        "summary": "Active signature spoofer. Immediately scrubs Trace and grants 2 turns of Crow Tracer sensor immunity.",
    },
    {
        "key": "sniffer",
        "name": "Sniffer",
        "command": "/sniffer",
        "category": "recon",
        "icon": "radar",
        "color": "#22d3ee",
        "uses_slices": True,
        "upgrade_costs": [0, 200, 450],
        "alignment_hint": "grey",
        "summary": "Deep packet recon. Reveals concealed ICE, Credit caches, Data files, and weakens Vault cipher locks.",
    },
    {
        "key": "leech",
        "name": "Leech",
        "command": "/leech",
        "category": "extraction",
        "icon": "currency_bitcoin",
        "color": "#facc15",
        "uses_slices": True,
        "upgrade_costs": [0, 250, 550],
        "alignment_hint": "black",
        "summary": "Siphons Dark-Web Credits from Financial hubs and downloads classified Data payloads once ICE is cleared.",
    },
    {
        "key": "hive",
        "name": "Hive",
        "command": "/hive",
        "category": "offense",
        "icon": "hub",
        "color": "#fb7185",
        "uses_slices": True,
        "upgrade_costs": [450, 650, 950],
        "alignment_hint": "black",
        "summary": "Multi-threaded swarm attack. Damages ICE on the target node AND all directly linked neighbor nodes.",
    },
    {
        "key": "tunnel",
        "name": "Tunnel",
        "command": "/tunnel",
        "category": "traversal",
        "icon": "route",
        "color": "#34d399",
        "uses_slices": True,
        "upgrade_costs": [350, 550, 800],
        "alignment_hint": "grey",
        "summary": "Encrypted quantum hop. Jump directly to nodes 2-3 hops away, bypassing intermediate Icewalls & Euler Gates.",
    },
    {
        "key": "rainbow",
        "name": "Rainbow",
        "command": "/rainbow",
        "category": "extraction",
        "icon": "vpn_key",
        "color": "#e879f9",
        "uses_slices": True,
        "upgrade_costs": [300, 500, 750],
        "alignment_hint": "grey",
        "summary": "Precomputed hash-table cracker. Shreds encrypted Vault (v0) & Admin cipher locks rapidly.",
    },
    {
        "key": "spoon",
        "name": "Spoon",
        "command": "/spoon",
        "category": "traversal",
        "icon": "key_off",
        "color": "#2dd4bf",
        "uses_slices": True,
        "upgrade_costs": [400, 600, 850],
        "alignment_hint": "white",
        "summary": "Silent logic-gate exploit. Disables Euler Gates & Crow Tracers with ZERO Trace increase.",
    },
    {
        "key": "gatekeeper",
        "name": "Gatekeeper",
        "command": "/gatekeeper",
        "category": "defense",
        "icon": "shield",
        "color": "#60a5fa",
        "uses_slices": True,
        "upgrade_costs": [250, 450, 700],
        "alignment_hint": "white",
        "summary": "SysOp defense barrier. Fortifies nodes with friendly Firewall armor, cleanses breaches, and slows attackers.",
    },
    {
        "key": "purge",
        "name": "Purge",
        "command": "/purge",
        "category": "defense",
        "icon": "cleaning_services",
        "color": "#4ade80",
        "uses_slices": False,
        "upgrade_costs": [0, 200, 400],
        "alignment_hint": "white",
        "summary": "Malware antidote. Cleanses Scorpion Poison, restores locked Slices, and shaves off residual Trace.",
    },
    {
        "key": "rollback",
        "name": "Rollback",
        "command": "/rollback",
        "category": "utility",
        "icon": "history",
        "color": "#fbbf24",
        "uses_slices": False,
        "upgrade_costs": [0, 400, 800],
        "alignment_hint": "grey",
        "summary": "Emergency deck rewind. Snaps back to Entry (a0), drops Trace by 40%, and wipes active malware (1-2 charges/run).",
    },
]

PROGRAM_BY_KEY = {p["key"]: p for p in PROGRAM_CATALOG}

STARTER_PROGRAMS = {
    "dagger": 1,
    "cloak": 1,
    "sniffer": 1,
    "leech": 1,
    "rainbow": 1,
    "purge": 1,
    "rollback": 1,
}
STARTER_EQUIPPED = ["dagger", "cloak", "sniffer", "leech", "rollback"]
MAX_EQUIPPED_SLOTS = 5

# ─── 6 AUTHENTIC ICE & DAEMON TYPES ───────────────────────────────────────────

ICE_CATALOG: Dict[str, Dict[str, Any]] = {
    "icewall": {
        "key": "icewall",
        "name": "Icewall Barrier",
        "icon": "brick",
        "color": "#ef4444",
        "counter": "Dagger / Hive / Tunnel",
        "description": "Heavy cryptographic wall blocking extraction and onward hops until shattered.",
    },
    "hangman": {
        "key": "hangman",
        "name": "Hangman Jammer",
        "icon": "no_encryption",
        "color": "#f97316",
        "counter": "Dagger / Hive",
        "description": "Active counter-stealth ICE that disables Cloak trace reduction on adjacent nodes.",
    },
    "scorpion": {
        "key": "scorpion",
        "name": "Scorpion Malware",
        "icon": "bug_report",
        "color": "#a855f7",
        "counter": "Purge / Dagger",
        "description": "Injects corrosive poison that locks 2 Cyberdeck Slices and leaks +5% Trace per action.",
    },
    "crow_tracer": {
        "key": "crow_tracer",
        "name": "Crow Surveillance",
        "icon": "visibility",
        "color": "#eab308",
        "counter": "Mask / Spoon / Dagger",
        "description": "Overlapping sensor cone that spikes Trace +18% when tripped without Mask.",
    },
    "euler_gate": {
        "key": "euler_gate",
        "name": "Euler Logic Gate",
        "icon": "lock_clock",
        "color": "#14b8a6",
        "counter": "Spoon / Tunnel / Dagger",
        "description": "Topological routing lock that blocks standard movement until bypassed.",
    },
    "kraken_daemon": {
        "key": "kraken_daemon",
        "name": "Kraken Hunter Daemon",
        "icon": "skull",
        "color": "#dc2626",
        "counter": "Dagger / Hive (stuns 2 turns)",
        "description": "Autonomous SysOp hunter patrolling the network toward the loudest hacker.",
    },
}

# ─── ENCRYPTED FIXER INBOX (10 CONTRACTS & MORAL DILEMMAS) ─────────────────────

FIXER_INBOX: List[Dict[str, Any]] = [
    {
        "id": "mail_01_doxxed",
        "sender": "TheWire.org Fixer",
        "handle": "wire@darknet.onion",
        "subject": "[URGENT] You've been burned — DigiSec knows your handle",
        "timestamp_label": "00:14 UTC",
        "tier": 1,
        "reward_credits": 300,
        "contract_preset": "corporate",
        "body": (
            "DATA — Someone leaked your real identity to DigiSec twenty minutes ago. "
            "Every fingerprint points to a rival ghost calling themselves KRAKEN. "
            "Your Homebrew Rig still has 8 Slices loaded. Jack into the DigiSec intake relay, "
            "sniff the concealed ICE, siphon their audit logs, and jack out before Trace hits 100%."
        ),
        "choices": [
            {"key": "wipe_witnesses", "label": "Wipe only your own dossier & leave innocent files intact", "alignment": "white", "rep_delta": 12, "bonus_credits": 150, "summary": "+12 White Hat · +150 Credits"},
            {"key": "copy_index", "label": "Mirror the whole informant index for leverage", "alignment": "grey", "rep_delta": 14, "bonus_credits": 220, "summary": "+14 Grey Hat · +220 Credits"},
            {"key": "burn_precinct", "label": "Sell DigiSec undercover roster to TheWire", "alignment": "black", "rep_delta": 16, "bonus_credits": 320, "summary": "+16 Black Hat · +320 Credits"},
        ],
    },
    {
        "id": "mail_02_hospital",
        "sender": "Dr. Elena Rostova",
        "handle": "erostova@metrogen.med",
        "subject": "Ransomware locked ICU telemetry — please help",
        "timestamp_label": "01:02 UTC",
        "tier": 1,
        "reward_credits": 420,
        "contract_preset": "corporate",
        "body": (
            "I was given this encrypted drop by a mutual friend. Metro General's patient network was "
            "hit by Scorpion ICE and an automated extortion vault. We can't pay the syndicate. "
            "Crack their command node with Rainbow and Purge the Scorpion payload before life-support fails."
        ),
        "choices": [
            {"key": "free_decrypt", "label": "Deliver decryption key for free & patch their firewall", "alignment": "white", "rep_delta": 22, "bonus_credits": 180, "summary": "+22 White Hat · +180 Credits"},
            {"key": "consulting_fee", "label": "Restore ICU & charge hospital insurance a fair bounty", "alignment": "grey", "rep_delta": 15, "bonus_credits": 320, "summary": "+15 Grey Hat · +320 Credits"},
            {"key": "siphon_billing", "label": "Decrypt ICU but skim the hospital billing vault", "alignment": "black", "rep_delta": 18, "bonus_credits": 480, "summary": "+18 Black Hat · +480 Credits"},
        ],
    },
    {
        "id": "mail_03_omnicorp",
        "sender": "ZeroCool // Broker",
        "handle": "zc@wire-exchange.io",
        "subject": "CONTRACT: OmniCorp Offshore Payroll Vault",
        "timestamp_label": "02:35 UTC",
        "tier": 1,
        "reward_credits": 550,
        "contract_preset": "bank",
        "body": (
            "Clean job, high payout. OmniCorp hides slush-fund payouts behind two Icewalls and a "
            "Crow Tracer loop. Bring Sniffer, Dagger, and Leech. Drain the Financial nodes and crack v0. "
            "Co-op crews welcome — split the risk, everybody keeps full payout."
        ),
        "choices": [
            {"key": "leak_fraud", "label": "Send slush-fund proof to journalists", "alignment": "white", "rep_delta": 16, "bonus_credits": 240, "summary": "+16 White Hat · +240 Credits"},
            {"key": "quiet_cut", "label": "Take the contract payout and scrub all traces", "alignment": "grey", "rep_delta": 18, "bonus_credits": 380, "summary": "+18 Grey Hat · +380 Credits"},
            {"key": "drain_all", "label": "Deploy Hive and empty every executive account", "alignment": "black", "rep_delta": 22, "bonus_credits": 580, "summary": "+22 Black Hat · +580 Credits"},
        ],
    },
    {
        "id": "mail_04_vance",
        "sender": "Det. Marcus Vance (DigiSec)",
        "handle": "mvance@digisec.gov",
        "subject": "Off-the-record truce — Kraken hit us too",
        "timestamp_label": "03:19 UTC",
        "tier": 2,
        "reward_credits": 620,
        "contract_preset": "corporate",
        "body": (
            "Don't disconnect. I know you didn't hit the municipal substation — Kraken planted "
            "forged packet headers with your old signature. Help me extract the true routing logs "
            "from Substation Euler-7 and I'll bury your warrant."
        ),
        "choices": [
            {"key": "ally_vance", "label": "Hand Vance the unedited forensic bundle", "alignment": "white", "rep_delta": 24, "bonus_credits": 300, "summary": "+24 White Hat · +300 Credits"},
            {"key": "redacted_deal", "label": "Give Vance Kraken's trail but redact underground aliases", "alignment": "grey", "rep_delta": 20, "bonus_credits": 420, "summary": "+20 Grey Hat · +420 Credits"},
            {"key": "plant_backdoor", "label": "Give Vance the logs with a silent DigiSec backdoor", "alignment": "black", "rep_delta": 20, "bonus_credits": 540, "summary": "+20 Black Hat · +540 Credits"},
        ],
    },
    {
        "id": "mail_05_euler_grid",
        "sender": "Liberation Front",
        "handle": "cipher@libfront.net",
        "subject": "Substation Euler-7: Shut down corporate blackouts",
        "timestamp_label": "04:40 UTC",
        "tier": 2,
        "reward_credits": 700,
        "contract_preset": "refinery",
        "body": (
            "Helios Energy is throttling power to the outer district to inflate futures prices. "
            "Their OT grid is laced with Euler Logic Gates and Hangman jammers. Equip Spoon or Tunnel "
            "to weave past the gates and restore baseline grid telemetry."
        ),
        "choices": [
            {"key": "restore_grid", "label": "Restore district power & lock out corporate override", "alignment": "white", "rep_delta": 25, "bonus_credits": 360, "summary": "+25 White Hat · +360 Credits"},
            {"key": "short_stock", "label": "Restore grid after capturing market telemetry", "alignment": "grey", "rep_delta": 20, "bonus_credits": 520, "summary": "+20 Grey Hat · +520 Credits"},
            {"key": "overload_hq", "label": "Reroute power surge straight into Helios HQ servers", "alignment": "black", "rep_delta": 26, "bonus_credits": 650, "summary": "+26 Black Hat · +650 Credits"},
        ],
    },
    {
        "id": "mail_06_hayes",
        "sender": "Shadow Broker",
        "handle": "null@shadowbroker.xyz",
        "subject": "Dossier: Senator Hayes' Private Cloud",
        "timestamp_label": "06:11 UTC",
        "tier": 2,
        "reward_credits": 780,
        "contract_preset": "bank",
        "body": (
            "Senator Hayes chairs the Cyber Surveillance Bill and funded Kraken's early toolkit. "
            "Breach his private air-gapped relay, crack the Rainbow cipher lock on his mail vault, "
            "and decide who gets to read the truth."
        ),
        "choices": [
            {"key": "public_dump", "label": "Publish proof of corruption to every news outlet", "alignment": "white", "rep_delta": 22, "bonus_credits": 380, "summary": "+22 White Hat · +380 Credits"},
            {"key": "broker_quiet", "label": "Sell selected metadata to the highest neutral bidder", "alignment": "grey", "rep_delta": 24, "bonus_credits": 580, "summary": "+24 Grey Hat · +580 Credits"},
            {"key": "blackmail_hayes", "label": "Blackmail Hayes for permanent black-budget funding", "alignment": "black", "rep_delta": 28, "bonus_credits": 780, "summary": "+28 Black Hat · +780 Credits"},
        ],
    },
    {
        "id": "mail_07_sundrop",
        "sender": "Ghost // Anonymous",
        "handle": "0x00@ghostprotocol.sh",
        "subject": "Project SUNDROP — Satellite Relay Hijack",
        "timestamp_label": "08:50 UTC",
        "tier": 3,
        "reward_credits": 950,
        "contract_preset": "airport",
        "body": (
            "A orbital ground-station is running SUNDROP — an autonomous trace-amplifier feeding "
            "DigiSec and Kraken simultaneously. Heavy Scorpion + Hangman ICE on every ring. "
            "Bring a 10+ Slice deck or a co-op squad to survive the trace pressure."
        ),
        "choices": [
            {"key": "deorbit_keys", "label": "Brick the mass-surveillance keys permanently", "alignment": "white", "rep_delta": 28, "bonus_credits": 450, "summary": "+28 White Hat · +450 Credits"},
            {"key": "clone_uplink", "label": "Clone one transponder channel for emergency comms", "alignment": "grey", "rep_delta": 26, "bonus_credits": 660, "summary": "+26 Grey Hat · +660 Credits"},
            {"key": "weaponize_sat", "label": "Hijack the beam to blind rival syndicates", "alignment": "black", "rep_delta": 30, "bonus_credits": 880, "summary": "+30 Black Hat · +880 Credits"},
        ],
    },
    {
        "id": "mail_08_recursive",
        "sender": "TheWire.org Challenge Board",
        "handle": "arena@darknet.onion",
        "subject": "[CHALLENGE] THE MAW — Recursive High-Risk Gauntlet",
        "timestamp_label": "11:15 UTC",
        "tier": 3,
        "reward_credits": 1100,
        "contract_preset": "refinery",
        "body": (
            "Only elite deckbuilders enter THE MAW. Dense multi-layer Icewalls, live Kraken Hunter "
            "patrols, and high-yield Financial vaults. Clear all Data nodes and crack v0 before Trace "
            "maxes out to earn legendary Grey Hat notoriety."
        ),
        "choices": [
            {"key": "publish_writeup", "label": "Publish open-source ICE defense writeup", "alignment": "white", "rep_delta": 20, "bonus_credits": 500, "summary": "+20 White Hat · +500 Credits"},
            {"key": "claim_crown", "label": "Post signed proof-of-breach to claim Wire rank", "alignment": "grey", "rep_delta": 32, "bonus_credits": 750, "summary": "+32 Grey Hat · +750 Credits"},
            {"key": "sell_0days", "label": "Auction THE MAW zero-days on the black market", "alignment": "black", "rep_delta": 28, "bonus_credits": 960, "summary": "+28 Black Hat · +960 Credits"},
        ],
    },
    {
        "id": "mail_09_kraken_taunt",
        "sender": "KRAKEN",
        "handle": "kraken@0xdeadbeef",
        "subject": "Nice rig, DATA. Try finding my core.",
        "timestamp_label": "19:47 UTC",
        "tier": 3,
        "reward_credits": 1250,
        "contract_preset": "airport",
        "body": (
            "Still running away from DigiSec? Cute. I left a breadcrumb on my orbital proxy cluster "
            "just to see how far your little crew gets before my Hunter Daemons fry your Slices. "
            "Jack in if you think you can out-slice me."
        ),
        "choices": [
            {"key": "expose_kraken", "label": "Trace Kraken's real identity and hand it to DigiSec", "alignment": "white", "rep_delta": 35, "bonus_credits": 650, "summary": "+35 White Hat · +650 Credits"},
            {"key": "shatter_empire", "label": "Dismantle Kraken's network & disappear into the grey", "alignment": "grey", "rep_delta": 35, "bonus_credits": 880, "summary": "+35 Grey Hat · +880 Credits"},
            {"key": "seize_botnet", "label": "Assimilate Kraken's darknet empire as your own", "alignment": "black", "rep_delta": 40, "bonus_credits": 1200, "summary": "+40 Black Hat · +1200 Credits"},
        ],
    },
    {
        "id": "mail_10_midnight",
        "sender": "SYSTEM // MIDNIGHT PROTOCOL",
        "handle": "root@midnight.protocol",
        "subject": "PROTOCOL ZERO — Final Co-op Syndicate Confrontation",
        "timestamp_label": "23:59 UTC",
        "tier": 3,
        "reward_credits": 1500,
        "contract_preset": "bank",
        "body": (
            "All threads converge at Midnight. The Architect's core vault holds the master keys to "
            "global financial clearing, DigiSec telemetry, and Kraken's neural lattice. Bring your "
            "best upgraded deck and friends for the ultimate co-op Netrun."
        ),
        "choices": [
            {"key": "liberate_net", "label": "Release the keys & protect civilian infrastructure", "alignment": "white", "rep_delta": 45, "bonus_credits": 900, "summary": "+45 White Hat · +900 Credits"},
            {"key": "balance_scales", "label": "Destroy the master key so no single power rules", "alignment": "grey", "rep_delta": 45, "bonus_credits": 1100, "summary": "+45 Grey Hat · +1100 Credits"},
            {"key": "become_architect", "label": "Claim the Architect's throne and control the grid", "alignment": "black", "rep_delta": 50, "bonus_credits": 1500, "summary": "+50 Black Hat · +1500 Credits"},
        ],
    },
]

INBOX_BY_ID = {m["id"]: m for m in FIXER_INBOX}

# ─── PROFILE PERSISTENCE & SYNC ───────────────────────────────────────────────

def get_or_create_cyberdeck(db: Session, user: models.User) -> models.CyberdeckProfile:
    prof = db.query(models.CyberdeckProfile).filter_by(user_id=user.id).first()
    campaign = db.query(models.Campaign).filter_by(user_id=user.id).first()

    if not prof:
        start_credits = max(600, (campaign.currency or 0) if campaign else 600)
        prof = models.CyberdeckProfile(
            user_id=user.id,
            callsign="DATA",
            credits=start_credits,
            equipped_deck="mk1_homebrew",
            unlocked_decks=["mk1_homebrew"],
            unlocked_programs=dict(STARTER_PROGRAMS),
            equipped_programs=list(STARTER_EQUIPPED),
            white_hat=10,
            grey_hat=15,
            black_hat=10,
            read_emails=[],
            completed_contracts=[],
            netruns_completed=0,
        )
        db.add(prof)
        if campaign and (campaign.currency or 0) < start_credits:
            campaign.currency = start_credits
        db.commit()
        db.refresh(prof)
    else:
        # Ensure defaults exist if null
        changed = False
        if not prof.unlocked_decks:
            prof.unlocked_decks = ["mk1_homebrew"]
            changed = True
        if not prof.unlocked_programs:
            prof.unlocked_programs = dict(STARTER_PROGRAMS)
            changed = True
        if not prof.equipped_programs:
            prof.equipped_programs = list(STARTER_EQUIPPED)
            changed = True
        if campaign and (campaign.currency or 0) > (prof.credits or 0):
            prof.credits = campaign.currency
            changed = True
        if changed:
            db.commit()
            db.refresh(prof)
    return prof


def add_credits_and_rep(
    db: Session,
    user_id: int,
    credits_delta: int = 0,
    infamy_delta: int = 0,
    white: int = 0,
    grey: int = 0,
    black: int = 0,
) -> Optional[models.CyberdeckProfile]:
    user = db.query(models.User).filter_by(id=user_id).first()
    if not user:
        return None
    prof = get_or_create_cyberdeck(db, user)
    prof.credits = max(0, (prof.credits or 0) + credits_delta)
    prof.white_hat = max(0, (prof.white_hat or 0) + white)
    prof.grey_hat = max(0, (prof.grey_hat or 0) + grey)
    prof.black_hat = max(0, (prof.black_hat or 0) + black)

    campaign = db.query(models.Campaign).filter_by(user_id=user_id).first()
    if campaign:
        campaign.currency = prof.credits
        if infamy_delta:
            campaign.infamy = max(0, (campaign.infamy or 0) + infamy_delta)
    db.commit()
    db.refresh(prof)
    return prof


def _deck_effective_cost(deck: Dict[str, Any], prof: models.CyberdeckProfile) -> Tuple[int, bool]:
    rule = deck.get("discount_rule")
    if rule:
        axis_val = getattr(prof, rule["axis"], 0) or 0
        if axis_val >= rule["min"]:
            return int(deck["discount_cost"]), True
    return int(deck["cost"]), False


def alignment_summary(prof: models.CyberdeckProfile) -> Dict[str, Any]:
    w = prof.white_hat or 0
    g = prof.grey_hat or 0
    b = prof.black_hat or 0
    if w >= b + 10 and w >= g:
        label, color = "White Hat", "#38bdf8"
    elif b >= w + 10 and b >= g:
        label, color = "Black Hat", "#f43f5e"
    else:
        label, color = "Grey Hat", "#a78bfa"
    return {
        "white_hat": w,
        "grey_hat": g,
        "black_hat": b,
        "label": label,
        "color": color,
    }


def serialize_cyberdeck(prof: models.CyberdeckProfile, user_infamy: int = 0) -> Dict[str, Any]:
    equipped_deck = DECK_BY_KEY.get(prof.equipped_deck, DECK_CHASSIS[0])
    unlocked_decks = set(prof.unlocked_decks or ["mk1_homebrew"])
    unlocked_progs = dict(prof.unlocked_programs or STARTER_PROGRAMS)
    equipped_progs = list(prof.equipped_programs or STARTER_EQUIPPED)

    decks_out = []
    for d in DECK_CHASSIS:
        eff_cost, discounted = _deck_effective_cost(d, prof)
        owned = d["key"] in unlocked_decks
        decks_out.append({
            **d,
            "owned": owned,
            "equipped": d["key"] == equipped_deck["key"],
            "effective_cost": eff_cost,
            "discounted": discounted,
            "can_afford": (prof.credits or 0) >= eff_cost,
        })

    progs_out = []
    for p in PROGRAM_CATALOG:
        lvl = int(unlocked_progs.get(p["key"], 0))
        owned = lvl > 0
        maxed = lvl >= 3
        next_cost = 0 if maxed else int(p["upgrade_costs"][lvl])
        progs_out.append({
            **p,
            "level": lvl,
            "owned": owned,
            "equipped": p["key"] in equipped_progs,
            "maxed": maxed,
            "next_cost": next_cost,
            "can_afford": (prof.credits or 0) >= next_cost and not maxed,
        })

    align = alignment_summary(prof)
    return {
        "callsign": prof.callsign or "DATA",
        "credits": prof.credits or 0,
        "infamy": user_infamy,
        "equipped_deck": equipped_deck["key"],
        "equipped_deck_name": equipped_deck["name"],
        "max_slices": equipped_deck["max_slices"],
        "equipped_programs": equipped_progs,
        "max_slots": MAX_EQUIPPED_SLOTS,
        "netruns_completed": prof.netruns_completed or 0,
        "alignment": align,
        "decks": decks_out,
        "programs": progs_out,
        "ice_catalog": ICE_CATALOG,
    }


# ─── LEVEL METADATA DECORATION (ROLES, FINANCIAL POOLS, HIDDEN ICE) ───────────

def decorate_level_with_midnight_metadata(level: Dict[str, Any], tier: int = 1) -> Dict[str, Any]:
    """
    Idempotently enrich every node in a generated level with Midnight Protocol
    roles (entry a0, financial, data, vault v0, security, relay), Credit pools,
    Data payloads, Cipher locks, and concealed ICE defenses.
    """
    nodes: List[Dict[str, Any]] = level.get("nodes") or []
    if not nodes:
        return level

    seed_str = str(level.get("seed") or level.get("operation_name") or "midnight")
    rng = random.Random(int(hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:8], 16))

    # Determine Entry node (a0) and Vault node (v0)
    entry_node = next((n for n in nodes if n.get("type") == "attacker"), None)
    if not entry_node:
        entry_node = next((n for n in nodes if n.get("type") == "firewall"), nodes[0])
    entry_id = entry_node["id"]

    primary_id = level.get("primary_target_id")
    vault_node = next((n for n in nodes if n["id"] == primary_id and n["id"] != entry_id), None)
    if not vault_node:
        vault_node = next(
            (n for n in reversed(nodes) if n["id"] != entry_id and n.get("type") in ("database", "domain-controller", "server")),
            nodes[-1],
        )
    vault_id = vault_node["id"]

    ice_pool_by_tier = {
        1: ["icewall", "crow_tracer", "hangman", "euler_gate"],
        2: ["icewall", "hangman", "scorpion", "crow_tracer", "euler_gate"],
        3: ["icewall", "hangman", "scorpion", "crow_tracer", "euler_gate", "scorpion"],
    }
    ice_choices = ice_pool_by_tier.get(tier, ice_pool_by_tier[1])

    middle_nodes = [n for n in nodes if n["id"] not in (entry_id, vault_id, "ISP_Edge_Router")]
    fin_quota = max(2, len(middle_nodes) // 4)
    data_quota = max(2, len(middle_nodes) // 3)
    sec_quota = max(1, len(middle_nodes) // 5)

    fin_assigned = 0
    data_assigned = 0
    sec_assigned = 0

    for idx, node in enumerate(nodes):
        if node.get("mp_role"):
            continue
        nid = node["id"]
        ntype = node.get("type", "server")

        if nid == entry_id:
            node["mp_role"] = "entry"
            node["mp_code"] = "a0"
            node["credits_pool"] = 0
            node["data_payload"] = False
            node["data_extracted"] = False
            node["cipher_lock"] = 0
            node["ice"] = None
            continue

        if nid == "ISP_Edge_Router":
            node["mp_role"] = "relay"
            node["mp_code"] = "w1"
            node["credits_pool"] = 0
            node["data_payload"] = False
            node["data_extracted"] = False
            node["cipher_lock"] = 0
            node["ice"] = None
            continue

        if nid == vault_id:
            hp = 60 + tier * 20
            node["mp_role"] = "vault"
            node["mp_code"] = "v0"
            node["credits_pool"] = 180 + tier * 70
            node["data_payload"] = True
            node["data_extracted"] = False
            node["cipher_lock"] = 60 + tier * 20
            node["ice"] = {"type": "icewall", "hp": hp, "max_hp": hp, "concealed": True}
            continue

        # Assign middle node roles cleanly
        if (ntype in ("atm", "bank", "database") or idx % 4 == 1) and fin_assigned < fin_quota:
            role = "financial"
            fin_assigned += 1
            code = f"f{fin_assigned}"
            credits_pool = rng.randint(90, 170) + tier * 30
            data_payload = False
            cipher_lock = 0
        elif (ntype in ("server", "domain-controller", "workstation", "scada") or idx % 3 == 0) and data_assigned < data_quota:
            role = "data"
            data_assigned += 1
            code = f"d{data_assigned}"
            credits_pool = rng.randint(30, 65)
            data_payload = True
            cipher_lock = 25 if tier >= 2 and data_assigned == 1 else 0
        elif (ntype in ("firewall", "router", "plc") or idx % 5 == 2) and sec_assigned < sec_quota:
            role = "security"
            sec_assigned += 1
            code = f"s{sec_assigned}"
            credits_pool = rng.randint(40, 80)
            data_payload = False
            cipher_lock = 40 + tier * 10
        else:
            role = "relay"
            code = f"r{idx}"
            credits_pool = rng.randint(15, 45)
            data_payload = False
            cipher_lock = 0

        # Place concealed ICE on ~55%-70% of middle nodes
        has_ice = (role in ("financial", "data", "security") and rng.random() < (0.55 + tier * 0.08)) or (rng.random() < 0.35)
        ice_obj = None
        if has_ice:
            itype = rng.choice(ice_choices)
            base_hp = {"icewall": 55, "hangman": 45, "scorpion": 45, "crow_tracer": 35, "euler_gate": 50}[itype]
            hp = base_hp + (tier - 1) * 15
            ice_obj = {"type": itype, "hp": hp, "max_hp": hp, "concealed": True}

        node["mp_role"] = role
        node["mp_code"] = code
        node["credits_pool"] = credits_pool
        node["data_payload"] = data_payload
        node["data_extracted"] = False
        node["cipher_lock"] = cipher_lock
        node["ice"] = ice_obj

    # Guarantee at least 2 data nodes exist for Netrun objectives
    if data_assigned < 2:
        for node in middle_nodes:
            if node.get("mp_role") == "relay" and data_assigned < 2:
                data_assigned += 1
                node["mp_role"] = "data"
                node["mp_code"] = f"d{data_assigned}"
                node["data_payload"] = True
                node["data_extracted"] = False

    level["entry_node_id"] = entry_id
    level["vault_node_id"] = vault_id
    return level


# ─── LIVE OPERATOR CYBERDECK STATE & COMMAND EXECUTION ────────────────────────

def _build_adjacency(level: Dict[str, Any]) -> Dict[str, List[str]]:
    adj: Dict[str, List[str]] = {}
    for n in level.get("nodes", []):
        adj[n["id"]] = []
    for lk in level.get("links", []):
        s = lk["source"] if isinstance(lk["source"], str) else lk["source"].get("id")
        t = lk["target"] if isinstance(lk["target"], str) else lk["target"].get("id")
        if s in adj and t in adj:
            if t not in adj[s]:
                adj[s].append(t)
            if s not in adj[t]:
                adj[t].append(s)
    return adj


def _shortest_hop_distance(adj: Dict[str, List[str]], start: str, goal: str) -> int:
    if start == goal:
        return 0
    visited = {start}
    queue = [(start, 0)]
    while queue:
        curr, dist = queue.pop(0)
        for nb in adj.get(curr, []):
            if nb == goal:
                return dist + 1
            if nb not in visited:
                visited.add(nb)
                queue.append((nb, dist + 1))
    return 99


def _step_toward(adj: Dict[str, List[str]], start: str, goal: str) -> str:
    if start == goal:
        return start
    visited = {start}
    queue: List[Tuple[str, List[str]]] = [(start, [start])]
    while queue:
        curr, path = queue.pop(0)
        for nb in adj.get(curr, []):
            if nb == goal:
                return path[1] if len(path) > 1 else nb
            if nb not in visited:
                visited.add(nb)
                queue.append((nb, path + [nb]))
    nbs = adj.get(start, [])
    return nbs[0] if nbs else start


def init_operator_state(
    user_id: int,
    profile: models.CyberdeckProfile,
    level: Dict[str, Any],
    team: str = "red",
) -> Dict[str, Any]:
    deck = DECK_BY_KEY.get(profile.equipped_deck, DECK_CHASSIS[0])
    max_slices = int(deck["max_slices"])
    equipped = list(profile.equipped_programs or STARTER_EQUIPPED)[:MAX_EQUIPPED_SLOTS]
    levels = {k: int(v) for k, v in (profile.unlocked_programs or STARTER_PROGRAMS).items()}

    # Sensible default Slice allocation across equipped slice-using programs
    alloc: Dict[str, int] = {p: 0 for p in equipped}
    remaining = max_slices
    preferred_order = ["cloak", "dagger", "leech", "sniffer", "gatekeeper", "hive", "rainbow", "mask", "tunnel", "spoon"]
    for pref in preferred_order:
        if pref in alloc and remaining > 0:
            give = min(2, remaining)
            alloc[pref] = give
            remaining -= give
    if remaining > 0:
        for p in equipped:
            if PROGRAM_BY_KEY.get(p, {}).get("uses_slices"):
                alloc[p] += remaining
                break

    entry_id = level.get("entry_node_id") or (level["nodes"][0]["id"] if level.get("nodes") else "a0")
    rb_lvl = levels.get("rollback", 1)
    return {
        "user_id": user_id,
        "callsign": profile.callsign or "DATA",
        "team": team,
        "node_id": entry_id,
        "trace": 0.0,
        "max_slices": max_slices,
        "allocated_slices": alloc,
        "poisoned_slices": 0,
        "unbanked_credits": 0,
        "banked_credits": 0,
        "mask_turns": 0,
        "rollback_charges": 2 if rb_lvl >= 3 else 1,
        "equipped_programs": equipped,
        "program_levels": levels,
        "deck_key": deck["key"],
        "deck_bonuses": dict(deck.get("bonuses") or {}),
        "jacked_out": False,
        "actions_taken": 0,
    }


def _resolve_node(level: Dict[str, Any], token: Optional[str], fallback_id: str) -> Optional[Dict[str, Any]]:
    nodes = level.get("nodes") or []
    if not nodes:
        return None
    if not token:
        return next((n for n in nodes if n["id"] == fallback_id), nodes[0])
    q = token.strip().lower()
    # Exact id or mp_code
    for n in nodes:
        if n["id"].lower() == q or str(n.get("mp_code", "")).lower() == q:
            return n
    # Prefix/substring on id or label
    for n in nodes:
        if q in n["id"].lower() or q in str(n.get("label", "")).lower():
            return n
    return None


def _used_slices(op: Dict[str, Any]) -> int:
    return sum(int(v) for v in (op.get("allocated_slices") or {}).values())


def _apply_trace(
    op: Dict[str, Any],
    base_gain: float,
    level: Dict[str, Any],
    adj: Dict[str, List[str]],
    logs: List[str],
) -> float:
    if base_gain <= 0:
        return 0.0
    node_map = {n["id"]: n for n in level.get("nodes", [])}
    curr_id = op["node_id"]
    nearby_ids = [curr_id] + adj.get(curr_id, [])

    # Hangman ICE suppresses Cloak stealth!
    hangman_active = any(
        (node_map.get(nid, {}).get("ice") or {}).get("type") == "hangman"
        and (node_map.get(nid, {}).get("ice") or {}).get("hp", 0) > 0
        for nid in nearby_ids
    )

    cloak_slices = int((op.get("allocated_slices") or {}).get("cloak", 0))
    cloak_lvl = int((op.get("program_levels") or {}).get("cloak", 1))
    cloak_red = 0.0
    if cloak_slices > 0 and not hangman_active:
        cloak_red = min(0.70, (0.08 + 0.02 * cloak_lvl) * cloak_slices)
    elif cloak_slices > 0 and hangman_active:
        logs.append("[ICE: HANGMAN] Nearby Hangman jammer is suppressing your Cloak!")

    deck_mult = float((op.get("deck_bonuses") or {}).get("trace_mult", 1.0))
    poison_extra = 5.0 if op.get("poisoned_slices", 0) > 0 else 0.0
    actual = round(base_gain * (1.0 - cloak_red) * deck_mult + poison_extra, 1)
    op["trace"] = round(min(100.0, float(op.get("trace", 0.0)) + actual), 1)
    if poison_extra > 0:
        logs.append("[MALWARE: SCORPION] Poison leaked +5% Trace — run /purge!")
    return actual


def _rebalance_after_poison(op: Dict[str, Any]):
    avail = max(1, int(op["max_slices"]) - int(op.get("poisoned_slices", 0)))
    alloc = op.get("allocated_slices") or {}
    while sum(alloc.values()) > avail:
        # Trim from highest-allocated program
        top_key = max(alloc, key=lambda k: alloc[k])
        if alloc[top_key] <= 0:
            break
        alloc[top_key] -= 1


def parse_and_execute_command(
    level: Dict[str, Any],
    op: Dict[str, Any],
    raw_cmd: str,
    explicit_target: Optional[str],
    db: Session,
    kraken_node_id: Optional[str] = None,
    kraken_stun: int = 0,
    is_netrun: bool = False,
    viewer_role: str = "attacker",
    all_operators: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Execute a Midnight Protocol slash command (or Cyberdeck button command)
    against `level` & `op` in real time. Mutates `level` and `op` in place and
    returns a rich structured response for WebSocket broadcast and UI feedback.
    """
    from .fog_of_war import (
        ensure_fog_state,
        reveal_attacker_recon,
        establish_attacker_pivot,
        pick_next_attacker_frontier,
        defender_hunt_segment_or_node,
        defender_eradicate_node,
    )

    text = (raw_cmd or "").strip()
    if text.startswith("/"):
        text = text[1:]
    parts = text.split()
    cmd = parts[0].lower() if parts else "help"
    arg1 = parts[1] if len(parts) > 1 else None
    arg2 = parts[2] if len(parts) > 2 else None

    # Normalize aliases
    aliases = {
        "forward": "move",
        "goto": "move",
        "cd": "move",
        "scan": "sniffer",
        "probe": "sniffer",
        "recon": "sniffer",
        "sweep": "hunt",
        "crack": "rainbow",
        "breach": "dagger",
        "siphon": "leech",
        "download": "leech",
        "defend": "gatekeeper",
        "shield": "gatekeeper",
        "contain": "eradicate",
        "evict": "eradicate",
        "isolate": "eradicate",
        "cleanse": "purge",
        "exit": "jackout",
        "disconnect": "jackout",
    }
    cmd = aliases.get(cmd, cmd)

    adj = _build_adjacency(level)
    node_map = {n["id"]: n for n in level.get("nodes", [])}
    curr_node = node_map.get(op["node_id"]) or (level["nodes"][0] if level.get("nodes") else None)
    if not curr_node:
        return {"ok": False, "command": cmd, "summary": "No active network topology.", "logs": ["No nodes in map."], "sfx": "error"}

    fog = ensure_fog_state(level)
    target_token = arg1 if cmd not in ("slice", "cloak") else None
    if not target_token and explicit_target:
        target_token = explicit_target
    target_node = _resolve_node(level, target_token, curr_node["id"]) or curr_node

    logs: List[str] = []
    score_delta = 0
    xp_delta = 0
    credits_gained = 0
    sfx = "click"
    flow_type = "scan"
    flow_status = "allowed"
    source_id = curr_node["id"]
    target_id = target_node["id"]
    lockdown = False
    jacked_out_now = False
    op["actions_taken"] = int(op.get("actions_taken", 0)) + 1

    # ── /help ──
    if cmd == "help":
        help_lines = [
            "MIDNIGHT PROTOCOL COMMANDS (Tab autocompletes commands & node IDs):",
            "  /sniffer [node]    — Recon & fingerprint host, reveal ICE & discover downstream hosts",
            "  /move <node>       — Pivot to adjacent discovered node (e.g. /move Edge_Firewall)",
            "  /dagger [node]     — Smash ICE & compromise host to establish deeper pivot foothold",
            "  /leech [node]      — Siphon Credits & extract Data from Financial/Data/Vault",
            "  /rainbow [node]    — Crack encrypted Cipher Lock on Vault (v0) & Security",
            "  /hive [node]       — AoE swarm hitting ICE on target + all linked nodes",
            "  /tunnel <node>     — Quantum-jump 2-3 hops bypassing Icewall & Euler Gates",
            "  /spoon [node]      — Silently disable Euler Gate / Crow Tracer (0% Trace)",
            "  /hunt [zone|node]  — [DEFENSE] Sweep dark subnet (dmz/lan/restricted/wan) & uncover intruders",
            "  /eradicate [node]  — [DEFENSE] Evict Red foothold, collapse forward pivot & harden host",
            "  /gatekeeper [node] — Deploy Blue firewall armor & cleanse/evict infection",
            "  /mask              — Scrub Trace & spoof Crow Tracer sensors (2 turns)",
            "  /purge             — Cure Scorpion malware & unlock poisoned Slices",
            "  /slice <prog> <n>  — Reallocate Cyberdeck Slices (e.g. /slice dagger 4)",
            "  /rollback          — Emergency rewind to a0 (-40% Trace, wipes malware)",
            "  /jackout           — Safely disconnect & bank all siphoned Credits!",
        ]
        return {
            "ok": True,
            "command": "help",
            "summary": "Displayed Midnight Protocol command manual.",
            "logs": help_lines,
            "sfx": "click",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    # ── /status ──
    if cmd == "status":
        alloc_str = ", ".join(f"{k}:{v}" for k, v in (op.get("allocated_slices") or {}).items() if v > 0)
        logs.append(
            f"[{op['callsign']}] @ {curr_node['id']} ({curr_node.get('mp_code','')}) | "
            f"Trace: {op['trace']}% | Unbanked: {op['unbanked_credits']} cr | "
            f"Slices: {_used_slices(op)}/{op['max_slices']} (Poisoned: {op['poisoned_slices']}) [{alloc_str}]"
        )
        return {
            "ok": True,
            "command": "status",
            "summary": logs[0],
            "logs": logs,
            "sfx": "click",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    # ── /slice <program> <bars>  OR  /cloak <bars> ──
    if cmd == "slice" or (cmd == "cloak" and arg1 and arg1.isdigit()):
        prog_key = "cloak" if cmd == "cloak" else (arg1 or "").lower()
        bars_str = arg1 if cmd == "cloak" else arg2
        if prog_key not in op["equipped_programs"]:
            return {
                "ok": False,
                "command": "slice",
                "summary": f"Program '{prog_key}' is not equipped in your active Cyberdeck.",
                "logs": [f"Equipped programs: {', '.join(op['equipped_programs'])}"],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        try:
            bars = int(bars_str) if bars_str is not None else 2
        except ValueError:
            bars = 2
        bars = max(0, min(op["max_slices"], bars))
        avail_total = max(1, int(op["max_slices"]) - int(op.get("poisoned_slices", 0)))
        other_used = sum(v for k, v in op["allocated_slices"].items() if k != prog_key)
        max_for_prog = max(0, avail_total - other_used)
        if bars > max_for_prog:
            # Automatically borrow slices from other programs so adjusting feels effortless!
            needed = bars - max_for_prog
            for k in list(op["allocated_slices"].keys()):
                if k == prog_key or needed <= 0:
                    continue
                take = min(op["allocated_slices"][k], needed)
                op["allocated_slices"][k] -= take
                needed -= take
            other_used = sum(v for k, v in op["allocated_slices"].items() if k != prog_key)
            bars = min(bars, max(0, avail_total - other_used))

        op["allocated_slices"][prog_key] = bars
        logs.append(
            f"[DECK] Allocated {bars} Slice(s) to {prog_key.upper()} "
            f"({_used_slices(op)}/{avail_total} usable Slices active)."
        )
        return {
            "ok": True,
            "command": "slice",
            "summary": logs[0],
            "logs": logs,
            "sfx": "click",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    # Check if command is a deck program that must be unlocked/equipped (allow starter/owned or basic actions)
    if cmd in PROGRAM_BY_KEY and cmd not in op["equipped_programs"] and cmd not in op["program_levels"]:
        return {
            "ok": False,
            "command": cmd,
            "summary": f"Program '{PROGRAM_BY_KEY[cmd]['name']}' not owned — buy it on the Black Market (/deck)!",
            "logs": [f"Locked program: {cmd}. Visit Cyberdeck & Black Market to unlock."],
            "sfx": "error",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    prog_lvl = int((op.get("program_levels") or {}).get(cmd, 1)) or 1
    prog_slices = max(1, int((op.get("allocated_slices") or {}).get(cmd, 1)))
    bonuses = op.get("deck_bonuses") or {}

    # ── DEFENDER ASYMMETRIC THREAT HUNT & ERADICATION ──
    if viewer_role == "defender" and cmd in ("hunt", "sniffer"):
        hunt_token = arg1 or explicit_target
        hres = defender_hunt_segment_or_node(level, hunt_token)
        seg_label = f"{hres['segment_name']} ({hres['segment_cidr']})" if hres.get("segment_cidr") else hres["segment_name"]
        flow_type = "scan"
        if hres["newly_detected"] or hres["detected_in_sweep"]:
            found = hres["newly_detected"] or hres["detected_in_sweep"]
            sfx = "alarm"
            score_delta += 14 + len(hres["newly_detected"]) * 6
            xp_delta += 22
            logs.append(
                f"[THREAT HUNT] INTRUSION UNCOVERED in {seg_label}: {', '.join(found)}! "
                f"Run /eradicate {found[0]} to evict attacker & sever pivot!"
            )
            if hres.get("traced_to_wan"):
                logs.append("  ↳ [C2 TRACE] Outbound beacon traced across WAN boundary to External_Attacker C2!")
        else:
            sfx = "scan"
            score_delta += 8
            xp_delta += 14
            logs.append(
                f"[THREAT HUNT] Swept {seg_label} — telemetry online ({hres['swept_count']} systems mapped, no active implants detected)."
            )
        return {
            "ok": True,
            "command": "hunt",
            "summary": logs[0],
            "logs": logs,
            "source_node_id": source_id,
            "target_node_id": (hres["newly_detected"][0] if hres["newly_detected"] else target_id),
            "flow_type": flow_type,
            "flow_status": "allowed",
            "score_delta": score_delta,
            "xp_delta": xp_delta,
            "credits_gained": 0,
            "sfx": sfx,
            "lockdown": False,
            "jacked_out": False,
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
            "hunt_result": hres,
        }

    if viewer_role == "defender" and (cmd == "eradicate" or cmd == "gatekeeper"):
        armor = int((42 + 15 * prog_lvl + 10 * prog_slices) * (1.0 + bonuses.get("shield", 0.0)))
        explicit_id = target_node["id"] if (arg1 or explicit_target) else None
        eres = defender_eradicate_node(
            level,
            target_id=explicit_id,
            armor_boost=armor,
            operators=all_operators,
        )
        if not eres.get("ok"):
            return {
                "ok": False,
                "command": cmd,
                "summary": eres.get("reason", "No threats detected yet — run /hunt first!"),
                "logs": [eres.get("reason", "Run /hunt dmz or click 'Hunt Next Subnet' first.")],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        tid = eres["target_id"]
        flow_type = "defense"
        sfx = "shield"
        if eres.get("eradicated"):
            score_delta += 22
            xp_delta += 28
            extra = []
            if eres.get("evicted_pivot"):
                extra.append("severed Red forward pivot")
            if eres.get("ejected_operators"):
                extra.append(f"ejected {', '.join(eres['ejected_operators'])} toward WAN")
            extra_txt = f" ({'; '.join(extra)})" if extra else ""
            logs.append(f"[ERADICATED] Cleansed adversary implant on {tid}{extra_txt} & hardened firewall ({eres['armor_hp']} HP)!")
        else:
            score_delta += 14
            xp_delta += 18
            logs.append(f"[GATEKEEPER] Swept & fortified {tid} with {eres['armor_hp']} HP firewall armor.")
        return {
            "ok": True,
            "command": cmd,
            "summary": logs[0],
            "logs": logs,
            "source_node_id": tid,
            "target_node_id": tid,
            "flow_type": flow_type,
            "flow_status": "allowed",
            "score_delta": score_delta,
            "xp_delta": xp_delta,
            "credits_gained": 0,
            "sfx": sfx,
            "lockdown": False,
            "jacked_out": False,
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
            "eradicate_result": eres,
        }

    # For Attackers, /hunt maps cleanly to /sniffer recon; /eradicate is Defense-only
    if viewer_role == "attacker" and cmd == "hunt":
        cmd = "sniffer"
    elif viewer_role == "attacker" and cmd == "eradicate":
        return {
            "ok": False,
            "command": "eradicate",
            "summary": "/eradicate is a Defensive (Blue/Purple) command — use /dagger or /sniffer to breach & pivot!",
            "logs": ["Use /sniffer to map hidden subnets and /dagger to breach gateways."],
            "sfx": "error",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    # ── ATTACKER FOG-OF-WAR REACHABILITY ENFORCEMENT ──
    if viewer_role == "attacker" and cmd in ("move", "tunnel", "sniffer", "dagger", "hive", "rainbow", "spoon", "leech", "gatekeeper"):
        discovered_set = set(fog.get("attacker_discovered") or [])
        scanned_set = set(fog.get("attacker_scanned") or [])
        # Smart frontier auto-targeting when Attacker runs `/sniffer` without an argument
        if cmd == "sniffer" and not arg1 and not explicit_target and curr_node["id"] in scanned_set:
            frontier_id = pick_next_attacker_frontier(level, curr_node["id"])
            if frontier_id and frontier_id in node_map:
                target_node = node_map[frontier_id]
                target_id = target_node["id"]
        if target_node["id"] not in discovered_set:
            return {
                "ok": False,
                "command": cmd,
                "summary": f"[FOG OF WAR] '{target_node['id']}' is inside an unmapped internal subnet! Recon (/sniffer) & pivot through visible gateways first.",
                "logs": [
                    f"[FOG OF WAR] No route to hidden host '{target_node['id']}'.",
                    f"Visible frontier hosts: {', '.join(sorted(discovered_set)[-5:])}",
                ],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }

    # ── /move <node> ──
    if cmd == "move":
        if not target_node or target_node["id"] == curr_node["id"]:
            nbs = ", ".join(adj.get(curr_node["id"], []))
            return {
                "ok": False,
                "command": "move",
                "summary": f"Specify a connected node. Adjacent to {curr_node['id']}: {nbs}",
                "logs": [f"Usage: /move <node_id>. Neighbors: {nbs}"],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        dist = _shortest_hop_distance(adj, curr_node["id"], target_node["id"])
        if dist > 1:
            return {
                "ok": False,
                "command": "move",
                "summary": f"{target_node['id']} is {dist} hops away — move step-by-step or use /tunnel {target_node['id']}!",
                "logs": [f"Not directly linked to {curr_node['id']} (distance: {dist})."],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        # Check blocking Euler Gate or Icewall on current node leaving
        curr_ice = curr_node.get("ice")
        if curr_ice and curr_ice.get("hp", 0) > 0 and curr_ice.get("type") == "euler_gate":
            curr_ice["concealed"] = False
            logs.append(f"[BLOCKED] Euler Logic Gate on {curr_node['id']} locks outgoing links! Use /spoon, /dagger, or /tunnel.")
            return {
                "ok": False,
                "command": "move",
                "summary": logs[0],
                "logs": logs,
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }

        op["node_id"] = target_node["id"]
        flow_type = "c2"
        sfx = "click"
        gain = _apply_trace(op, 6.0, level, adj, logs)
        logs.append(f"[MOVE] Pivoted into {target_node['id']} ({target_node.get('network_side','LAN')} · {target_node.get('mp_role','relay').upper()}) · Trace +{gain}%.")
        if viewer_role == "attacker":
            new_disc = establish_attacker_pivot(level, target_node["id"])
            if new_disc:
                logs.append(f"  ↳ [PIVOT MAP] Discovered +{len(new_disc)} downstream system(s): {', '.join(new_disc[:5])}")

        # Trigger concealed trap ICE on arrival!
        arr_ice = target_node.get("ice")
        if arr_ice and arr_ice.get("hp", 0) > 0:
            arr_ice["concealed"] = False
            itype = arr_ice["type"]
            if itype == "crow_tracer":
                if op.get("mask_turns", 0) > 0:
                    logs.append(f"[MASK] Spoofed Crow Surveillance on {target_node['id']} (0% spike)!")
                else:
                    spike = _apply_trace(op, 18.0, level, adj, logs)
                    logs.append(f"[TRAP: CROW TRACER] Surveillance cone tripped on {target_node['id']}! Trace +{spike}%!")
                    sfx = "alarm"
            elif itype == "scorpion":
                if op.get("poisoned_slices", 0) < 2:
                    op["poisoned_slices"] = min(op["max_slices"] - 2, op.get("poisoned_slices", 0) + 2)
                    _rebalance_after_poison(op)
                logs.append(f"[TRAP: SCORPION] Malware locked 2 Cyberdeck Slices on {target_node['id']}! Run /purge!")
                sfx = "alarm"
            else:
                logs.append(f"[ICE DETECTED] {ICE_CATALOG[itype]['name']} ({arr_ice['hp']} HP) guarding {target_node['id']}.")

    # ── /tunnel <node> ──
    elif cmd == "tunnel":
        max_hops = 3 if prog_lvl >= 2 else 2
        dist = _shortest_hop_distance(adj, curr_node["id"], target_node["id"])
        if dist == 0 or dist > max_hops:
            return {
                "ok": False,
                "command": "tunnel",
                "summary": f"Tunnel reaches 1-{max_hops} hops ({target_node['id']} is {dist} hops away).",
                "logs": [f"Pick a node within {max_hops} hops of {curr_node['id']}."],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        op["node_id"] = target_node["id"]
        flow_type = "c2"
        sfx = "scan"
        gain = _apply_trace(op, max(4.0, 10.0 - prog_slices), level, adj, logs)
        score_delta += 6
        xp_delta += 10
        logs.append(f"[TUNNEL] Quantum-hopped {dist} hops straight to {target_node['id']} (bypassed barriers) · Trace +{gain}%.")
        if viewer_role == "attacker":
            new_disc = establish_attacker_pivot(level, target_node["id"])
            if new_disc:
                logs.append(f"  ↳ [PIVOT MAP] Discovered +{len(new_disc)} downstream host(s): {', '.join(new_disc[:5])}")

    # ── /sniffer [node] ──
    elif cmd == "sniffer":
        radius = 2 if prog_lvl >= 2 else 1
        revealed_ids = []
        scan_queue = [(target_node["id"], 0)]
        visited = {target_node["id"]}
        while scan_queue:
            nid, d = scan_queue.pop(0)
            nd = node_map.get(nid)
            if nd:
                ice = nd.get("ice")
                if ice and ice.get("concealed"):
                    ice["concealed"] = False
                    revealed_ids.append(f"{nid}[{ice['type']}:{ice['hp']}HP]")
                if nd.get("cipher_lock", 0) > 0 and nid == target_node["id"]:
                    shave = int((10 + prog_slices * 2) * (1.0 + bonuses.get("recon", 0.0)))
                    nd["cipher_lock"] = max(0, nd["cipher_lock"] - shave)
            if d < radius:
                for nb in adj.get(nid, []):
                    if nb not in visited:
                        visited.add(nb)
                        scan_queue.append((nb, d + 1))
        new_disc = reveal_attacker_recon(level, target_node["id"], radius=radius) if viewer_role == "attacker" else []
        flow_type = "scan"
        sfx = "scan"
        gain = _apply_trace(op, 2.5, level, adj, logs)
        score_delta += 8 + (4 if revealed_ids else 0) + (4 if new_disc else 0)
        xp_delta += 14 + (6 if new_disc else 0)
        if revealed_ids:
            logs.append(f"[SNIFFER] Fingerprinted {target_node['id']} & revealed ICE: {', '.join(revealed_ids)} · Trace +{gain}%.")
        else:
            logs.append(
                f"[SNIFFER] Fingerprinted {target_node['id']} ({target_node.get('ip','?')}, {target_node.get('os','?')}) · "
                f"Credits: {target_node.get('credits_pool',0)}, Cipher: {target_node.get('cipher_lock',0)}% · Trace +{gain}%."
            )
        if new_disc:
            logs.append(f"  ↳ [RECON DISCOVERY] Uncovered +{len(new_disc)} connected system(s): {', '.join(new_disc[:5])}")

    # ── /dagger [node] ──
    elif cmd == "dagger":
        # Allow targeting current node or any adjacent/selected node within 2 hops
        dmg = int((28 + 12 * prog_lvl + 10 * prog_slices) * (1.0 + bonuses.get("breach", 0.0)))
        flow_type = "exploit"
        sfx = "breach"
        hit_kraken = kraken_node_id and target_node["id"] == kraken_node_id
        ice = target_node.get("ice")
        if hit_kraken:
            kraken_stun = 2
            score_delta += 18
            xp_delta += 22
            logs.append(f"[DAGGER] Direct strike stunned KRAKEN HUNTER DAEMON at {target_node['id']} for 2 turns!")
            sfx = "shatter"
        if ice and ice.get("hp", 0) > 0:
            ice["concealed"] = False
            ice["hp"] = max(0, ice["hp"] - dmg)
            if ice["hp"] == 0:
                target_node["status"] = "infected"
                score_delta += 20
                xp_delta += 25
                sfx = "shatter"
                logs.append(f"[DAGGER] SHATTERED {ICE_CATALOG[ice['type']]['name']} on {target_node['id']} (-{dmg} HP)! Node breached & pivot anchored!")
                if viewer_role == "attacker":
                    new_disc = establish_attacker_pivot(level, target_node["id"])
                    if new_disc:
                        logs.append(f"  ↳ [PIVOT DISCOVERY] Uncovered +{len(new_disc)} internal host(s): {', '.join(new_disc[:5])}")
            else:
                score_delta += 10
                xp_delta += 14
                logs.append(f"[DAGGER] Struck {ICE_CATALOG[ice['type']]['name']} on {target_node['id']} for {dmg} dmg ({ice['hp']}/{ice['max_hp']} HP left).")
                if viewer_role == "attacker":
                    reveal_attacker_recon(level, target_node["id"], radius=1)
        elif not hit_kraken:
            target_node["status"] = "infected"
            if target_node.get("cipher_lock", 0) > 0:
                cut = max(35, int(dmg * 0.85))
                target_node["cipher_lock"] = max(0, target_node["cipher_lock"] - cut)
                logs.append(f"[DAGGER] Brute-forced {target_node['id']} cipher -{cut}% ({target_node['cipher_lock']}% left).")
            else:
                logs.append(f"[DAGGER] Breached unprotected host {target_node['id']} (pivot anchored & marked INFECTED).")
            if viewer_role == "attacker":
                new_disc = establish_attacker_pivot(level, target_node["id"])
                if new_disc:
                    logs.append(f"  ↳ [PIVOT DISCOVERY] Uncovered +{len(new_disc)} internal host(s): {', '.join(new_disc[:5])}")
            score_delta += 10
            xp_delta += 14
        gain = _apply_trace(op, 10.0, level, adj, logs)
        logs.append(f"  ↳ Trace +{gain}%.")

    # ── /hive [node] ──
    elif cmd == "hive":
        dmg = int((20 + 10 * prog_lvl + 8 * prog_slices) * (1.0 + bonuses.get("breach", 0.0)))
        affected = [target_node["id"]] + adj.get(target_node["id"], [])[:3]
        shattered = []
        damaged = []
        for nid in affected:
            nd = node_map.get(nid)
            if not nd:
                continue
            if kraken_node_id and nid == kraken_node_id:
                kraken_stun = 2
                logs.append(f"[HIVE] Bot-swarm stunned Kraken Hunter Daemon at {nid}!")
            ice = nd.get("ice")
            if ice and ice.get("hp", 0) > 0:
                ice["concealed"] = False
                ice["hp"] = max(0, ice["hp"] - dmg)
                if ice["hp"] == 0:
                    nd["status"] = "infected"
                    shattered.append(nid)
                    if viewer_role == "attacker":
                        establish_attacker_pivot(level, nid)
                else:
                    damaged.append(f"{nid}({ice['hp']}HP)")
            else:
                nd["status"] = "infected"
                damaged.append(nid)
                if viewer_role == "attacker":
                    establish_attacker_pivot(level, nid)
        flow_type = "exploit"
        sfx = "shatter" if shattered else "breach"
        score_delta += 12 + len(shattered) * 14
        xp_delta += 18 + len(shattered) * 10
        gain = _apply_trace(op, 14.0, level, adj, logs)
        logs.append(
            f"[HIVE] Swarm struck {len(affected)} nodes (-{dmg} ICE HP). "
            f"Shattered: {', '.join(shattered) if shattered else 'none'} | Hit: {', '.join(damaged[:4])} · Trace +{gain}%."
        )

    # ── /rainbow [node] ──
    elif cmd == "rainbow":
        crack = int((40 + 15 * prog_lvl + 12 * prog_slices) * (1.0 + bonuses.get("recon", 0.0)))
        flow_type = "exploit"
        sfx = "breach"
        if target_node.get("cipher_lock", 0) > 0:
            target_node["cipher_lock"] = max(0, target_node["cipher_lock"] - crack)
            if target_node["cipher_lock"] == 0:
                score_delta += 22
                xp_delta += 26
                sfx = "shatter"
                if viewer_role == "attacker":
                    establish_attacker_pivot(level, target_node["id"])
                logs.append(f"[RAINBOW] CIPHER CRACKED on {target_node['id']}! Vault/Security lock open — use /leech to extract!")
            else:
                score_delta += 12
                xp_delta += 15
                logs.append(f"[RAINBOW] Decrypted -{crack}% of {target_node['id']} cipher ({target_node['cipher_lock']}% remaining).")
        else:
            logs.append(f"[RAINBOW] {target_node['id']} has no active cipher lock (try Vault v0 or Security nodes).")
        gain = _apply_trace(op, 8.0, level, adj, logs)
        logs.append(f"  ↳ Trace +{gain}%.")

    # ── /spoon [node] ──
    elif cmd == "spoon":
        ice = target_node.get("ice")
        flow_type = "scan"
        if ice and ice.get("hp", 0) > 0 and ice["type"] in ("euler_gate", "crow_tracer", "hangman"):
            ice["concealed"] = False
            ice["hp"] = 0
            score_delta += 18
            xp_delta += 22
            sfx = "shatter"
            logs.append(f"[SPOON] Silently bypassed & disabled {ICE_CATALOG[ice['type']]['name']} on {target_node['id']} (0% Trace!).")
        elif ice and ice.get("hp", 0) > 0:
            ice["concealed"] = False
            cut = 25 + prog_slices * 6
            ice["hp"] = max(0, ice["hp"] - cut)
            score_delta += 10
            xp_delta += 14
            sfx = "scan"
            logs.append(f"[SPOON] Quietly eroded {ice['type']} on {target_node['id']} (-{cut} HP, 0% Trace).")
        else:
            logs.append(f"[SPOON] No logic gate or sensor on {target_node['id']} (0% Trace).")

    # ── /leech [node] ──
    elif cmd == "leech":
        ice = target_node.get("ice")
        if ice and ice.get("hp", 0) > 0 and ice["type"] == "icewall":
            ice["concealed"] = False
            flow_type = "data"
            flow_status = "blocked"
            sfx = "error"
            logs.append(f"[BLOCKED] Icewall ({ice['hp']} HP) on {target_node['id']} blocks Leech! Break it with /dagger first.")
        elif target_node.get("cipher_lock", 0) > 0:
            flow_type = "data"
            flow_status = "blocked"
            sfx = "error"
            logs.append(f"[LOCKED] {target_node['id']} has a {target_node['cipher_lock']}% Cipher Lock! Crack it with /rainbow first.")
        else:
            siphon_cap = int((45 + 18 * prog_lvl + 14 * prog_slices) * (1.0 + bonuses.get("siphon", 0.0)))
            pool = int(target_node.get("credits_pool", 0))
            taken = min(pool, siphon_cap)
            target_node["credits_pool"] = max(0, pool - taken)
            op["unbanked_credits"] = int(op.get("unbanked_credits", 0)) + taken
            credits_gained = taken
            extracted_data = False
            if target_node.get("data_payload") and not target_node.get("data_extracted"):
                target_node["data_extracted"] = True
                target_node["status"] = "infected"
                extracted_data = True
                score_delta += 25 if target_node.get("mp_role") == "vault" else 16
                xp_delta += 28
            elif taken > 0:
                score_delta += 12
                xp_delta += 16
            if viewer_role == "attacker" and (taken > 0 or extracted_data):
                establish_attacker_pivot(level, target_node["id"])
            flow_type = "data"
            sfx = "credits" if (taken > 0 or extracted_data) else "click"
            gain = _apply_trace(op, 7.0, level, adj, logs)
            parts_msg = []
            if taken > 0:
                parts_msg.append(f"siphoned +{taken} Credits (unbanked: {op['unbanked_credits']})")
            if extracted_data:
                parts_msg.append(f"EXTRACTED {'CROWN VAULT PAYLOAD' if target_node.get('mp_role') == 'vault' else 'CLASSIFIED DATA'}")
            if not parts_msg:
                parts_msg.append("node already drained")
            logs.append(f"[LEECH] {target_node['id']}: {' & '.join(parts_msg)} · Trace +{gain}%.")

    # ── /mask ──
    elif cmd == "mask":
        scrub = 15 + 5 * prog_lvl + 3 * prog_slices
        op["trace"] = round(max(0.0, float(op.get("trace", 0.0)) - scrub), 1)
        op["mask_turns"] = max(int(op.get("mask_turns", 0)), 2)
        flow_type = "defense"
        sfx = "shield"
        score_delta += 8
        xp_delta += 12
        logs.append(f"[MASK] Scrubbed -{scrub}% Trace (now {op['trace']}%) & spoofed Crow sensors for 2 turns.")

    # ── /gatekeeper [node] ──
    elif cmd == "gatekeeper":
        armor = int((38 + 15 * prog_lvl + 10 * prog_slices) * (1.0 + bonuses.get("shield", 0.0)))
        existing = target_node.get("ice")
        if existing and existing.get("hp", 0) > 0:
            existing["hp"] = min(140, existing["hp"] + armor)
            existing["max_hp"] = max(existing["max_hp"], existing["hp"])
            existing["concealed"] = False
        else:
            target_node["ice"] = {"type": "icewall", "hp": armor, "max_hp": armor, "concealed": False}
        target_node["status"] = "monitored"
        flow_type = "defense"
        sfx = "shield"
        score_delta += 16
        xp_delta += 20
        logs.append(f"[GATEKEEPER] Hardened {target_node['id']} with +{armor} Firewall armor & cleansed threats!")

    # ── /purge ──
    elif cmd == "purge":
        cured = int(op.get("poisoned_slices", 0))
        op["poisoned_slices"] = 0
        scrub = 8 + 4 * prog_lvl
        op["trace"] = round(max(0.0, float(op.get("trace", 0.0)) - scrub), 1)
        flow_type = "defense"
        sfx = "shield"
        score_delta += 8 + cured * 4
        xp_delta += 14
        logs.append(f"[PURGE] Cleansed {cured} poisoned Slice(s) & reduced Trace -{scrub}% (now {op['trace']}%).")

    # ── /rollback ──
    elif cmd == "rollback":
        if int(op.get("rollback_charges", 0)) <= 0:
            return {
                "ok": False,
                "command": "rollback",
                "summary": "No Rollback charges remaining in this run!",
                "logs": ["Upgrade Rollback to v3 on the Black Market for 2 charges per match."],
                "sfx": "error",
                "operator_state": op,
                "kraken_node_id": kraken_node_id,
                "kraken_stun": kraken_stun,
            }
        op["rollback_charges"] = int(op["rollback_charges"]) - 1
        op["node_id"] = level.get("entry_node_id", curr_node["id"])
        op["trace"] = round(max(0.0, float(op.get("trace", 0.0)) - 40.0), 1)
        op["poisoned_slices"] = 0
        flow_type = "defense"
        sfx = "shield"
        logs.append(
            f"[ROLLBACK] Rewound to Entry {op['node_id']}! Trace dropped -40% (now {op['trace']}%), "
            f"malware wiped ({op['rollback_charges']} charge left)."
        )

    # ── /jackout ──
    elif cmd == "jackout":
        banked = int(op.get("unbanked_credits", 0))
        op["unbanked_credits"] = 0
        op["banked_credits"] = int(op.get("banked_credits", 0)) + banked
        op["trace"] = 0.0
        op["poisoned_slices"] = 0
        op["node_id"] = level.get("entry_node_id", curr_node["id"])
        jacked_out_now = True
        if is_netrun:
            op["jacked_out"] = True
        if banked > 0:
            add_credits_and_rep(db, op["user_id"], credits_delta=banked, grey=3)
        sfx = "credits" if banked > 0 else "victory"
        score_delta += 10 + (banked // 20)
        xp_delta += 15
        logs.append(
            f"[JACKOUT] Clean disconnect! Banked +{banked} Dark-Web Credits to your account & reset Trace to 0%."
        )

    elif cmd == "cloak":
        logs.append("Usage: /cloak <slices> or /slice cloak <slices> to adjust passive Cloak power.")
        return {
            "ok": True,
            "command": "cloak",
            "summary": logs[0],
            "logs": logs,
            "sfx": "click",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }
    else:
        return {
            "ok": False,
            "command": cmd,
            "summary": f"Unknown command '/{cmd}'. Type /help for Midnight Protocol syntax.",
            "logs": [f"Unknown command '/{cmd}'. Try /help, /sniffer, /dagger, /leech, /rainbow, /move, /slice, /jackout."],
            "sfx": "error",
            "operator_state": op,
            "kraken_node_id": kraken_node_id,
            "kraken_stun": kraken_stun,
        }

    # Decrement Mask duration on normal actions
    if cmd not in ("mask", "help", "status", "slice") and op.get("mask_turns", 0) > 0:
        op["mask_turns"] -= 1

    # Patrol Kraken Hunter Daemon inside corporate segments (never leaves WAN firewall!)
    if is_netrun and kraken_node_id and not jacked_out_now:
        if kraken_stun > 0:
            kraken_stun -= 1
            logs.append(f"[KRAKEN DAEMON] Stunned at {kraken_node_id} ({kraken_stun} turn(s) remaining).")
        elif op["actions_taken"] % 3 == 0:
            next_k = _step_toward(adj, kraken_node_id, op["node_id"])
            if node_map.get(next_k, {}).get("network_side") != "WAN":
                kraken_node_id = next_k
            if kraken_node_id == op["node_id"]:
                spike = _apply_trace(op, 18.0, level, adj, logs)
                logs.append(f"[KRAKEN HUNTER] Caught you at {kraken_node_id}! Trace +{spike}%! Stun it with /dagger!")
                sfx = "alarm"
            else:
                logs.append(f"[KRAKEN HUNTER] Patrolling internal subnet -> {kraken_node_id}.")

    # Check Trace 100% -> SysOp Lockdown!
    if float(op.get("trace", 0.0)) >= 100.0:
        lockdown = True
        lost = int(op.get("unbanked_credits", 0))
        op["unbanked_credits"] = 0
        op["trace"] = 100.0 if is_netrun else 25.0
        op["node_id"] = level.get("entry_node_id", curr_node["id"])
        op["poisoned_slices"] = 0
        sfx = "alarm"
        logs.append(
            f"[LOCKDOWN — 100% TRACE!] SysOp traced your signal! Lost {lost} unbanked Credits & forcibly ejected to {op['node_id']}!"
        )

    return {
        "ok": True,
        "command": cmd,
        "summary": logs[0] if logs else f"Executed /{cmd}",
        "logs": logs,
        "source_node_id": source_id,
        "target_node_id": target_id,
        "flow_type": flow_type,
        "flow_status": flow_status,
        "score_delta": score_delta,
        "xp_delta": xp_delta,
        "credits_gained": credits_gained,
        "sfx": sfx,
        "lockdown": lockdown,
        "jacked_out": jacked_out_now,
        "operator_state": op,
        "kraken_node_id": kraken_node_id,
        "kraken_stun": kraken_stun,
    }
