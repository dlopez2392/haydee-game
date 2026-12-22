#!/bin/sh
# Joins screenshots side by side: tools/sheet.sh out.png a.png b.png ...
python3 - "$@" <<'P'
import sys
from PIL import Image
o,*f=sys.argv[1:];im=[Image.open(x).convert('RGB') for x in f];W=sum(i.width for i in im);s=Image.new('RGB',(W,max(i.height for i in im)));x=0
for i in im: s.paste(i,(x,0));x+=i.width
s.save(o)
P
