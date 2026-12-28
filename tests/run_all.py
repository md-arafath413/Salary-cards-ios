"""Every regression test in one command. Serves the app on localhost:8765 (unless something already does),
runs each tests/*.py in turn and stops with a failure if any test fails. Used locally and before every deploy.
  python3 tests/run_all.py            all tests
  python3 tests/run_all.py cardpay    only tests whose name contains "cardpay" """
import subprocess, sys, os, time, glob, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def up():
    try: urllib.request.urlopen('http://localhost:8765/index.html', timeout=2); return True
    except Exception: return False
server = None
if not up():
    server = subprocess.Popen([sys.executable, '-m', 'http.server', '8765'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        if up(): break
        time.sleep(0.2)
pick = sys.argv[1] if len(sys.argv) > 1 else ''
tests = [t for t in sorted(glob.glob(os.path.join(ROOT, 'tests', '*.py'))) if not t.endswith('run_all.py') and not os.path.basename(t).startswith('_') and pick in os.path.basename(t)]
failed = []
for t in tests:
    name, start = os.path.basename(t), time.time()
    r = subprocess.run([sys.executable, t], cwd=ROOT, capture_output=True, text=True, timeout=600)
    bad = r.returncode != 0 or any(l.startswith('FAIL') for l in r.stdout.splitlines())
    print(f"{'FAIL' if bad else 'ok  '} {name} ({time.time() - start:.0f}s)")
    if bad:
        failed.append(name)
        print('\n'.join(l for l in (r.stdout + r.stderr).splitlines() if l.startswith('FAIL') or 'Error' in l or 'assert' in l.lower())[-3000:] or (r.stdout + r.stderr)[-2000:])
if server: server.terminate()
print(f"\n{len(tests) - len(failed)} of {len(tests)} test files passed" + (f"; failed: {', '.join(failed)}" if failed else ''))
sys.exit(1 if failed else 0)
