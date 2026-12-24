#!/usr/bin/env python3
"""Add each logo's letter height share (bank_registry.letter_share) to logos/in/banks.js from the logo files already in
Pocket, without making the logos again. Usage: python3 tools/logo_letters.py (from the repo folder)"""
import json, re, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from bank_registry import letter_share
p = 'logos/in/banks.js'; s = open(p).read()
inb = json.loads(re.search(r'window\.POCKET_INBANKS = (\{.*?\});\n', s, re.S).group(1))
marks = json.loads(re.search(r'window\.POCKET_MARKS = (\{.*?\});\n', s, re.S).group(1))
for slug, v in inb.items():
    v[6:] = [letter_share(f'logos/in/{slug}.png') if v[1] and os.path.exists(f'logos/in/{slug}.png') else 0]
for g in marks.values():
    for v in g.values(): v[3:] = [letter_share(v[0])]
s = re.sub(r'window\.POCKET_INBANKS = \{.*?\};\n', lambda m: 'window.POCKET_INBANKS = ' + json.dumps(inb, separators=(',', ':')).replace('],"', '],\n"') + ';\n', s, flags=re.S)
s = re.sub(r'window\.POCKET_MARKS = \{.*?\};\n', lambda m: 'window.POCKET_MARKS = ' + json.dumps(marks, separators=(',', ':')) + ';\n', s, flags=re.S)
s = s.replace('main colour, symbol fill share]', 'main colour, symbol fill share, letter height share (0 = size by ink)]')
open(p, 'w').write(s)
print(sum(1 for v in inb.values() if v[6]), 'of', len(inb), 'bank logos measured by letters;', {k: v[3] for g in marks.values() for k, v in g.items()})
