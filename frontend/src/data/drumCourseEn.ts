import {
  CourseLesson,
  CourseLevel,
  getCourseStorageUrl,
  QuizQuestion,
  StickingStep,
  TheoryCard,
} from './drumCourse';

export type CourseLang = 'pt' | 'en';

export interface LessonEnOverride {
  weekTitle: string;
  weekGoal: string;
  title: string;
  subtitle: string;
  levelEn: string;
  narrationScript: string;
  sticking: { count: string; hand: string; piece?: string; accent?: boolean }[];
  theoryCards: TheoryCard[];
  quiz: QuizQuestion[];
}

export const COURSE_LEVEL_EN: Record<CourseLevel, string> = {
  Iniciante: 'Beginner',
  Básico: 'Basic',
  Intermediário: 'Intermediate',
  Avançado: 'Advanced',
  Expert: 'Expert',
};

export const COURSE_LESSONS_EN: Record<string, LessonEnOverride> = {
  // ==========================================================================
  // WEEK 1 — THE KIT, POSTURE & 4/4 PULSE
  // ==========================================================================
  w1_l1: {
    weekTitle: 'Week 1 · The Kit, Posture & 4/4 Pulse',
    weekGoal: 'Learn every drum on the kit, hold your sticks without tension, and lock into a solid 4/4 pulse.',
    title: 'Meeting the Drum Kit & the 4-Beat Pulse',
    subtitle: 'Kick drum on beats 1 and 3, solid snare on beats 2 and 4 — the heartbeat of modern music.',
    levelEn: 'Beginner',
    narrationScript:
      'Welcome to lesson one of the Paradiddle Studio Complete Drum Course! Before playing fast, let us master the heartbeat of drumming: the four-four pulse. Drop your shoulders, hold your sticks loosely between your thumb and index finger, and count out loud: one, two, three, four. Play the kick drum on beats one and three, and a crisp snare on two and four. Let us lock it in!',
    sticking: [
      { count: '1', hand: 'KICK', piece: 'Kick Drum', accent: true },
      { count: '2', hand: 'L', piece: 'Snare', accent: true },
      { count: '3', hand: 'KICK', piece: 'Kick Drum' },
      { count: '4', hand: 'L', piece: 'Snare', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Relaxed Grip (Fulcrum)',
        body: 'Grip the stick roughly one-third up from the butt end between thumb and index finger. Let natural rebound do the work — never squeeze tightly.',
      },
      {
        kind: 'notation',
        title: 'Sheet Music: 4/4 Time & Quarter Notes',
        body: 'The 4/4 time signature means 4 quarter-note beats per measure. On the 5-line PAS drum staff, Kick sits in the 1st (bottom) space and Snare sits in the 3rd (middle) space.',
      },
      {
        kind: 'vr_tip',
        title: 'Paradiddle VR / Keyboard Tip',
        body: 'Set your snare right around waist height in VR. In the browser you can play with Space (Kick) and S (Snare) or click the 3D drums directly.',
      },
    ],
    quiz: [
      {
        id: 'w1_l1_q1',
        question: 'In 4/4 time, how many quarter notes fit cleanly in a single measure?',
        options: ['2 quarter notes', '4 quarter notes', '8 quarter notes', '16 quarter notes'],
        correctIndex: 1,
        explanation: 'The top 4 means 4 beats per measure, and the bottom 4 defines the quarter note as one full beat.',
      },
      {
        id: 'w1_l1_q2',
        question: 'On the standard 5-line PAS drum staff, where are the Kick and Snare written?',
        options: [
          'Kick above the staff and Snare on the bottom line',
          'Kick in the 1st (bottom) space and Snare in the 3rd space',
          'Both on the exact same line using an X notehead',
          'Kick in the 4th space and Snare off the staff',
        ],
        correctIndex: 1,
        explanation: 'In the international PAS drum notation standard, Kick occupies the 1st space and Snare occupies the 3rd space.',
      },
    ],
  },

  w1_l2: {
    weekTitle: 'Week 1 · The Kit, Posture & 4/4 Pulse',
    weekGoal: 'Learn every drum on the kit, hold your sticks without tension, and lock into a solid 4/4 pulse.',
    title: 'Quarter-Note Hi-Hat Groove',
    subtitle: 'Adding steady right-hand quarter notes on the closed hi-hat together with kick and snare.',
    levelEn: 'Beginner',
    narrationScript:
      'Now let us add the third essential piece of every groove: the closed hi-hat. Your right hand keeps steady time on all four beats — one, two, three, four — just like a clock. At the same time, your foot plays kick on one and three, and your left hand lands on the snare on two and four. Keep the hi-hat slightly softer than the snare so the beat breathes!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH + Kick', accent: true },
      { count: '2', hand: 'R+L', piece: 'HH + Snare', accent: true },
      { count: '3', hand: 'R+K', piece: 'HH + Kick' },
      { count: '4', hand: 'R+L', piece: 'HH + Snare', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: '3-Limb Unison Precision',
        body: 'When two limbs strike on the same beat (like Hi-Hat + Snare on 2 and 4), avoid accidental flams — both hits should land at the exact same millisecond.',
      },
      {
        kind: 'notation',
        title: 'X-Shaped Noteheads for Cymbals',
        body: 'Drums use solid round noteheads (●), while cymbals use X noteheads (×). The closed Hi-Hat sits with an X right above the 5th (top) line.',
      },
      {
        kind: 'vr_tip',
        title: 'Self-Mixing Your Kit',
        body: 'Pro drummers sound great because they balance their own volume: keep the hi-hat around 75% while giving the snare on 2 and 4 confident authority.',
      },
    ],
    quiz: [
      {
        id: 'w1_l2_q1',
        question: 'How do drum charts visually distinguish cymbals from drums on the staff?',
        options: [
          'Cymbals use X-shaped noteheads (×)',
          'Cymbals are always printed in blue',
          'Drums never have vertical stems',
          'There is no visual difference on the staff',
        ],
        correctIndex: 0,
        explanation: 'Metallic cymbals use an "×" notehead near the top of the staff, while drum heads use round "●" noteheads.',
      },
      {
        id: 'w1_l2_q2',
        question: 'Which two beats form the classic Pop and Rock "backbeat"?',
        options: ['Beats 1 and 2', 'Beats 1 and 3', 'Beats 2 and 4', 'Beat 4 only'],
        correctIndex: 2,
        explanation: 'Accenting the snare on beats 2 and 4 creates the signature backbeat feel.',
      },
    ],
  },

  w1_l3: {
    weekTitle: 'Week 1 · The Kit, Posture & 4/4 Pulse',
    weekGoal: 'Learn every drum on the kit, hold your sticks without tension, and lock into a solid 4/4 pulse.',
    title: 'Your First Full 4-Bar Groove with Crash',
    subtitle: 'Launching a 4-bar musical phrase with a Crash cymbal and Kick unison on beat 1.',
    levelEn: 'Beginner',
    narrationScript:
      'Awesome job reaching the Week One finale! Real songs move in four-bar or eight-bar phrases, and drummers mark the start of a new section with the crash cymbal. On beat one of bar one, replace the hi-hat with a confident crash right alongside your kick drum, then glide straight back onto the hi-hat for the rest of the phrase. Feel that impact!',
    sticking: [
      { count: '1 (Bar 1)', hand: 'R+K', piece: 'Crash + Kick', accent: true },
      { count: '2', hand: 'R+L', piece: 'HH + Snare', accent: true },
      { count: '3', hand: 'R+K', piece: 'HH + Kick' },
      { count: '4', hand: 'R+L', piece: 'HH + Snare', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Always Anchor Crashes with the Kick',
        body: 'Pairing the Crash with a Kick drum on beat 1 adds low-end punch underneath the bright shimmer of the cymbal — the universal chorus entrance.',
      },
      {
        kind: 'notation',
        title: 'Crash on the Upper Ledger Line',
        body: 'The Crash appears as an X with a short ledger line slicing through it above the hi-hat, signaling a big explosive accent.',
      },
      {
        kind: 'vr_tip',
        title: 'Glancing Sweep Motion',
        body: 'Instead of chopping straight down into a crash, glance across its edge slightly for a warmer, more realistic acoustic tone.',
      },
    ],
    quiz: [
      {
        id: 'w1_l3_q1',
        question: 'Why do drummers usually hit the Kick drum together with the Crash on beat 1?',
        options: [
          'Because crashes make no sound alone',
          'To add low-end weight and anchor the start of the musical phrase',
          'To mute the snare wires',
          'Only at tempos above 160 BPM',
        ],
        correctIndex: 1,
        explanation: 'The kick reinforces the bright attack of the crash on the downbeat, giving the section change real weight.',
      },
      {
        id: 'w1_l3_q2',
        question: 'How many total beats are in a 4-bar phrase in 4/4 time?',
        options: ['8 beats', '12 beats', '16 beats', '32 beats'],
        correctIndex: 2,
        explanation: '4 measures × 4 beats per measure = 16 beats total.',
      },
    ],
  },

  // ==========================================================================
  // WEEK 2 — PAS SHEET READING & EIGHTH NOTES
  // ==========================================================================
  w2_l1: {
    weekTitle: 'Week 2 · PAS Notation & Eighth Notes',
    weekGoal: 'Subdivide the beat into eighth notes (1 & 2 & 3 & 4 &) and read every tom and drum on the staff.',
    title: 'Eighth-Note Subdivision (1 & 2 & 3 & 4 &)',
    subtitle: 'The iconic 8-note hi-hat rock groove heard in 80% of all Pop and Rock hits.',
    levelEn: 'Beginner',
    narrationScript:
      'Welcome to Week Two! Today you unlock the most iconic groove in drumming history: the eighth-note rock beat. We split every beat into two even halves — count one and, two and, three and, four and. Your right hand flows smoothly across all eight hi-hat notes using relaxed wrist motion, while kick holds one and three and snare cracks on two and four!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH+Kick', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: '2', hand: 'R+L', piece: 'HH+Snare', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: '3', hand: 'R+K', piece: 'HH+Kick' },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: '4', hand: 'R+L', piece: 'HH+Snare', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Strong-Weak Hi-Hat Dynamics',
        body: 'Give the numbered downbeats (1, 2, 3, 4) slightly more weight and keep the "&" upbeats a touch lighter so the groove feels alive, never robotic.',
      },
      {
        kind: 'notation',
        title: 'Single Beams for Eighth Notes (♪)',
        body: 'Eighth notes last half a beat each (8 per 4/4 bar) and are grouped together with ONE horizontal beam connecting their stems.',
      },
      {
        kind: 'vr_tip',
        title: 'Switch to the PAS Sheet Tab',
        body: 'Toggle the "Sheet Music" tab below and watch the red playhead track all 8 beamed eighth notes across every measure.',
      },
    ],
    quiz: [
      {
        id: 'w2_l1_q1',
        question: 'How many eighth notes fit inside a single 4/4 measure?',
        options: ['4 eighth notes', '6 eighth notes', '8 eighth notes', '16 eighth notes'],
        correctIndex: 2,
        explanation: 'Each quarter-note beat divides into 2 eighth notes, giving 4 × 2 = 8 eighth notes per measure.',
      },
      {
        id: 'w2_l1_q2',
        question: 'How are grouped eighth notes drawn on drum sheet music?',
        options: [
          'Connected by 1 horizontal beam',
          'Connected by 2 horizontal beams',
          'Without any vertical stems',
          'With hollow white noteheads',
        ],
        correctIndex: 0,
        explanation: 'A single beam groups eighth notes (1/8), while a double beam groups sixteenth notes (1/16).',
      },
    ],
  },

  w2_l2: {
    weekTitle: 'Week 2 · PAS Notation & Eighth Notes',
    weekGoal: 'Subdivide the beat into eighth notes (1 & 2 & 3 & 4 &) and read every tom and drum on the staff.',
    title: 'Double Kick on "3 &" — Classic Rock Drive',
    subtitle: 'Adding forward momentum with a crisp double kick on beat 3 and the "&" of 3.',
    levelEn: 'Basic',
    narrationScript:
      'Now let us inject serious drive into your rock beat by adding a second kick drum on the upbeat of three — the classic "three and"! Notice your right hand on the hi-hat does not change at all: it keeps ticking steady eighth notes while your kick foot mirrors it on three and the "and" of three. You will recognize this groove from hundreds of hit songs!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH+Kick', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: '2', hand: 'R+L', piece: 'HH+Snare', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: '3', hand: 'R+K', piece: 'HH+Kick' },
      { count: '&', hand: 'R+K', piece: 'HH+Kick', accent: true },
      { count: '4', hand: 'R+L', piece: 'HH+Snare', accent: true },
      { count: '&', hand: 'R', piece: 'HH' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Right Hand + Right Foot Lock',
        body: 'Think of the kick on "3 &" as landing in perfect vertical lockstep with your right hand on the hi-hat — that makes the groove sit deep in the pocket.',
      },
      {
        kind: 'notation',
        title: 'Reading Paired Eighth-Note Kicks',
        body: 'Look at the bottom space of the staff: two beamed kick notes sit cleanly on beat 3 and "&" directly beneath the hi-hat Xs.',
      },
      {
        kind: 'vr_tip',
        title: 'Practice at 0.75× First',
        body: 'If the double kick feels rushed, drop speed to 0.75× for two clean passes before bumping back up to 100%.',
      },
    ],
    quiz: [
      {
        id: 'w2_l2_q1',
        question: 'In this groove, on which subdivisions does the Kick drum play?',
        options: ['1 and 3 only', '1, 3, and the "&" of 3', '2 and 4', 'Every eighth note'],
        correctIndex: 1,
        explanation: 'The kick hits on 1 and plays a driving eighth-note pair on 3 and "&", propelling into the beat-4 snare.',
      },
      {
        id: 'w2_l2_q2',
        question: 'What happens to the right-hand hi-hat pattern when you add the kick on "3 &"?',
        options: [
          'It pauses on "3 &"',
          'It doubles speed',
          'It stays completely steady in even eighth notes',
          'It switches to the floor tom automatically',
        ],
        correctIndex: 2,
        explanation: 'True limb independence relies on keeping your hi-hat ostinato rock steady while varying the bass drum.',
      },
    ],
  },

  w2_l3: {
    weekTitle: 'Week 2 · PAS Notation & Eighth Notes',
    weekGoal: 'Subdivide the beat into eighth notes (1 & 2 & 3 & 4 &) and read every tom and drum on the staff.',
    title: 'Full Staff Map: Reading Toms & Floor Tom',
    subtitle: 'Reading a classic musical fill descending Snare → High Tom → Mid Tom → Floor Tom on the 5-line staff.',
    levelEn: 'Basic',
    narrationScript:
      'To wrap up Week Two, let us master reading every tom on the five-line drum staff! Visual height mirrors pitch: High Tom sits in the fourth space, Mid Tom sits on the fourth line, Snare in the third space, Floor Tom in the second space, and Kick in the first space. Let us play three bars of rock groove and then roll smoothly down all the drums on bar four!',
    sticking: [
      { count: '1 &', hand: 'R', piece: 'Snare (R-L)', accent: true },
      { count: '2 &', hand: 'R', piece: 'High Tom (R-L)' },
      { count: '3 &', hand: 'R', piece: 'Mid Tom (R-L)' },
      { count: '4 &', hand: 'R', piece: 'Floor Tom (R-L)', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Clean R-L Alternation Across Drums',
        body: 'On bar 4, play two alternating strokes (R-L) per drum, rotating gently from left to right without crossing your arms.',
      },
      {
        kind: 'notation',
        title: 'Visual Pitch Ladder on the Staff',
        body: 'Top to bottom: High Tom (4th space) → Mid Tom (4th line) → Snare (3rd space) → Floor Tom (2nd space) → Kick (1st space).',
      },
      {
        kind: 'vr_tip',
        title: 'Eyes One Drum Ahead',
        body: 'Aim your eyes at the next tom a split second before your sticks arrive — that single habit dramatically improves accuracy in VR and on acoustic kits.',
      },
    ],
    quiz: [
      {
        id: 'w2_l3_q1',
        question: 'On the standard PAS drum staff, which drum is drawn HIGHEST?',
        options: ['Kick drum', 'Floor Tom', 'High Tom (Tom 1)', 'Snare drum'],
        correctIndex: 2,
        explanation: 'Vertical position matches pitch: High Tom sits highest in the 4th space, above Mid Tom, Snare, Floor Tom, and Kick.',
      },
      {
        id: 'w2_l3_q2',
        question: 'Where does the Floor Tom sit on the 5-line drum staff?',
        options: ['2nd space', '5th line', 'Above the staff with an X', '1st space (same as Kick)'],
        correctIndex: 0,
        explanation: 'Floor Tom occupies the 2nd space, right between the Kick (1st space) and Snare (3rd space).',
      },
    ],
  },

  // ==========================================================================
  // WEEK 3 — ROCK/POP GROOVES, RIDE & OPEN HI-HAT
  // ==========================================================================
  w3_l1: {
    weekTitle: 'Week 3 · Grooves, Ride & Open Hi-Hat',
    weekGoal: 'Master Hi-Hat-to-Ride transitions, musical hi-hat barks, and high-energy Pop/Rock grooves.',
    title: 'Open Hi-Hat Lift on the "&" of 4',
    subtitle: 'Adding that classic shimmering hi-hat bark that pulls the listener back into beat 1.',
    levelEn: 'Basic',
    narrationScript:
      'Welcome to Week Three! Today we add studio polish and texture to your hi-hat with a move used on countless records: opening the hi-hat on the upbeat of four, the "four and". Opening on the last eighth note and snapping it cleanly shut right on beat one with your kick drum makes any groove come alive!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'Closed HH + Kick', accent: true },
      { count: '2', hand: 'R+L', piece: 'HH + Snare', accent: true },
      { count: '3 &', hand: 'R+K', piece: 'HH + Double Kick' },
      { count: '4', hand: 'R+L', piece: 'HH + Snare', accent: true },
      { count: '&', hand: 'R', piece: 'OPEN Hi-Hat!', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Crisp "Tss-Tck" Choke on Beat 1',
        body: 'The magic of an open hi-hat is actually the closing motion — snap it cleanly shut on beat 1 simultaneously with the bass drum.',
      },
      {
        kind: 'notation',
        title: 'Small Circle "o" for Open Hi-Hat',
        body: 'A small circle (o) above a hi-hat X indicates Open Hi-Hat; a plus sign (+) indicates closing it crisply.',
      },
      {
        kind: 'vr_tip',
        title: 'Keyboard & VR Mapping',
        body: 'In the browser use A for Closed Hi-Hat and E for Open Hi-Hat — or lift your pedal / hit the open zone in Paradiddle VR.',
      },
    ],
    quiz: [
      {
        id: 'w3_l1_q1',
        question: 'Which symbol above a hi-hat note indicates "Open Hi-Hat" in drum notation?',
        options: ['A small circle (o)', 'An asterisk (*)', 'A triangle (△)', 'A downward arrow'],
        correctIndex: 0,
        explanation: 'A circle "o" marks an open hi-hat, while "+" marks closing the hats back together.',
      },
      {
        id: 'w3_l1_q2',
        question: 'When should you close an open hi-hat played on the "&" of beat 4?',
        options: [
          'On beat 2 of the next bar',
          'Exactly on beat 1 of the next bar alongside the kick',
          'Leave it ringing until the song ends',
          'On beat 3 of the same bar',
        ],
        correctIndex: 1,
        explanation: 'Choking the open hat cleanly on beat 1 gives the next downbeat huge punch and clarity.',
      },
    ],
  },

  w3_l2: {
    weekTitle: 'Week 3 · Grooves, Ride & Open Hi-Hat',
    weekGoal: 'Master Hi-Hat-to-Ride transitions, musical hi-hat barks, and high-energy Pop/Rock grooves.',
    title: 'Ride Cymbal & Section Lift (Verse → Chorus)',
    subtitle: 'Shifting seamlessly from tight Hi-Hat (verse) through Crash to shimmering Ride (chorus).',
    levelEn: 'Basic',
    narrationScript:
      'Ever wonder what makes a band chorus explode with energy? Timbre contrast! On bars one and two, we keep it tight on the closed hi-hat like a song verse. On bar three, hit a big Crash with the kick and move straight onto the Ride cymbal to open up the chorus sound. Hear how massive that lift feels!',
    sticking: [
      { count: 'Bars 1–2', hand: 'R', piece: 'Verse: Closed HH 1/8' },
      { count: 'Bar 3 (1)', hand: 'R+K', piece: 'Crash + Kick', accent: true },
      { count: 'Bars 3–4', hand: 'R', piece: 'Chorus: Ride 1/8', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Tip on the Ride Bow',
        body: 'Strike the body of the Ride with the tip of your stick for a clear woody "ping", saving the center Bell for heavy chorus accents.',
      },
      {
        kind: 'notation',
        title: 'Ride Cymbal on the 5th Line',
        body: 'The Ride cymbal is written as an X sitting directly on the 5th (top) line of the staff, one step below the Hi-Hat.',
      },
      {
        kind: 'vr_tip',
        title: 'Smooth Transition After the Crash',
        body: 'Move your right hand smoothly from Crash to Ride right after beat 1 so the "&" eighth note never lags behind.',
      },
    ],
    quiz: [
      {
        id: 'w3_l2_q1',
        question: 'What musical effect happens when you move from closed Hi-Hat to Ride in a chorus?',
        options: [
          'The tempo automatically slows down',
          'It adds sustain and bright shimmer that lifts the energy of the band',
          'You stop playing the snare',
          'The time signature changes to 3/4',
        ],
        correctIndex: 1,
        explanation: 'The Ride cymbal has wider wash and sustain, naturally elevating a chorus above a tight hi-hat verse.',
      },
      {
        id: 'w3_l2_q2',
        question: 'Where is the Ride cymbal written on the 5-line PAS staff?',
        options: ['On the 1st (bottom) line', 'On the 5th (top) line with an X notehead', 'In the 2nd space', 'In the 3rd space'],
        correctIndex: 1,
        explanation: 'Ride sits with an X directly on the top (5th) staff line.',
      },
    ],
  },

  w3_l3: {
    weekTitle: 'Week 3 · Grooves, Ride & Open Hi-Hat',
    weekGoal: 'Master Hi-Hat-to-Ride transitions, musical hi-hat barks, and high-energy Pop/Rock grooves.',
    title: '"Four on the Floor" Groove (Pop, Disco & Dance)',
    subtitle: 'Steady kick drum on all 4 quarter notes paired with upbeat open hi-hat barks.',
    levelEn: 'Basic',
    narrationScript:
      'To close Week Three, let us play the beat that moves every dance floor on Earth: Four on the Floor! Here your kick drum pulses steadily on every single beat — one, two, three, four — like a living metronome. Your snare pops on two and four while the hi-hat opens on every upbeat. Feel that irresistible bounce!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH + Kick', accent: true },
      { count: '&', hand: 'R', piece: 'Open HH' },
      { count: '2', hand: 'R+L', piece: 'HH + Snare + Kick', accent: true },
      { count: '&', hand: 'R', piece: 'Open HH' },
      { count: '3', hand: 'R+K', piece: 'HH + Kick' },
      { count: '&', hand: 'R', piece: 'Open HH' },
      { count: '4', hand: 'R+L', piece: 'HH + Snare + Kick', accent: true },
      { count: '&', hand: 'R', piece: 'Open HH' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Relaxed Ankle Pulse',
        body: 'Keep your calf and ankle loose so the continuous 1-2-3-4 bass drum feels effortless instead of fatiguing.',
      },
      {
        kind: 'notation',
        title: 'Four Even Kick Quarter Notes',
        body: 'Notice the bottom row of the sheet filled with 4 identical quarter-note kicks (beats 1, 2, 3, and 4) aligned directly under the closed hats.',
      },
      {
        kind: 'vr_tip',
        title: '3-Way Unison Punch on 2 & 4',
        body: 'On beats 2 and 4, Kick + Snare + Closed Hi-Hat land simultaneously — that crisp stack is the hallmark of modern Pop.',
      },
    ],
    quiz: [
      {
        id: 'w3_l3_q1',
        question: 'Why is this famous rhythm called "Four on the Floor"?',
        options: [
          'It uses 4 floor toms',
          'The bass drum pedal (on the floor) hits all 4 beats of the measure',
          'The song only lasts 4 seconds',
          'You hold 4 drumsticks',
        ],
        correctIndex: 1,
        explanation: '"Four on the floor" describes playing the bass drum pedal evenly on all four quarter-note beats.',
      },
      {
        id: 'w3_l3_q2',
        question: 'Where do the open hi-hat barks land in a classic Disco beat?',
        options: ['On beats 1, 2, 3, and 4', 'On the "&" upbeats between each kick', 'Only on beat 1', 'Disco never uses open hi-hats'],
        correctIndex: 1,
        explanation: 'Alternating closed kick downbeats with open "&" upbeats creates the iconic "boom-tss-bap-tss" feel.',
      },
    ],
  },

  // ==========================================================================
  // WEEK 4 — ESSENTIAL RUDIMENTS AROUND THE KIT
  // ==========================================================================
  w4_l1: {
    weekTitle: 'Week 4 · Essential Rudiments on the Kit',
    weekGoal: 'Master Single Stroke, Double Stroke, and the signature Paradiddle (R-L-R-R L-R-L-L) around the drums.',
    title: 'Single Stroke & Double Stroke Roll on Snare',
    subtitle: 'Building balanced hands: alternating singles (R-L-R-L) and doubles (R-R-L-L) in sixteenth notes.',
    levelEn: 'Intermediate',
    narrationScript:
      'Welcome to Week Four — your technique lab! Rudiments are the alphabet of every great drummer. Today we alternate two foundational sixteenth-note pillars on the snare: two bars of Single Strokes — right, left, right, left — and two bars of Double Strokes — right, right, left, left. Aim to make your left hand sound just as clear and even as your right!',
    sticking: [
      { count: '1', hand: 'R', piece: 'Snare', accent: true },
      { count: 'e', hand: 'L', piece: 'Snare' },
      { count: '&', hand: 'R', piece: 'Snare' },
      { count: 'a', hand: 'L', piece: 'Snare' },
      { count: '3', hand: 'R', piece: 'R-R (Double)', accent: true },
      { count: 'e', hand: 'R', piece: 'Rebound' },
      { count: '&', hand: 'L', piece: 'L-L (Double)' },
      { count: 'a', hand: 'L', piece: 'Rebound' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Matching Stick Heights',
        body: 'Lift both sticks to the exact same height. On Double Strokes (R-R-L-L), use your back fingers to snap the second bounce at full volume.',
      },
      {
        kind: 'notation',
        title: 'Sixteenth Notes ("1 e & a") — Double Beam',
        body: 'Sixteenth notes last 1/4 of a beat (16 per 4/4 bar) and are grouped in fours using TWO horizontal beams.',
      },
      {
        kind: 'vr_tip',
        title: 'Count Out Loud: "1-e-&-a"',
        body: 'Chant "one-ee-and-uh, two-ee-and-uh" while your kick drum gently taps quarter notes underneath as an anchor.',
      },
    ],
    quiz: [
      {
        id: 'w4_l1_q1',
        question: 'How many sixteenth notes fit inside a single 4/4 measure?',
        options: ['4', '8', '12', '16'],
        correctIndex: 3,
        explanation: 'Each beat splits into 4 sixteenth notes (1-e-&-a), totaling 4 × 4 = 16 notes per measure.',
      },
      {
        id: 'w4_l1_q2',
        question: 'What is the sticking pattern of a Double Stroke Roll?',
        options: ['R L R L', 'R R L L', 'R L R R L R L L', 'R R R L'],
        correctIndex: 1,
        explanation: 'A Double Stroke Roll plays two consecutive strokes per hand: R-R-L-L.',
      },
    ],
  },

  w4_l2: {
    weekTitle: 'Week 4 · Essential Rudiments on the Kit',
    weekGoal: 'Master Single Stroke, Double Stroke, and the signature Paradiddle (R-L-R-R L-R-L-L) around the drums.',
    title: 'The Famous Single Paradiddle (R-L-R-R · L-R-L-L)',
    subtitle: 'The rudiment that inspired the name Paradiddle — transformed into a modern hi-hat & snare groove!',
    levelEn: 'Intermediate',
    narrationScript:
      'This is the signature lesson of our course: the Single Paradiddle, the very rudiment that gave Paradiddle its name! The magic formula is right, left, right, right — left, right, left, left. Because each half ends with a double, the lead hand flips automatically on every beat. Let us split it across the hi-hat and snare with soft ghost notes and crisp accents on two and four!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH + Kick', accent: true },
      { count: 'e', hand: 'L', piece: 'Snare (ghost)' },
      { count: '&', hand: 'R', piece: 'HH' },
      { count: 'a', hand: 'R', piece: 'HH' },
      { count: '2', hand: 'L', piece: 'SNARE ACCENT', accent: true },
      { count: 'e', hand: 'R', piece: 'HH' },
      { count: '&', hand: 'L', piece: 'Snare (ghost)' },
      { count: 'a', hand: 'L', piece: 'Snare (ghost)' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Why Paradiddles Sound So Musical',
        body: 'Ending each 4-note group with a double (R-R or L-L) frees up the opposite hand to land a big accent on any drum or cymbal on the next beat!',
      },
      {
        kind: 'notation',
        title: 'Accents (>) & Ghost Notes ( )',
        body: 'A ">" mark above a note calls for a loud accent, whereas parentheses "(●)" denote ultra-soft ghost notes.',
      },
      {
        kind: 'vr_tip',
        title: 'Dynamic Contrast Is Everything',
        body: 'Keep ghost notes just an inch above the snare head and only raise your stick for the beat 2 and 4 accents — instant pro groove!',
      },
    ],
    quiz: [
      {
        id: 'w4_l2_q1',
        question: 'What is the exact sticking order of a Single Paradiddle?',
        options: [
          'R-L-R-L · R-L-R-L',
          'R-R-L-L · R-R-L-L',
          'R-L-R-R · L-R-L-L',
          'R-L-L-R · L-R-R-L',
        ],
        correctIndex: 2,
        explanation: 'Para (R-L) + diddle (R-R), then mirrored: Para (L-R) + diddle (L-L)!',
      },
      {
        id: 'w4_l2_q2',
        question: 'What does the ">" symbol above a drum note mean?',
        options: [
          'Speed up the tempo',
          'Accent — play that note louder and stronger than surrounding notes',
          'Rest silently',
          'Play the rim only',
        ],
        correctIndex: 1,
        explanation: '">" is the universal accent marking, making that strike pop out clearly above ghost notes.',
      },
    ],
  },

  w4_l3: {
    weekTitle: 'Week 4 · Essential Rudiments on the Kit',
    weekGoal: 'Master Single Stroke, Double Stroke, and the signature Paradiddle (R-L-R-R L-R-L-L) around the drums.',
    title: 'Orchestrating Paradiddles & Flams Around the Toms',
    subtitle: 'Turning snare rudiments into impressive, effortless-looking drum fills across the kit.',
    levelEn: 'Intermediate',
    narrationScript:
      'Rudiments are not just for the practice pad — they are secret weapons for killer fills! In this lesson we move every accent of the Paradiddle onto a different tom — High Tom, Mid Tom, and Floor Tom — while keeping the soft fill-in strokes on the snare. It sounds super intricate to listeners, yet flows effortlessly under your hands!',
    sticking: [
      { count: '1', hand: 'R', piece: 'HIGH TOM', accent: true },
      { count: 'e & a', hand: 'L', piece: 'Snare (L-R-R)' },
      { count: '2', hand: 'L', piece: 'MID TOM', accent: true },
      { count: '3', hand: 'R', piece: 'FLOOR TOM', accent: true },
      { count: '4', hand: 'L', piece: 'TOM → FLOOR', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Orchestrating Accents',
        body: 'Keep the exact Paradiddle sticking underneath and simply aim the accented first note of each beat at a different tom.',
      },
      {
        kind: 'notation',
        title: 'Read Shapes, Not Isolated Dots',
        body: 'When sight-reading fills, group each 4-sixteenth-note beam as a single visual shape rather than decoding one note at a time.',
      },
      {
        kind: 'vr_tip',
        title: 'Stick the Landing on Beat 1',
        body: 'Always resolve your tom orchestration onto Crash + Kick on beat 1 so the musical phrase feels complete.',
      },
    ],
    quiz: [
      {
        id: 'w4_l3_q1',
        question: 'What does it mean to "orchestrate" a rudiment on the drum set?',
        options: [
          'Play alongside a string orchestra',
          'Distribute the sticking and accents of the rudiment across toms, snare, and cymbals',
          'Cut the BPM in half',
          'Play only on the ride cymbal',
        ],
        correctIndex: 1,
        explanation: 'Orchestrating means moving the hands of a snare rudiment around different voices of the full drum kit.',
      },
      {
        id: 'w4_l3_q2',
        question: 'What is a "Flam" in drumming technique?',
        options: [
          'A soft grace note played a split second before the main strike to fatten the sound',
          'A two-beat rest',
          'A double bass pedal roll',
          'Clicking your drumsticks in the air',
        ],
        correctIndex: 0,
        explanation: 'A Flam pairs a low grace note immediately before a louder primary stroke ("flam!"), creating a wide, fat attack.',
      },
    ],
  },

  // ==========================================================================
  // WEEK 5 — SIXTEENTH NOTES & MUSICAL FILLS
  // ==========================================================================
  w5_l1: {
    weekTitle: 'Week 5 · Sixteenth Notes & Musical Fills',
    weekGoal: 'Drive two-handed 16th-note hi-hats, build clean fills, and nail modern Linear Fills (Hands + Kick).',
    title: 'Two-Handed 16th-Note Hi-Hat Groove',
    subtitle: 'Flowing R-L-R-L sixteenths on the hi-hat with your right hand dropping down to the snare on 2 and 4.',
    levelEn: 'Intermediate',
    narrationScript:
      'Welcome to Week Five! Today you will master the classic two-handed sixteenth-note hi-hat groove — alternating right, left, right, left continuously like an engine. Whenever beats two and four arrive, your right hand drops seamlessly onto the snare drum for the backbeat and jumps straight back to the hi-hat. You will hear this groove across Pop, Funk, and Indie hits!',
    sticking: [
      { count: '1 e & a', hand: 'R', piece: 'HH (R-L-R-L) + Kick on 1', accent: true },
      { count: '2', hand: 'R', piece: 'SNARE (Right Hand)', accent: true },
      { count: 'e & a', hand: 'L', piece: 'HH (L-R-L)' },
      { count: '3 e & a', hand: 'R', piece: 'HH + Kick 3 & "&"' },
      { count: '4', hand: 'R', piece: 'SNARE (Right Hand)', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Fluid Hi-Hat ↔ Snare Drop',
        body: 'Never interrupt your alternating R-L-R-L engine — on beats 2 and 4 simply aim the right hand downward onto the center of the snare.',
      },
      {
        kind: 'notation',
        title: 'Double-Beamed 4-Note Groups',
        body: 'Look at the sheet: four crisp groups of double-beamed hi-hat Xs, leaving a neat gap on beats 2 and 4 where your right hand hits the snare.',
      },
      {
        kind: 'vr_tip',
        title: 'Wrists & Fingers Over Big Arms',
        body: 'Small, relaxed wrist strokes save 70% of your stamina and keep sixteenth-note grooves silky smooth.',
      },
    ],
    quiz: [
      {
        id: 'w5_l1_q1',
        question: 'In a standard right-handed two-hand 16th-note groove (R-L-R-L), which hand plays the snare on beats 2 and 4?',
        options: [
          'The right hand (which naturally lands on every numbered beat 1, 2, 3, 4)',
          'The left foot',
          'Both hands simultaneously',
          'The floor tom rim',
        ],
        correctIndex: 0,
        explanation: 'Because R lands on 1, 2, 3, and 4, dropping the right hand onto the snare preserves continuous alternating motion.',
      },
      {
        id: 'w5_l1_q2',
        question: 'What is the main advantage of playing 16th notes with two hands instead of one?',
        options: [
          'It drastically reduces fatigue at medium/fast tempos and creates steady motion',
          'It eliminates the bass drum',
          'It lets you ignore the time signature',
          'It makes the drums lower in pitch',
        ],
        correctIndex: 0,
        explanation: 'Splitting the 16th notes between both hands keeps your wrists relaxed and even at higher tempos.',
      },
    ],
  },

  w5_l2: {
    weekTitle: 'Week 5 · Sixteenth Notes & Musical Fills',
    weekGoal: 'Drive two-handed 16th-note hi-hats, build clean fills, and nail modern Linear Fills (Hands + Kick).',
    title: '1-Beat, 2-Beat & Full-Bar Musical Fills',
    subtitle: 'Exiting the groove and landing back on beat 1 with zero rushing or dragging.',
    levelEn: 'Intermediate',
    narrationScript:
      'One of the biggest traps for developing drummers is rushing during drum fills and landing early on beat one! The cure is knowing the exact length of every fill. Today we play one full bar of groove, then a snappy one-beat fill on beat four, then a two-beat fill, and finally a full-bar tom cascade. Keep your internal clock steady all the way through!',
    sticking: [
      { count: 'Bar 1', hand: 'R+K', piece: 'Clean Groove' },
      { count: 'Bar 2 (B4)', hand: 'R', piece: 'Short Fill: 4 e & a' },
      { count: 'Bar 3 (B3–4)', hand: 'R', piece: 'Mid Fill: 2 Beats' },
      { count: 'Bar 4 (1–4)', hand: 'R', piece: 'Full-Bar Tom Fill!', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Golden Rule of Drum Fills',
        body: 'A simple fill locked in rock-solid time beats a flashy fast fill that knocks the band off the grid every single time.',
      },
      {
        kind: 'notation',
        title: 'Spot Exactly Where the Fill Starts',
        body: 'Watch the hi-hat line on the sheet: the exact beat where the Xs stop (beat 4 on bar 2; beat 3 on bar 3) is your launch point!',
      },
      {
        kind: 'vr_tip',
        title: 'Turn the Metronome ON',
        body: 'Practice with the metronome enabled so you hear whether your final tom hit lands squarely into beat 1.',
      },
    ],
    quiz: [
      {
        id: 'w5_l2_q1',
        question: 'If a sixteenth-note fill occupies only beat 4 of a 4/4 measure, how many notes are in that fill?',
        options: ['2 notes', '4 notes', '8 notes', '16 notes'],
        correctIndex: 1,
        explanation: 'A single beat divided into sixteenths (4-e-&-a) holds exactly 4 notes.',
      },
      {
        id: 'w5_l2_q2',
        question: 'What is the most common timing mistake drummers make during a drum fill?',
        options: [
          'Rushing the tempo during the fill and arriving early on beat 1',
          'Hitting the center of the drum',
          'Crashing on beat 1 afterwards',
          'Keeping relaxed wrists',
        ],
        correctIndex: 0,
        explanation: 'Adrenaline makes players rush fills; keeping an audible or mental subdivision prevents rushing.',
      },
    ],
  },

  w5_l3: {
    weekTitle: 'Week 5 · Sixteenth Notes & Musical Fills',
    weekGoal: 'Drive two-handed 16th-note hi-hats, build clean fills, and nail modern Linear Fills (Hands + Kick).',
    title: 'Modern Linear Fill (R - L - Kick - Kick)',
    subtitle: 'The secret behind Gospel Chops, modern rock, and prog drumming: no two limbs strike at once!',
    levelEn: 'Intermediate',
    narrationScript:
      'Want a technique that makes jaws drop the instant you play it? Welcome to linear drumming! In a linear phrase, no two limbs ever hit at the same time — your hands and bass drum interlock like precision gears. We will run the classic four-note grouping: right hand, left hand, kick, kick — weaving across snare and toms. It sounds blazingly fast and crystal clear!',
    sticking: [
      { count: '1', hand: 'R', piece: 'Snare', accent: true },
      { count: 'e', hand: 'L', piece: 'High Tom' },
      { count: '&', hand: 'KICK', piece: 'Kick' },
      { count: 'a', hand: 'KICK', piece: 'Kick' },
      { count: '2', hand: 'R', piece: 'Mid Tom', accent: true },
      { count: 'e', hand: 'L', piece: 'Floor Tom' },
      { count: '&', hand: 'KICK', piece: 'Kick' },
      { count: 'a', hand: 'KICK', piece: 'Kick' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Zero-Overlap Articulation',
        body: 'Because hands and feet never overlap in a linear fill, every drum rings out with surgical clarity even at high tempos.',
      },
      {
        kind: 'notation',
        title: 'Staircase Visual Pattern',
        body: 'On the sheet music, linear fills form a clean visual staircase: two upper notes (toms/snare) followed by two bottom notes (kick).',
      },
      {
        kind: 'vr_tip',
        title: 'Start Clean at 0.75×',
        body: 'Drill this slowly at 0.75× first, focusing on clean space between the left hand ("e") and the first kick ("&").',
      },
    ],
    quiz: [
      {
        id: 'w5_l3_q1',
        question: 'What defines a "linear" drum groove or fill?',
        options: [
          'Every note stays on a single line of the staff',
          'No two limbs (hands or feet) strike at the exact same moment',
          'Only using the bass drum',
          'Playing without a metronome',
        ],
        correctIndex: 1,
        explanation: 'In linear drumming, only one voice plays on each subdivision, creating ultra-crisp separation.',
      },
      {
        id: 'w5_l3_q2',
        question: 'In the 16th-note linear block R-L-K-K, on which subdivisions does the kick drum land?',
        options: ['1 and "e"', '"&" and "a"', 'Only on 1', 'All four subdivisions'],
        correctIndex: 1,
        explanation: 'Hands take "1" and "e", while the bass drum answers on "&" and "a".',
      },
    ],
  },

  // ==========================================================================
  // WEEK 6 — STYLES: FUNK, SHUFFLE/BLUES & BOSSA NOVA
  // ==========================================================================
  w6_l1: {
    weekTitle: 'Week 6 · Styles: Funk, Shuffle & Bossa Nova',
    weekGoal: 'Speak the musical language of 3 essential genres: Ghost-Note Funk, Triplet Blues Shuffle, and Brazilian Bossa Nova.',
    title: 'Funk Pocket with Snare Ghost Notes',
    subtitle: 'Unlocking the infectious groove of James Brown, Red Hot Chili Peppers, and Jamiroquai.',
    levelEn: 'Intermediate',
    narrationScript:
      'Welcome to Week Six — time to build real musical versatility across iconic styles! We kick off with Funk, where the secret magic lives in your left-hand dynamics. Between your bold snare backbeats on two and four, weave feather-light ghost notes on the "uh" and "ee" subdivisions. Remember: ghost notes are whispered taps barely an inch off the head!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'HH + Kick', accent: true },
      { count: '2', hand: 'R+L', piece: 'HH + SNARE', accent: true },
      { count: '2 a', hand: 'L', piece: 'ghost snare' },
      { count: '3 e', hand: 'L', piece: 'ghost snare' },
      { count: '3 &', hand: 'R+K', piece: 'HH + Kick' },
      { count: '4', hand: 'R+L', piece: 'HH + SNARE', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: '10-to-1 Stick Height Contrast',
        body: 'Raise the stick ~10 inches for your beat 2 and 4 snare cracks, and barely 1 inch for ghost notes — that wide dynamic gap creates an irresistible pocket.',
      },
      {
        kind: 'notation',
        title: 'Syncopated Snare Sixteenths',
        body: 'Look at the inner offbeats ("a" of 2 and "e" of 3) on the snare space — those quiet taps glue the kick and backbeat together.',
      },
      {
        kind: 'vr_tip',
        title: 'Syncopated Kick Conversation',
        body: 'Notice how the kick on "1 a" and "3 &" dances around the snare instead of marching straight — that is real Funk feel.',
      },
    ],
    quiz: [
      {
        id: 'w6_l1_q1',
        question: 'What defines "Ghost Notes" in a Funk drum groove?',
        options: [
          'Strokes played at maximum possible volume',
          'Ultra-soft snare taps that add groove and shimmer between loud backbeats',
          'Accents always played on the crash cymbal',
          'Removing beats 2 and 4 completely',
        ],
        correctIndex: 1,
        explanation: 'Ghost notes are subtle snare whispers that create rich rhythmic texture without competing with the main backbeat.',
      },
      {
        id: 'w6_l1_q2',
        question: 'What does "syncopation" mean in music?',
        options: [
          'Playing only on beat 1',
          'Emphasizing offbeats or weak subdivisions ("e", "&", "a") for rhythmic lift',
          'Playing without drumsticks',
          'Ending a song abruptly',
        ],
        correctIndex: 1,
        explanation: 'Syncopation highlights unexpected offbeat subdivisions, generating energy, groove, and forward momentum.',
      },
    ],
  },

  w6_l2: {
    weekTitle: 'Week 6 · Styles: Funk, Shuffle & Bossa Nova',
    weekGoal: 'Speak the musical language of 3 essential genres: Ghost-Note Funk, Triplet Blues Shuffle, and Brazilian Bossa Nova.',
    title: 'Blues Shuffle & Triplet Feel',
    subtitle: 'Stepping out of straight eighths into the swinging bounce of Blues, Jazz, and Classic Rock.',
    levelEn: 'Advanced',
    narrationScript:
      'So far every beat was divided into straight twos or fours. Now open your ears to the swinging world of triplets! Each beat splits into three even pulses: one-trip-let, two-trip-let, three-trip-let, four-trip-let. In a classic Blues Shuffle, your ride plays the first and third note of every triplet, skipping the middle for that irresistible bouncing swing feel!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'Ride + Kick', accent: true },
      { count: 'trip', hand: '—', piece: '(rest)' },
      { count: 'let', hand: 'R', piece: 'Ride (swing)' },
      { count: '2', hand: 'R+L', piece: 'Ride + Snare', accent: true },
      { count: 'trip', hand: '—', piece: '(rest)' },
      { count: 'let', hand: 'R', piece: 'Ride (swing)' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Internalize the Triplet ("1-trip-let")',
        body: 'Never flatten a Shuffle into straight eighths! Feel the rolling 1-2-3 gallop underneath every beat, striking cleanly on 1 and 3.',
      },
      {
        kind: 'notation',
        title: 'Triplet Brackets ("3" Over the Group)',
        body: 'A small "3" written over a beamed group marks triplets — squeezing 3 even notes into the space of 2.',
      },
      {
        kind: 'vr_tip',
        title: 'Gateway to Jazz & Half-Time Shuffles',
        body: 'Mastering the Ride Shuffle immediately opens the door to Blues, Swing Jazz, 70s Rock, and iconic shuffles like Rosanna!',
      },
    ],
    quiz: [
      {
        id: 'w6_l2_q1',
        question: 'How many equal subdivisions make up a single beat in triplet feel?',
        options: ['2 subdivisions', '3 subdivisions', '4 subdivisions', '5 subdivisions'],
        correctIndex: 1,
        explanation: 'Triplets divide each quarter-note beat into 3 equal pulses (1-trip-let).',
      },
      {
        id: 'w6_l2_q2',
        question: 'In a traditional Shuffle pattern, which notes of the triplet (1 - 2 - 3) does the cymbal play?',
        options: ['1st and 2nd', '1st and 3rd (skipping the middle pulse)', 'Only the 2nd', 'All 3 equally loud'],
        correctIndex: 1,
        explanation: 'Playing the 1st and 3rd triplet partials creates the iconic long-short swinging bounce.',
      },
    ],
  },

  w6_l3: {
    weekTitle: 'Week 6 · Styles: Funk, Shuffle & Bossa Nova',
    weekGoal: 'Speak the musical language of 3 essential genres: Ghost-Note Funk, Triplet Blues Shuffle, and Brazilian Bossa Nova.',
    title: 'Bossa Nova & Brazilian Groove (Clave + Surdo Kick)',
    subtitle: 'Four-way finesse: the samba surdo kick ostinato paired with the iconic 2-bar Bossa Nova clave.',
    levelEn: 'Advanced',
    narrationScript:
      'Every versatile drummer needs the magic of Brazilian rhythm in their hands: welcome to Bossa Nova! Here your independence levels up beautifully. Your kick drum plays the warm two-note pulse of a Rio samba surdo, your right hand glides softly in eighth notes on the hi-hat, and your left hand traces the famous two-bar Bossa Nova clave. Play light, smooth, and relaxed!',
    sticking: [
      { count: '1 &', hand: 'R+K', piece: 'HH + Kick + Clave on 1', accent: true },
      { count: '2 &', hand: 'L', piece: 'Clave on "2 &" + Kick', accent: true },
      { count: '3', hand: 'R+K', piece: 'Kick on 3' },
      { count: '4', hand: 'L', piece: 'Clave on 4 + Kick "&"', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Warm Two-Note Surdo Kick Ostinato',
        body: 'The bass drum plays 1, then pairs "& of 2 → 3" and "& of 4 → 1", creating the hypnotic heartbeat of Samba and Bossa Nova.',
      },
      {
        kind: 'notation',
        title: '2-Bar Asymmetric Clave Phrase',
        body: 'The Bossa Nova clave spans 2 full measures (3 attacks in bar one followed by 2 attacks in bar two) before repeating.',
      },
      {
        kind: 'vr_tip',
        title: 'Feather-Light Touch (Piano Dynamics)',
        body: 'In Bossa Nova, less is more — play with warm acoustic control as if accompanying a jazz trio in an intimate Rio club.',
      },
    ],
    quiz: [
      {
        id: 'w6_l3_q1',
        question: 'Which Brazilian percussion drum does the bass drum imitate in Samba and Bossa Nova?',
        options: ['Triangle', 'Surdo (low marching bass drum)', 'Cuíca', 'Shaker'],
        correctIndex: 1,
        explanation: 'The classic dotted-quarter / eighth kick ostinato directly adapts the Rio samba surdo drum to the drum set.',
      },
      {
        id: 'w6_l3_q2',
        question: 'How many 4/4 measures make one complete cycle of the Bossa Nova clave?',
        options: ['Half a measure', '1 measure', '2 measures (3-2 pattern)', '8 measures'],
        correctIndex: 2,
        explanation: 'The Bossa Nova clave is a 2-bar phrase with 3 syncopated hits in bar 1 and 2 in bar 2.',
      },
    ],
  },

  // ==========================================================================
  // WEEK 7 — SPEED, SYNCOPATED KICK & ROCK/METAL
  // ==========================================================================
  w7_l1: {
    weekTitle: 'Week 7 · Speed, Kick Control & Rock/Metal',
    weekGoal: 'Build stamina and precision at high tempos with Ride Bell accents, Metal gallops, and Half-Time breakdowns.',
    title: 'Hard Rock & Ride Bell with Syncopated Kick',
    subtitle: 'Cutting through distorted guitars with bright Ride Bell hits and punchy sixteenth-note kicks.',
    levelEn: 'Advanced',
    narrationScript:
      'Welcome to Week Seven — Advanced level! Today we crank up the tempo and step onto the arena stage with Hard Rock. Strike the center bell of your Ride cymbal so it slices cleanly through heavy guitars, while your kick drum pops on the "uh" of two right into beat three. Keep that snare backbeat explosive on two and four!',
    sticking: [
      { count: '1 &', hand: 'R+K', piece: 'Bell + Kick', accent: true },
      { count: '2', hand: 'R+L', piece: 'Bell + SNARE', accent: true },
      { count: '2 a', hand: 'KICK', piece: 'Syncopated Kick' },
      { count: '3 &', hand: 'R+K', piece: 'Bell + Double Kick' },
      { count: '4', hand: 'R+L', piece: 'Bell + SNARE', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Use the Stick Shoulder on the Bell',
        body: 'Strike the raised center cup of the Ride with the thick shoulder of the stick for maximum ping and projection.',
      },
      {
        kind: 'notation',
        title: 'Diamond Noteheads (◇) for Ride Bell',
        body: 'Advanced drum charts use a diamond notehead on the 5th line to signal the bright Ride Bell separately from the bow.',
      },
      {
        kind: 'vr_tip',
        title: 'K Key for Ride Bell in Studio 3D',
        body: 'On keyboard, J plays the Ride bow and K strikes the Ride Bell!',
      },
    ],
    quiz: [
      {
        id: 'w7_l1_q1',
        question: 'Why do Rock and Metal drummers switch to the Ride Bell during heavy sections?',
        options: [
          'It sounds lower than the kick drum',
          'Its bright, cutting metallic ping slices cleanly through heavy guitars',
          'It replaces the snare drum',
          'It only works under 60 BPM',
        ],
        correctIndex: 1,
        explanation: 'The thick center bell concentrates high-frequency attack so the pulse stays razor-sharp in loud mixes.',
      },
      {
        id: 'w7_l1_q2',
        question: 'In this Hard Rock groove, which sixteenth-note kick anticipates beat 3?',
        options: ['The "a" of beat 2', 'Beat 4', 'The "e" of beat 1', 'None'],
        correctIndex: 0,
        explanation: 'Dropping a kick on the "a" of 2 creates a fierce syncopated push right into beat 3.',
      },
    ],
  },

  w7_l2: {
    weekTitle: 'Week 7 · Speed, Kick Control & Rock/Metal',
    weekGoal: 'Build stamina and precision at high tempos with Ride Bell accents, Metal gallops, and Half-Time breakdowns.',
    title: 'Heavy Metal Gallop & Controlled Double-Kick',
    subtitle: 'The legendary Iron Maiden / Metallica gallop ("1 — & a") paired with alternating dual crashes.',
    levelEn: 'Advanced',
    narrationScript:
      'Take a deep breath — we are stepping straight into Heavy Metal! The classic metal gallop pairs one eighth note with two quick sixteenth notes on the bass drum: boom, ba-boom, boom, ba-boom. While your kick drives relentlessly underneath, hold steady open hi-hats and alternate your left and right crashes on beat one. Remember: staying relaxed is the true key to speed!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'Crash + Kick', accent: true },
      { count: '& a', hand: 'KICK', piece: 'Gallop (K-K)' },
      { count: '2', hand: 'R+L', piece: 'Cymbal + SNARE', accent: true },
      { count: '3', hand: 'R+K', piece: 'Cymbal + Kick' },
      { count: '& a', hand: 'KICK', piece: 'Gallop (K-K)' },
      { count: '4', hand: 'R+L', piece: 'Cymbal + SNARE', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Slide Technique or Double Pedal',
        body: 'On a single pedal use the smooth slide or heel-toe motion; on a double pedal alternate R-L-R keeping volume even across both feet.',
      },
      {
        kind: 'notation',
        title: 'The Gallop Figure (1 Eighth + 2 Sixteenths)',
        body: 'Recognizing the "1 — & a" beamed shape instantly makes reading Heavy Metal and Punk charts dramatically easier.',
      },
      {
        kind: 'vr_tip',
        title: 'Alternate Left & Right Crashes',
        body: 'Alternating Crash 1 (Q) and Crash 2 (U) every bar balances fatigue and delivers massive stereo energy!',
      },
    ],
    quiz: [
      {
        id: 'w7_l2_q1',
        question: 'Which rhythmic values combine to form one beat of a Heavy Metal gallop ("1 — & a")?',
        options: [
          '1 eighth note + 2 sixteenth notes',
          '4 quarter notes',
          '2 half notes',
          '1 whole rest',
        ],
        correctIndex: 0,
        explanation: 'Half a beat (eighth) plus two quarters of a beat (sixteenths) equals 1 full beat with the classic galloping rhythm.',
      },
      {
        id: 'w7_l2_q2',
        question: 'What is the true secret to playing fast bass drum patterns without burning out?',
        options: [
          'Tensing your entire leg as hard as possible',
          'Keeping ankles relaxed and harnessing natural rebound as you build tempo',
          'Holding your breath',
          'Hitting the snare twice as hard',
        ],
        correctIndex: 1,
        explanation: 'Tension acts like a brake — relaxed control and rebound unlock genuine speed and endurance.',
      },
    ],
  },

  w7_l3: {
    weekTitle: 'Week 7 · Speed, Kick Control & Rock/Metal',
    weekGoal: 'Build stamina and precision at high tempos with Ride Bell accents, Metal gallops, and Half-Time breakdowns.',
    title: 'Half-Time Breakdown & Arena Tom Explosion',
    subtitle: 'Cutting the perceived feel in half (massive snare on beat 3) into a 16th-note linear fill.',
    levelEn: 'Advanced',
    narrationScript:
      'To crown Week Seven, let us unleash one of the most dramatic tools in live drumming: the Half-Time Breakdown! Even at a blistering 132 BPM, we drop a thunderous single snare exclusively on beat three so the whole arena feels like it shifted into epic slow motion — then explode into a full sixteenth-note fill on bar four. Bring the thunder!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'Crash + Kick', accent: true },
      { count: '2', hand: 'R', piece: 'Open HH / Crash' },
      { count: '3', hand: 'R+L', piece: 'HALF-TIME SNARE!', accent: true },
      { count: '4', hand: 'R+K', piece: 'Kick Pickup' },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Half-Time Illusion',
        body: 'Shifting the snare from beats 2 & 4 onto beat 3 alone cuts the perceived groove tempo in half without ever changing the click BPM!',
      },
      {
        kind: 'notation',
        title: 'Spotting Breakdowns on Sheet Music',
        body: 'Half-time leaps off the page visually: a single bold snare right in the center of each measure framed by punchy syncopated kicks.',
      },
      {
        kind: 'vr_tip',
        title: 'Monumental Precision on Beat 3',
        body: 'With fewer snare strikes per bar, every beat-3 hit carries huge weight — land it squarely in the dead center of the pulse!',
      },
    ],
    quiz: [
      {
        id: 'w7_l3_q1',
        question: 'In a 4/4 Half-Time breakdown, which beat normally carries the main heavy snare?',
        options: ['Beats 2 and 4', 'Beat 3 only', 'Beat 1 only', 'All 4 beats'],
        correctIndex: 1,
        explanation: 'Placing the backbeat solely on beat 3 halves the perceived tempo feel while keeping the underlying grid intact.',
      },
      {
        id: 'w7_l3_q2',
        question: 'Does the metronome BPM have to drop by half to play a Half-Time section?',
        options: [
          'Yes, it must drop by half',
          'No — the BPM stays identical, only the snare placement changes',
          'Yes, it doubles',
          'Metronomes cannot be used in Half-Time',
        ],
        correctIndex: 1,
        explanation: 'Keeping the BPM constant lets the band snap right back into full-speed choruses seamlessly.',
      },
    ],
  },

  // ==========================================================================
  // WEEK 8 — FULL REPERTOIRE & EXPERT FINAL EXAM
  // ==========================================================================
  w8_l1: {
    weekTitle: 'Week 8 · Full Repertoire & Expert Final Exam',
    weekGoal: 'Combine sight-reading, dynamic control, polyrhythms, and stage-ready fills at full Expert level!',
    title: 'Sight-Reading a Complete Studio Arrangement',
    subtitle: 'Navigating a full 8-bar chart: tight Verse, building Pre-Chorus, explosive Chorus & Linear Fill.',
    levelEn: 'Expert',
    narrationScript:
      'You made it to Week Eight — Expert level! Now it is time to think like a session drummer sight-reading a full studio chart. Over these eight bars you will weave through a controlled hi-hat verse, a rising pre-chorus build, a roaring Ride-Bell chorus with dual crashes, and a slick linear fill to close it out. Open the sheet music, breathe, and own the track!',
    sticking: [
      { count: 'Bars 1–2', hand: 'R+K', piece: 'Verse: Funk-Rock HH' },
      { count: 'Bars 3–4', hand: 'R+L', piece: 'Pre-Chorus Build + Tom Fill' },
      { count: 'Bars 5–7', hand: 'R+K', piece: 'Chorus: Ride Bell + Crashes', accent: true },
      { count: 'Bar 8', hand: 'R', piece: 'Expert Linear Finale!', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Dynamic Storytelling',
        body: 'Great session drummers tell a story: stay restrained in the verse, build tension in the pre-chorus, and unleash full power in the chorus.',
      },
      {
        kind: 'notation',
        title: 'Look-Ahead Sight-Reading',
        body: 'Keep your eyes 1 to 2 beats ahead of where your hands are currently playing — that single skill unlocks fluent sight-reading.',
      },
      {
        kind: 'vr_tip',
        title: 'Anticipate Section Transitions',
        body: 'Focus closely on the bar-4 buildup into the chorus and the bar-8 linear turnaround.',
      },
    ],
    quiz: [
      {
        id: 'w8_l1_q1',
        question: 'What is the single most effective habit for fluent sight-reading on drum charts?',
        options: [
          'Staring at the note you already hit',
          'Keeping your eyes 1 to 2 beats ahead of what your hands are playing right now',
          'Closing your eyes during fills',
          'Ignoring bar lines',
        ],
        correctIndex: 1,
        explanation: 'Reading ahead gives your brain precious milliseconds to prepare upcoming cymbal switches and tom fills.',
      },
      {
        id: 'w8_l1_q2',
        question: 'How does a drummer create an exciting crescendo entering a chorus?',
        options: [
          'Fading out to silence',
          'Gradually increasing stroke intensity on snare/toms and opening into Crash + Ride',
          'Stopping the bass drum completely',
          'Dropping the sticks',
        ],
        correctIndex: 1,
        explanation: 'Building dynamic volume into bright, sustaining cymbals creates an undeniable chorus lift.',
      },
    ],
  },

  w8_l2: {
    weekTitle: 'Week 8 · Full Repertoire & Expert Final Exam',
    weekGoal: 'Combine sight-reading, dynamic control, polyrhythms, and stage-ready fills at full Expert level!',
    title: 'Progressive Polyrhythmic Groove (3-over-4 Accents)',
    subtitle: 'Shifting 3-sixteenth-note accents over a steady 4/4 grid while anchoring the snare on 2 and 4.',
    levelEn: 'Expert',
    narrationScript:
      'Penultimate lesson of the journey! Let us unlock a signature progressive drumming concept: grouping accents in threes inside a four-four measure. Your Ride Bell and kick weave a hypnotic shifting melody every three sixteenth notes, while your left hand anchors the rock-solid snare on beats two and four so the groove stays heavy and danceable. Master this and your rhythmic command will soar!',
    sticking: [
      { count: '1', hand: 'R+K', piece: 'Accent #1 (0)', accent: true },
      { count: '1 a', hand: 'R+K', piece: 'Accent #2 (+3)', accent: true },
      { count: '2', hand: 'L', piece: 'ANCHOR SNARE', accent: true },
      { count: '2 &', hand: 'R+K', piece: 'Accent #3 (+6)', accent: true },
      { count: '3 e', hand: 'R+K', piece: 'Accent #4 (+9)', accent: true },
      { count: '4', hand: 'L', piece: 'ANCHOR SNARE', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'The Backbeat Anchor Trick',
        body: 'Keeping beats 2 and 4 locked on the snare lets listeners nod their heads effortlessly even while your kick and bell play hypnotic odd groupings!',
      },
      {
        kind: 'notation',
        title: '3+3+3+3+4 Math (= 16 Sixteenths)',
        body: 'Four groups of 3 sixteenths equal 12, plus a 4-note turnaround completes all 16 sixteenths of a 4/4 measure cleanly.',
      },
      {
        kind: 'vr_tip',
        title: 'Visualize the Shift in the Sheet Tab',
        body: 'Switch to the PAS Sheet tab to watch the Ride Bell and Kick accents step across the beams every 3 sixteenths!',
      },
    ],
    quiz: [
      {
        id: 'w8_l2_q1',
        question: 'Adding the sixteenth-note grouping 3 + 3 + 3 + 3 + 4 equals how many total subdivisions?',
        options: ['12', '14', '16 (exactly one 4/4 bar)', '20'],
        correctIndex: 2,
        explanation: '3+3+3+3+4 = 16 sixteenth notes, resolving cleanly back to beat 1 every single measure.',
      },
      {
        id: 'w8_l2_q2',
        question: 'Why does anchoring the snare on beats 2 and 4 work so well in progressive grooves?',
        options: [
          'It keeps a clear 4/4 pulse for the band and audience while the kick/cymbal shift',
          'It stops the kick drum from ringing',
          'It converts the song to a waltz',
          'It has no musical purpose',
        ],
        correctIndex: 0,
        explanation: 'The steady backbeat serves as a rhythmic lighthouse so odd groupings groove hard instead of feeling lost.',
      },
    ],
  },

  w8_l3: {
    weekTitle: 'Week 8 · Full Repertoire & Expert Final Exam',
    weekGoal: 'Combine sight-reading, dynamic control, polyrhythms, and stage-ready fills at full Expert level!',
    title: 'Expert Final Exam: Full Paradiddle Showcase Solo',
    subtitle: 'The ultimate test: Hard Rock, Ghost-Note Funk, Metal Gallop, Orchestrated Paradiddles & Arena Finale!',
    levelEn: 'Expert',
    narrationScript:
      'The moment of truth has arrived: your Paradiddle Studio Expert Final Exam! Over eight weeks you journeyed from your very first pulse to sight-reading PAS sheet music, rudiments, ghost notes, global styles, and linear fills. Now unleash everything on stage in an eight-bar showcase at 136 BPM. Lock in, earn all three stars, and claim your title as a Drum Legend!',
    sticking: [
      { count: 'Bars 1–2', hand: 'R+K', piece: 'Arena Rock Opener (Bell)', accent: true },
      { count: 'Bars 3–4', hand: 'R+L', piece: 'Syncopated Ghost Funk' },
      { count: 'Bars 5–6', hand: 'KICK', piece: 'Metal Gallop + Dual Crash', accent: true },
      { count: 'Bars 7–8', hand: 'R', piece: 'Linear Solo + Grand Finale!', accent: true },
    ],
    theoryCards: [
      {
        kind: 'technique',
        title: 'Full-Kit Mastery at 136 BPM',
        body: 'Breathe steadily, drop your shoulders, and trust the muscle memory you built across all eight weeks!',
      },
      {
        kind: 'notation',
        title: 'Complete Live Show Chart',
        body: 'Every concept from the entire curriculum converges here: X-heads, Ride Bell, Ghost Notes, Gallops, and Linear Tom Chops.',
      },
      {
        kind: 'vr_tip',
        title: 'Ready for Expert Songs & Live Multiplayer!',
        body: 'Once you conquer the Final Exam, take on Expert community charts, join live Multiplayer battles, and craft your own songs in Studio 3D!',
      },
    ],
    quiz: [
      {
        id: 'w8_l3_q1',
        question: 'Combining dynamics, PAS sheet reading, and solid timing, what is the hallmark of an Expert drummer?',
        options: [
          'Playing at maximum volume from start to finish',
          'Serving the song with rock-solid time, musical dynamics, and clean technical command',
          'Ignoring every other band member',
          'Never practicing with a metronome',
        ],
        correctIndex: 1,
        explanation: 'True mastery puts technique, groove, and musical sensitivity to work making the entire song shine.',
      },
      {
        id: 'w8_l3_q2',
        question: 'At 120 BPM in 4/4 time, how many seconds does one complete measure last?',
        options: ['1 second', '2 seconds', '4 seconds', '8 seconds'],
        correctIndex: 1,
        explanation: '120 BPM equals 2 beats per second (0.5s each); 4 beats × 0.5s = exactly 2.0 seconds per bar!',
      },
    ],
  },
};

export function getLocalizedLesson(lesson: CourseLesson, lang: CourseLang): CourseLesson & { levelLabel: string } {
  if (lang === 'pt') {
    return { ...lesson, levelLabel: lesson.level };
  }
  const ov = COURSE_LESSONS_EN[lesson.id];
  if (!ov) {
    return { ...lesson, levelLabel: COURSE_LEVEL_EN[lesson.level] || lesson.level };
  }
  return {
    ...lesson,
    weekTitle: ov.weekTitle,
    weekGoal: ov.weekGoal,
    title: ov.title,
    subtitle: ov.subtitle,
    narrationScript: ov.narrationScript,
    audioUrl: getCourseStorageUrl(`course/audio/en/${lesson.id}.mp3`),
    sticking: ov.sticking as CourseLesson['sticking'],
    theoryCards: ov.theoryCards,
    quiz: ov.quiz,
    levelLabel: ov.levelEn,
  };
}
