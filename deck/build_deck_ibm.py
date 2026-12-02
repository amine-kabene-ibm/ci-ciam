"""Builds IBM_Verify_Intact_Demos_IBM.pptx (5 slides, IBM Carbon look). Run: python3 build_deck_ibm.py
Same content, order and speaker notes as build_deck.py; only the visual layer differs."""
import os
from deckkit_ibm import *
from deckkit_ibm import _blank, _title, DARK_SLIDE_IDS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "IBM_Verify_Intact_Demos_IBM.pptx")
PHOTO = os.path.join(ASSETS, "photo_square.jpg")
BLUE, HEAD, BODY, LIGHT = THEME["accent"], THEME["head"], THEME["text"], THEME["light"]

# 12-column grid: 0.5in margins, 0.25in gutters
COL3_W = int((CONTENT_W - 2 * GUTTER) / 3)
COL2_W = int((CONTENT_W - GUTTER) / 2)


def step_row(s, y, h, cards):
    """Three flat Gray 10 cards with a Blue 60 top border: number, heading, description."""
    for i, (head, desc) in enumerate(cards):
        x = MARGIN + i * (COL3_W + GUTTER)
        add_rect(s, x, y, COL3_W, h, LIGHT)
        add_rect(s, x, y, COL3_W, Inches(0.06), BLUE)
        pad = Inches(0.25)
        add_text(s, x + pad, y + Inches(0.12), Inches(1.0), Inches(0.55), str(i + 1), size=32,
                 color=HEAD, font=THEME["head_font"], anchor="middle", min_size=24)
        add_text(s, x + pad, y + Inches(0.7), COL3_W - 2 * pad, Inches(0.5), head, size=20,
                 color=HEAD, anchor="middle", min_size=16)
        add_text(s, x + pad, y + Inches(1.2), COL3_W - 2 * pad, Inches(0.7), desc, size=16,
                 color=BODY, min_size=14)


def two_columns(s, y, h, left, right):
    """Two columns split by thin rules: heading + bullets. left/right: (heading, [bullets])"""
    for i, (head, items) in enumerate((left, right)):
        x = MARGIN + i * (COL2_W + GUTTER)
        add_rule(s, x, y, COL2_W)
        add_rect(s, x, y - Inches(0.01), Inches(0.6), Inches(0.08), BLUE)   # short thick accent bar
        add_text(s, x, y + Inches(0.12), COL2_W, Inches(0.5), head, size=20, color=HEAD,
                 anchor="middle", min_size=16)
        add_bullets(s, x, y + Inches(0.65), COL2_W, h - Inches(0.65), items, size=16)


prs = new_deck()

# ---------------------------------------------------------------- 1. Introduction
s = _blank(prs, THEME["dark_bg"])
add_logo(s, MARGIN, Inches(0.5), Inches(0.9), "white")
add_text(s, MARGIN + Inches(1.2), Inches(0.5), Inches(4.5), Inches(0.34), "IBM Verify  |  Maximo",
         size=14, color=THEME["dark_text"], anchor="middle", min_size=12)
TW = Inches(6.2)
add_text(s, MARGIN, Inches(1.9), TW, Inches(0.3), "WHO IS PRESENTING", size=12, bold=True,
         color=BLUE, min_size=10, spc=150)
add_text(s, MARGIN, Inches(2.25), TW, Inches(1.1), "Amine Kabene", size=54, color="FFFFFF",
         font=THEME["head_font"], anchor="middle", min_size=36)
add_text(s, MARGIN, Inches(3.4), TW, Inches(0.5), "CSC for IBM Verify and Maximo", size=20,
         color=THEME["dark_text"], min_size=14)
add_rule(s, MARGIN, Inches(4.3), TW, color="525252")
add_text(s, MARGIN, Inches(4.45), TW, Inches(0.35), "Clients I support", size=14,
         color=THEME["dark_text"], min_size=12)
clients = ["Intact", "Government of Quebec", "Hydro-Québec", "CN", "Air Canada"]
cw = int((TW - 2 * GUTTER) / 3)
ch = Inches(0.775)
for i, name in enumerate(clients):
    row, col = divmod(i, 3)
    cx, cy = MARGIN + col * (cw + GUTTER), Inches(4.9) + row * (ch + GUTTER)
    add_rect(s, cx, cy, cw, ch, THEME["dark_card"])
    add_text(s, cx + Inches(0.15), cy, cw - Inches(0.3), ch, name, size=14, color="FFFFFF",
             anchor="middle", min_size=12)
side = Inches(5.8)
add_square_photo(s, PHOTO, SLIDE_W - MARGIN - side, Inches(0.9), side)
add_notes(s, "Quick introduction. Five clients across financial services, public sector, energy "
             "and transport. Intact is the reason we are here today.")

# ---------------------------------------------------------------- 2. The opportunity
s = _blank(prs)
_title(s, "Intact is modernizing how\ncustomers and brokers sign in",
       "Broker and Customer Access Management Modernization  |  RFP, October 2026")
add_bullets(s, MARGIN, CONTENT_TOP + Inches(0.05), CONTENT_W, Inches(2.3), [
    "Intact Financial Corp is replacing its legacy identity platform",
    "One platform for policyholders (B2C) and brokers (B2B)",
    "15 use cases to prove, from sign-up and passkeys to APIs and consent",
    "Several brands, French and English, Canadian privacy law (PIPEDA)",
    "Every use case must be shown in a live demo",
], size=20)
for i, (val, label) in enumerate([("15", "use cases in the RFP"),
                                  ("2", "audiences: customers and brokers"),
                                  ("2", "live demos today\nUC-13 and UC-09")]):
    kpi_card(s, MARGIN + i * (COL3_W + GUTTER), Inches(4.6), COL3_W, Inches(2.15), val, label)
add_notes(s, "Source: 'IAM Modernization Use Cases' (Broker and Customer Access Management "
             "Modernization, technical requirements, October 2, 2026). 15 use cases, each with a "
             "demo requirement. We picked two that show well live: one visual (UC-13), one in "
             "the terminal (UC-09).")

# ---------------------------------------------------------------- 3. Demo 1: UC-13
s = _blank(prs)
_title(s, "Demo 1: When a broker leaves,\ntheir access ends at once",
       "Intact use case 13  |  Broker lifecycle")
step_row(s, Inches(2.2), Inches(1.95), [
    ("A broker leaves", "Intact's broker system records the departure"),
    ("One standard message", "It tells IBM Verify using SCIM, an industry standard"),
    ("Access ends at once", "Tokens and sessions stop working in under a second"),
])
two_columns(s, Inches(4.4), Inches(2.35),
            ("What you will see", ["Create a broker and sign them in",
                                   "Change their role without disruption",
                                   "Remove them: access refused at once",
                                   "Failed requests go to a review queue"]),
            ("Why it matters", ["Late offboarding is a security risk",
                                "Replaces slow, manual account handling",
                                "Every action leaves an audit trail"]))
add_notes(s, "Business framing only. Today, brokers are created and removed by hand, and a delay "
             "in removing someone is a real exposure. In the demo: the dashboard shows each step. "
             "Measured live: an already-issued token stops working in about 0.4 seconds after the "
             "deactivation message. Limit to state: the dashboard and operations queue are a "
             "stand-in for Intact's own tooling; the identity actions are real on our IBM Verify "
             "trial tenant.")

# ---------------------------------------------------------------- 4. Demo 2: UC-09
s = _blank(prs)
_title(s, "Demo 2: Partners reach Intact's APIs\nwithout shared passwords",
       "Intact use case 9  |  API security")
step_row(s, Inches(2.2), Inches(1.95), [
    ("Sign with a key", "Each partner signs its request. No shared password."),
    ("Get only what is agreed", "The token holds only the permissions agreed up front"),
    ("Act for one customer", "A partner sees one customer's policy, never others"),
])
two_columns(s, Inches(4.4), Inches(2.35),
            ("What you will see", ["A partner gets a scoped access token",
                                   "A wrong key or unlisted partner is refused",
                                   "A key is replaced with no downtime",
                                   "A partner acts for one policyholder only"]),
            ("Why it matters", ["No shared static API keys to leak",
                                "A stolen token is useless without the key",
                                "Partners get least-privilege access"]))
add_notes(s, "Terminal demo, about 11 seconds, 25 checks against the live tenant. Be upfront on "
             "two limits: (1) mTLS client certificates cannot be shown on this trial tenant, so "
             "we show the other option Intact accepts, private-key JWT, plus DPoP; (2) the "
             "exchanged token does not name the acting partner (no act claim), so the control is "
             "the scope plus the policyholder check at the API. The API itself is a stand-in for "
             "Intact's gateway.")

# ---------------------------------------------------------------- 5. Thank you
s = _blank(prs, THEME["dark_bg"])
add_logo(s, MARGIN, Inches(0.5), Inches(0.9), "white")
add_rect(s, MARGIN, Inches(2.5), Inches(0.6), Inches(0.08), BLUE)
add_text(s, MARGIN, Inches(2.7), TW, Inches(1.3), "Thank you", size=54, color="FFFFFF",
         font=THEME["head_font"], anchor="middle", min_size=36)
add_text(s, MARGIN, Inches(4.15), TW, Inches(1.0),
         "Thank you, IBM Bob, for helping us build these demos and this deck.", size=20,
         color=THEME["dark_text"], min_size=16)
add_text(s, MARGIN, Inches(5.5), TW, Inches(0.5), "Questions?", size=20, color="FFFFFF",
         min_size=16)
add_square_photo(s, PHOTO, SLIDE_W - MARGIN - side, Inches(0.9), side)
add_notes(s, "Close. IBM Bob helped build the demos, the runbook and this deck.")

add_footers(prs, "IBM Verify  |  Intact RFP demos  |  IBM internal")
prs.save(OUT)
print("saved", OUT)
