"""Pocket opens from the files saved on the phone (sw.js, cache first). A phone fetches new files only when sw.js changes,
so a commit that changes any file Pocket serves must also give sw.js a new VERSION, or phones keep the old Pocket.
This checks the last commit (and anything not yet committed). Run: python3 tests/version.py"""
import subprocess, re, sys
def git(*a): return subprocess.run(['git', *a], capture_output=True, text=True).stdout
NOT_SERVED = re.compile(r'^(tests/|tools/|\.github/|.*\.md$|.*\.py$|\.gitignore$|firebase\.json$|launch/_)')
base = 'HEAD~1' if git('rev-parse', '--verify', '-q', 'HEAD~1').strip() else None
if not base: print('OK   only one commit here: nothing to compare'); sys.exit(0)
changed = [f for f in set(git('diff', '--name-only', base).split()) if not NOT_SERVED.match(f)]
ver = lambda src: (re.search(r"^const VERSION = '([^']+)'", src, re.M) or [None, None])[1]
old, new = ver(git('show', f'{base}:sw.js')), ver(open('sw.js').read())
if changed and old == new:
    print(f'FAIL Pocket files changed ({", ".join(sorted(changed)[:6])}{"…" if len(changed) > 6 else ""}) but sw.js still says {new}: phones would keep the old files'); sys.exit(1)
print(f'OK   sw.js version {old} → {new}' if changed else 'OK   no Pocket file changed'); sys.exit(0)
