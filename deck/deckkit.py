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
    "font": "Arial",
    "head_font": "Arial",
    "bg": "FFFFFF",
    "text": "161616",      # IBM Gray 100
    "muted": "525252",     # IBM Gray 70
    "accent": "0F62FE",    # IBM Blue 60
    "accent2": "0043CE",   # IBM Blue 70
    "accent3": "1192E8",   # IBM Cyan 50
    "light": "EDF5FF",     # IBM Blue 10 (light blue panels)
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
