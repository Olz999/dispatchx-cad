import json, re, sys
sys.path.insert(0, '.')
from noc_families import FAM
import noc_data as D
FIX = {'Sprain / Strain - Minor': ('Sprain / Strain', 'Minor injury'), 'Medical Minor': ('Medical Minor', 'Minor stable illness'), 'Social Problem': ('Social Problem', 'Non-urgent support need')}
OLD = json.load(open('../src/shared/triage-bank.json'))
AGES = {'a': (18, 70), 'm': (30, 85), 'e': (70, 95), 'y': (16, 40), 'p': (4, 14), 'i': (0, 1), 'n': (0, 0), 'f': (18, 40), 'k': (1, 16), 'o': (40, 90), 't': (14, 30), 'any': (1, 95)}
MODS = {'M': 'Multiple Casualties', 'P': 'Police Assistance Required', 'F': 'Fire Service Assistance Required', 'A': 'Access Difficult', 'S': 'Scene Unsafe', 'U': 'Caller Unable to Access Patient', 'C': 'Condition Unknown', 'G': 'Pregnant'}
WCAT = {1: 40, 2: 115, 3: 76, 4: 43}
def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def pickt(tiers, cat):
    order = sorted(range(4), key=lambda i: (abs(i - (cat - 1)), i))
    for i in order:
        if i < len(tiers) and tiers[i]: return tiers[i]
    return '...'
HIST = {'e': ["Yes, {he} has several conditions and takes a lot of tablets, I'm not sure what they all are.", "Yes, {he} has heart trouble and high blood pressure."],
        'k': ["No, {he}'s usually fit and well."], 'a': ["No, nothing that I know of.", "{He} has high blood pressure and takes tablets for it.", "Yes, {he} takes medication for asthma."]}
groups = []; seen = set()
for i, n in enumerate(D.NOCS):
    nm, ds = FIX.get(n['name'], (n['name'], n['desc']))
    gid = slug(nm) + '-c' + str(n['cat'])
    assert gid not in seen, gid; seen.add(gid)
    f = FAM[n['fam']]; lo, hi = AGES[n['age']]
    qs = [{'id': q[0], 'ask': q[1], 'say': [pickt(list(q[2:6]), n['cat'])]} for q in f['q']]
    for j, (a, r) in enumerate(n['ex']): qs.append({'id': 'x%d' % (j + 1), 'ask': a, 'say': [r]})
    if n['esc']:
        e = n['esc']; qs.append({'id': 'esc', 'ask': e['ask'], 'say': [e['no']]})
    h = HIST['e'] if lo >= 70 else HIST['k'] if hi <= 16 else HIST['a']
    qs.append({'id': 'hist', 'ask': 'Does the patient have any medical conditions or take regular medication?', 'say': h})
    g = {'id': gid, 'code': 'N%03d' % (i + 1), 'label': nm, 'desc': ds, 'cat': n['cat'], 'age': [lo, hi], 'st': n['st'] or f['st'],
         'weight': WCAT[n['cat']] * (3 if nm == 'Cardiac Arrest' else 1), 'opening': [n['o']], 'happened': [n['h']],
         'mods': [MODS[c] for c in n['mods']], 'questions': qs}
    if n['age'] == 'n': g['neo'] = True
    if n['age'] in ('f',) or n['fam'] == 'mat': g['sex'] = 'f'
    if n['esc']:
        e = n['esc']; g['esc'] = {'cat': e['cat'], 'yes': e['yes'], 'why': e['why'], 'st': e.get('st')}
    groups.append(g)
core = OLD['core']
bank = {'core': core, 'groups': groups}
json.dump(bank, open('../src/shared/triage-bank.json', 'w'), indent=0, ensure_ascii=False)
# validation
bad = 0; ok = set('he He his His him himself rel ago'.split())
for g in groups:
    for t in g['opening'] + g['happened'] + [s for q in g['questions'] for s in q['say'] + [q['ask']]] + ([g['esc']['yes']] if 'esc' in g else []):
        for m in re.findall(r'\{(\w+)\}', t):
            if m not in ok: print('bad token', g['id'], m, t); bad += 1
    assert len(g['questions']) >= 5
    assert len({q['id'] for q in g['questions']}) == len(g['questions']), g['id']
print(len(groups), 'NOCs', sum(len(g['questions']) for g in groups), 'questions', bad, 'bad tokens')
