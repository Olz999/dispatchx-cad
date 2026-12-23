# Question families for the NOC bank. Each question: (id, ask, c1, c2, c3, c4) - the caller's reply for a call of that Category.
# A missing/None tier borrows the nearest tier that exists. Tokens: {he} {He} {his} {His} {him} {himself} {rel} {ago}
FAM = {}
def fam(id, st, *qs): FAM[id] = {'st': st, 'q': list(qs)}

fam('collapse', 'iu',
 ('alive', 'Is there any movement, noise or sign of life at all?', "No, nothing. {He} is limp and not moving at all.", "{He} groaned once and twitched, but isn't really responding.", "{He}'s moving a bit and mumbling.", "Yes, {he}'s moving and talking."),
 ('wake', 'Does the patient respond if you shout or shake them?', "No response whatsoever.", "Only a flicker of the eyes, then nothing.", "Yes, {he} wakes but is very groggy.", "Yes, {he} is fully awake."),
 ('colour', 'What colour are the patient\'s face and lips?', "Grey, and blue around the lips.", "Very pale and clammy.", "A bit pale.", "Normal colour."),
 ('cpr', 'Has anyone started CPR or fetched a defibrillator?', "No, nobody has started anything, I don't know what to do.", "No, nobody has, {he}'s still making some movements.", "No need, {he}'s breathing and coming round.", "No, {he}'s fine."))

fam('breath', 'da',
 ('speak', 'Can the patient speak in full sentences?', "No, {he} can't say a single word.", "Only two or three words at a time.", "{He} can speak but keeps pausing for breath.", "Yes, {he} speaks normally, just a little breathless."),
 ('lips', 'What colour are the patient\'s lips and face?', "{His} lips are blue and {he}'s grey.", "A bit blue around the mouth.", "No, {his} colour looks alright.", "Normal."),
 ('noise', 'Is there any wheezing, whistling or gurgling when the patient breathes?', "{He}'s making a horrible wheezing and gurgling noise.", "Yes, a lot of wheezing.", "A little wheeze now and then.", "No, not really."),
 ('inhaler', 'Does the patient have any lung problems or an inhaler, and has it helped?', "Used the inhaler over and over, it isn't helping at all.", "{He} has asthma and used the inhaler but it only helped a little.", "Used the inhaler and it's helping a bit.", "No, no lung problems that I know of."))

fam('choke', 'ia',
 ('cough', 'Can the patient cough, speak or make any noise?', "No, nothing, {he}'s silent and clutching {his} throat.", "Only a weak, silent sort of cough.", "{He} can cough, it's a strong cough.", "Yes, {he} is coughing and talking."),
 ('lips', 'What colour are the patient\'s lips and face?', "Going blue and {he} looks panicked.", "Bit red in the face and watery eyes.", "Normal colour.", "Normal."),
 ('blows', 'Has anyone tried back blows or abdominal thrusts?', "Yes, a few times but nothing has come out.", "I tried back blows, nothing yet.", "No need, {he}'s coughing it up.", "It's already out now."),
 ('breathing', 'Can the patient breathe in at all?', "No air is going in at all.", "Hardly any, it's a thin whistling noise.", "Yes, a bit between coughs.", "Yes, normally."))

fam('chest', 'na',
 ('pain', 'What is the pain like?', "Crushing, like an elephant sitting on {his} chest.", "Heavy and tight across the chest.", "Sharp and it hurts more when {he} breathes.", "Just a mild ache."),
 ('spread', 'Does the pain spread to the arm, jaw or back?', "Yes, down both arms and into {his} jaw.", "Yes, down {his} left arm.", "No, it stays where it is.", "No."),
 ('sweat', 'Is the patient sweating, pale, clammy or feeling sick?', "Grey, drenched in sweat and vomiting.", "Yes, pale, sweaty and feels sick.", "A little clammy.", "No, looks normal."),
 ('heart', 'Has the patient had heart problems before, or taken any aspirin?', "Yes, a previous heart attack and {he} hasn't had anything.", "{He} has heart problems and I've given {him} an aspirin.", "Not that I know of.", "No."))

fam('bleed', 'na',
 ('amount', 'How much blood is there and is it spurting?', "It's spurting out and pooling all over the floor.", "It's soaking through everything we've put on it.", "A fair bit, but it's a steady ooze.", "Just a little."),
 ('pressure', 'Can you press firmly on the wound with a clean cloth? Is it slowing?', "I'm pressing as hard as I can and it's not slowing at all.", "It's slowed a little but keeps seeping through.", "Yes, it's slowing down.", "It's stopped already."),
 ('colour', 'Is the patient pale, faint or confused?', "Deathly white and barely responding.", "Very pale and feeling faint.", "A bit shaky.", "No, {he}'s fine."),
 ('object', 'Is there anything stuck in the wound?', "Yes, something is embedded and I don't dare move it.", "Possibly, there's glass in it.", "No, it's clean.", "No."))

fam('trauma', 'na',
 ('force', 'How did the injury happen and how hard was the impact?', "A massive impact, it's a terrible scene.", "A big impact, a serious blow.", "A moderate knock.", "A minor bump."),
 ('move', 'Can the patient move their arms and legs, or is there any numbness?', "No, {he} can't move or feel {his} legs.", "{He} has pins and needles and can't move properly.", "{He} can move everything but it hurts.", "{He} can move fine."),
 ('deform', 'Is there any deformity, or can you see bone or a bad wound?', "Yes, it's grossly deformed and bleeding badly.", "Yes, it looks the wrong shape.", "A bit swollen.", "No."),
 ('neck', 'Does the patient have any neck or back pain?', "Severe neck pain and {he}'s drifting in and out.", "Yes, neck and back pain.", "A bit sore.", "No."))

fam('rtc', 'na',
 ('vehicles', 'How many vehicles and how many people are involved?', "Several vehicles and a lot of people hurt.", "Two vehicles, a few people hurt.", "Two cars, one person hurt.", "A minor shunt, one car."),
 ('trapped', 'Is anyone trapped in a vehicle?', "Yes, {he} is trapped and can't be reached.", "{He} is stuck in the car.", "No, everyone is out.", "No."),
 ('hazard', 'Is there any fuel leaking, smoke or fire, or are the vehicles in a dangerous position?', "There's fuel everywhere and smoke from the engine.", "The car is blocking the road, it's dangerous.", "Out of the way on the verge.", "No, we're in a car park."),
 ('walking', 'Is the patient awake, talking or walking around?', "No, {he} is unresponsive in the car.", "{He} is awake but very distressed and can't get out.", "{He} is walking about holding {his} arm.", "{He} is walking about and says {he} is fine."))

fam('neuro', 'na',
 ('face', 'Is one side of the face drooping?', "Yes, completely, and {he} is barely responding.", "Yes, one side of {his} face has dropped.", "Perhaps a little.", "No."),
 ('arms', 'Can the patient lift both arms and hold them up?', "No, {he} can't lift either arm.", "{His} left arm just falls down.", "A bit weak.", "Yes, both arms are fine."),
 ('speech', 'Is the patient\'s speech slurred or confused?', "{He} can't speak at all.", "Yes, {his} speech is slurred and makes no sense.", "A bit muddled.", "No, {he} is speaking normally."),
 ('onset', 'When did the symptoms start, and are they still there?', "Just now and getting worse.", "About {ago} ago and still there.", "Came and went.", "They have gone now."))

fam('seiz', 'nz',
 ('still', 'Is the patient still fitting?', "Yes, it hasn't stopped and keeps starting again.", "It's stopped but {he} isn't right yet.", "It's stopped and {he} is coming round.", "No, it was brief and {he} is fine now."),
 ('long', 'How long did the seizure last?', "Over ten minutes now and still going.", "About five minutes.", "Just a minute or two.", "A few seconds."),
 ('past', 'Has the patient had seizures before, such as epilepsy?', "No, never, this is new.", "No, this is the first time.", "Yes, {he} is epileptic.", "Yes, {he} has epilepsy and this is normal for {him}."),
 ('now', 'How is the patient responding now?', "Not responding at all.", "{He} is very drowsy and confused.", "Groggy but answering.", "Awake and back to normal."))

fam('head', 'nz',
 ('how', 'How did the head injury happen?', "A heavy blow and {he} went down hard.", "{He} fell and hit {his} head on something hard.", "{He} bumped {his} head.", "A little knock."),
 ('symptoms', 'Has the patient been sick, drowsy or confused since?', "Vomiting repeatedly and very hard to rouse.", "Yes, sick twice and confused.", "A little dizzy.", "No."),
 ('bleed', 'Is there any bleeding or a dent in the head, or fluid from the ears or nose?', "Yes, a deep wound and fluid from {his} ear.", "A deep cut bleeding quite a bit.", "A lump and a small cut.", "Just a small bump."),
 ('thin', 'Is the patient on blood thinners?', "Yes, warfarin.", "Yes, {he} is on blood thinners.", "No.", "No."))

fam('diab', 'nz',
 ('type', 'Is the patient diabetic, and how do they treat it?', "Yes, insulin, and {he} hasn't eaten all day.", "Yes, {he} takes insulin.", "Yes, {he} has tablets for it.", "Yes, it's well controlled."),
 ('sugar', 'Do you have a blood sugar reading?', "It reads 'LO', it's very low.", "It's really low, about 2.", "It's a bit off, about 3.8.", "Normal, but {he} wants advice."),
 ('behave', 'Is the patient confused, sweating or behaving strangely?', "{He} can barely respond and is soaking wet.", "Very confused, sweating and aggressive.", "Shaky and a bit sweaty.", "No, {he} seems okay."),
 ('sugarintake', 'Has the patient had anything sweet to eat or drink?', "{He} can't swallow safely.", "I tried but {he} keeps refusing.", "Yes, some juice, it's helping.", "Yes, and {he} is alright."))

fam('abdo', 'na',
 ('pain', 'How bad is the pain, out of ten?', "Ten out of ten, {he} is screaming.", "About nine out of ten.", "About six out of ten.", "About two, it's more of a niggle."),
 ('hard', 'Is the tummy hard, swollen or tender to touch?', "Rock hard and {he} can't be touched.", "Swollen and very tender.", "Tender in one place.", "No."),
 ('blood', 'Has the patient vomited blood or passed black or bloody stools?', "Yes, a lot of blood and {he} is collapsing.", "Yes, some blood.", "No.", "No."),
 ('sick', 'Is the patient being sick, or have a high temperature?', "Constant vomiting and sweating.", "Vomited a few times.", "Felt a bit sick.", "No."))

fam('mat', 'na',
 ('weeks', 'How many weeks pregnant is the patient?', "About thirty-six weeks.", "About thirty-four weeks.", "About thirty-eight weeks.", "I think it's about twelve weeks."),
 ('contr', 'Is the patient having contractions, and how far apart?', "Constant, and {he} is straining to push.", "Every two minutes, very strong.", "About every ten minutes.", "No contractions."),
 ('bleed', 'Is there any bleeding, or have the waters broken?', "A lot of bleeding, {he} is collapsing.", "Heavy bleeding and the waters have broken.", "The waters broke, no bleeding.", "No."),
 ('baby', 'Can you see any part of the baby, and is the baby moving?', "I can see the baby's head, or something is coming out first.", "I can't see anything yet but {he} feels pressure.", "No, and the baby is moving.", "The baby is moving as usual."))

fam('newb', 'iu',
 ('cry', 'Is the baby crying or making any noise?', "No, completely silent and floppy.", "A weak whimper only.", "Crying but sounds a bit wheezy.", "Crying normally."),
 ('colour', 'What colour is the baby?', "Blue-grey all over.", "Pale and mottled.", "A bit pale.", "Pink and normal."),
 ('move', 'Is the baby moving or floppy?', "Completely floppy.", "Barely moving.", "Moving but sleepy.", "Moving normally."),
 ('warm', 'Is the baby warm and wrapped up?', "Cold and not responding.", "Cool, I'm wrapping {him} up.", "Warm.", "Warm and fine."))

fam('allergy', 'dz',
 ('trigger', 'What do you think set the reaction off?', "A nut, {he} has a severe allergy.", "A sting, {he} knows {he} is allergic.", "Something {he} ate, not sure what.", "Probably a plant, it's mild."),
 ('swell', 'Is there any swelling of the face, lips, tongue or throat?', "Yes, {his} tongue and throat are swelling shut.", "{His} lips and face are swollen.", "Some swelling on the hand.", "Just a little local swelling."),
 ('speech', 'Can the patient speak and breathe normally?', "No, {he} is wheezing and can hardly speak.", "{He} sounds hoarse.", "Yes, normally.", "Yes."),
 ('epi', 'Does the patient have an adrenaline pen, and has it been used?', "Used it, but {he} is getting worse.", "Used it, {he} seems a bit better.", "No pen, no need so far.", "No."))

fam('burn', 'na',
 ('cause', 'What caused the burn?', "A house fire and {he} is badly burnt.", "Chemicals or hot oil.", "A hot drink.", "A hot pan briefly."),
 ('size', 'How big is the burn compared to the patient\'s hand?', "Huge, a big part of {his} body.", "Larger than {his} hand a few times over.", "About the size of {his} hand.", "Smaller than a coin."),
 ('where', 'Where is the burn, such as face, hands, neck or genitals?', "Face and neck, and {his} voice is hoarse.", "Hands and face.", "On the arm.", "On a finger."),
 ('cool', 'Has the burn been cooled under running water for twenty minutes?', "No, {he} was dragged out and nobody's cooled it.", "Started cooling it.", "Yes, it's been cooled.", "Yes, it's fine now."))

fam('elec', 'na',
 ('source', 'Is the electricity source turned off, so it is safe to touch the patient?', "No, it's a live cable and I'm not touching.", "Yes, I turned it off at the wall.", "Yes, it's off.", "Yes."),
 ('burns', 'Are there any burn marks where the electricity went in or out?', "Yes, burns on {his} hand and foot.", "Yes, a burn mark on the hand.", "A tiny mark.", "No."),
 ('aware', 'Is the patient awake and alert?', "Not responding at all.", "Confused and drowsy.", "Awake and shaken.", "Awake and fine."),
 ('heart', 'Is the patient complaining of chest pain or a racing or irregular heartbeat?', "{He} is clutching {his} chest and looks grey.", "Yes, {his} heart feels all over the place.", "A little fluttery.", "No."))

fam('poison', 'nz',
 ('what', 'What has the patient taken or been exposed to, and how much?', "A whole box of tablets, it's empty.", "A large number of tablets and alcohol.", "A few tablets more than they should.", "A little too much of something."),
 ('when', 'When did this happen?', "Just now.", "About {ago} ago.", "A little while ago.", "Some time ago."),
 ('symptoms', 'Is the patient drowsy, vomiting or having trouble breathing?', "Barely rousable and {his} breathing is slow.", "Drowsy and vomiting.", "A little nauseous.", "No symptoms."),
 ('packaging', 'Do you have the packaging or container to hand?', "Yes, I have it here.", "Yes, I'm finding it now.", "Yes, a couple of bottles.", "Yes, I'll read it out."))

fam('mental', 'na',
 ('safe', 'Is the patient safe right now, or in danger of hurting themselves or someone else?', "{He} is about to hurt {himself} right now.", "{He} says {he} is going to end it all.", "{He} is very low but says {he} won't do anything.", "{He} is upset but safe."),
 ('means', 'Does the patient have a weapon or anything they could use to hurt themselves?', "Yes, a knife and {he} is holding it.", "{He} has tablets nearby.", "No, nothing like that.", "No."),
 ('calm', 'Is the patient calm and talking to you?', "{He} is shouting and not listening.", "{He} is agitated and pacing.", "{He} is calm but tearful.", "{He} is calm."),
 ('hurt', 'Has the patient hurt themselves or anyone else?', "Yes, {he} is bleeding badly.", "Yes, {he} cut {himself}.", "No.", "No."))

fam('sepsis', 'nz',
 ('temp', 'What is the patient\'s temperature, and are they shivering?', "Burning up and shaking uncontrollably.", "About 39 degrees and shivering.", "A bit high, about 38.", "Slightly warm."),
 ('mottle', 'Is the skin blotchy, mottled or is there a rash that does not fade?', "Mottled and grey, cold hands and feet.", "Yes, blotchy skin.", "No rash.", "No."),
 ('confused', 'Is the patient confused or drowsy, and are they passing urine?', "Barely responding and hasn't passed urine all day.", "Confused and hasn't been to the toilet.", "A bit muddled.", "No, {he} is fine."),
 ('dur', 'How long has the patient been unwell?', "A day, and it went downhill very quickly.", "A couple of days.", "A few days.", "A few days, mild."))

fam('paeds', 'nz',
 ('floppy', 'Is the child floppy, very sleepy or hard to wake?', "Completely floppy and not waking.", "Very sleepy and hard to rouse.", "Tired but responds.", "No, playing as normal."),
 ('feed', 'Is the child feeding and drinking, and have they had wet nappies or passed urine?', "Not drinking at all and nothing wet all day.", "Drinking very little.", "Drinking a bit less.", "Yes, normally."),
 ('rash', 'Is there a rash that does not fade when pressed with a glass?', "Yes, purple spots spreading fast.", "Some spots, not sure.", "Just a normal blotchy rash.", "No."),
 ('temp', 'Does the child have a temperature?', "Very hot and shivering.", "A high fever, 39.5.", "A mild temperature.", "No."))

fam('fall', 'na',
 ('loc', 'Did the patient lose consciousness or hit their head?', "Yes, out cold and hit {his} head.", "Hit {his} head, a bit confused.", "No, {he} just slipped.", "No."),
 ('move', 'Can the patient move, and does anything look broken?', "{He} can't move and {his} leg looks wrong.", "{He} can't get up, a leg is shortened.", "{He} can move but it hurts.", "{He} is moving about okay."),
 ('pain', 'Where is the pain?', "Everywhere, especially the hip and back.", "{His} hip and back.", "A sore wrist.", "A sore bottom, just bruised."),
 ('long', 'How long has the patient been on the floor, and are they on blood thinners?', "Hours, and on blood thinners.", "About an hour, on warfarin.", "A few minutes.", "{He} is sitting up already."))

fam('eye', 'na',
 ('vision', 'Can the patient see normally?', "No, {he} can't see out of that eye at all.", "Blurred and getting worse.", "A little blurry.", "Yes, normal."),
 ('pain', 'How painful is the eye?', "Agony, {he} can't open it.", "Very sore and watering.", "Sore and red.", "A little gritty."),
 ('chem', 'Was it caused by a chemical, a sharp object or a blow?', "Something went into the eye at speed.", "Chemicals splashed in.", "Maybe dust.", "No, it just came on."),
 ('lens', 'Does the patient wear contact lenses or have any eye conditions?', "Contact lenses, one is still in.", "No.", "Contact lenses.", "No."))

fam('dental', 'na',
 ('swell', 'Is there any swelling of the face, jaw or neck?', "Yes, swelling down {his} neck.", "A big swollen cheek.", "A little puffy.", "No."),
 ('swallow', 'Can the patient swallow and breathe comfortably?', "No, {he} can't swallow and {his} breathing is noisy.", "Struggling to swallow.", "Yes, but it's sore.", "Yes."),
 ('pain', 'How bad is the pain, and has the patient tried painkillers?', "Unbearable, nothing is touching it.", "Severe and painkillers haven't helped.", "Quite bad.", "It's just a dull ache."),
 ('fever', 'Does the patient have a temperature?', "Hot and unwell.", "Yes.", "A little.", "No."))

fam('pain', 'na',
 ('sev', 'How severe is the pain, out of ten?', "Ten out of ten.", "Nine out of ten.", "About seven out of ten.", "About three out of ten."),
 ('neuro', 'Is there any numbness, weakness, or loss of bladder or bowel control?', "Yes, numb legs and {he} has wet {himself}.", "{His} legs feel weak and tingly.", "No.", "No."),
 ('cause', 'Was there an injury, or did it come on by itself?', "A serious fall.", "Came on suddenly with no reason.", "Lifting something.", "It's been niggling for days."),
 ('other', 'Does the patient have a fever, chest symptoms or feel generally unwell?', "Sweaty, grey and very unwell.", "Feeling quite unwell.", "No.", "No."))

fam('gi', 'na',
 ('dur', 'How long has this been going on?', "Constantly for a day.", "Since yesterday.", "A couple of days.", "A few days, on and off."),
 ('blood', 'Is there any blood in the vomit or stool?', "Yes, a lot.", "Yes, some.", "No.", "No."),
 ('fluids', 'Is the patient able to keep fluids down?', "No, nothing is staying down and {he} is confused.", "Not even water.", "Sips of water.", "Yes."),
 ('urine', 'Has the patient passed urine today?', "No, nothing all day.", "Hardly at all.", "A little.", "Yes."))

fam('urine', 'na',
 ('pain', 'Is there pain when passing urine, or in the back or side?', "Terrible pain in the side, {he} is doubled over.", "Severe pain in the back.", "A burning sensation.", "A slight stinging."),
 ('blood', 'Is there any blood in the urine?', "Yes, a lot.", "Yes, visible blood.", "A little.", "No."),
 ('fever', 'Does the patient have a temperature or shivering?', "Burning up and shaking.", "Yes, a fever.", "A bit warm.", "No."),
 ('retain', 'Has the patient been able to pass urine?', "No, nothing for hours.", "Only drips.", "Yes but with difficulty.", "Yes."))

fam('skin', 'na',
 ('size', 'How big is the wound, bite, burn or rash?', "Huge.", "Deep and large.", "About the size of a coin.", "Small and superficial."),
 ('bleed', 'Is it bleeding, and has the bleeding been controlled?', "Bleeding heavily.", "Bleeding a fair bit.", "It's controlled with a dressing.", "No bleeding."),
 ('infect', 'Is there any redness, pus or swelling spreading?', "Red streaks spreading and a fever.", "Spreading redness.", "Slightly red.", "No."),
 ('jab', 'Is the patient up to date with their tetanus jab?', "Not sure.", "Not sure.", "Not sure.", "Yes, I think so."))

fam('faint', 'na',
 ('loc', 'Did the patient lose consciousness, and for how long?', "Out for several minutes.", "Out for a few minutes.", "Just a few seconds.", "No."),
 ('heart', 'Did the patient have chest pain or a racing heartbeat before or after?', "Yes, chest pain and a racing heart.", "Yes, {his} heart was racing.", "A little fluttering.", "No."),
 ('now', 'Is the patient fully alert now?', "Still drowsy and confused.", "Still woozy and pale.", "Yes, now alert.", "Yes, completely."),
 ('hurt', 'Did the patient hurt themselves when they went down?', "A head injury.", "Bumped {his} head.", "Just a graze.", "No."))

fam('ent', 'na',
 ('pain', 'How bad is the pain?', "Severe.", "Very painful.", "Quite sore.", "Mild."),
 ('swallow', 'Is the patient able to swallow and breathe comfortably?', "Struggling to swallow and breathe.", "Struggling to swallow.", "Sore to swallow.", "Yes, fine."),
 ('fever', 'Does the patient have a temperature?', "Very hot.", "A high temperature.", "A bit warm.", "No."),
 ('dur', 'How long has it been like this?', "Hours.", "A day.", "A few days.", "A few days."))

fam('minor', 'na',
 ('help', 'What help does the patient need?', "Urgent help.", "Urgent help.", "Some assistance.", "Just advice or a little help."),
 ('safe', 'Is the patient safe where they are at the moment?', "No.", "Not really.", "Yes, for now.", "Yes, perfectly safe."),
 ('change', 'Has the patient\'s condition changed or got worse recently?', "Yes, a lot worse.", "A bit worse.", "Much the same.", "No change."),
 ('support', 'Does the patient have carers or family nearby who can help?', "No one at all.", "Nobody around.", "A family member is coming.", "Yes, family is here."))
