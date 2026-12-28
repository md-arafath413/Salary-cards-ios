"""Fill one field of Pocket's shared form (sheet()) the way a person would, whatever it is drawn as:
a list (select), one-tap pills or chips (buttons over a hidden value), a date with Today/Yesterday, or a text box.
v is the option's label or its value."""
import json

async def put(pg, k, v):
    el = await pg.query_selector(f'#pk_{k}')
    tag, typ = await el.evaluate("e => [e.tagName, e.type]")
    if tag == 'SELECT':
        has = await el.evaluate(f"e => [...e.options].some(o => o.value === {json.dumps(v)})")
        return await pg.select_option(f'#pk_{k}', v if has else None, label=None if has else v)
    if typ == 'hidden':
        ok = await pg.evaluate(f"""(() => {{ const L = [...document.querySelectorAll('#pkSheet [data-pkf="{k}"][data-pkv]')];
          const b = L.find(b => b.dataset.pkv === {json.dumps(v)}) || L.find(b => b.textContent.trim() === {json.dumps(v)});
          if (b) b.click(); return !!b; }})()""")
        if not ok: raise AssertionError(f'no choice {v!r} for {k}')
        return
    await pg.fill(f'#pk_{k}', v)
