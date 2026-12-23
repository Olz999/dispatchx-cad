"""Adds the Urgent Non-Emergency (HCP) and Category 5 (community pathway) call types to src/shared/triage-bank.json.
Run from the tools folder:  python3 build_hcp.py   (safe to re-run)."""
import json, re
P = '../src/shared/triage-bank.json'
bank = json.load(open(P))
bank['groups'] = [g for g in bank['groups'] if g['cat'] <= 4]
base = bank['groups']
START = len(base) + 1

HCP_Q = [
 ("Are you a healthcare professional, and have you assessed the patient in person?", "Yes, I'm {role} at {org} and I've examined {him} face to face."),
 ("What are the patient's most recent observations?", None),
 ("Why does the patient need to go to hospital?", None),
 ("Has the hospital or receiving team accepted the patient?", "Yes, I've spoken to the on-call team and they are expecting {him}."),
 ("Can the patient sit in a chair, or do they need a stretcher?", None),
 ("Does the patient have any allergies or take regular medication?", "{He} has no known drug allergies. I'll send the medication list with {him}."),
]
def urg(name, desc, age, opening, happened, obs, why, mob, extra, mods=()):
    qs = [{'id': 'q%d' % (i + 1), 'ask': a, 'say': [r if r else {1: obs, 2: why, 4: mob}.get(i, '')]} for i, (a, r) in enumerate(HCP_Q)]
    qs[1]['say'] = [obs]; qs[2]['say'] = [why]; qs[4]['say'] = [mob]
    for j, (a, r) in enumerate(extra): qs.append({'id': 'x%d' % (j + 1), 'ask': a, 'say': [r]})
    return dict(name=name, desc=desc, age=age, opening=opening, happened=happened, qs=qs, cat=5, mods=['HCP Request', 'Hospital Transport Required'] + list(mods))

URG = [
 urg('HCP Admission - Medical', 'Acute medical admission requested by a healthcare professional', (40, 90),
     "Hello, this is {caller}, {role} at {org}. I need an ambulance to admit a patient to hospital.",
     "I've seen {him} today and {he} is acutely unwell with a general decline. {He}'s stable but needs a hospital assessment today.",
     "Pulse 96, blood pressure 118 over 70, oxygen saturations 94 percent on air, temperature 37.9.", "{He}'s been going downhill for two days and I can't manage this in the community, {he} needs bloods and a senior review.", "{He} can sit up but needs a stretcher because {he} is very weak.",
     [("Is the patient able to walk or transfer?", "{He} needs help to stand, so please bring equipment.")]),
 urg('HCP Admission - Chest Pain Assessed', 'Chest pain assessed by a healthcare professional, stable', (45, 85),
     "Hello, {caller} here, {role} from {org}. I'd like to request an ambulance for a patient with chest pain that I need admitting.",
     "{He} has had central chest pain on and off since this morning. I've done an ECG and I'm not happy with it, so I want {him} assessed in hospital. The pain has settled for now.",
     "Pulse 78, blood pressure 140 over 85, oxygen saturations 97 percent, pain free at the moment.", "The ECG shows some ST changes and I want a troponin and cardiology review.", "{He} can sit but I'd prefer {him} monitored on the trolley.",
     [("Has the patient been given any medication such as aspirin?", "Yes, {he} has had 300 milligrams of aspirin."), ("Is the pain present now?", "No, {he}'s pain free at the moment.")]),
 urg('HCP Admission - Suspected Sepsis', 'Possible sepsis, stable, requires hospital assessment', (30, 90),
     "Hi, it's {caller}, {role} at {org}. I've got a patient I think has sepsis and needs to go in.",
     "{He} has a chest infection that's getting worse. {He} has a fever and is a bit confused but is talking to me.",
     "Pulse 104, blood pressure 105 over 60, respiratory rate 22, temperature 38.6, oxygen saturations 93 percent.", "{He} meets sepsis screening criteria and needs bloods, fluids and IV antibiotics.", "{He} needs a stretcher, {he} is too weak to walk.",
     [("Has the patient had any antibiotics already?", "{He} had a first dose of oral antibiotics yesterday with no improvement.")]),
 urg('HCP Admission - Suspected Fracture', 'Suspected fracture needing orthopaedic assessment', (65, 95),
     "Hello, {caller} from {org}. One of our patients has had a fall and I think {he} has broken {his} hip. {He} needs to go to hospital.",
     "{He} had a fall yesterday and has been unable to weight bear since. {His} leg is shortened and turned outwards.",
     "Pulse 88, blood pressure 130 over 75, oxygen saturations 96 percent, pain controlled with paracetamol.", "Suspected fractured neck of femur, {he} needs imaging and orthopaedic review.", "{He} must stay lying flat on a stretcher, please do not stand {him}.",
     [("Has the patient hit their head or lost consciousness?", "No, {he} was awake the whole time."), ("Is the patient on any blood thinners?", "Yes, {he} takes warfarin so please let the hospital know.")], ['Access Difficult']),
 urg('HCP Admission - Suspected DVT / PE', 'Possible clot, stable', (30, 80),
     "Good afternoon, {caller}, {role} at {org}. I need to send a patient to hospital with a suspected blood clot.",
     "{He} has a swollen, painful calf and {he}'s become a little short of breath today.",
     "Pulse 100, blood pressure 125 over 80, oxygen saturations 95 percent, respiratory rate 20.", "I'm concerned about a pulmonary embolism and {he} needs a scan.", "{He} can sit in a chair but should not walk far.",
     [("Is the patient short of breath at rest?", "A little, but {he} can talk in full sentences.")]),
 urg('HCP Admission - Acute Abdomen', 'Suspected surgical abdomen assessed by a healthcare professional', (20, 85),
     "Hello, it's {caller}, {role} from {org}. I have a patient with an acute abdomen who needs a surgical review.",
     "{He} has had worsening abdominal pain for a day. The abdomen is tender and rigid on examination.",
     "Pulse 98, blood pressure 122 over 78, temperature 37.8, oxygen saturations 97 percent.", "I'm worried about appendicitis or a perforation and want {him} seen by the surgical team.", "{He} is comfortable lying on a stretcher, {he} doesn't want to sit.",
     [("Has the patient vomited or opened their bowels?", "{He} has vomited twice and hasn't passed anything today.")]),
 urg('HCP Admission - TIA / Resolved Stroke Symptoms', 'Resolved neurological symptoms requiring urgent review', (50, 90),
     "Hello, {caller} at {org}. I've seen a patient who had stroke symptoms earlier. They've settled but {he} needs to be seen today.",
     "{He} had weakness in {his} arm and some slurred speech this morning. It lasted about twenty minutes and has now resolved.",
     "Pulse 82 and irregular, blood pressure 160 over 90, oxygen saturations 97 percent, blood sugar 6.1.", "Possible TIA, {he} needs urgent imaging and a specialist review.", "{He} can walk to the ambulance with a little help.",
     [("When did the symptoms start and stop?", "They started at about nine this morning and had gone by half past.")]),
 urg('HCP Admission - Obstetric', 'Midwife or doctor requesting obstetric assessment', (18, 42),
     "Hello, this is {caller}, {role} at {org}. I need an ambulance for a pregnant woman who needs to be seen on the maternity unit.",
     "{He} is thirty-four weeks pregnant with raised blood pressure and headaches. {He} is not in labour.",
     "Blood pressure 150 over 100, pulse 84, protein on the urine dip, fetal heart heard and normal.", "Suspected pre-eclampsia, the maternity unit has asked us to send {him} in.", "{He} can sit up but should be accompanied by {his} partner.",
     [("How many weeks pregnant is the patient?", "Thirty-four weeks."), ("Is the patient in labour or bleeding?", "No, no contractions and no bleeding.")], ['Pregnant']),
 urg('HCP Admission - Paediatric', 'Child assessed by a healthcare professional and needing admission', (1, 12),
     "Hello, it's {caller}, {role} at {org}. I've seen a child who needs to be admitted to the paediatric ward.",
     "{He} has had a fever and has been poorly for three days. {He} is not drinking much and I'm worried about dehydration.",
     "Pulse 140, respiratory rate 36, temperature 38.4, capillary refill two seconds, oxygen saturations 96 percent.", "{He} is dehydrated and needs observation and fluids, the paediatric registrar has accepted {him}.", "{He} will travel on {his} parent's lap or a child seat.",
     [("Is a parent or guardian with the child?", "Yes, {his} mum is here and will travel with {him}.")]),
 urg('HCP Admission - Cellulitis / Wound Infection', 'Spreading infection needing IV treatment', (30, 90),
     "Hi, this is {caller}, {role} from {org}. I need to send a patient in for IV antibiotics.",
     "{He} has cellulitis on {his} leg that has spread despite oral antibiotics and is now red, hot and swollen up to the knee.",
     "Pulse 92, blood pressure 128 over 76, temperature 38.1, oxygen saturations 97 percent.", "It's failed oral antibiotics and needs IV treatment under the medical team.", "{He} can sit in a chair for the journey.",
     [("Has the redness been marked and is it spreading?", "Yes, I've drawn around it and it has spread by two centimetres since this morning.")]),
]

C5_Q = lambda pathway_q, pq_r, extra: [
 ("How long has this been going on?", "It started a couple of days ago and hasn't changed much."),
 ("Is the patient able to carry out their normal activities?", "Yes, {he}'s managing fine, just a bit fed up with it."),
 ("Does the patient have any other symptoms?", "No, nothing else, it's just this."),
] + [(pathway_q, pq_r)] + extra
def c5(name, desc, age, opening, happened, pathway, qs, esc=None, mods=()):
    return dict(name=name, desc=desc, age=age, opening=opening, happened=happened, pathway=pathway, qs=qs, cat=6, esc=esc, mods=['Community Pathway'] + list(mods))
CHEST = dict(cat=2, ask='Is the patient having any chest pain, tightness or difficulty breathing?', no="No chest pain and breathing is fine.", yes="Actually yes, {he} says {his} chest feels tight and {he} is a bit short of breath.", why='The caller reported chest tightness and breathlessness', st='na')
C5 = [
 c5('Minor Ailment - Cold / Sore Throat', 'Self-limiting illness', (18, 70), "Hi, I've got a sore throat and a cold and I don't know what to do, can I get an ambulance?", "I've felt rough for three days with a sore throat, a blocked nose and a bit of a temperature.",
    "Advise self-care, rest and fluids. Refer to a community pharmacist or NHS 111 if symptoms last more than a week or get worse.", C5_Q("Has the patient taken any medication?", "Just paracetamol, which helps a bit.", [("Is the patient able to swallow fluids?", "Yes, it's sore but {he} can drink.")]), CHEST),
 c5('Minor Injury - Cut / Bruise', 'Minor injury suitable for self-care', (14, 70), "Hello, I've cut my hand and it's a bit sore. Can someone come and look at it?", "I knocked my hand on a shelf, it's bled a bit but it's stopped now and it's only a small cut.",
    "Advise first aid and wound care. If needed, signpost to a minor injuries unit, pharmacy or the patient's GP.", C5_Q("Is the bleeding controlled?", "Yes, it stopped as soon as I put a plaster on.", [("Can the patient move all their fingers normally?", "Yes, everything moves fine.")])),
 c5('Medication Query', 'Advice on medication, no emergency', (30, 90), "Hi, I need some advice, I think I've missed a tablet and I'm not sure what to do.", "I forgot to take my blood pressure tablet this morning and I'm worried that it's dangerous.",
    "Refer to a community pharmacist, NHS 111 or the patient's GP for medication advice.", C5_Q("Does the patient feel unwell at the moment?", "No, I feel completely fine.", [("What is the medication?", "It's a blood pressure tablet, I take it once a day.")]), CHEST),
 c5('Faller - Uninjured (Lifting Service)', 'Patient on the floor with no injury, needs lifting help', (65, 95), "Hello, my {rel} has slipped off the chair and is sitting on the floor. {He} isn't hurt but we can't get {him} up.", "{He} slid off the chair onto the floor. {He} says {he} isn't in any pain and didn't hit {his} head.",
    "No ambulance response needed. Refer to the community falls or lifting service.", C5_Q("Did the patient hit their head or lose consciousness?", "No, {he} was awake the whole time.", [("Is the patient in any pain?", "No, {he}'s just stuck and a bit embarrassed.")]),
    dict(cat=3, ask='Can the patient move all four limbs and weight bear?', no="Yes, {he}'s moving everything fine.", yes="No, {he} says {his} hip really hurts and {he} can't put any weight on it.", why='The patient reported hip pain and cannot weight bear', st='na'), ['Caller Unable to Access Patient']),
 c5('Mental Health - Non-Urgent Support', 'Low mood or anxiety, no immediate risk', (18, 65), "Hello, I just don't feel very good, I'm feeling really low and anxious and I didn't know who else to call.", "I've felt down for a few weeks and tonight I'm struggling to switch my thoughts off.",
    "Refer to the community mental health crisis line or NHS 111 option 2, and advise contacting the GP.", C5_Q("Is the patient thinking of harming themselves?", "No, I just want someone to talk to.", [("Is the patient safe at the moment?", "Yes, I'm at home and I'm safe.")]),
    dict(cat=2, ask='Has the patient taken anything or injured themselves tonight?', no="No, nothing like that.", yes="I took some tablets earlier, I don't know how many.", why='The patient disclosed an overdose', st='na')),
 c5('Dental - Routine', 'Routine dental problem', (18, 70), "Hi, I've got toothache and my dentist is shut. Can you send an ambulance?", "A back tooth has been aching for two days and it's worse when I have anything hot or cold.",
    "Advise pain relief and refer to NHS 111 for an urgent dental appointment.", C5_Q("Is there any swelling of the face or mouth?", "No swelling at all.", [("Is the patient able to eat and drink?", "Yes, but it hurts when I chew.")])),
 c5('Constipation / Minor Stomach Upset', 'Minor gastrointestinal symptoms', (20, 80), "Hello, I've had a bad stomach and haven't been to the toilet properly for a few days. I'm not sure who to call.", "I've been constipated for four days and my stomach is bloated and uncomfortable.",
    "Advise dietary self-care and refer to a community pharmacist or GP if it continues.", C5_Q("Is the patient vomiting or in severe pain?", "No, it's just uncomfortable, not severe.", [("Is there any blood in the stool?", "No, nothing like that.")]),
    dict(cat=3, ask='Is the pain severe or getting worse, and is the tummy hard?', no="No, it's a dull ache only.", yes="Actually the pain is getting worse and {his} tummy feels hard.", why='The caller described worsening abdominal pain with a hard abdomen', st='na')),
 c5('End of Life - Community Nursing Support', 'Expected palliative patient, no emergency', (60, 95), "Hello, my {rel} is on end of life care at home and I'd like some advice about what to do tonight.", "{He} is sleeping a lot and comfortable. We have the nurses involved but I wanted to ask for help.",
    "Refer to the community palliative care or out-of-hours district nursing team using the number in the patient's care plan.", C5_Q("Is there a care plan or anticipatory medication in the house?", "Yes, there's a plan and the nurses left some medicines.", [("Is the patient in pain or distressed?", "No, {he} looks comfortable.")]), None, ['Condition Unknown']),
 c5('Eye Irritation - Minor', 'Mild eye irritation or redness', (18, 80), "Hello, my eye is red and gritty and I don't know whether to come to A and E.", "My eye's been red and sticky since yesterday and it feels like there's something in it.",
    "Advise eye care and refer to a community pharmacist or optometrist.", C5_Q("Is the patient's vision affected?", "No, I can see fine.", [("Was there any chemical or injury to the eye?", "No, it just started on its own.")])),
 c5('Non-Emergency Transport Request', 'Patient requesting a lift to a hospital appointment', (40, 95), "Hi, I've got a hospital appointment this afternoon and I've got no way of getting there. Can you send an ambulance?", "I've got a clinic appointment at two o'clock and my lift has fallen through. I can walk but not very far.",
    "Refer to the Patient Transport Service or the patient's hospital transport booking line.", C5_Q("Does the patient need medical care on the journey?", "No, I just need a lift.", [("Can the patient walk to a vehicle?", "Yes, with my stick.")])),
 c5('Skin Rash - Non-Urgent', 'Mild rash, no systemic upset', (5, 60), "Hello, I've come out in a rash and I'd like it looked at.", "It's an itchy red rash on my arms that appeared yesterday, I feel perfectly well otherwise.",
    "Advise self-care and refer to a community pharmacist or the GP.", C5_Q("Is the patient having any difficulty breathing or swelling of the lips or tongue?", "No, nothing like that.", [("Has the patient started any new medication or food?", "Not that I can think of.")]),
    dict(cat=2, ask='Is there any swelling of the face, lips or tongue or any tightness in the throat?', no="No swelling at all.", yes="Actually {his} lips are puffy and {he} says {his} throat feels tight.", why='The caller reported facial swelling and throat tightness', st='dz')),
]

def mk(i, d):
    qs = d['qs']
    if d['cat'] == 6:
        qs = [{'id': 'q%d' % (k + 1), 'ask': a, 'say': [r]} for k, (a, r) in enumerate(qs)]
        if d.get('esc'): qs.append({'id': 'esc', 'ask': d['esc']['ask'], 'say': [d['esc']['no']]})
    lo, hi = d['age']
    g = {'id': re.sub(r'[^a-z0-9]+', '-', d['name'].lower()).strip('-') + '-c' + str(d['cat']), 'code': 'N%03d' % (START + i), 'label': d['name'], 'desc': d['desc'], 'cat': d['cat'], 'age': [lo, hi],
         'st': 'na', 'weight': 0, 'opening': [d['opening']], 'happened': [d['happened']], 'mods': d['mods'], 'questions': qs}
    if d['cat'] == 5: g['hcp'] = True
    if d['cat'] == 6:
        g['pathway'] = d['pathway']
        if d.get('esc'): e = d['esc']; g['esc'] = {'cat': e['cat'], 'yes': e['yes'], 'why': e['why'], 'st': e['st']}
    if 'Pregnant' in d['mods']: g['sex'] = 'f'
    return g
new = [mk(i, d) for i, d in enumerate(URG + C5)]
# Call mix: about 5 percent Urgent and 6 percent Category 5, the rest keep their old proportions.
W = sum(g['weight'] for g in base)
urgs = [g for g in new if g['cat'] == 5]; c5s = [g for g in new if g['cat'] == 6]
for g in urgs: g['weight'] = round(W * 0.055 / 0.89 / len(urgs), 2)
for g in c5s: g['weight'] = round(W * 0.06 / 0.89 / len(c5s), 2)
bank['groups'] = base + new
ok = set('he He his His him himself rel ago caller role org'.split()); bad = 0
for g in new:
    for t in g['opening'] + g['happened'] + [s for q in g['questions'] for s in q['say'] + [q['ask']]] + ([g['esc']['yes']] if 'esc' in g else []):
        for m in re.findall(r'\{(\w+)\}', t):
            if m not in ok: print('bad token', g['id'], m); bad += 1
json.dump(bank, open(P, 'w'), indent=0, ensure_ascii=False)
print(len(base), 'existing,', len(urgs), 'urgent,', len(c5s), 'cat5,', bad, 'bad tokens')
