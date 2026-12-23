// The caller library: realistic UK names by generation, relationships that fit the patient, and places and organisations.
// Everything here is invented for the game. Names are picked so the same person is rarely seen twice in a short while.
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const split = (s) => s.split(/\s+/).filter(Boolean);

const FIRST = {
  // Born up to 1949
  a: {
    m: split('Arthur John Frederick Albert Harold Ronald Kenneth Raymond Dennis Leonard Stanley Eric Cyril Sidney Norman Derek Brian Peter Alan Roy Bernard Gordon Clifford Douglas Ernest Walter William Jack Alfred Reginald Victor Maurice Lawrence Colin Terence Geoffrey Gerald Keith Malcolm Trevor Barry Ivor Wilfred Horace Leslie Percy Cecil Herbert Basil Vernon Desmond Winston Clarence Errol Lloyd Aubrey Hubert Kenneth Roland Edwin Dudley Graham Tony Ray Don Ken Len Bert Stan'),
    f: split('Margaret Doreen Joan Beryl Hilda Edith Elsie Winifred Irene Gladys Dorothy Betty Eileen Brenda Maureen Sheila Pauline Joyce Marjorie Mavis Phyllis Vera Violet Ivy Olive Muriel Audrey Jean Patricia Barbara Sylvia Iris Lilian Ethel Freda Rita Evelyn Daphne Valerie Enid Gwen Hazel Marion Molly Nancy Peggy Queenie Rosemary Thelma Una Winnie Cynthia Bridget Josephine Monica Noreen Stella Yvonne Esther Lorna Mabel Norah Ruby Gertrude Florence'),
  },
  // 1950 to 1979
  b: {
    m: split('David Michael Paul Andrew Mark Stephen Steven Ian Robert Richard Christopher Neil Gary Martin Philip Nigel Simon Kevin Graham Darren Julian Clive Wayne Lee Carl Dean Adrian Jonathan Shaun Tony Raj Mohammed Sanjay Delroy Patrick Declan Anthony Alan Jeremy Roger Gareth Justin Marcus Vincent Trevor Gavin Spencer Rodney Leroy Dwayne Ashok Vikram Harjit Gurpreet Tariq Nigel Jason Craig Stuart Barry Duncan Rory Euan Alistair Ewan Hamish Dylan Rhys Glyn Huw Ifor Brendan Kieran Liam Seamus Colm Niall'),
    f: split('Susan Linda Karen Julie Debbie Sharon Tracey Jacqueline Lorraine Carol Janet Angela Denise Michelle Lisa Nicola Helen Diane Gillian Alison Wendy Elaine Yvonne Beverley Sandra Anita Parminder Sunita Fatima Joanne Tina Deborah Bernadette Maria Clare Caroline Katherine Fiona Heather Jane Joanna Kim Laura Louise Maxine Paula Rachel Rosemary Samantha Stephanie Tanya Teresa Vanessa Zoe Donna Jackie Lynn Gail Gwyneth Siobhan Aoife Mairead Bronwen Seren Sian Ceri Harpreet Jasbir Navjot Shabnam Rukhsana Nasreen Gloria Marcia Paulette Claudette'),
  },
  // 1980 to 2004
  c: {
    m: split('James Daniel Thomas Matthew Luke Jack Ryan Liam Adam Joshua Connor Callum Jordan Aaron Ben Sam Nathan Kieran Jamie Craig Danny Scott Reece Tyler Kyle Jake Ashley Marcus Tariq Imran Hassan Ali Femi Chidi Tomasz Marek Dominik Mihai Alexandru Ibrahim Omar Yusuf Kwame Kofi Emeka Tobi Segun Ravi Amit Arjun Rohan Dev Jay Kamal Zain Bilal Harvey Elliot Owen Declan Cian Fraser Callum Lewis Cameron Brandon Dylan Josh Ollie Alfie Charlie Reuben Jonah Sebastian Gabriel Raheem Jermaine Kai Tyrone Leon'),
    f: split('Sarah Laura Emma Rebecca Hannah Jessica Amy Lauren Charlotte Gemma Katie Chloe Megan Shannon Ellie Bethany Kayleigh Stacey Jade Danielle Aisha Priya Sana Zainab Ngozi Adaeze Kasia Agnieszka Ioana Natasha Courtney Demi Leah Holly Georgia Abigail Rhiannon Eleanor Imogen Jodie Kirsty Kelly Lucy Natalie Paige Rachael Samantha Sophie Tia Yasmin Amira Hira Maryam Nadia Sumaya Fatou Ama Abena Chiamaka Folake Tolu Ruth Esther Grace Faith Mia Isabel Niamh Orla Ciara Caoimhe Eilidh Mhairi Catrin Megan Alice Evie Daisy'),
  },
  // 2005 onwards
  d: {
    m: split('Oliver Noah Leo Archie Oscar Harry George Alfie Charlie Freddie Arthur Theo Mason Jayden Ethan Lucas Mohammed Muhammad Yusuf Zayn Rory Finley Max Logan Reggie Albie Henry Ezra Teddy Jacob Isaac Alexander Joseph Elijah Louie Riley Toby Rueben Roman Hugo Jude Kai Ronnie Bobby Stanley Tommy Dexter Ibrahim Idris Ayaan Rayan Kayden Tyler Jaxon Carter Enzo Milo Otis Blake'),
    f: split('Olivia Amelia Isla Ava Mia Lily Sophia Grace Freya Poppy Ivy Willow Evie Daisy Ella Florence Phoebe Maya Layla Aaliyah Amara Zara Elsie Rosie Matilda Esme Sienna Imogen Maisie Willa Aria Luna Nova Eliza Bella Harper Hallie Penelope Thea Eva Orla Maryam Aisha Safiya Amina Zainab Anaya Inaya Jasmine Summer Skye Scarlett Darcie Delilah Robyn Erin Annabelle'),
  },
};

const LAST_RAW = split(`Smith Jones Taylor Brown Williams Wilson Johnson Davies Robinson Wright Thompson Evans Walker White Roberts Green Hall Wood Jackson Clarke Patel Khan Ahmed Ali Hussain Begum Akhtar Singh Kaur Sharma Gill Sandhu Dhillon Bains Rana Mistry Shah Desai Kumar Chaudhry Malik Iqbal Mahmood Rahman Uddin Miah Chowdhury Siddiqui Okafor Okonkwo Adeyemi Adebayo Balogun Ogunleye Nwosu Eze Mensah Boateng Owusu Asante Osei Appiah Mwangi Kamau Odhiambo Ncube Moyo Banda Campbell Stewart Murray MacDonald Reid Ross Fraser Graham Kerr Burns Hamilton Gordon Henderson Boyd Cameron Sinclair Morrison Grant Mitchell Ferguson Murphy Kelly OConnor Walsh Doyle Byrne Ryan Brennan Gallagher Quinn Doherty McCarthy Lynch Kavanagh Hughes Lewis Morgan Griffiths Edwards Owen Jenkins Price Rees Bevan Pritchard Llewellyn Powell Thomas Bennett Baker Carter Cooper Ward Morris Turner Parker Cook Bell Kelly Shaw Mills Harrison Hunt Hudson Webb Fisher Marshall Palmer Russell Holmes Barnes Fox Gray Dixon Kennedy Chapman Spencer Lawrence Pearson Newman Francis Lloyd Knight Hart Hawkins Reynolds Berry Lowe Phillips Jordan Matthews Armstrong Butler Gibson Bailey Barker Chambers Cross Day Dunn Elliott Ellis Flynn Freeman Gardner George Hancock Hopkins Howard Hunter Jarvis Kemp King Lambert Lane Long Marsh Maynard Nash Nicholls Oliver Page Perkins Pope Rawlings Richards Rogers Sanders Saunders Simpson Stevens Stone Sullivan Tucker Vaughan Watts Weston Wheeler Whitehead Wilkinson Willis Winter Young Kowalski Nowak Wisniewski Wojcik Kowalczyk Popescu Ionescu Dumitru Petrov Ivanov Novak Horvat Silva Santos Ferreira Pereira Costa Rossi Russo Ferrari Esposito Bianchi Nguyen Tran Chen Wong Lee Zhang Tan Lim Hassan Yilmaz Demir Kaya Celik Haddad Nasser Khalil Mansour Said Farah Abdi Warsame Hersi Mohamud Osman Jama Ibrahim Yusuf`).map((s) => (s === 'OConnor' ? "O'Connor" : s));
const LAST = [...new Set(LAST_RAW)];

const PLACES = split('Dartford Swanley Greenhithe Longfield Wilmington Darenth Stone Bexley Bexleyheath Sidcup Erith Crayford Gravesend Northfleet Swanscombe Ebbsfleet Joydens_Wood Sutton_at_Hone Hextable Eynsford Farningham Kingsdown West_Kingsdown Hartley New_Ash_Green Meopham Istead_Rise Betsham Southfleet Horton_Kirby Wilmington Bean Blackfen Welling Belvedere Abbey_Wood Thamesmead Slade_Green Barnehurst Northumberland_Heath Lamorbey Foots_Cray Orpington Chislehurst Eltham Woolwich Plumstead Charlton Greenwich').map((p) => p.replace(/_/g, ' '));

const ORG_WORDS = split('Oak Willow Maple Elm Beech Cedar Birch Rowan Hazel Holly Ash Laurel Cherry Poplar Sycamore Chestnut Larch Linden Juniper Primrose Bluebell Heather Lavender Meadow Orchard Riverside Hillcrest Parkview Kingsway Queens Victoria Albert Wellington Nelson Rosewood Greenacre Fairfield Brookside Woodlands Lakeside Springfield Sunnybank Elmhurst Whitehall Westgate Eastcote Northfield Southview');
const HCP_ROLES = [
  { role: 'GP', title: 'Dr', org: () => `${pick(PLACES)} ${pick(['Medical Centre', 'Surgery', 'Health Centre', 'Medical Practice', 'Family Practice'])}` },
  { role: 'community nurse', title: 'Nurse', org: () => `${pick(PLACES)} Community Nursing Team` },
  { role: 'advanced nurse practitioner', title: 'ANP', org: () => `${pick(PLACES)} ${pick(['Surgery', 'Medical Centre', 'Health Centre'])}` },
  { role: 'care home nurse', title: 'Nurse', org: () => `${pick(ORG_WORDS)} ${pick(['Care Home', 'Nursing Home', 'Residential Home', 'Court Care Home', 'House Care Home'])}` },
  { role: 'midwife', title: 'Midwife', org: () => `${pick(PLACES)} Community Midwives` },
  { role: 'urgent treatment centre clinician', title: 'Dr', org: () => `${pick(PLACES)} Urgent Treatment Centre` },
  { role: 'district nurse', title: 'Nurse', org: () => `${pick(PLACES)} District Nursing Team` },
  { role: 'paramedic practitioner', title: 'Paramedic', org: () => `${pick(PLACES)} Primary Care Network` },
  { role: 'mental health nurse', title: 'Nurse', org: () => `${pick(PLACES)} Community Mental Health Team` },
  { role: 'hospice nurse', title: 'Nurse', org: () => `${pick(ORG_WORDS)} ${pick(['Hospice', 'Hospice at Home'])}` },
];

// Relationship of the caller to the patient. `sex` limits the patient, `age` is [min, max] for the patient, `caller` works out the
// caller's age, `callerSex` is who is likely to be ringing, and `same` means they share a surname.
const A = (p, d) => Math.max(18, Math.round(p + d));
const REL = [
  { rel: 'wife', knows: true, sex: 'f', age: [20, 100], caller: (p) => A(p, rnd(-6, 6)), callerSex: 'm', same: true, w: 4 },
  { rel: 'husband', knows: true, sex: 'm', age: [20, 100], caller: (p) => A(p, rnd(-6, 6)), callerSex: 'f', same: true, w: 4 },
  { rel: 'partner', knows: true, age: [18, 90], caller: (p) => A(p, rnd(-6, 6)), same: false, w: 2 },
  { rel: 'girlfriend', knows: true, sex: 'f', age: [16, 55], caller: (p) => A(p, rnd(-4, 5)), callerSex: 'm', same: false, w: 1.5 },
  { rel: 'boyfriend', knows: true, sex: 'm', age: [16, 55], caller: (p) => A(p, rnd(-5, 4)), callerSex: 'f', same: false, w: 1.5 },
  { rel: 'mum', knows: true, sex: 'f', age: [38, 100], caller: (p) => A(p, -rnd(22, 36)), same: 0.7, w: 4 },
  { rel: 'dad', knows: true, sex: 'm', age: [38, 100], caller: (p) => A(p, -rnd(22, 36)), same: 0.9, w: 4 },
  { rel: 'nan', knows: true, sex: 'f', age: [52, 100], caller: (p) => A(p, -rnd(45, 62)), same: 0.5, w: 1.2 },
  { rel: 'grandad', knows: true, sex: 'm', age: [52, 100], caller: (p) => A(p, -rnd(45, 62)), same: 0.7, w: 1.2 },
  { rel: 'son', knows: true, sex: 'm', age: [0, 60], caller: (p) => A(p, rnd(22, 38)), same: 0.95, w: 3.5 },
  { rel: 'daughter', knows: true, sex: 'f', age: [0, 60], caller: (p) => A(p, rnd(22, 38)), same: 0.95, w: 3.5 },
  { rel: 'little boy', knows: true, sex: 'm', age: [0, 11], caller: (p) => A(p, rnd(24, 40)), same: 0.95, w: 1.5 },
  { rel: 'little girl', knows: true, sex: 'f', age: [0, 11], caller: (p) => A(p, rnd(24, 40)), same: 0.95, w: 1.5 },
  { rel: 'baby', knows: true, age: [0, 1], caller: (p) => A(p, rnd(22, 38)), same: 0.95, w: 3 },
  { rel: 'brother', knows: true, sex: 'm', age: [4, 95], caller: (p) => A(p, rnd(-10, 10)), same: 1, w: 1.5 },
  { rel: 'sister', knows: true, sex: 'f', age: [4, 95], caller: (p) => A(p, rnd(-10, 10)), same: 0.9, w: 1.5 },
  { rel: 'friend', knows: true, age: [8, 95], caller: (p) => A(p, rnd(-8, 8)), same: false, w: 2.5 },
  { rel: 'housemate', knows: true, age: [18, 45], caller: (p) => A(p, rnd(-4, 4)), same: false, w: 1 },
  { rel: 'neighbour', knows: false, age: [10, 100], caller: (p) => A(p, rnd(-20, 20)), same: false, w: 3 },
  { rel: 'colleague', knows: false, age: [18, 66], caller: (p) => A(p, rnd(-10, 10)), same: false, w: 2 },
  { rel: 'carer', knows: true, age: [60, 100], caller: () => Math.round(rnd(20, 60)), same: false, w: 1.5 },
  { rel: 'pupil', knows: true, age: [4, 17], caller: () => Math.round(rnd(24, 60)), same: false, w: 0.8, teacher: true },
  { rel: 'stranger', knows: false, age: [0, 110], caller: () => Math.round(rnd(18, 72)), same: false, w: 3, stranger: true },
];
// "my wife", or for someone the caller does not know, "this man".
function relPhrase(r, sex, age) {
  if (r.teacher) return sex === 'm' ? 'one of the boys at school' : 'one of the girls at school';
  if (r.rel === 'carer') return sex === 'm' ? 'the gentleman I care for' : 'the lady I care for';
  if (r.stranger) { if (age < 16) return sex === 'm' ? 'this little boy' : 'this little girl'; if (age >= 70) return sex === 'm' ? 'this elderly man' : 'this elderly lady'; return sex === 'm' ? 'this man' : 'this woman'; }
  return 'my ' + r.rel;
}
function pickRel(sex, age) {
  const ok = REL.filter((r) => (!r.sex || r.sex === sex) && age >= r.age[0] && age <= r.age[1]);
  const tot = ok.reduce((a, r) => a + r.w, 0); let x = Math.random() * tot;
  for (const r of ok) { x -= r.w; if (x <= 0) return r; } return ok[ok.length - 1] || REL[REL.length - 1];
}

const recent = [];
const remember = (n) => { recent.push(n); if (recent.length > 60) recent.shift(); };
const gen = (birthYear) => (birthYear <= 1949 ? 'a' : birthYear <= 1979 ? 'b' : birthYear <= 2004 ? 'c' : 'd');
const first = (sex, birthYear) => pick(FIRST[gen(birthYear)][sex]);
const last = () => pick(LAST);

/** A first and last name that suits the person's age, and has not been used lately. */
function person(sex, age, nowYear, surname) {
  const by = nowYear - age;
  for (let i = 0; i < 12; i++) {
    const n = `${first(sex, by)} ${surname || last()}`;
    if (!recent.includes(n)) { remember(n); return { first: n.split(' ')[0], name: n }; }
    if (surname) { const f = first(sex, by); const m = `${f} ${surname}`; if (!recent.includes(m)) { remember(m); return { first: f, name: m }; } }
  }
  const f = first(sex, by), n = `${f} ${surname || last()}`; remember(n); return { first: f, name: n };
}

module.exports = { FIRST, LAST, PLACES, HCP_ROLES, REL, pickRel, relPhrase, person, first, last, pick, rnd, gen };
