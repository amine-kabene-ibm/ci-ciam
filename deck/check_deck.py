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
