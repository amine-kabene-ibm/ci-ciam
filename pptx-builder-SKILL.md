---
name: pptx-builder
description: Build professional PowerPoint (.pptx) decks with python-pptx using a tested helper library (deckkit.py) and an automated checker (check_deck.py). Use whenever the user asks for slides, a deck, a presentation, or a .pptx file, or wants an existing .pptx edited.
---

# PowerPoint Builder Skill

You build real, editable .pptx files with **python-pptx**. Never hand-write XML, never output a deck as Markdown or HTML, and never tell the user "paste this into PowerPoint." The deliverable is always a `.pptx` file on disk that has passed `check_deck.py`.

Follow the workflow below **in order**. Do not skip steps.

---

## Workflow (do these steps in order)

### Step 1 — Set up (once per project)
```bash
pip install python-pptx pillow
```
Then create two files in the working folder, copying them **exactly** from the "Files" section at the bottom of this skill:
- `deckkit.py` (helper library: slide builders, auto-fitting text, charts, tables)
- `check_deck.py` (QA checker)

Do not modify `deckkit.py` except the `THEME` dict at the top.

### Step 2 — Plan the deck in plain text first
Before writing any code, write a short outline: one line per slide giving **slide type + title + content**. Example:
```
1. title_slide   "Q3 Platform Review" / "Status and next steps"
2. kpi_slide     "Q3 at a glance" — $30M ELA, 4 use cases, 62% deflection
3. bullets_slide "What we delivered" — 4 bullets
4. chart_slide   "Deflection climbed every month" — bar, Jul–Oct
5. table_slide   "Rollout plan" — 3 rows
6. closing_slide "Thank you"
```
Planning rules:
- **One idea per slide.** The title states the takeaway ("Deflection doubled in 4 months"), not the topic ("Deflection").
- **Max 6 bullets per slide, max ~12 words per bullet.** More content → split into two slides.
- **Vary the slide types.** Never more than 2 `bullets_slide` in a row. Numbers → `kpi_slide` or `chart_slide`. Comparisons → `two_column_slide` or `table_slide`.
- Tables: max 8 rows × 6 columns per slide. Longer → split.
- Typical deck: title, 1 agenda/summary, content slides, closing. 8–15 slides unless the user says otherwise.

### Step 3 — Set the theme
Edit only the `THEME` dict in `deckkit.py`. Use hex colours **without** `#`. If the user gives brand colours, put the main one in `accent`. If nothing is given, keep the defaults. Use only fonts installed on every machine: Calibri, Arial, Segoe UI, Georgia.

### Step 4 — Write `build_deck.py`
Always build with a script file (never paste long code into a one-off `python -c`). Template:

```python
from deckkit import *

prs = new_deck()   # or new_deck("company_template.pptx")

title_slide(prs, "Q3 Platform Review", "Enterprise AI rollout — status and next steps",
            footer="Client Engineering · December 2026",
            notes="Speaker notes go here.")

kpi_slide(prs, "Q3 at a glance", [("$30M", "Signed ELA"), ("4", "Use cases live"),
                                  ("62%", "Ticket deflection")])

bullets_slide(prs, "What we delivered", [
    "Governed answer layer live for 3 business units",
    ("Citations on every answer", 1),          # (text, 1) = sub-bullet
    "Inference moved on-prem for data residency",
    "Average latency cut from 6.1s to 1.8s",
], subtitle="July – September")

section_slide(prs, "Results", kicker="Part 2")

chart_slide(prs, "Deflection doubled in four months", ["Jul", "Aug", "Sep", "Oct"],
            {"Deflection": [0.31, 0.44, 0.55, 0.62]}, kind="bar", number_format="0%",
            takeaway="Deflection doubled once citations shipped.")

table_slide(prs, "Rollout plan", ["Phase", "Scope", "Owner", "Date"], [
    ["Pilot",  "Ops knowledge base", "Platform",    "Jul 2026"],
    ["Wave 1", "Legal + Finance",    "Platform",    "Oct 2026"],
], col_widths=[1, 2.5, 1.5, 1])

two_column_slide(prs, "Risks and mitigations",
                 "Risks", ["Residency review delays Wave 2", "Champion turnover"],
                 "Mitigations", ["Pre-approved on-prem pattern", "Two champions per team"])

image_slide(prs, "Architecture", "diagram.png", caption="Reference architecture",
            bullets=["Ingestion on OpenShift", "Vector store per tenant"])

closing_slide(prs, "Thank you", "Questions?")

add_footers(prs, "Q3 Platform Review · Confidential")   # ALWAYS last, after all slides
prs.save("Q3_Platform_Review.pptx")
print("saved")
```

### Step 5 — Run and check
```bash
python build_deck.py
python check_deck.py Q3_Platform_Review.pptx
```
- `ERROR` lines **must** be fixed (shorten text or split the slide), then rebuild and re-check.
- `WARN` lines: read each one and fix it unless it is clearly intentional.
- Repeat until the checker prints `0 error(s)`.

### Step 6 — Visual check (if LibreOffice is installed)
```bash
soffice --headless --convert-to pdf Q3_Platform_Review.pptx
pdftoppm -png -r 50 Q3_Platform_Review.pdf preview
```
If you can view images, open the `preview-*.png` files and look for: text cut off, overlapping elements, empty-looking slides, unreadable colour contrast. Fix and rebuild. If `soffice` is not available, skip this step and tell the user it was skipped.

### Step 7 — Deliver
Tell the user the file name and a 1–2 line summary (slide count, structure). Delete temporary preview files.

---

## Function reference (deckkit.py)

| Function | Use for | Key arguments |
|---|---|---|
| `new_deck(template_path=None)` | Start a deck (16:9 blank, or open a template) | |
| `title_slide(prs, title, subtitle, footer, notes)` | Opening slide (dark) | |
| `section_slide(prs, title, kicker, notes)` | Divider between parts (dark) | |
| `bullets_slide(prs, title, bullets, subtitle, notes)` | Text points | bullets: `["a", ("sub", 1), "b"]` |
| `two_column_slide(prs, title, lh, litems, rh, ritems)` | Compare / pros-cons / before-after | |
| `kpi_slide(prs, title, kpis)` | 2–4 headline numbers | kpis: `[("$30M","label"), ...]` |
| `chart_slide(prs, title, categories, series, kind, number_format, takeaway)` | Native editable chart | kind: `bar`, `barh`, `stacked`, `line`, `pie`, `doughnut`; series: `{"name": [values]}` |
| `table_slide(prs, title, header, rows, col_widths)` | Structured data | ≤ 8 rows |
| `image_slide(prs, title, image_path, caption, bullets)` | Picture, optional bullets left | aspect ratio is kept automatically |
| `closing_slide(prs, title, subtitle)` | Last slide | |
| `add_footers(prs, text)` | Footer + slide numbers | call ONCE, LAST |
| `add_notes(slide, text)` | Speaker notes on any slide | all builders also accept `notes=` |
| `add_text(slide, x, y, w, h, text, size, bold, color, align, anchor)` | Custom text box (auto-shrinks to fit) | x/y/w/h in `Inches(...)` |
| `add_bullets(slide, x, y, w, h, items, size)` | Custom bullet box | |
| `add_rect(slide, x, y, w, h, fill, rounded)` | Coloured panel / bar | fill = hex string |
| `replace_text(prs, {"{{NAME}}": "Acme"})` | Fill tokens in a template, keeps formatting | |
| `delete_slide(prs, index)` / `move_slide(prs, old, new)` | Edit slide order | 0-based index |

Number formats for charts: `'#,##0'` (default), `'0%'` (values must be fractions like 0.62), `'$#,##0'`, `'$#,##0.0,,"M"'` (millions), `'0.0'`.

To build a custom slide layout, start from `s = _blank(prs)`, call `_title(s, "Title")`, then place items inside the content area: x from `MARGIN` to `MARGIN + CONTENT_W`, y from `CONTENT_TOP` to `CONTENT_TOP + CONTENT_H`. Never place anything outside the slide (13.333 × 7.5 in).

---

## Editing an existing .pptx

1. Inspect it first:
```python
from pptx import Presentation
prs = Presentation("input.pptx")
print("size:", prs.slide_width.inches, "x", prs.slide_height.inches)
for i, layout in enumerate(prs.slide_layouts):
    print("layout", i, layout.name, [(p.placeholder_format.idx, p.name) for p in layout.placeholders])
for n, s in enumerate(prs.slides):
    print("--- slide", n)
    for shp in s.shapes:
        print("  ", shp.shape_type, shp.name, shp.has_text_frame and shp.text_frame.text[:60])
```
2. **Change text run by run** (`run.text = ...`) so fonts and colours are kept. Do **not** set `shape.text_frame.text = ...` on styled text: it wipes formatting. Use `replace_text()` for tokens.
3. To add a slide that matches the company template, use its own layout and fill its placeholders:
```python
s = prs.slides.add_slide(prs.slide_layouts[1])   # index from the inspection above
s.shapes.title.text = "New slide"
s.placeholders[1].text_frame.text = "First point"
```
   Fill or delete every placeholder: empty placeholders show "Click to add text" in the presentation.
4. **Always save to a new file name** (`input_edited.pptx`), never overwrite the user's original.
5. Run `check_deck.py` on the result.

---

## Hard rules (common mistakes — do NOT do these)

- ❌ Do not use `prs.slide_layouts[0..5]` on a blank `new_deck()` and leave placeholders empty. Use the deckkit builders.
- ❌ Do not draw charts as images (matplotlib PNG) when a native chart works. Native charts are editable. Use images only for diagrams, photos, screenshots.
- ❌ Do not set font sizes below 12pt for body text or 10pt for footers.
- ❌ Do not put paragraphs of prose on slides. Long explanations go in speaker notes (`notes=`).
- ❌ Do not use `#` in colour strings, do not use `RGBColor` with a string, do not pass plain numbers as positions (always `Inches(...)` or `Pt(...)`).
- ❌ Do not call `add_footers` before all slides exist, and do not call it twice.
- ❌ Do not invent data. If the user gave no numbers, use clearly labelled placeholders like `"[TBD]"` and say so.
- ❌ Do not use emoji as icons in slides.
- ✅ Every slide has a title that states its point. Every number has a label/unit.
- ✅ Same colour = same meaning across the whole deck.

## Troubleshooting

| Error / symptom | Fix |
|---|---|
| `ModuleNotFoundError: pptx` | `pip install python-pptx` (package name differs from import name) |
| `ModuleNotFoundError: deckkit` | Run the script from the folder containing `deckkit.py` |
| `ValueError` in chart | Every series must have exactly as many values as there are categories; values must be numbers, not strings |
| Percent chart shows 6200% | Pass fractions (0.62), not 62, with `number_format="0%"` |
| Checker: "text likely overflows" | Shorten the text or split the slide. Do not just shrink the font |
| Checker: "goes off the slide" | Your x + width or y + height is beyond 13.333 × 7.5 in |
| PowerPoint says the file needs repair | You edited XML by hand or reused a deleted slide's part. Rebuild from the script |
| Template slides come out 4:3 | That is the template's size; keep it — do not force 16:9 on a corporate template |

---

## Files

### deckkit.py
```python
"""deckkit.py - helper library for building clean PowerPoint decks with python-pptx.
Copy this file next to your build script. Do not edit it per deck; change THEME instead.
"""
import math
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
from pptx.oxml.ns import qn

# ---------- THEME: the only thing you change per deck ----------
THEME = {
    "font": "Calibri",
    "head_font": "Calibri",
    "bg": "FFFFFF",
    "text": "1F2937",      # near-black body text
    "muted": "6B7280",     # grey captions / footers
    "accent": "0F62FE",    # main brand colour
    "accent2": "8A3FFC",
    "accent3": "009D9A",
    "light": "F2F4F8",     # panel / table stripe background
    "dark_bg": "161616",   # title + section slide background
}

SLIDE_W, SLIDE_H = Inches(13.333), Inches(7.5)   # 16:9
MARGIN = Inches(0.6)
CONTENT_TOP = Inches(1.55)                        # below the slide title
CONTENT_W = SLIDE_W - 2 * MARGIN
CONTENT_H = SLIDE_H - CONTENT_TOP - Inches(0.75)  # leaves room for footer


def rgb(hex_str):
    return RGBColor.from_string(hex_str.replace("#", ""))


# ---------- text fitting ----------
def estimate_lines(text, width_emu, size_pt):
    """Rough line count for text in a box of given width at size_pt."""
    width_pt = Emu(width_emu).pt - 14          # minus internal padding
    chars_per_line = max(1, int(width_pt / (size_pt * 0.52)))
    lines = 0
    for para in str(text).split("\n"):
        lines += max(1, math.ceil(len(para) / chars_per_line))
    return lines


def fit_size(paragraphs, width_emu, height_emu, max_pt, min_pt=12, spacing=1.25, para_gap_pt=6):
    """Largest font size (pt) at which all paragraphs fit in the box."""
    if isinstance(paragraphs, str):
        paragraphs = [paragraphs]
    height_pt = Emu(height_emu).pt - 10
    size = max_pt
    while size > min_pt:
        lines = sum(estimate_lines(p, width_emu, size) for p in paragraphs)
        needed = lines * size * spacing + para_gap_pt * (len(paragraphs) - 1)
        if needed <= height_pt:
            return size
        size -= 1
    return min_pt


def _frame(slide, x, y, w, h):
    box = slide.shapes.add_textbox(x, y, w, h)
    tf = box.text_frame
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    for side in ("margin_left", "margin_right"):
        setattr(tf, side, Inches(0.05))
    tf.margin_top = tf.margin_bottom = Inches(0.03)
    return box, tf


def _style_run(run, size, bold=False, color=None, font=None, italic=False):
    f = run.font
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.name = font or THEME["font"]
    f.color.rgb = rgb(color or THEME["text"])


def add_text(slide, x, y, w, h, text, size=18, bold=False, color=None, align="left",
             anchor="top", font=None, min_size=12, italic=False):
    """Text box that shrinks its font until the text fits. Returns the shape."""
    paras = str(text).split("\n")
    size = fit_size(paras, w, h, size, min_size)
    box, tf = _frame(slide, x, y, w, h)
    tf.vertical_anchor = {"top": MSO_ANCHOR.TOP, "middle": MSO_ANCHOR.MIDDLE,
                          "bottom": MSO_ANCHOR.BOTTOM}[anchor]
    for i, line in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = {"left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER,
                       "right": PP_ALIGN.RIGHT}[align]
        r = p.add_run()
        r.text = line
        _style_run(r, size, bold, color, font, italic)
    return box


def _set_bullet(p, level=0):
    pPr = p._p.get_or_add_pPr()
    indent = Inches(0.28 + 0.3 * level)
    pPr.set("marL", str(int(indent)))
    pPr.set("indent", str(-int(Inches(0.28))))
    for tag in ("a:buNone", "a:buAutoNum", "a:buChar", "a:buFont", "a:buClr"):
        for el in pPr.findall(qn(tag)):
            pPr.remove(el)
    clr = pPr.makeelement(qn("a:buClr"), {})
    srgb = clr.makeelement(qn("a:srgbClr"), {"val": THEME["accent"]})
    clr.append(srgb)
    pPr.append(clr)
    pPr.append(pPr.makeelement(qn("a:buChar"), {"char": "•" if level == 0 else "–"}))


def add_bullets(slide, x, y, w, h, items, size=22, color=None, min_size=14):
    """Real PowerPoint bullets. items: list of str, or (str, level) tuples (level 0 or 1)."""
    norm = [(i, 0) if isinstance(i, str) else (i[0], i[1]) for i in items]
    size = fit_size([t for t, _ in norm], w - Inches(0.4), h, size, min_size,
                    para_gap_pt=size * 0.5)
    box, tf = _frame(slide, x, y, w, h)
    for idx, (txt, lvl) in enumerate(norm):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(size * 0.5)
        p.line_spacing = 1.1
        r = p.add_run()
        r.text = txt
        _style_run(r, size if lvl == 0 else size - 2, color=color)
        _set_bullet(p, lvl)   # after spacing so XML child order stays valid
    return box


def add_rect(slide, x, y, w, h, fill, line=None, rounded=False):
    shp = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE, x, y, w, h)
    shp.fill.solid()
    shp.fill.fore_color.rgb = rgb(fill)
    if line:
        shp.line.color.rgb = rgb(line)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    if rounded:
        shp.adjustments[0] = 0.08
    return shp


# ---------- deck + slide scaffolding ----------
def new_deck(template_path=None):
    """Blank 16:9 deck, or open a corporate template (.pptx) and keep its size."""
    if template_path:
        return Presentation(template_path)
    prs = Presentation()
    prs.slide_width, prs.slide_height = SLIDE_W, SLIDE_H
    return prs


DARK_SLIDE_IDS = set()   # title/section slides: no footer added


def _blank(prs, bg=None):
    layout = next((l for l in prs.slide_layouts if l.name.lower() == "blank"),
                  prs.slide_layouts[6])
    s = prs.slides.add_slide(layout)
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(bg or THEME["bg"])
    if bg == THEME["dark_bg"]:
        DARK_SLIDE_IDS.add(s.slide_id)
    return s


def _title(slide, title, subtitle=None):
    add_text(slide, MARGIN, Inches(0.4), CONTENT_W, Inches(0.75), title, size=32,
             bold=True, font=THEME["head_font"], min_size=24, anchor="middle")
    add_rect(slide, MARGIN, Inches(1.25), Inches(0.9), Inches(0.06), THEME["accent"])
    if subtitle:
        add_text(slide, MARGIN + Inches(1.1), Inches(1.15), CONTENT_W - Inches(1.1),
                 Inches(0.4), subtitle, size=14, color=THEME["muted"], min_size=11)


def add_notes(slide, notes):
    if notes:
        slide.notes_slide.notes_text_frame.text = notes


def title_slide(prs, title, subtitle="", footer="", notes=None):
    s = _blank(prs, THEME["dark_bg"])
    add_rect(s, 0, 0, Inches(0.25), SLIDE_H, THEME["accent"])
    add_text(s, Inches(1.0), Inches(2.3), Inches(11), Inches(1.8), title, size=48,
             bold=True, color="FFFFFF", font=THEME["head_font"], anchor="bottom", min_size=30)
    if subtitle:
        add_text(s, Inches(1.0), Inches(4.25), Inches(11), Inches(1.0), subtitle,
                 size=22, color="C6C6C6", min_size=14)
    if footer:
        add_text(s, Inches(1.0), Inches(6.5), Inches(11), Inches(0.4), footer,
                 size=12, color="8D8D8D")
    add_notes(s, notes)
    return s


def section_slide(prs, title, kicker="", notes=None):
    s = _blank(prs, THEME["dark_bg"])
    if kicker:
        add_text(s, Inches(1.0), Inches(2.6), Inches(11), Inches(0.5), kicker.upper(),
                 size=16, bold=True, color=THEME["accent"])
    add_text(s, Inches(1.0), Inches(3.1), Inches(11), Inches(1.5), title, size=40,
             bold=True, color="FFFFFF", font=THEME["head_font"], min_size=28)
    add_notes(s, notes)
    return s


def bullets_slide(prs, title, bullets, subtitle=None, notes=None):
    s = _blank(prs)
    _title(s, title, subtitle)
    add_bullets(s, MARGIN, CONTENT_TOP + Inches(0.2), CONTENT_W, CONTENT_H - Inches(0.2), bullets)
    add_notes(s, notes)
    return s


def two_column_slide(prs, title, left_head, left_items, right_head, right_items,
                     subtitle=None, notes=None):
    s = _blank(prs)
    _title(s, title, subtitle)
    gap = Inches(0.4)
    col_w = int((CONTENT_W - gap) / 2)
    for i, (head, items, col) in enumerate([(left_head, left_items, THEME["accent"]),
                                            (right_head, right_items, THEME["accent2"])]):
        x = MARGIN + i * (col_w + gap)
        add_rect(s, x, CONTENT_TOP + Inches(0.2), col_w, CONTENT_H - Inches(0.2),
                 THEME["light"], rounded=True)
        add_rect(s, x, CONTENT_TOP + Inches(0.2), col_w, Inches(0.08), col)
        add_text(s, x + Inches(0.3), CONTENT_TOP + Inches(0.45), col_w - Inches(0.6),
                 Inches(0.6), head, size=22, bold=True, min_size=16)
        add_bullets(s, x + Inches(0.3), CONTENT_TOP + Inches(1.15), col_w - Inches(0.6),
                    CONTENT_H - Inches(1.3), items, size=18)
    add_notes(s, notes)
    return s


def kpi_slide(prs, title, kpis, subtitle=None, notes=None):
    """kpis: list of up to 4 (value, label) tuples, e.g. ("$30M", "Signed ELA")."""
    s = _blank(prs)
    _title(s, title, subtitle)
    n = len(kpis)
    gap = Inches(0.35)
    card_w = int((CONTENT_W - gap * (n - 1)) / n)
    colors = [THEME["accent"], THEME["accent2"], THEME["accent3"], THEME["text"]]
    for i, (value, label) in enumerate(kpis):
        x = MARGIN + i * (card_w + gap)
        y = CONTENT_TOP + Inches(0.9)
        add_rect(s, x, y, card_w, Inches(3.2), THEME["light"], rounded=True)
        add_text(s, x + Inches(0.2), y + Inches(0.5), card_w - Inches(0.4), Inches(1.3),
                 value, size=54, bold=True, color=colors[i % 4], align="center",
                 anchor="middle", min_size=28)
        add_text(s, x + Inches(0.2), y + Inches(1.95), card_w - Inches(0.4), Inches(1.0),
                 label, size=18, color=THEME["muted"], align="center", min_size=12)
    add_notes(s, notes)
    return s


CHART_TYPES = {
    "bar": XL_CHART_TYPE.COLUMN_CLUSTERED,
    "barh": XL_CHART_TYPE.BAR_CLUSTERED,
    "stacked": XL_CHART_TYPE.COLUMN_STACKED,
    "line": XL_CHART_TYPE.LINE_MARKERS,
    "pie": XL_CHART_TYPE.PIE,
    "doughnut": XL_CHART_TYPE.DOUGHNUT,
}


def chart_slide(prs, title, categories, series, kind="bar", subtitle=None,
                takeaway=None, number_format='#,##0', notes=None):
    """Native, editable chart. series: dict {name: [values...]} matching categories."""
    s = _blank(prs)
    _title(s, title, subtitle)
    data = CategoryChartData()
    data.categories = categories
    for name, vals in series.items():
        data.add_series(name, vals)
    chart_w = CONTENT_W - (Inches(3.6) if takeaway else 0)
    gf = s.shapes.add_chart(CHART_TYPES[kind], MARGIN, CONTENT_TOP + Inches(0.1),
                            chart_w, CONTENT_H, data)
    ch = gf.chart
    ch.has_title = False   # the slide title is the chart title
    ch.font.size = Pt(14)
    ch.font.name = THEME["font"]
    ch.font.color.rgb = rgb(THEME["text"])
    palette = [THEME["accent"], THEME["accent2"], THEME["accent3"], THEME["muted"]]
    multi = len(series) > 1 or kind in ("pie", "doughnut")
    ch.has_legend = multi
    if multi:
        ch.legend.position = XL_LEGEND_POSITION.BOTTOM
        ch.legend.include_in_layout = False
    plot = ch.plots[0]
    if kind in ("pie", "doughnut"):
        for i, pt in enumerate(plot.series[0].points):
            pt.format.fill.solid()
            pt.format.fill.fore_color.rgb = rgb(palette[i % len(palette)])
        plot.has_data_labels = True
        plot.data_labels.number_format = '0%'
        plot.data_labels.show_percentage = True
        plot.data_labels.show_value = False
        plot.data_labels.font.size = Pt(14)
        plot.data_labels.font.bold = True
        plot.data_labels.font.color.rgb = rgb("FFFFFF")
    else:
        for i, ser in enumerate(plot.series):
            fmt = ser.format
            if kind == "line":
                fmt.line.color.rgb = rgb(palette[i % len(palette)])
                fmt.line.width = Pt(3)
            else:
                fmt.fill.solid()
                fmt.fill.fore_color.rgb = rgb(palette[i % len(palette)])
        if kind in ("bar", "barh", "stacked"):
            plot.gap_width = 60
        ch.value_axis.has_major_gridlines = True
        ch.value_axis.major_gridlines.format.line.color.rgb = rgb("E0E0E0")
        ch.value_axis.format.line.fill.background()
        ch.value_axis.tick_labels.number_format = number_format
        ch.value_axis.tick_labels.number_format_is_linked = False
        if len(series) == 1 and kind != "line":
            plot.has_data_labels = True
            plot.data_labels.number_format = number_format
            plot.data_labels.number_format_is_linked = False
            plot.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    if takeaway:
        x = MARGIN + chart_w + Inches(0.3)
        add_rect(s, x, CONTENT_TOP + Inches(0.6), Inches(3.3), Inches(3.4), THEME["light"], rounded=True)
        add_rect(s, x, CONTENT_TOP + Inches(0.6), Inches(0.08), Inches(3.4), THEME["accent"])
        add_text(s, x + Inches(0.3), CONTENT_TOP + Inches(0.85), Inches(2.8), Inches(2.9),
                 takeaway, size=20, bold=True, min_size=13)
    add_notes(s, notes)
    return s


def table_slide(prs, title, header, rows, subtitle=None, col_widths=None, notes=None):
    """header: list[str]; rows: list[list]. Keep to <= 8 rows x 6 cols per slide."""
    s = _blank(prs)
    _title(s, title, subtitle)
    nrows, ncols = len(rows) + 1, len(header)
    row_h = min(Inches(0.6), int((CONTENT_H - Inches(0.2)) / nrows))
    gf = s.shapes.add_table(nrows, ncols, MARGIN, CONTENT_TOP + Inches(0.2),
                            CONTENT_W, row_h * nrows)
    tbl = gf.table
    tbl.first_row = True
    if col_widths:
        total = sum(col_widths)
        for i, cw in enumerate(col_widths):
            tbl.columns[i].width = int(CONTENT_W * cw / total)
    size = 16 if nrows <= 6 else 14 if nrows <= 9 else 12
    for r in range(nrows):
        tbl.rows[r].height = row_h
        for c in range(ncols):
            cell = tbl.cell(r, c)
            val = header[c] if r == 0 else rows[r - 1][c]
            cell.text = str(val)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.margin_left = cell.margin_right = Inches(0.12)
            cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(THEME["accent"] if r == 0 else
                                           (THEME["light"] if r % 2 == 0 else "FFFFFF"))
            for p in cell.text_frame.paragraphs:
                p.alignment = PP_ALIGN.LEFT if c == 0 else PP_ALIGN.CENTER
                for run in p.runs:
                    _style_run(run, size, bold=(r == 0),
                               color="FFFFFF" if r == 0 else THEME["text"])
    add_notes(s, notes)
    return s


def image_slide(prs, title, image_path, caption=None, bullets=None, subtitle=None, notes=None):
    """Image scaled to fit (aspect ratio kept). With bullets: image right, bullets left."""
    from PIL import Image
    s = _blank(prs)
    _title(s, title, subtitle)
    box_x, box_w = MARGIN, CONTENT_W
    if bullets:
        add_bullets(s, MARGIN, CONTENT_TOP + Inches(0.2), Inches(5.4), CONTENT_H - Inches(0.2),
                    bullets, size=20)
        box_x, box_w = MARGIN + Inches(5.8), CONTENT_W - Inches(5.8)
    box_h = CONTENT_H - (Inches(0.5) if caption else 0)
    with Image.open(image_path) as im:
        iw, ih = im.size
    scale = min(box_w / iw, box_h / ih)
    w, h = int(iw * scale), int(ih * scale)
    x = box_x + int((box_w - w) / 2)
    y = CONTENT_TOP + Inches(0.1)
    s.shapes.add_picture(image_path, x, y, w, h)
    if caption:
        add_text(s, box_x, y + h + Inches(0.1), box_w, Inches(0.4), caption, size=12,
                 color=THEME["muted"], align="center")
    add_notes(s, notes)
    return s


def closing_slide(prs, title="Thank you", subtitle="", notes=None):
    return title_slide(prs, title, subtitle, notes=notes)


def add_footers(prs, text="", skip_first=True):
    """Footer text + slide numbers. Call ONCE, after all slides are added."""
    for i, s in enumerate(prs.slides, start=1):
        if (skip_first and i == 1) or s.slide_id in DARK_SLIDE_IDS:
            continue
        add_text(s, MARGIN, SLIDE_H - Inches(0.5), Inches(8), Inches(0.3), text,
                 size=10, color=THEME["muted"])
        add_text(s, SLIDE_W - MARGIN - Inches(1), SLIDE_H - Inches(0.5), Inches(1),
                 Inches(0.3), str(i), size=10, color=THEME["muted"], align="right")


# ---------- editing existing decks ----------
def delete_slide(prs, index):
    sldIdLst = prs.slides._sldIdLst
    sld = sldIdLst[index]
    prs.part.drop_rel(sld.rId)
    sldIdLst.remove(sld)


def move_slide(prs, old_index, new_index):
    sldIdLst = prs.slides._sldIdLst
    el = sldIdLst[old_index]
    sldIdLst.remove(el)
    sldIdLst.insert(new_index, el)


def replace_text(prs, mapping):
    """Replace {{TOKENS}} everywhere, run by run (keeps formatting). mapping: {old: new}."""
    def _runs(shapes):
        for shp in shapes:
            if shp.shape_type == 6:  # group
                yield from _runs(shp.shapes)
            if shp.has_text_frame:
                for p in shp.text_frame.paragraphs:
                    yield from p.runs
            if getattr(shp, "has_table", False) and shp.has_table:
                for row in shp.table.rows:
                    for cell in row.cells:
                        for p in cell.text_frame.paragraphs:
                            yield from p.runs
    for s in prs.slides:
        for run in _runs(s.shapes):
            for old, new in mapping.items():
                if old in run.text:
                    run.text = run.text.replace(old, str(new))
```

### check_deck.py
```python
"""check_deck.py - automated QA for a .pptx. Usage: python check_deck.py deck.pptx
Exit code 0 = clean, 1 = problems found. Fix every ERROR before delivering.
"""
import sys
from pptx import Presentation
from pptx.util import Emu
from deckkit import estimate_lines

TOL = 12700 * 2  # 2pt tolerance in EMU


def boxes_overlap(a, b):
    return not (a[2] <= b[0] + TOL or b[2] <= a[0] + TOL or
                a[3] <= b[1] + TOL or b[3] <= a[1] + TOL)


def main(path):
    prs = Presentation(path)
    W, H = prs.slide_width, prs.slide_height
    problems = 0
    for n, slide in enumerate(prs.slides, start=1):
        text_boxes = []
        has_title_text = False
        for shp in slide.shapes:
            if shp.left is None:
                continue
            x2, y2 = shp.left + shp.width, shp.top + shp.height
            if shp.left < -TOL or shp.top < -TOL or x2 > W + TOL or y2 > H + TOL:
                print(f"ERROR slide {n}: '{shp.name}' goes off the slide")
                problems += 1
            if shp.is_placeholder and shp.has_text_frame and not shp.text_frame.text.strip():
                print(f"ERROR slide {n}: empty placeholder '{shp.name}' (fill it or delete it)")
                problems += 1
            if not shp.has_text_frame or not shp.text_frame.text.strip():
                continue
            has_title_text = True
            tf = shp.text_frame
            sizes, lines = [], 0
            for p in tf.paragraphs:
                psize = max([r.font.size.pt for r in p.runs if r.font.size] or [18])
                sizes.append(psize)
                txt = "".join(r.text for r in p.runs)
                lines += estimate_lines(txt, shp.width, psize) * psize * 1.25
            if sizes and min(sizes) < 10:
                print(f"WARN  slide {n}: font {min(sizes)}pt in '{shp.name}' is too small")
            if lines > Emu(shp.height).pt + 6 and not getattr(shp, "has_table", False):
                print(f"ERROR slide {n}: text likely overflows '{shp.name}': "
                      f"'{tf.text[:50]}...'")
                problems += 1
            text_boxes.append((shp.name, (shp.left, shp.top, x2, y2)))
        for i in range(len(text_boxes)):
            for j in range(i + 1, len(text_boxes)):
                if boxes_overlap(text_boxes[i][1], text_boxes[j][1]):
                    print(f"WARN  slide {n}: text boxes '{text_boxes[i][0]}' and "
                          f"'{text_boxes[j][0]}' overlap")
        if not has_title_text:
            print(f"WARN  slide {n}: no text at all")
    print(f"\n{len(prs.slides)} slides checked, {problems} error(s).")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
```
