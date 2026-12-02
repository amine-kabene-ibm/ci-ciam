"""deckkit_ibm.py - IBM Carbon-styled variant of deckkit.py.
Sharp corners, flat fills, thin rules, one blue accent, IBM Plex Sans, 0.5in margins / 0.25in gutters.
"""
import os
import math
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
from pptx.oxml.ns import qn

# ---------- THEME (IBM Carbon) ----------
THEME = {
    "font": "IBM Plex Sans",
    "head_font": "IBM Plex Sans Light",   # headlines: light weight, not bold
    "bg": "FFFFFF",
    "text": "525252",      # Gray 70: body text
    "head": "161616",      # Gray 100: headlines on light slides
    "muted": "8D8D8D",     # Gray 50: captions, footers
    "accent": "0F62FE",    # Blue 60: the one accent
    "accent2": "8A3FFC",   # Purple 60 (charts only)
    "accent3": "009D9A",   # Teal 50 (charts only)
    "accent4": "1192E8",   # Cyan 50 (charts only)
    "accent5": "EE5396",   # Magenta 50 (charts only)
    "light": "F4F4F4",     # Gray 10: panels, stripes
    "rule": "E0E0E0",      # Gray 20: thin rules
    "dark_bg": "161616",   # Gray 100: dark slides
    "dark_card": "262626", # Gray 90: cards on dark slides
    "dark_text": "C6C6C6", # Gray 30: subtitle on dark slides
}

SLIDE_W, SLIDE_H = Inches(13.333), Inches(7.5)   # 16:9
MARGIN = Inches(0.5)                              # outer margin
GUTTER = Inches(0.25)
CONTENT_TOP = Inches(2.15)                        # below eyebrow + title + rule
CONTENT_W = SLIDE_W - 2 * MARGIN
CONTENT_H = Inches(6.75) - CONTENT_TOP            # footer rule sits at 6.95in

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")
LOGO_ASPECT = 720 / 268                           # official IBM logo, trimmed (width / height)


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
        setattr(tf, side, 0)          # zero inset: text sits exactly on the grid edge
    tf.margin_top = tf.margin_bottom = Inches(0.03)
    return box, tf


def _style_run(run, size, bold=False, color=None, font=None, italic=False, spc=None):
    f = run.font
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.name = font or THEME["font"]
    f.color.rgb = rgb(color or THEME["text"])
    if spc:   # letter-spacing in 1/100 pt (eyebrow labels)
        run._r.get_or_add_rPr().set("spc", str(int(spc)))


def add_text(slide, x, y, w, h, text, size=18, bold=False, color=None, align="left",
             anchor="top", font=None, min_size=12, italic=False, spc=None):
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
        _style_run(r, size, bold, color, font, italic, spc)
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
    clr.append(clr.makeelement(qn("a:srgbClr"), {"val": THEME["text"]}))
    pPr.append(clr)
    pPr.append(pPr.makeelement(qn("a:buChar"), {"char": "•" if level == 0 else "–"}))


def add_bullets(slide, x, y, w, h, items, size=18, color=None, min_size=14):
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
    """Flat, sharp-cornered rectangle. `rounded` is accepted for compatibility and ignored."""
    shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
    shp.fill.solid()
    shp.fill.fore_color.rgb = rgb(fill)
    if line:
        shp.line.color.rgb = rgb(line)
        shp.line.width = Pt(0.75)
    else:
        shp.line.fill.background()
    shp.shadow.inherit = False
    _flatten(shp)
    return shp


def _flatten(shape):
    """Remove the theme <p:style> reference so no theme shadow/effect can be applied."""
    st = shape._element.find(qn("p:style"))
    if st is not None:
        shape._element.remove(st)


def add_rule(slide, x, y, length, vertical=False, color=None, weight=0.75):
    """Thin straight line (Gray 20 by default)."""
    from pptx.enum.shapes import MSO_CONNECTOR
    x2, y2 = (x, y + length) if vertical else (x + length, y)
    ln = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, x, y, x2, y2)
    ln.line.color.rgb = rgb(color or THEME["rule"])
    ln.line.width = Pt(weight)
    _flatten(ln)
    return ln


def add_logo(slide, x, y, width, variant="blue"):
    """Official IBM logo (trimmed PNG). variant: 'blue' on light, 'white' (reversed) on dark."""
    return slide.shapes.add_picture(os.path.join(ASSETS, f"ibm_logo_{variant}.png"), x, y,
                                    width, int(width / LOGO_ASPECT))


def add_square_photo(slide, path, x, y, side, bar="left"):
    """Square photo with a thin Blue 60 bar along one edge."""
    slide.shapes.add_picture(path, x, y, side, side)
    t = Inches(0.08)
    if bar == "left":
        add_rect(slide, x - t, y, t, side, THEME["accent"])
    else:
        add_rect(slide, x, y - t, side, t, THEME["accent"])


# ---------- deck + slide scaffolding ----------
def new_deck(template_path=None):
    """Blank 16:9 deck, or open a corporate template (.pptx) and keep its size."""
    if template_path:
        return Presentation(template_path)
    prs = Presentation()
    prs.slide_width, prs.slide_height = SLIDE_W, SLIDE_H
    return prs


DARK_SLIDE_IDS = set()   # dark slides: no footer / content logo added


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
    """Blue bar, eyebrow (the subtitle, upper-cased), light 36pt headline (up to 2 lines), rule."""
    add_rect(slide, MARGIN, Inches(0.25), Inches(0.6), Inches(0.08), THEME["accent"])
    if subtitle:
        add_text(slide, MARGIN, Inches(0.4), CONTENT_W, Inches(0.25), subtitle.upper(),
                 size=12, bold=True, color=THEME["accent"], min_size=10, spc=150)
    box, tf = _frame(slide, MARGIN, Inches(0.66), CONTENT_W, Inches(1.3))   # fixed 36pt, no shrink
    tf.vertical_anchor = MSO_ANCHOR.TOP
    p = tf.paragraphs[0]
    p.line_spacing = 0.95
    for k, part in enumerate(str(title).split("\n")):
        if k:
            p.add_line_break()
        r = p.add_run()
        r.text = part
        _style_run(r, 36, color=THEME["head"], font=THEME["head_font"])
    add_rule(slide, MARGIN, Inches(1.95), CONTENT_W)


def add_notes(slide, notes):
    if notes:
        slide.notes_slide.notes_text_frame.text = notes


def title_slide(prs, title, subtitle="", footer="", notes=None, photo=None):
    """Dark opening slide: white logo top-left, light headline, optional square photo on the right."""
    s = _blank(prs, THEME["dark_bg"])
    add_logo(s, MARGIN, Inches(0.5), Inches(0.9), "white")
    text_w = Inches(6.2) if photo else CONTENT_W
    add_text(s, MARGIN, Inches(2.4), text_w, Inches(2.2), title, size=54, color="FFFFFF",
             font=THEME["head_font"], anchor="bottom", min_size=32)
    if subtitle:
        add_text(s, MARGIN, Inches(4.8), text_w, Inches(0.9), subtitle, size=20,
                 color=THEME["dark_text"], min_size=14)
    if footer:
        add_text(s, MARGIN, Inches(6.85), text_w, Inches(0.3), footer, size=10,
                 color=THEME["muted"], min_size=10)
    if photo:
        side = Inches(5.8)
        add_square_photo(s, photo, SLIDE_W - MARGIN - side, Inches(0.9), side)
    add_notes(s, notes)
    return s


def section_slide(prs, title, kicker="", notes=None):
    """Dark divider: oversized Blue 60 number (kicker, e.g. "02") + white title."""
    s = _blank(prs, THEME["dark_bg"])
    add_logo(s, MARGIN, Inches(0.5), Inches(0.9), "white")
    if kicker:
        add_text(s, MARGIN, Inches(1.9), CONTENT_W, Inches(2.2), kicker, size=120,
                 color=THEME["accent"], font=THEME["head_font"], anchor="bottom", min_size=80)
    add_text(s, MARGIN, Inches(4.3), CONTENT_W, Inches(1.4), title, size=40, color="FFFFFF",
             font=THEME["head_font"], min_size=28)
    add_notes(s, notes)
    return s


def bullets_slide(prs, title, bullets, subtitle=None, notes=None):
    s = _blank(prs)
    _title(s, title, subtitle)
    add_bullets(s, MARGIN, CONTENT_TOP, CONTENT_W, CONTENT_H, bullets, size=20)
    add_notes(s, notes)
    return s


def two_column_slide(prs, title, left_head, left_items, right_head, right_items,
                     subtitle=None, notes=None):
    s = _blank(prs)
    _title(s, title, subtitle)
    col_w = int((CONTENT_W - GUTTER) / 2)
    for i, (head, items) in enumerate([(left_head, left_items), (right_head, right_items)]):
        x = MARGIN + i * (col_w + GUTTER)
        add_rule(s, x, CONTENT_TOP, col_w)
        add_text(s, x, CONTENT_TOP + Inches(0.15), col_w, Inches(0.5), head, size=20,
                 color=THEME["head"], min_size=16)
        add_bullets(s, x, CONTENT_TOP + Inches(0.75), col_w, CONTENT_H - Inches(0.75), items,
                    size=18)
    add_notes(s, notes)
    return s


def kpi_card(slide, x, y, w, h, value, label, num_size=64, num_color=None):
    """Flat Gray 10 card, Blue 60 top border, huge number, small label underneath."""
    add_rect(slide, x, y, w, h, THEME["light"])
    add_rect(slide, x, y, w, Inches(0.06), THEME["accent"])
    add_text(slide, x + Inches(0.25), y + Inches(0.15), w - Inches(0.5), Inches(1.0), value,
             size=num_size, color=num_color or THEME["head"], anchor="middle", min_size=36)
    add_text(slide, x + Inches(0.25), y + Inches(1.2), w - Inches(0.5), h - Inches(1.3), label,
             size=16, color=THEME["text"], min_size=12)


def kpi_slide(prs, title, kpis, subtitle=None, notes=None):
    """kpis: list of up to 4 (value, label) tuples, e.g. ("$30M", "Signed ELA")."""
    s = _blank(prs)
    _title(s, title, subtitle)
    n = len(kpis)
    card_w = int((CONTENT_W - GUTTER * (n - 1)) / n)
    for i, (value, label) in enumerate(kpis):
        kpi_card(s, MARGIN + i * (card_w + GUTTER), CONTENT_TOP + Inches(0.3), card_w,
                 Inches(2.4), value, label)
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
    gf = s.shapes.add_chart(CHART_TYPES[kind], MARGIN, CONTENT_TOP, chart_w, CONTENT_H, data)
    ch = gf.chart
    ch.has_title = False   # the slide title is the chart title
    ch.font.size = Pt(14)
    ch.font.name = THEME["font"]
    ch.font.color.rgb = rgb(THEME["text"])
    palette = [THEME["accent"], THEME["accent2"], THEME["accent3"], THEME["accent4"],
               THEME["accent5"]]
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
        ch.value_axis.major_gridlines.format.line.color.rgb = rgb(THEME["rule"])
        ch.value_axis.major_gridlines.format.line.width = Pt(0.75)
        ch.value_axis.format.line.fill.background()
        ch.value_axis.tick_labels.number_format = number_format
        ch.value_axis.tick_labels.number_format_is_linked = False
        if len(series) == 1 and kind != "line":
            plot.has_data_labels = True
            plot.data_labels.number_format = number_format
            plot.data_labels.number_format_is_linked = False
            plot.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
            plot.data_labels.font.color.rgb = rgb(THEME["text"])
    if takeaway:
        x = MARGIN + chart_w + GUTTER
        w = CONTENT_W - chart_w - GUTTER
        add_rect(s, x, CONTENT_TOP, w, Inches(2.4), THEME["light"])
        add_rect(s, x, CONTENT_TOP, w, Inches(0.06), THEME["accent"])
        add_text(s, x + Inches(0.25), CONTENT_TOP + Inches(0.3), w - Inches(0.5), Inches(1.9),
                 takeaway, size=20, color=THEME["head"], min_size=13)
    add_notes(s, notes)
    return s


def _cell_borders(cell, bottom=True):
    """No vertical/top borders; 1pt Gray 20 line under the row. Inserted before the fill."""
    tcPr = cell._tc.get_or_add_tcPr()
    for tag in ("a:lnL", "a:lnR", "a:lnT", "a:lnB"):
        for el in tcPr.findall(qn(tag)):
            tcPr.remove(el)
    els = []
    for tag in ("a:lnL", "a:lnR", "a:lnT", "a:lnB"):
        ln = tcPr.makeelement(qn(tag), {"w": "12700" if (tag == "a:lnB" and bottom) else "0"})
        if tag == "a:lnB" and bottom:
            sf = ln.makeelement(qn("a:solidFill"), {})
            sf.append(sf.makeelement(qn("a:srgbClr"), {"val": THEME["rule"]}))
            ln.append(sf)
        else:
            ln.append(ln.makeelement(qn("a:noFill"), {}))
        els.append(ln)
    for i, el in enumerate(els):
        tcPr.insert(i, el)


def _is_number(txt):
    t = str(txt).replace(",", "").replace("$", "").replace("%", "").replace(" ", "")
    try:
        float(t)
        return True
    except ValueError:
        return False


def table_slide(prs, title, header, rows, subtitle=None, col_widths=None, notes=None):
    """header: list[str]; rows: list[list]. <= 8 rows x 6 cols. Numbers right-aligned."""
    s = _blank(prs)
    _title(s, title, subtitle)
    nrows, ncols = len(rows) + 1, len(header)
    row_h = min(Inches(0.6), int(CONTENT_H / nrows))
    gf = s.shapes.add_table(nrows, ncols, MARGIN, CONTENT_TOP, CONTENT_W, row_h * nrows)
    tbl = gf.table
    tbl.first_row = True
    tbl.horz_banding = False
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
            cell.fill.fore_color.rgb = rgb(THEME["head"] if r == 0 else "FFFFFF")
            _cell_borders(cell, bottom=(r > 0))
            right = r > 0 and _is_number(val)
            for p in cell.text_frame.paragraphs:
                p.alignment = PP_ALIGN.RIGHT if right else PP_ALIGN.LEFT
                for run in p.runs:
                    _style_run(run, size, bold=(r == 0),
                               color="FFFFFF" if r == 0 else THEME["text"])
    add_notes(s, notes)
    return s


def image_slide(prs, title, image_path, caption=None, bullets=None, subtitle=None, notes=None):
    """Image scaled to fit (aspect ratio kept). With bullets: bullets left, image right."""
    from PIL import Image
    s = _blank(prs)
    _title(s, title, subtitle)
    box_x, box_w = MARGIN, CONTENT_W
    if bullets:
        add_bullets(s, MARGIN, CONTENT_TOP, Inches(5.4), CONTENT_H, bullets, size=18)
        box_x, box_w = MARGIN + Inches(5.4) + GUTTER, CONTENT_W - Inches(5.4) - GUTTER
    box_h = CONTENT_H - (Inches(0.5) if caption else 0)
    with Image.open(image_path) as im:
        iw, ih = im.size
    scale = min(box_w / iw, box_h / ih)
    w, h = int(iw * scale), int(ih * scale)
    y = CONTENT_TOP
    s.shapes.add_picture(image_path, box_x, y, w, h)
    if caption:
        add_text(s, box_x, y + h + Inches(0.1), box_w, Inches(0.4), caption, size=12,
                 color=THEME["muted"])
    add_notes(s, notes)
    return s


def closing_slide(prs, title="Thank you", subtitle="", notes=None):
    return title_slide(prs, title, subtitle, notes=notes)


def add_footers(prs, text="", skip_first=True):
    """Footer rule, page number + text bottom-left, IBM logo bottom-right. Call ONCE, last."""
    logo_w = Inches(0.6)
    for i, s in enumerate(prs.slides, start=1):
        if (skip_first and i == 1) or s.slide_id in DARK_SLIDE_IDS:
            continue
        add_rule(s, MARGIN, Inches(6.95), CONTENT_W)
        add_text(s, MARGIN, Inches(7.02), Inches(0.4), Inches(0.25), str(i), size=10,
                 color=THEME["muted"], anchor="middle", min_size=10)
        add_text(s, MARGIN + Inches(0.45), Inches(7.02), Inches(8), Inches(0.25), text, size=10,
                 color=THEME["muted"], anchor="middle", min_size=10)
        logo_h = int(logo_w / LOGO_ASPECT)
        add_logo(s, SLIDE_W - MARGIN - logo_w, Inches(7.145) - int(logo_h / 2), logo_w, "blue")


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
