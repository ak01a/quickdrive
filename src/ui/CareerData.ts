/**
 * Expanded Voiced Story Career Campaign — "MIDNIGHT SYNDICATE: HIGHWAY ZERO"
 * 10 Narrative Chapters, 10 Voiced Characters, 41 Cutscene Beats & 40 Progressive Missions
 * spanning ALL 12 Creative Worlds (balancing 40% high-speed straightaways & 60% technical curves).
 */

import { type BiomeId } from '../world/BiomeThemes.js';
import { type TrafficIntensityPreset } from '../world/TrackCatalog.js';

export type CharacterAvatarId =
  | 'kenji'
  | 'reina'
  | 'sora'
  | 'ryosuke'
  | 'nova'
  | 'viktor'
  | 'elena'
  | 'cipher'
  | 'kuro'
  | 'driver';

export interface CareerMission {
  id: number;
  chapterIndex: number;
  missionInChapter: number;
  title: string;
  speaker: string;
  voiceId: CharacterAvatarId;
  briefing: string;
  launchVoiceLine: string;
  trackId: number;
  trafficIntensity: TrafficIntensityPreset;
  targetTimeSec: number;
  baseRewardCash: number;
  firstClearBonusCash: number;
  unlocksBiome: BiomeId;
}

export interface CutsceneBeat {
  speaker: string;
  role: string;
  avatarId: CharacterAvatarId;
  accentHex: string;
  shot: 'wide' | 'focus' | 'clash';
  pitchHz: number;
  text: string;
}

export interface CareerChapter {
  index: number;
  title: string;
  subtitle: string;
  characterName: string;
  characterRole: string;
  characterBadge: string;
  avatarId: CharacterAvatarId;
  accentHex: string;
  storyIntro: string;
  cutsceneBeats: readonly CutsceneBeat[];
}

export const CAREER_CHAPTERS: readonly CareerChapter[] = [
  {
    index: 0,
    title: 'CHAPTER I · GHOST OF HARUNA',
    subtitle: 'Prove your craft in a borrowed 150 km/h AE86 across blossom straights & mountain hairpins',
    characterName: 'Kenji Takahashi',
    characterRole: 'Retired Touge Mechanic & Mentor',
    characterBadge: '🔧 KENJI',
    avatarId: 'kenji',
    accentHex: '#ff7eb6',
    storyIntro:
      'After Kuro’s Midnight Syndicate forced you off the rain-slicked Bayshore ramp and seized your coupe, retired mechanic Kenji pulls the tarp off a panda-white AE86 Trueno in his Mt. Haruna garage. "She only tops out at 150 km/h stock," Kenji grins, tossing you the keys, "but master momentum on the blossom straightaways and mountain hairpins alike, stack near-miss yen, and we will build a machine worthy of taking back the highway."',
    cutsceneBeats: [
      {
        speaker: 'KENJI TAKAHASHI',
        role: 'Retired Touge Mechanic · Mt. Haruna Garage',
        avatarId: 'kenji',
        accentHex: '#ff7eb6',
        shot: 'wide',
        pitchHz: 410,
        text: 'Easy, kid — you are lucky my tow truck found you on that rain-soaked Bayshore ramp after Kuro’s Midnight Syndicate slammed you into the guardrail.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Exiled Street Racer · Hungry for Payback',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Kuro’s enforcers took my car and locked down every expressway sector from Tokyo to the orbital launchpad. Tell me there is still something with an engine under that tarp, Kenji.',
      },
      {
        speaker: 'KENJI TAKAHASHI',
        role: 'Retired Touge Mechanic · Mt. Haruna Garage',
        avatarId: 'kenji',
        accentHex: '#ff7eb6',
        shot: 'focus',
        pitchHz: 418,
        text: 'My personal panda-white AE86 Trueno. Four cylinders, five gears, 150 km/h flat out — so every single lane change and slipstream counts.',
      },
      {
        speaker: 'KENJI TAKAHASHI',
        role: 'Retired Touge Mechanic · Mt. Haruna Garage',
        avatarId: 'kenji',
        accentHex: '#ff7eb6',
        shot: 'clash',
        pitchHz: 425,
        text: 'Start on the straight Sakura Foothills, conquer the Akina downhill hairpins, and earn enough cash to catch Tokyo’s attention. Let’s build a legend!',
      },
    ],
  },
  {
    index: 1,
    title: 'CHAPTER II · WANGAN MIDNIGHT',
    subtitle: 'Storm Tokyo’s elevated Shuto Expressway & unlock turbo coupes and 600cc superbikes',
    characterName: 'Reina "Bayshore" Sato',
    characterRole: 'Wangan C1 Midnight Scout',
    characterBadge: '🌃 REINA',
    avatarId: 'reina',
    accentHex: '#00f5d4',
    storyIntro:
      'Rumors of a fearless white hatchback echo down from Mt. Haruna to Tokyo’s elevated Shuto Expressway. Reina meets you under the glowing green Wangan sign gantries: "Mountain passes are one thing, rookie. Out here on the Bayshore straightaways and C1 loops, traffic changes lanes at midnight speed. Beat my expressway couriers and the underground dealership is yours."',
    cutsceneBeats: [
      {
        speaker: 'REINA "BAYSHORE" SATO',
        role: 'Wangan C1 Midnight Scout · Daikoku PA',
        avatarId: 'reina',
        accentHex: '#00f5d4',
        shot: 'wide',
        pitchHz: 630,
        text: 'So the whispers from Mount Haruna are real — somebody actually beat Kenji’s downhill benchmark in an old naturally aspirated four-banger.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Rising Touge Challenger',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'I am not staying in the foothills, Reina. Tell me how to reach Kuro’s inner-ring lieutenants.',
      },
      {
        speaker: 'REINA "BAYSHORE" SATO',
        role: 'Wangan C1 Midnight Scout · Daikoku PA',
        avatarId: 'reina',
        accentHex: '#00f5d4',
        shot: 'focus',
        pitchHz: 638,
        text: 'First you survive the Wangan. Bayshore Midnight is a pure flat-out straightaway, while the C1 Inner Ring throws blind viaduct curves in heavy rush hour.',
      },
      {
        speaker: 'REINA "BAYSHORE" SATO',
        role: 'Wangan C1 Midnight Scout · Daikoku PA',
        avatarId: 'reina',
        accentHex: '#00f5d4',
        shot: 'clash',
        pitchHz: 648,
        text: 'Bolt on a turbo upgrade or pick up an S15 coupe in the Dealership. Outrun my Tokyo couriers and I will smuggle you past the Syndicate blockade!',
      },
    ],
  },
  {
    index: 2,
    title: 'CHAPTER III · REDWOOD VALKYRIE',
    subtitle: 'Thread 55-meter giant sequoias & master superbike counter-steering on the Pacific Skywalk',
    characterName: 'Sora "Valkyrie" Aoi',
    characterRole: 'Ex-MotoGP Prodigy & Skywalk Outrider',
    characterBadge: '🏍 SORA',
    avatarId: 'sora',
    accentHex: '#52b788',
    storyIntro:
      'To slip past Syndicate highway checkpoints outside Tokyo, Reina connects you with ex-MotoGP prodigy Sora Aoi high on the Giant Redwood Skywalk. Sunbeams pierce towering 55-meter sequoia trunks as Sora revs her 14,800 RPM supersport bike: "Cars need a whole lane; a bike carves needle-thin gaps between logging rigs! Carry my encrypted Syndicate keycard through the canopy and Ryosuke will decode their entire route network."',
    cutsceneBeats: [
      {
        speaker: 'SORA "VALKYRIE" AOI',
        role: 'Ex-MotoGP Prodigy · Redwood Skywalk',
        avatarId: 'sora',
        accentHex: '#52b788',
        shot: 'wide',
        pitchHz: 660,
        text: 'Whoa, Reina wasn’t kidding — you really drove all the way up the timberline viaduct without a scratch on your bumper!',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Wangan Outlaw',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Reina said you stole a Syndicate route transponder from one of Viktor’s convoy escorts.',
      },
      {
        speaker: 'SORA "VALKYRIE" AOI',
        role: 'Ex-MotoGP Prodigy · Redwood Skywalk',
        avatarId: 'sora',
        accentHex: '#52b788',
        shot: 'focus',
        pitchHz: 672,
        text: 'Right here in my jacket! Plucked it at 230 km/h on my YZF-600R. Up here among the giant sequoias, sunbeam straightaways alternate with fast forest sweepers.',
      },
      {
        speaker: 'SORA "VALKYRIE" AOI',
        role: 'Ex-MotoGP Prodigy · Redwood Skywalk',
        avatarId: 'sora',
        accentHex: '#52b788',
        shot: 'clash',
        pitchHz: 682,
        text: 'Whether you stay on four wheels or throw a leg over a superbike in the Garage, beat my Emerald Giant time and this transponder goes straight to Ryosuke!',
      },
    ],
  },
  {
    index: 3,
    title: 'CHAPTER IV · ROTARY MIRAGE',
    subtitle: 'Blistering desert straightaways & the 9,000 RPM twin-rotor test under sandstone arches',
    characterName: 'Ryosuke "Apex" Kurosawa',
    characterRole: '13B Wankel Rotary Theorist',
    characterBadge: '🔺 RYOSUKE',
    avatarId: 'ryosuke',
    accentHex: '#ff9f1c',
    storyIntro:
      'Beneath Monument Canyon’s colossal sandstone arches, rotary engineer Ryosuke plugs Sora’s transponder into his laptop beside a yellow Efini RX-7 FD3S. "Pistons hesitate; rotors sing," Ryosuke remarks as heat shimmer dances down Heliostat Straight. "Hold maximum velocity down the desert straightaways, then conquer Red Mesa’s canyon bends to unlock the Syndicate’s secret transit grid."',
    cutsceneBeats: [
      {
        speaker: 'RYOSUKE "APEX" KUROSAWA',
        role: '13B Wankel Rotary Theorist · Monument Canyon',
        avatarId: 'ryosuke',
        accentHex: '#ff9f1c',
        shot: 'wide',
        pitchHz: 470,
        text: 'Listen to that 13B twin-rotor idle... brap-brap-brap. Pistons reciprocate and waste energy; a Wankel rotor spins smoothly all the way to 9,000 RPM.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Canopy Courier',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Here is the transponder Sora pulled off the convoy. Can you crack Kuro’s private highway coordinates?',
      },
      {
        speaker: 'RYOSUKE "APEX" KUROSAWA',
        role: '13B Wankel Rotary Theorist · Monument Canyon',
        avatarId: 'ryosuke',
        accentHex: '#ff9f1c',
        shot: 'focus',
        pitchHz: 476,
        text: 'Already decrypting. While my rig crunches the cipher, test your top-end stability on Heliostat Straight and Mirage Six-Lane — pure flat-out desert straightaways.',
      },
      {
        speaker: 'RYOSUKE "APEX" KUROSAWA',
        role: '13B Wankel Rotary Theorist · Monument Canyon',
        avatarId: 'ryosuke',
        accentHex: '#ff9f1c',
        shot: 'clash',
        pitchHz: 484,
        text: 'Shatter my Red Mesa rotary benchmark before sundown, and I will hand you the coordinates to Neo-Kowloon’s sky-bridge!',
      },
    ],
  },
  {
    index: 4,
    title: 'CHAPTER V · NEON & ABYSS',
    subtitle: 'Rain-lashed cyberpunk sky-bridges plunging into deep-sea trans-oceanic glass tunnels',
    characterName: 'Nova-9',
    characterRole: 'Defector Syndicate Data Courier',
    characterBadge: '⚡ NOVA',
    avatarId: 'nova',
    accentHex: '#00f0ff',
    storyIntro:
      'Ryosuke’s decrypted frequency links you to Nova-9, an insider defecting from Kuro’s cyber-ops division. She opens the tollgates onto Neo-Kowloon’s rain-slicked Sky-Bridge and dives 400 meters underwater into the pressurized Abyssal Glass Tube: "Biolume Express runs laser-straight across the trench floor before Abyssal Pressure twists around hydrothermal vents. Don’t lift!"',
    cutsceneBeats: [
      {
        speaker: 'NOVA-9',
        role: 'Encrypted Syndicate Defector · Channel 09',
        avatarId: 'nova',
        accentHex: '#00f0ff',
        shot: 'wide',
        pitchHz: 690,
        text: '[ENCRYPTED LINK ACTIVE] Keep your headlights low and your foot down — I just spoofed the Syndicate tollgates across Neo-Kowloon Sky-Bridge.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Underground Contender',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Where does this trans-oceanic ramp lead, Nova? The elevation readout is dropping fast.',
      },
      {
        speaker: 'NOVA-9',
        role: 'Encrypted Syndicate Defector · Channel 09',
        avatarId: 'nova',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 698,
        text: 'Four hundred meters below the Pacific, inside Kuro’s private Abyssal Glass Tube! Biolume Express is a pure underwater straightaway built for 250 km/h.',
      },
      {
        speaker: 'NOVA-9',
        role: 'Encrypted Syndicate Defector · Channel 09',
        avatarId: 'nova',
        accentHex: '#00f0ff',
        shot: 'clash',
        pitchHz: 708,
        text: 'Viktor just detected my override and scrambled pursuit units into the trench! Punch your Nitrous and outrun the lockdown before the blast doors seal!',
      },
    ],
  },
  {
    index: 5,
    title: 'CHAPTER VI · FIRE & ICE',
    subtitle: 'Clash with Syndicate Enforcer Viktor across polar ice bridges and boiling magma calderas',
    characterName: 'Viktor "Frostbite" Volkov',
    characterRole: 'Midnight Syndicate Heavy Enforcer',
    characterBadge: '🔥 VIKTOR',
    avatarId: 'viktor',
    accentHex: '#ff4d00',
    storyIntro:
      'Bursting out of the ocean tunnel into sub-zero Arctic gales, you come face-to-face with Syndicate enforcer Viktor Volkov. He forces a brutal twin-element gauntlet across the straight Aurora Causeway, through whiteout glacier curves, and straight onto an active Volcanic Magma Caldera. "One mistake at 270 km/h and your comeback ends in fire and ice!" Viktor roars.',
    cutsceneBeats: [
      {
        speaker: 'VIKTOR "FROSTBITE" VOLKOV',
        role: 'Midnight Syndicate Enforcer · Heavy Intercept',
        avatarId: 'viktor',
        accentHex: '#ff4d00',
        shot: 'wide',
        pitchHz: 340,
        text: 'End of the line, street rat! Nova’s little oceanic shortcut drops you right into my polar glacier and volcanic caldera sector.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Syndicate Breaker',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Blizzards or boiling magma — get out of my way, Viktor, or watch my tail-lamp trails fade into the storm.',
      },
      {
        speaker: 'VIKTOR "FROSTBITE" VOLKOV',
        role: 'Midnight Syndicate Enforcer · Heavy Intercept',
        avatarId: 'viktor',
        accentHex: '#ff4d00',
        shot: 'focus',
        pitchHz: 346,
        text: 'Bold words! Aurora Causeway and Magma River Run will test your nerve flat-out, and Caldera Eruption throws six lanes of extreme traffic across molten rock!',
      },
      {
        speaker: 'VIKTOR "FROSTBITE" VOLKOV',
        role: 'Midnight Syndicate Enforcer · Heavy Intercept',
        avatarId: 'viktor',
        accentHex: '#ff4d00',
        shot: 'clash',
        pitchHz: 354,
        text: 'Nobody reaches Kuro’s stratosphere sanctuary through my blockade! Let’s see what your machine is really made of!',
      },
    ],
  },
  {
    index: 6,
    title: 'CHAPTER VII · AETHER PANTHEON',
    subtitle: 'Ascend above the clouds into floating marble sky-ruins to break the 300 km/h barrier',
    characterName: 'Elena "Aether" Vance',
    characterRole: 'Stratosphere Aero Test Director',
    characterBadge: '🏛 ELENA',
    avatarId: 'elena',
    accentHex: '#38bdf8',
    storyIntro:
      'Leaving Viktor’s smoking blockade behind, you ascend into the sunlit Celestial Sky Ruins — an ancient marble-and-gold viaduct suspended high above a sea of clouds. Former hypercar aero director Elena Vance greets you beside floating obelisks: "Kuro exiled my engineering team when we refused to weaponize Highway Zero. Tune V8, V10, or Ducati V4R aero here above the clouds and cross 300 km/h."',
    cutsceneBeats: [
      {
        speaker: 'ELENA "AETHER" VANCE',
        role: 'Stratosphere Aero Director · Sky Sanctuary',
        avatarId: 'elena',
        accentHex: '#38bdf8',
        shot: 'wide',
        pitchHz: 585,
        text: 'Welcome above the cloud deck, racer. Word of how you dismantled Viktor’s volcanic ambush traveled fast.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'High-Altitude Challenger',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Floating marble colonnades at ten thousand feet... So this is where Highway Zero’s hypercars were secretly developed.',
      },
      {
        speaker: 'ELENA "AETHER" VANCE',
        role: 'Stratosphere Aero Director · Sky Sanctuary',
        avatarId: 'elena',
        accentHex: '#38bdf8',
        shot: 'focus',
        pitchHz: 594,
        text: 'Exactly. Thin stratosphere air means less drag on Olympus Causeway and Sunlit Nimbus Six — pure golden straightaways built to eclipse 300 km/h.',
      },
      {
        speaker: 'ELENA "AETHER" VANCE',
        role: 'Stratosphere Aero Director · Sky Sanctuary',
        avatarId: 'elena',
        accentHex: '#38bdf8',
        shot: 'clash',
        pitchHz: 604,
        text: 'Master downforce across Pantheon Horizon, and Nova can jack your ECU straight into the Syndicate’s neural firewall!',
      },
    ],
  },
  {
    index: 7,
    title: 'CHAPTER VIII · SYNTHGRID OVERRIDE',
    subtitle: 'Hack the Syndicate’s 1986 OutRun laser-grid simulation to seize the Spaceport launch key',
    characterName: 'Cipher-86',
    characterRole: 'Rogue Synthgrid Firewall Architect',
    characterBadge: '📼 CIPHER',
    avatarId: 'cipher',
    accentHex: '#ff2a85',
    storyIntro:
      'To unlock the heavily guarded causeway into Cape Orbital Spaceport, Nova links your vehicle telemetry into the Syndicate’s holographic training dimension: Synthwave OutRun Grid! Beneath a sliced neon-magenta sun and chrome pyramids, digital architect Cipher-86 challenges you on six-lane laser straightaways and high-G vector curves: "Beat my 1986 frame-perfect phantom times, human, and the Spaceport gates open!"',
    cutsceneBeats: [
      {
        speaker: 'CIPHER-86',
        role: 'Firewall Architect · Vector Sector 1986',
        avatarId: 'cipher',
        accentHex: '#ff2a85',
        shot: 'wide',
        pitchHz: 545,
        text: 'Intruder detected on the OutRun Lasergrid! Impressive... Nova actually patched an analog street racer straight into my neon vector dimension.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Grid Runner',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'Hand over the Spaceport gate encryption key, Cipher. Kuro’s orbital shuttle is already fueling on Pad-39.',
      },
      {
        speaker: 'CIPHER-86',
        role: 'Firewall Architect · Vector Sector 1986',
        avatarId: 'cipher',
        accentHex: '#ff2a85',
        shot: 'focus',
        pitchHz: 555,
        text: 'Not for free, analog driver. Lasergrid 1986 and OutRun Vector Six are zero-curve neon dragstrips where traffic closes at 220 km/h in the blink of a CRT scanline.',
      },
      {
        speaker: 'CIPHER-86',
        role: 'Firewall Architect · Vector Sector 1986',
        avatarId: 'cipher',
        accentHex: '#ff2a85',
        shot: 'clash',
        pitchHz: 565,
        text: 'Redline your engine across VHS Redline without a single collision, and I will compile the master Spaceport override key myself!',
      },
    ],
  },
  {
    index: 8,
    title: 'CHAPTER IX · PAD-39 IGNITION',
    subtitle: 'Storm the Orbital Spaceport Causeway at 330+ km/h beside igniting heavy-lift rockets',
    characterName: 'Kuro, Syndicate Boss',
    characterRole: 'Founder of the Midnight Syndicate',
    characterBadge: '👑 KURO',
    avatarId: 'kuro',
    accentHex: '#ffd166',
    storyIntro:
      'Cipher’s override blasts open the floodlit gates of Orbital Spaceport Causeway! Towering heavy-lift boosters roar to life as Kuro pulls alongside you in his Le Mans-spec Shiden V12 Hypercar. "From a 150 km/h borrowed AE86 on Mt. Haruna all the way to Pad-39 — extraordinary," Kuro speaks over your radio. "Beat me down Gantry Boulevard and Orbital Countdown before T-Zero liftoff!"',
    cutsceneBeats: [
      {
        speaker: 'KURO · SYNDICATE BOSS',
        role: 'Founder of the Midnight Syndicate · Pad-39',
        avatarId: 'kuro',
        accentHex: '#ffd166',
        shot: 'wide',
        pitchHz: 380,
        text: 'T-minus two minutes to main booster ignition. From a 150 km/h hatchback on Mount Haruna all the way to Pad-39... you broke every lieutenant in my Syndicate.',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Challenger for the Crown',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 510,
        text: 'The expressways belong to every driver, Kuro — not your Syndicate. Tonight we settle Bayshore once and for all.',
      },
      {
        speaker: 'KURO · SYNDICATE BOSS',
        role: 'Founder of the Midnight Syndicate · Pad-39',
        avatarId: 'kuro',
        accentHex: '#ffd166',
        shot: 'focus',
        pitchHz: 386,
        text: 'You think Bayshore was about turf? I built the Syndicate to find the one driver capable of surviving the true Highway Zero beyond Earth’s atmosphere.',
      },
      {
        speaker: 'KURO · SYNDICATE BOSS',
        role: 'Founder of the Midnight Syndicate · Pad-39',
        avatarId: 'kuro',
        accentHex: '#ffd166',
        shot: 'clash',
        pitchHz: 394,
        text: 'Unleash V12 or supercharged H2R power down Stratosphere Six and Orbital Countdown! Beat the rocket liftoff and step onto the shuttle with me!',
      },
    ],
  },
  {
    index: 9,
    title: 'CHAPTER X · LUNAR OVERDRIVE',
    subtitle: 'The Ultimate Grand Finale: 360+ km/h across Tranquility Moonbase under a blue Earthrise',
    characterName: 'Kuro & Kenji (Final Comms)',
    characterRole: 'Grand Finale · Sea of Tranquility Circuit',
    characterBadge: '🌍 LUNAR ZERO',
    avatarId: 'kuro',
    accentHex: '#48cae4',
    storyIntro:
      'Plot twist revealed! Clearing Pad-39 launches your machine aboard the orbital transport to the Syndicate’s ultimate secret proving ground: Lunar Crater Moonbase! Under a star-filled vacuum sky and a glowing blue Earthrise, geodesic biodomes line Tranquility Base and Apollo Overdrive. With Kenji cheering from his Haruna radio and Kuro beside you one final time, claim the Eternal Crown of Highway Zero!',
    cutsceneBeats: [
      {
        speaker: 'KENJI TAKAHASHI',
        role: 'Live Deep-Space Relay · Mt. Haruna Garage',
        avatarId: 'kenji',
        accentHex: '#ff7eb6',
        shot: 'wide',
        pitchHz: 415,
        text: 'Kid, are you reading me?! Reina and Ryosuke hooked my old garage radio into Spaceport telemetry — are you seriously looking back at planet Earth right now?!',
      },
      {
        speaker: 'YOU (DRIVER)',
        role: 'Finalist of Highway Zero · Lunar Grid',
        avatarId: 'driver',
        accentHex: '#00f0ff',
        shot: 'focus',
        pitchHz: 512,
        text: 'Loud and clear, Kenji! Blue Earthrise right above the windshield, six lanes of regolith tarmac, and glowing biodomes all the way across Tycho Crater.',
      },
      {
        speaker: 'KURO · SYNDICATE BOSS',
        role: 'Founder of Highway Zero · Tranquility Base',
        avatarId: 'kuro',
        accentHex: '#48cae4',
        shot: 'focus',
        pitchHz: 382,
        text: 'Welcome to the true Highway Zero. Tranquility Base and Earthrise Boulevard are pure vacuum straightaways — zero air resistance, maximum hypercar velocity.',
      },
      {
        speaker: 'KENJI TAKAHASHI',
        role: 'Live Deep-Space Relay · Mt. Haruna Garage',
        avatarId: 'kenji',
        accentHex: '#ff7eb6',
        shot: 'focus',
        pitchHz: 422,
        text: 'Remember what I told you on day one, kid: smooth hands, fearless eyes, and never lift when the gap opens!',
      },
      {
        speaker: 'KURO · SYNDICATE BOSS',
        role: 'Founder of Highway Zero · Tranquility Base',
        avatarId: 'kuro',
        accentHex: '#48cae4',
        shot: 'clash',
        pitchHz: 392,
        text: 'Four final stages across the Moon. Conquer Apollo Overdrive, dissolve the Syndicate forever, and become the undisputed Legend of Highway Zero!',
      },
    ],
  },
];

export const CAREER_MISSIONS: readonly CareerMission[] = [
  // =========================================================================
  // CHAPTER I · GHOST OF HARUNA (Mt. Haruna Sakura Pass — Missions 1..4)
  // =========================================================================
  {
    id: 0,
    chapterIndex: 0,
    missionInChapter: 1,
    title: 'Sakura Blossom Straight',
    speaker: 'Kenji',
    voiceId: 'kenji',
    briefing: 'A pure straight 3-lane blossom highway to shake down my AE86. Row cleanly through all 5 gears and bring her home without a scratch.',
    launchVoiceLine: 'Keep it smooth down the blossom straightaway, kid!',
    trackId: 0, // Straight
    trafficIntensity: 'light',
    targetTimeSec: 94.0,
    baseRewardCash: 1600,
    firstClearBonusCash: 1200,
    unlocksBiome: 'haruna_touge',
  },
  {
    id: 1,
    chapterIndex: 0,
    missionInChapter: 2,
    title: 'Five-Hairpin Touge Rhythm',
    speaker: 'Kenji',
    voiceId: 'kenji',
    briefing: 'Now the mountain road starts curving! Look ahead through the sweeping S-bends and carry your momentum.',
    launchVoiceLine: 'Eyes up through the five hairpins — momentum is king!',
    trackId: 1, // Curves
    trafficIntensity: 'light',
    targetTimeSec: 105.0,
    baseRewardCash: 1950,
    firstClearBonusCash: 1400,
    unlocksBiome: 'haruna_touge',
  },
  {
    id: 2,
    chapterIndex: 0,
    missionInChapter: 3,
    title: 'Torii Gate Express',
    speaker: 'Kenji',
    voiceId: 'kenji',
    briefing: 'Flat-out straightaway beneath the road-spanning Shinto Torii gates! Brush past commuter cars for Near-Miss bonus cash.',
    launchVoiceLine: 'Thread those red Torii gates flat out and stack near-misses!',
    trackId: 2, // Straight
    trafficIntensity: 'normal',
    targetTimeSec: 112.0,
    baseRewardCash: 2300,
    firstClearBonusCash: 1700,
    unlocksBiome: 'haruna_touge',
  },
  {
    id: 3,
    chapterIndex: 0,
    missionInChapter: 4,
    title: 'Akina Downhill Legend',
    speaker: 'Kenji',
    voiceId: 'kenji',
    briefing: 'Syndicate scout Taro is timing the full downhill pass! Tune your AE86 or grab the Roadster MX to unlock Tokyo’s Wangan.',
    launchVoiceLine: 'Show that Syndicate scout how Mount Haruna drives!',
    trackId: 4, // Curves
    trafficIntensity: 'normal',
    targetTimeSec: 126.0,
    baseRewardCash: 3000,
    firstClearBonusCash: 2500,
    unlocksBiome: 'wangan_night',
  },

  // =========================================================================
  // CHAPTER II · WANGAN MIDNIGHT (Tokyo Shuto Expressway — Missions 5..8)
  // =========================================================================
  {
    id: 4,
    chapterIndex: 1,
    missionInChapter: 1,
    title: 'Shibaura Midnight Merge',
    speaker: 'Reina',
    voiceId: 'reina',
    briefing: 'Welcome to Tokyo’s elevated viaduct! Toggle high-beams with [L] and slice cleanly onto the midnight loop.',
    launchVoiceLine: 'Welcome to the Wangan — watch the merging lanes!',
    trackId: 5, // Curves
    trafficIntensity: 'normal',
    targetTimeSec: 96.0,
    baseRewardCash: 3500,
    firstClearBonusCash: 2600,
    unlocksBiome: 'wangan_night',
  },
  {
    id: 5,
    chapterIndex: 1,
    missionInChapter: 2,
    title: 'Bayshore Straightaway 200',
    speaker: 'Reina',
    voiceId: 'reina',
    briefing: 'Pure laser-straight Wangan tarmac! Hold top gear under the green sign gantries and let your turbo breathe.',
    launchVoiceLine: 'Pure Bayshore straightaway — pin the throttle and don’t blink!',
    trackId: 7, // Straight
    trafficIntensity: 'normal',
    targetTimeSec: 102.0,
    baseRewardCash: 4000,
    firstClearBonusCash: 3000,
    unlocksBiome: 'wangan_night',
  },
  {
    id: 6,
    chapterIndex: 1,
    missionInChapter: 3,
    title: 'Daikoku Turnaround Rush',
    speaker: 'Reina',
    voiceId: 'reina',
    briefing: 'Two-way expressway traffic near Daikoku Parking Area! Watch amber turn blinkers before sedans dart across lanes.',
    launchVoiceLine: 'Oncoming traffic on the left lanes — stay sharp!',
    trackId: 6, // Curves
    trafficIntensity: 'normal',
    targetTimeSec: 104.0,
    baseRewardCash: 4500,
    firstClearBonusCash: 3400,
    unlocksBiome: 'wangan_night',
  },
  {
    id: 7,
    chapterIndex: 1,
    missionInChapter: 4,
    title: 'C1 Inner Ring Courier Duel',
    speaker: 'Reina',
    voiceId: 'reina',
    briefing: 'Heavy midnight rush hour on the C1 Ring! Beat my fastest courier to slip past the Tokyo blockade toward the Redwoods.',
    launchVoiceLine: 'Beat my C1 courier time and the coastal skywalk is yours!',
    trackId: 8, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 112.0,
    baseRewardCash: 5400,
    firstClearBonusCash: 4400,
    unlocksBiome: 'redwood_canopy',
  },

  // =========================================================================
  // CHAPTER III · REDWOOD VALKYRIE (Giant Redwood Skywalk — Missions 9..12)
  // =========================================================================
  {
    id: 8,
    chapterIndex: 2,
    missionInChapter: 1,
    title: 'Sequoia Canopy Entry',
    speaker: 'Sora',
    voiceId: 'sora',
    briefing: 'Elevated timber-and-steel causeway weaving between 55-meter sequoias! Try an Akina S15 or Akagi 600cc Superbike here.',
    launchVoiceLine: 'Mind the sequoia shadows — thread those gaps like a MotoGP rider!',
    trackId: 50, // Curves
    trafficIntensity: 'normal',
    targetTimeSec: 84.0,
    baseRewardCash: 6000,
    firstClearBonusCash: 4800,
    unlocksBiome: 'redwood_canopy',
  },
  {
    id: 9,
    chapterIndex: 2,
    missionInChapter: 2,
    title: 'Sunbeam Straightaway Blitz',
    speaker: 'Sora',
    voiceId: 'sora',
    briefing: 'Arrow-straight forest skywalk! Golden sunbeams cut across four lanes — unleash Nitrous on the open gaps.',
    launchVoiceLine: 'Arrow-straight timber deck ahead — hit the Nitrous!',
    trackId: 51, // Straight
    trafficIntensity: 'normal',
    targetTimeSec: 88.0,
    baseRewardCash: 6600,
    firstClearBonusCash: 5200,
    unlocksBiome: 'redwood_canopy',
  },
  {
    id: 10,
    chapterIndex: 2,
    missionInChapter: 3,
    title: 'Ancient Grove Slipstream',
    speaker: 'Sora',
    voiceId: 'sora',
    briefing: 'Syndicate scouts spotted us! Keep top speed down this straightaway through heavy logging & commuter traffic.',
    launchVoiceLine: 'Syndicate drones overhead — stay flat out down Ancient Grove!',
    trackId: 53, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 94.0,
    baseRewardCash: 7400,
    firstClearBonusCash: 5800,
    unlocksBiome: 'redwood_canopy',
  },
  {
    id: 11,
    chapterIndex: 2,
    missionInChapter: 4,
    title: 'Emerald Giant Outrider',
    speaker: 'Sora',
    voiceId: 'sora',
    briefing: 'Deliver the stolen Syndicate transponder across the sweeping Emerald Giant viaduct to reach Ryosuke in Monument Canyon!',
    launchVoiceLine: 'Deliver that transponder clean and Ryosuke will crack their network!',
    trackId: 54, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 102.0,
    baseRewardCash: 8400,
    firstClearBonusCash: 6800,
    unlocksBiome: 'canyon_arches',
  },

  // =========================================================================
  // CHAPTER IV · ROTARY MIRAGE (Monument Canyon Arches — Missions 13..16)
  // =========================================================================
  {
    id: 12,
    chapterIndex: 3,
    missionInChapter: 1,
    title: 'Sandstone Arch Approach',
    speaker: 'Ryosuke',
    voiceId: 'ryosuke',
    briefing: 'Colossal sandstone bridges span the desert highway. Settle into a clean rhythm while my rig begins decrypting Sora’s chip.',
    launchVoiceLine: 'Smooth steering inputs — read the desert horizon two hundred meters ahead.',
    trackId: 10, // Curves
    trafficIntensity: 'normal',
    targetTimeSec: 88.0,
    baseRewardCash: 9200,
    firstClearBonusCash: 7200,
    unlocksBiome: 'canyon_arches',
  },
  {
    id: 13,
    chapterIndex: 3,
    missionInChapter: 2,
    title: 'Heliostat Straight Top-End',
    speaker: 'Ryosuke',
    voiceId: 'ryosuke',
    briefing: 'Zero turns — pure desert straightaway past blinding solar mirror towers with oncoming rigs thundering down the left lanes!',
    launchVoiceLine: 'Zero curves on Heliostat Straight — test your absolute top speed!',
    trackId: 11, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 94.0,
    baseRewardCash: 10200,
    firstClearBonusCash: 8000,
    unlocksBiome: 'canyon_arches',
  },
  {
    id: 14,
    chapterIndex: 3,
    missionInChapter: 3,
    title: 'Mirage Six-Lane Dragway',
    speaker: 'Ryosuke',
    voiceId: 'ryosuke',
    briefing: 'Six wide lanes of straight desert asphalt! Thread dense highway convoys at 220+ km/h without tapping the brakes.',
    launchVoiceLine: 'Six straight lanes shimmering with heat — thread the needle without braking!',
    trackId: 13, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 98.0,
    baseRewardCash: 11200,
    firstClearBonusCash: 8800,
    unlocksBiome: 'canyon_arches',
  },
  {
    id: 15,
    chapterIndex: 3,
    missionInChapter: 4,
    title: 'Red Mesa 9,000 RPM Duel',
    speaker: 'Ryosuke',
    voiceId: 'ryosuke',
    briefing: 'My personal 13B rotary benchmark across Red Mesa’s canyon curves! Clear it to receive Nova-9’s encrypted Sky-Bridge uplink.',
    launchVoiceLine: 'Let that engine sing all the way to redline across Red Mesa!',
    trackId: 14, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 108.0,
    baseRewardCash: 12600,
    firstClearBonusCash: 10000,
    unlocksBiome: 'cyber_skybridge',
  },

  // =========================================================================
  // CHAPTER V · NEON & ABYSS (Cyber Sky-Bridge & Abyssal Tube — Missions 17..20)
  // =========================================================================
  {
    id: 16,
    chapterIndex: 4,
    missionInChapter: 1,
    title: 'Holo-Portal Straightaway',
    speaker: 'Nova-9',
    voiceId: 'nova',
    briefing: 'Laser-straight neon sky-bridge suspended between megastructures in pouring rain! Blast through the holographic portal rings.',
    launchVoiceLine: 'Tollgates hacked — blast straight through the holographic rings!',
    trackId: 16, // Straight
    trafficIntensity: 'normal',
    targetTimeSec: 86.0,
    baseRewardCash: 13800,
    firstClearBonusCash: 10800,
    unlocksBiome: 'cyber_skybridge',
  },
  {
    id: 17,
    chapterIndex: 4,
    missionInChapter: 2,
    title: 'Chroma Overpass Pursuit',
    speaker: 'Nova-9',
    voiceId: 'nova',
    briefing: 'Syndicate security drones spotted our signal! Carve the rain-slicked neon overpass curves to reach the ocean dive ramp.',
    launchVoiceLine: 'Security drones inbound — dive for the underwater tunnel entrance!',
    trackId: 17, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 92.0,
    baseRewardCash: 15000,
    firstClearBonusCash: 11800,
    unlocksBiome: 'underwater_tube',
  },
  {
    id: 18,
    chapterIndex: 4,
    missionInChapter: 3,
    title: 'Biolume Express Straight',
    speaker: 'Nova-9',
    voiceId: 'nova',
    briefing: 'Submerged 400m underwater inside a straight bioluminescent glass tunnel! GT-R R34 and Supra MK4 territory.',
    launchVoiceLine: 'Four hundred meters underwater — straight glass tunnel, full boost!',
    trackId: 21, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 88.0,
    baseRewardCash: 16500,
    firstClearBonusCash: 13000,
    unlocksBiome: 'underwater_tube',
  },
  {
    id: 19,
    chapterIndex: 4,
    missionInChapter: 4,
    title: 'Abyssal Pressure Escape',
    speaker: 'Nova-9',
    voiceId: 'nova',
    briefing: 'Viktor is sealing the seabed floodgates! Outrun the lockdown through the deep-trench curves to surface in the Arctic!',
    launchVoiceLine: 'Blast doors closing ahead — punch every drop of Nitrous to surface!',
    trackId: 24, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 98.0,
    baseRewardCash: 18200,
    firstClearBonusCash: 14500,
    unlocksBiome: 'arctic_glacier',
  },

  // =========================================================================
  // CHAPTER VI · FIRE & ICE (Aurora Glacier & Volcanic Caldera — Missions 21..24)
  // =========================================================================
  {
    id: 20,
    chapterIndex: 5,
    missionInChapter: 1,
    title: 'Aurora Causeway Straight',
    speaker: 'Viktor',
    voiceId: 'viktor',
    briefing: 'Sub-zero straightaway across frozen polar waters beneath green aurora curtains! Let’s see how fast you dare go on ice.',
    launchVoiceLine: 'Welcome to my frozen causeway — let’s see if your nerve holds at 260!',
    trackId: 25, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 84.0,
    baseRewardCash: 19800,
    firstClearBonusCash: 15500,
    unlocksBiome: 'arctic_glacier',
  },
  {
    id: 21,
    chapterIndex: 5,
    missionInChapter: 2,
    title: 'Borealis Whiteout Curves',
    speaker: 'Viktor',
    voiceId: 'viktor',
    briefing: 'Driving snow swirls across sweeping suspension-bridge turns! Survive the whiteout to reach the volcanic rift.',
    launchVoiceLine: 'Blizzard whiteout ahead — one clip with a rig and you are history!',
    trackId: 27, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 90.0,
    baseRewardCash: 21500,
    firstClearBonusCash: 17000,
    unlocksBiome: 'volcanic_caldera',
  },
  {
    id: 22,
    chapterIndex: 5,
    missionInChapter: 3,
    title: 'Magma River Straightaway',
    speaker: 'Viktor',
    voiceId: 'viktor',
    briefing: 'From polar ice straight onto a laser-straight basalt causeway flanked by rivers of glowing lava and rising embers!',
    launchVoiceLine: 'Boiling lava on both shoulders — straight line, maximum heat!',
    trackId: 31, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 88.0,
    baseRewardCash: 23500,
    firstClearBonusCash: 18500,
    unlocksBiome: 'volcanic_caldera',
  },
  {
    id: 23,
    chapterIndex: 5,
    missionInChapter: 4,
    title: 'Caldera Eruption Boss Run',
    speaker: 'Viktor',
    voiceId: 'viktor',
    briefing: 'Six lanes of EXTREME traffic as the caldera erupts! Crush Viktor’s blockade to ascend to the Celestial Sky Ruins.',
    launchVoiceLine: 'Impossible! Nobody survives extreme traffic across an erupting volcano!',
    trackId: 34, // Curves
    trafficIntensity: 'extreme',
    targetTimeSec: 102.0,
    baseRewardCash: 26000,
    firstClearBonusCash: 21000,
    unlocksBiome: 'sky_ruins',
  },

  // =========================================================================
  // CHAPTER VII · AETHER PANTHEON (Celestial Sky Ruins — Missions 25..28)
  // =========================================================================
  {
    id: 24,
    chapterIndex: 6,
    missionInChapter: 1,
    title: 'Olympus Cloud Straight',
    speaker: 'Elena',
    voiceId: 'elena',
    briefing: 'Pure straight marble viaduct above the clouds! Thin stratosphere air lets Bavaria M3 GTR & Ducati V4R scream at peak speed.',
    launchVoiceLine: 'Clear skies on Olympus Causeway — push past 290 kilometers per hour!',
    trackId: 40, // Straight
    trafficIntensity: 'normal',
    targetTimeSec: 78.0,
    baseRewardCash: 28000,
    firstClearBonusCash: 22000,
    unlocksBiome: 'sky_ruins',
  },
  {
    id: 25,
    chapterIndex: 6,
    missionInChapter: 2,
    title: 'Aether Colonnade Sweepers',
    speaker: 'Elena',
    voiceId: 'elena',
    briefing: 'Golden temple arches span high-speed sweeping curves above the cloud sea. Trust your aero downforce!',
    launchVoiceLine: 'Trust your downforce through the marble colonnade sweepers!',
    trackId: 41, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 84.0,
    baseRewardCash: 30000,
    firstClearBonusCash: 24000,
    unlocksBiome: 'sky_ruins',
  },
  {
    id: 26,
    chapterIndex: 6,
    missionInChapter: 3,
    title: 'Sunlit Nimbus Six-Lane',
    speaker: 'Elena',
    voiceId: 'elena',
    briefing: 'Six sunlit straight lanes suspended in the stratosphere! Thread two-way traffic at 300 km/h with surgical precision.',
    launchVoiceLine: 'Six straight stratosphere lanes — thread the oncoming gaps cleanly!',
    trackId: 42, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 88.0,
    baseRewardCash: 32500,
    firstClearBonusCash: 26000,
    unlocksBiome: 'sky_ruins',
  },
  {
    id: 27,
    chapterIndex: 6,
    missionInChapter: 4,
    title: 'Pantheon 300 km/h Trial',
    speaker: 'Elena',
    voiceId: 'elena',
    briefing: 'Prove hypercar mastery across Pantheon Horizon to calibrate your ECU for Cipher-86’s Synthwave firewall!',
    launchVoiceLine: 'Break the Pantheon record and Nova will jack you into the Synthgrid!',
    trackId: 44, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 95.0,
    baseRewardCash: 35000,
    firstClearBonusCash: 28000,
    unlocksBiome: 'synth_outrun',
  },

  // =========================================================================
  // CHAPTER VIII · SYNTHGRID OVERRIDE (Synthwave OutRun Grid — Missions 29..32)
  // =========================================================================
  {
    id: 28,
    chapterIndex: 7,
    missionInChapter: 1,
    title: 'Lasergrid 1986 Straight',
    speaker: 'Cipher-86',
    voiceId: 'cipher',
    briefing: 'Zero curves — a pure neon-magenta laser straightaway toward the sliced 1986 sunset! Corsa Huracan V10 & Hayabusa territory.',
    launchVoiceLine: 'Entering Vector Straightaway 1986 — analog reflexes engaged!',
    trackId: 45, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 78.0,
    baseRewardCash: 38000,
    firstClearBonusCash: 30000,
    unlocksBiome: 'synth_outrun',
  },
  {
    id: 29,
    chapterIndex: 7,
    missionInChapter: 2,
    title: 'Cassette Horizon Vectors',
    speaker: 'Cipher-86',
    voiceId: 'cipher',
    briefing: 'Neon palm trees and chrome pyramids rush past as the wireframe highway bends at 300+ km/h!',
    launchVoiceLine: 'Vector curvature rising — keep your crimson tail-trails off the barriers!',
    trackId: 46, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 84.0,
    baseRewardCash: 41000,
    firstClearBonusCash: 32000,
    unlocksBiome: 'synth_outrun',
  },
  {
    id: 30,
    chapterIndex: 7,
    missionInChapter: 3,
    title: 'OutRun Vector Six-Way',
    speaker: 'Cipher-86',
    voiceId: 'cipher',
    briefing: 'Six straight glowing cyber-lanes packed with extreme traffic! Pure high-velocity reaction test.',
    launchVoiceLine: 'Six straight laser lanes at maximum traffic density — don’t blink!',
    trackId: 48, // Straight
    trafficIntensity: 'extreme',
    targetTimeSec: 90.0,
    baseRewardCash: 44000,
    firstClearBonusCash: 35000,
    unlocksBiome: 'synth_outrun',
  },
  {
    id: 31,
    chapterIndex: 7,
    missionInChapter: 4,
    title: 'VHS Redline Firewall Boss',
    speaker: 'Cipher-86',
    voiceId: 'cipher',
    briefing: 'Shatter Cipher-86’s final firewall benchmark across VHS Redline to seize the Orbital Spaceport master key!',
    launchVoiceLine: 'Final firewall layer active — beat the clock and Pad-39 opens!',
    trackId: 49, // Curves
    trafficIntensity: 'extreme',
    targetTimeSec: 96.0,
    baseRewardCash: 48000,
    firstClearBonusCash: 40000,
    unlocksBiome: 'spaceport_orbital',
  },

  // =========================================================================
  // CHAPTER IX · PAD-39 IGNITION (Orbital Spaceport Causeway — Missions 33..36)
  // =========================================================================
  {
    id: 32,
    chapterIndex: 8,
    missionInChapter: 1,
    title: 'Pad-39 Perimeter Breach',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'Searchlights sweep the twilight sky as orbital boosters vent pre-launch steam. Show me what you brought to Pad-39!',
    launchVoiceLine: 'Pad-39 floodlights are live — show me hypercar pace!',
    trackId: 35, // Curves
    trafficIntensity: 'heavy',
    targetTimeSec: 78.0,
    baseRewardCash: 52000,
    firstClearBonusCash: 42000,
    unlocksBiome: 'spaceport_orbital',
  },
  {
    id: 33,
    chapterIndex: 8,
    missionInChapter: 2,
    title: 'Gantry Boulevard Straight',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'Dead-straight launch gantry boulevard! Hold 330+ km/h in a Shiden V12 Hyper or Raijin H2R Carbon.',
    launchVoiceLine: 'Gantry Boulevard is dead straight — unleash every last horse!',
    trackId: 36, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 82.0,
    baseRewardCash: 56000,
    firstClearBonusCash: 45000,
    unlocksBiome: 'spaceport_orbital',
  },
  {
    id: 34,
    chapterIndex: 8,
    missionInChapter: 3,
    title: 'Stratosphere Six-Lane Drag',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'Extreme convoy traffic down the straight six-lane crawlerway while countdown sirens echo across the cape!',
    launchVoiceLine: 'T-minus sixty seconds on Stratosphere Six — thread the convoys flat out!',
    trackId: 38, // Straight
    trafficIntensity: 'extreme',
    targetTimeSec: 89.0,
    baseRewardCash: 62000,
    firstClearBonusCash: 50000,
    unlocksBiome: 'spaceport_orbital',
  },
  {
    id: 35,
    chapterIndex: 8,
    missionInChapter: 4,
    title: 'Orbital Liftoff Showdown',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'Beat Kuro to the orbital transport gantry before T-Zero liftoff to unlock the secret Lunar Crater Moonbase!',
    launchVoiceLine: 'Main engines igniting — race me to the orbital shuttle before liftoff!',
    trackId: 39, // Curves
    trafficIntensity: 'extreme',
    targetTimeSec: 95.0,
    baseRewardCash: 70000,
    firstClearBonusCash: 60000,
    unlocksBiome: 'lunar_colony',
  },

  // =========================================================================
  // CHAPTER X · LUNAR OVERDRIVE FINALE (Lunar Crater Moonbase — Missions 37..40)
  // =========================================================================
  {
    id: 36,
    chapterIndex: 9,
    missionInChapter: 1,
    title: 'Tranquility Base Straight',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'Touchdown on the Moon! A pure straight regolith expressway past glowing geodesic biodomes under a giant blue Earthrise.',
    launchVoiceLine: 'Welcome to Tranquility Base — zero air drag, pure lunar velocity!',
    trackId: 55, // Straight
    trafficIntensity: 'heavy',
    targetTimeSec: 76.0,
    baseRewardCash: 76000,
    firstClearBonusCash: 65000,
    unlocksBiome: 'lunar_colony',
  },
  {
    id: 37,
    chapterIndex: 9,
    missionInChapter: 2,
    title: 'Earthrise Boulevard 360',
    speaker: 'Kenji',
    voiceId: 'kenji',
    briefing: 'Another wide-open lunar straightaway! Hold full Nitrous toward the glowing blue Earth on the horizon, kid!',
    launchVoiceLine: 'Drive straight toward that blue Earthrise, kid — Mount Haruna is cheering for you!',
    trackId: 56, // Straight
    trafficIntensity: 'extreme',
    targetTimeSec: 82.0,
    baseRewardCash: 84000,
    firstClearBonusCash: 70000,
    unlocksBiome: 'lunar_colony',
  },
  {
    id: 38,
    chapterIndex: 9,
    missionInChapter: 3,
    title: 'Tycho Crater Rim Sweep',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'High-speed crater-rim curves beneath starlit solar-truss arches! One clip with a lunar rover transport ends it all.',
    launchVoiceLine: 'Carve the Tycho Crater rim at three hundred plus — stay surgical!',
    trackId: 57, // Curves
    trafficIntensity: 'extreme',
    targetTimeSec: 88.0,
    baseRewardCash: 92000,
    firstClearBonusCash: 80000,
    unlocksBiome: 'lunar_colony',
  },
  {
    id: 39,
    chapterIndex: 9,
    missionInChapter: 4,
    title: 'Crown of Highway Zero',
    speaker: 'Kuro',
    voiceId: 'kuro',
    briefing: 'The 40th and final trial across Apollo Overdrive! Defeat Kuro under the stars to claim the Eternal Crown of Highway Zero!',
    launchVoiceLine: 'One final run across Apollo Overdrive — claim the Eternal Crown of Highway Zero!',
    trackId: 59, // Curves
    trafficIntensity: 'extreme',
    targetTimeSec: 94.0,
    baseRewardCash: 120000,
    firstClearBonusCash: 150000,
    unlocksBiome: 'lunar_colony',
  },
];

export function getCareerMission(id: number): CareerMission {
  return CAREER_MISSIONS[Math.max(0, Math.min(CAREER_MISSIONS.length - 1, id | 0))];
}

export function getCareerChapter(index: number): CareerChapter {
  return CAREER_CHAPTERS[Math.max(0, Math.min(CAREER_CHAPTERS.length - 1, index | 0))];
}
