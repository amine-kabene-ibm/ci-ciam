"""Builds IBM_Verify_Intact_Demos.pptx (5 slides, IBM branding). Run: python3 build_deck.py"""
import os
import glob
from PIL import Image
from deckkit import *
from deckkit import _blank, _title, DARK_SLIDE_IDS
from pptx.enum.shapes import MSO_SHAPE

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "IBM_Verify_Intact_Demos.pptx")
BLUE, BLUE_DARK, CYAN, LIGHT = THEME["accent"], THEME["accent2"], THEME["accent3"], THEME["light"]


def photo_path():
    """Square-cropped copy of deck/photo.(jpg|jpeg|png), or None."""
    for p in sorted(glob.glob(os.path.join(HERE, "photo.*"))):
        if p.lower().endswith((".jpg", ".jpeg", ".png")):
            with Image.open(p) as im:
                im = im.convert("RGB")
                side = min(im.size)
                left, top = (im.width - side) // 2, (im.height - side) // 3  # keep the head
                im.crop((left, top, left + side, top + side)).resize((800, 800)).save(
                    os.path.join(HERE, "_photo_square.jpg"), quality=92)
            return os.path.join(HERE, "_photo_square.jpg")
    return None


def card_row(s, y, h, cards):
    """Three numbered cards joined by arrows. cards: [(title, description)]"""
    gap = Inches(0.5)
    w = int((CONTENT_W - 2 * gap) / 3)
    for i, (head, desc) in enumerate(cards):
        x = MARGIN + i * (w + gap)
        add_rect(s, x, y, w, h, LIGHT, rounded=True)
        add_rect(s, x, y, w, Inches(0.08), BLUE)
        add_text(s, x + Inches(0.25), y + Inches(0.15), Inches(0.8), Inches(0.5), str(i + 1),
                 size=28, bold=True, color=BLUE)
        add_text(s, x + Inches(0.25), y + Inches(0.65), w - Inches(0.5), Inches(0.7), head,
                 size=20, bold=True, min_size=16)
        add_text(s, x + Inches(0.25), y + Inches(1.35), w - Inches(0.5), Inches(0.75), desc,
                 size=15, color=THEME["muted"], min_size=13)
        if i < 2:
            arrow = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, x + w + Inches(0.1),
                                       y + int(h / 2) - Inches(0.2), Inches(0.3), Inches(0.4))
            arrow.fill.solid()
            arrow.fill.fore_color.rgb = rgb(BLUE)
            arrow.line.fill.background()
            arrow.shadow.inherit = False


def panel_pair(s, y, h, left, right):
    """Two side-by-side panels. left/right: (heading, [bullets])"""
    gap = Inches(0.4)
    w = int((CONTENT_W - gap) / 2)
    for i, (head, items) in enumerate((left, right)):
        x = MARGIN + i * (w + gap)
        add_rect(s, x, y, w, h, "FFFFFF", line="C6C6C6", rounded=True)
        add_rect(s, x, y, Inches(0.08), h, BLUE if i == 0 else CYAN)
        add_text(s, x + Inches(0.3), y + Inches(0.15), w - Inches(0.6), Inches(0.5), head,
                 size=20, bold=True, color=BLUE_DARK if i == 0 else THEME["text"], min_size=16)
        add_bullets(s, x + Inches(0.3), y + Inches(0.75), w - Inches(0.6), h - Inches(0.9),
                    items, size=17, min_size=14)


prs = new_deck()

# ---------------------------------------------------------------- 1. Introduction
s = _blank(prs)
add_rect(s, 0, 0, Inches(4.9), SLIDE_H, BLUE)
pic = photo_path()
d = Inches(3.2)
px, py = int((Inches(4.9) - d) / 2), Inches(1.5)
if pic:
    img = s.shapes.add_picture(pic, px, py, d, d)
    img.auto_shape_type = MSO_SHAPE.OVAL
    img.line.color.rgb = rgb("FFFFFF")
    img.line.width = Pt(4)
else:
    circle = s.shapes.add_shape(MSO_SHAPE.OVAL, px, py, d, d)
    circle.fill.solid()
    circle.fill.fore_color.rgb = rgb(BLUE_DARK)
    circle.line.color.rgb = rgb("FFFFFF")
    circle.line.width = Pt(4)
    circle.shadow.inherit = False
    add_text(s, px, py + Inches(0.9), d, Inches(1.4), "AK", size=66, bold=True, color="FFFFFF",
             align="center", anchor="middle", min_size=40)
add_text(s, Inches(0.5), Inches(5.2), Inches(3.9), Inches(0.5), "IBM Verify  |  Maximo", size=20,
         bold=True, color="FFFFFF", align="center")

X, W = Inches(5.5), Inches(7.2)
add_text(s, X, Inches(0.9), W, Inches(0.5), "WHO IS PRESENTING", size=14, bold=True, color=BLUE)
add_text(s, X, Inches(1.4), W, Inches(1.0), "Amine Kabene", size=44, bold=True, anchor="middle",
         min_size=32)
add_text(s, X, Inches(2.45), W, Inches(0.5), "CSC for IBM Verify and Maximo", size=22,
         color=THEME["muted"])
add_rect(s, X + Inches(0.05), Inches(3.15), Inches(0.9), Inches(0.06), BLUE)
add_text(s, X, Inches(3.5), W, Inches(0.4), "Clients I support", size=18, bold=True)
clients = ["Intact", "Government of Quebec", "Hydro-Québec", "CN", "Air Canada"]
cw, ch, cg = Inches(2.2), Inches(0.7), Inches(0.3)
for i, name in enumerate(clients):
    row, col = divmod(i, 3)
    cx, cy = X + col * (cw + cg), Inches(4.1) + row * (ch + Inches(0.25))
    add_rect(s, cx, cy, cw, ch, LIGHT, rounded=True)
    add_text(s, cx, cy, cw, ch, name, size=16, bold=True, color=BLUE_DARK, align="center",
             anchor="middle", min_size=13)
add_notes(s, "Quick introduction. Five clients across financial services, public sector, energy "
             "and transport. Intact is the reason we are here today.")

# ---------------------------------------------------------------- 2. The opportunity
s = _blank(prs)
_title(s, "Intact is modernizing how customers and brokers sign in",
       "Broker and Customer Access Management Modernization  |  RFP, October 2026")
add_bullets(s, MARGIN, CONTENT_TOP + Inches(0.2), Inches(7.6), CONTENT_H - Inches(0.2), [
    "Intact Financial Corp is replacing its legacy identity platform",
    "One platform for policyholders (B2C) and brokers (B2B)",
    "15 use cases to prove, from sign-up and passkeys to APIs and consent",
    "Several brands, French and English, Canadian privacy law (PIPEDA)",
    "Every use case must be shown in a live demo",
], size=22)
kx, kw, kh = Inches(8.7), Inches(4.03), Inches(1.45)
for i, (val, label) in enumerate([("15", "use cases in the RFP"),
                                  ("2", "audiences: customers and brokers"),
                                  ("2", "live demos today\nUC-13 and UC-09")]):
    y = CONTENT_TOP + Inches(0.2) + i * (kh + Inches(0.2))
    add_rect(s, kx, y, kw, kh, LIGHT, rounded=True)
    add_rect(s, kx, y, Inches(0.08), kh, BLUE)
    add_text(s, kx + Inches(0.3), y, Inches(1.2), kh, val, size=48, bold=True, color=BLUE,
             anchor="middle", align="center", min_size=36)
    add_text(s, kx + Inches(1.6), y, kw - Inches(1.8), kh, label, size=18, anchor="middle",
             min_size=14)
add_notes(s, "Source: 'IAM Modernization Use Cases' (Broker and Customer Access Management "
             "Modernization, technical requirements, October 2, 2026). 15 use cases, each with a "
             "demo requirement. We picked two that show well live: one visual (UC-13), one in "
             "the terminal (UC-09).")

# ---------------------------------------------------------------- 3. Demo 1: UC-13
s = _blank(prs)
_title(s, "Demo 1: When a broker leaves, their access ends at once",
       "Intact use case 13  |  Broker lifecycle")
card_row(s, Inches(1.65), Inches(2.2), [
    ("A broker leaves", "Intact's broker system records the departure"),
    ("One standard message", "It tells IBM Verify using SCIM, an industry standard"),
    ("Access ends at once", "Tokens and sessions stop working in under a second"),
])
panel_pair(s, Inches(4.05), Inches(2.7),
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
_title(s, "Demo 2: Partners reach Intact's APIs without shared passwords",
       "Intact use case 9  |  API security")
card_row(s, Inches(1.65), Inches(2.2), [
    ("Sign with a key", "Each partner signs its request. No shared password."),
    ("Get only what is agreed", "The token holds only the permissions agreed up front"),
    ("Act for one customer", "A partner sees one customer's policy, never others"),
])
panel_pair(s, Inches(4.05), Inches(2.7),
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
s = _blank(prs, BLUE)
DARK_SLIDE_IDS.add(s.slide_id)
add_rect(s, 0, 0, Inches(0.25), SLIDE_H, BLUE_DARK)
add_text(s, Inches(1.0), Inches(2.0), Inches(11), Inches(1.4), "Thank you", size=60, bold=True,
         color="FFFFFF", anchor="bottom", min_size=40)
add_rect(s, Inches(1.05), Inches(3.6), Inches(0.9), Inches(0.06), "FFFFFF")
add_text(s, Inches(1.0), Inches(3.9), Inches(11), Inches(1.0),
         "Thank you, IBM Bob, for helping us build these demos and this deck.", size=24,
         color="FFFFFF", min_size=18)
add_text(s, Inches(1.0), Inches(5.0), Inches(11), Inches(0.6), "Questions?", size=22, bold=True,
         color="D0E2FF")
add_notes(s, "Close. IBM Bob helped build the demos, the runbook and this deck.")

add_footers(prs, "IBM Verify  |  Intact RFP demos  |  IBM internal")
prs.save(OUT)
print("saved", OUT, "| photo used:", bool(pic))
