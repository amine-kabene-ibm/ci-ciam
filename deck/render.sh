#!/bin/bash
# Render the deck to PNGs for review (no PowerPoint needed). Usage: ./render.sh [round-prefix]
cd "$(dirname "$0")"; P=${1:-r}
rm -rf preview /tmp/lo_profile && mkdir -p preview /tmp/lo_profile/user/fonts
cp ~/Library/Fonts/IBMPlexSans-*.otf /tmp/lo_profile/user/fonts/
timeout 240 ~/Applications/LibreOffice.app/Contents/MacOS/soffice -env:UserInstallation=file:///tmp/lo_profile --headless --convert-to pdf --outdir preview IBM_Verify_Intact_Demos_IBM.pptx >/dev/null 2>&1
python3 -c "
import fitz; d=fitz.open('preview/IBM_Verify_Intact_Demos_IBM.pdf')
[p.get_pixmap(dpi=80).save(f'preview/$P-{i+1}.png') for i,p in enumerate(d)]
print(len(d),'pages; fonts:',sorted({f[3].split('+')[1] for p in d for f in p.get_fonts()}))"
