"""Nouns hidden behind a lowercase subtitle form (2026-12-02, "Gift" and "Sonne" had no simple explanation).

FrequencyWords is all lowercase. make_list.py maps "sonne" to the verb "sonnen" and "schule" to "schulen",
so everyday nouns (Sonne, Schule, Frau, Erde, Haut, Wand...) never got an explanation. This finds every
form in the top 25,000 whose capitalised spelling is a German Wiktionary noun not yet explained, writes
hidden_nouns.json (word, rank, article: merge.py keeps them) and new batches for the writers.

python3 -I hidden_nouns.py
"""
import json, os, glob
HERE = os.path.dirname(os.path.abspath(__file__))
S = json.load(open(os.path.join(HERE, '..', 'simple.json'))); SL = {k.lower() for k in S}
done = set()
for f in glob.glob(os.path.join(HERE, 'out', 'b*.json')):
    done |= {x['w'] for x in json.load(open(f))}
nouns = {}
for e in json.load(open(os.path.join(HERE, 'gpt_wiktionary.json'))):
    if e.get('pos') == 'noun' and e['word'][:1].isupper(): nouns.setdefault(e['word'], e)
out = []
for i, line in enumerate(open(os.path.join(HERE, 'de_50k.txt'), encoding='utf-8')):
    if i >= 25000: break
    f = line.rsplit(' ', 1)[0]
    if not f.isalpha() or len(f) < 3: continue
    cap = f[0].upper() + f[1:]
    if cap not in nouns or cap in S or cap.lower() in SL or cap in done or any(o['word'] == cap for o in out): continue
    e = nouns[cap]
    art = next((c.get('a', '') for c in e.get('core', []) if 'nominative' in c.get('t', []) and 'singular' in c.get('t', [])), '')
    out.append({'word': cap, 'rank': i + 1, 'pos': 'noun', 'art': art, 'wiktionary': [s['d'] for s in e.get('senses', [])[:2] if s.get('d')]})
json.dump(out, open(os.path.join(HERE, 'hidden_nouns.json'), 'w'), ensure_ascii=False, indent=0)
n = max(int(os.path.basename(p)[1:3]) for p in glob.glob(os.path.join(HERE, 'batches', 'b[0-9][0-9].json')))
for k in range(0, len(out), 250):
    n += 1
    json.dump([{x: o[x] for x in ('word', 'pos', 'art', 'wiktionary')} for o in out[k:k + 250]], open(os.path.join(HERE, 'batches', f'b{n:02d}.json'), 'w'), ensure_ascii=False, indent=0)
    print(f'b{n:02d}', len(out[k:k + 250]))
print(len(out), 'hidden nouns')
