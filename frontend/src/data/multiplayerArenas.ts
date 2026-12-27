export type VrArenaId =
  | 'stadium_show'
  | 'festival_sunset'
  | 'deep_space_station'
  | 'mars_outpost'
  | 'cyberpunk_rooftop'
  | 'volcano_obsidian'
  | 'jazz_club_lounge'
  | 'nordic_aurora'
  | 'desert_canyon'
  | 'synthwave_grid';

export type VrStageFormation = 'semicircle' | 'face_off' | 'concert_line' | 'circle_360';
export type VrLightingMood = 'auto' | 'neon_pulse' | 'gold_concert' | 'crimson_metal' | 'arctic_ice';
export type VrTimeOfDay = 'auto' | 'day' | 'sunset' | 'night';

export interface MultiplayerArenaDef {
  id: VrArenaId;
  namePt: string;
  nameEn: string;
  category: 'Show' | 'Área Aberta' | 'Espaço' | 'Planeta' | 'Extremo' | 'Clube';
  shortDesc: string;
  acousticProfile: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  primaryAccent: string;
  secondaryAccent: string;
  floorColor: string;
  defaultTimeOfDay: 'day' | 'sunset' | 'night';
  ue5LevelPath: string;
  supportsWeather?: string;
}

export const MAX_SIMULTANEOUS_PLAYERS = 6;

export const PLAYER_SLOT_COLORS = [
  '#ff4d2e', // Slot 1 — Laranja Estúdio
  '#38bdf8', // Slot 2 — Azul Ciano
  '#a855f7', // Slot 3 — Violeta Neon
  '#34d399', // Slot 4 — Esmeralda
  '#facc15', // Slot 5 — Ouro Palco
  '#f472b6', // Slot 6 — Magenta Laser
] as const;

export const STAGE_FORMATION_META: Record<
  VrStageFormation,
  { label: string; short: string; desc: string }
> = {
  semicircle: {
    label: 'Semicírculo (Banda)',
    short: 'Semicírculo',
    desc: '6 kits em arco voltados para o placar central e o palco.',
  },
  face_off: {
    label: 'Frente a Frente (3 vs 3)',
    short: '3 vs 3',
    desc: 'Duas fileiras opostas de 3 bateristas em duelo direto.',
  },
  concert_line: {
    label: 'Linha de Show (Palco)',
    short: 'Linha Show',
    desc: 'Todos os 6 bateristas lado a lado de frente para a plateia.',
  },
  circle_360: {
    label: 'Arena 360° (Círculo)',
    short: 'Arena 360°',
    desc: 'Formação circular ao redor do holograma central de batalha.',
  },
};

export const LIGHTING_MOOD_META: Record<
  VrLightingMood,
  { label: string; primary?: string; secondary?: string }
> = {
  auto: { label: 'Automático do Cenário' },
  neon_pulse: { label: 'Neon Cyber (Ciano & Magenta)', primary: '#00f0ff', secondary: '#ff2e93' },
  gold_concert: { label: 'Show Dourado (Âmbar & Branco)', primary: '#fbbf24', secondary: '#ff6b2b' },
  crimson_metal: { label: 'Metal Carmesim (Fogo & Rubi)', primary: '#ef4444', secondary: '#f97316' },
  arctic_ice: { label: 'Ártico (Gelo & Violeta)', primary: '#38bdf8', secondary: '#818cf8' },
};

export const MULTIPLAYER_ARENAS: MultiplayerArenaDef[] = [
  {
    id: 'stadium_show',
    namePt: 'Arena Rock Stadium',
    nameEn: 'Rock Stadium Show',
    category: 'Show',
    shortDesc: 'Estádio lotado com torres de PA, telão LED gigante, holofotes DMX e pirotecnia.',
    acousticProfile: 'Stadium Reverb · 2.4s · Crowd Ambience',
    skyTop: '#050712',
    skyHorizon: '#1a1230',
    fogColor: '#120d22',
    primaryAccent: '#ff4d2e',
    secondaryAccent: '#38bdf8',
    floorColor: '#14141a',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_StadiumShow',
  },
  {
    id: 'festival_sunset',
    namePt: 'Festival ao Ar Livre',
    nameEn: 'Open-Air Sunset Festival',
    category: 'Área Aberta',
    shortDesc: 'Palco aberto gigante entre colinas no pôr do sol dourado com bandeiras e brisa.',
    acousticProfile: 'Open-Air Slapback · 1.2s · Festival Crowd',
    skyTop: '#1c1847',
    skyHorizon: '#f97316',
    fogColor: '#5c2d23',
    primaryAccent: '#fb923c',
    secondaryAccent: '#facc15',
    floorColor: '#221c18',
    defaultTimeOfDay: 'sunset',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_FestivalSunset',
  },
  {
    id: 'deep_space_station',
    namePt: 'Estação Orbital no Espaço',
    nameEn: 'Deep Space Orbital Deck',
    category: 'Espaço',
    shortDesc: 'Deck panorâmico de vidro e titânio em órbita da Terra com estrelas 360° e gravidade zero.',
    acousticProfile: 'Sci-Fi Chamber · 1.8s · Orbital Hum',
    skyTop: '#02030a',
    skyHorizon: '#08172e',
    fogColor: '#040a18',
    primaryAccent: '#38bdf8',
    secondaryAccent: '#a855f7',
    floorColor: '#121926',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_DeepSpace',
  },
  {
    id: 'mars_outpost',
    namePt: 'Colônia em Marte',
    nameEn: 'Mars Red Crater Outpost',
    category: 'Planeta',
    shortDesc: 'Platô vermelho marciano com domos geodésicos, poeira ao vento e as luas Fobos e Deimos.',
    acousticProfile: 'Thin Atmosphere · 1.5s · Martian Wind',
    skyTop: '#36130b',
    skyHorizon: '#c2512b',
    fogColor: '#692a18',
    primaryAccent: '#f97316',
    secondaryAccent: '#fbbf24',
    floorColor: '#592517',
    defaultTimeOfDay: 'sunset',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_MarsOutpost',
    supportsWeather: 'Poeira Marciana',
  },
  {
    id: 'cyberpunk_rooftop',
    namePt: 'Cobertura Cyberpunk Neon',
    nameEn: 'Cyberpunk Neon Rooftop',
    category: 'Show',
    shortDesc: 'Heliponto sob chuva no topo de arranha-céus cercado de hologramas e lasers neon.',
    acousticProfile: 'Urban Echo · 1.6s · Rain & City',
    skyTop: '#070414',
    skyHorizon: '#2a0b3d',
    fogColor: '#160926',
    primaryAccent: '#ec4899',
    secondaryAccent: '#06b6d4',
    floorColor: '#111119',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_CyberpunkRooftop',
    supportsWeather: 'Chuva Neon',
  },
  {
    id: 'volcano_obsidian',
    namePt: 'Caldeira Vulcânica',
    nameEn: 'Obsidian Volcano Caldera',
    category: 'Extremo',
    shortDesc: 'Ilha de basalto negro sobre rios de lava incandescente com faíscas subindo no ar.',
    acousticProfile: 'Cavernous Metal · 2.6s · Magma Rumble',
    skyTop: '#160505',
    skyHorizon: '#7c1d10',
    fogColor: '#360c07',
    primaryAccent: '#ef4444',
    secondaryAccent: '#f59e0b',
    floorColor: '#191416',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_VolcanoObsidian',
    supportsWeather: 'Brasas & Cinzas',
  },
  {
    id: 'jazz_club_lounge',
    namePt: 'Clube de Jazz Subterrâneo',
    nameEn: 'Underground Jazz Lounge',
    category: 'Clube',
    shortDesc: 'Palco intimista de mogno e tijolos com lâmpadas quentes de filamento e fumaça suave.',
    acousticProfile: 'Warm Wood Room · 0.9s · Tight Acoustics',
    skyTop: '#0d0907',
    skyHorizon: '#2b1b12',
    fogColor: '#1c120c',
    primaryAccent: '#f59e0b',
    secondaryAccent: '#fde68a',
    floorColor: '#2c1a10',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_JazzClub',
  },
  {
    id: 'nordic_aurora',
    namePt: 'Fiorde Ártico & Aurora Boreal',
    nameEn: 'Arctic Fjord & Aurora',
    category: 'Área Aberta',
    shortDesc: 'Palco de gelo cristalino entre montanhas nevadas sob cortinas vivas de Aurora Boreal.',
    acousticProfile: 'Alpine Open Reflection · 2.1s · Crisp Air',
    skyTop: '#040b1a',
    skyHorizon: '#0d3b46',
    fogColor: '#0a2030',
    primaryAccent: '#34d399',
    secondaryAccent: '#818cf8',
    floorColor: '#162736',
    defaultTimeOfDay: 'night',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_NordicAurora',
    supportsWeather: 'Neve Suave',
  },
  {
    id: 'desert_canyon',
    namePt: 'Deserto Red Rock (Cânion)',
    nameEn: 'Red Rock Desert Canyon',
    category: 'Área Aberta',
    shortDesc: 'Anfiteatro natural esculpido em rocha vermelha sob céu estrelado e luzes quentes.',
    acousticProfile: 'Natural Canyon Slap · 1.9s · Desert Night',
    skyTop: '#0b1026',
    skyHorizon: '#8a391e',
    fogColor: '#2e1614',
    primaryAccent: '#fb7185',
    secondaryAccent: '#fbbf24',
    floorColor: '#46231a',
    defaultTimeOfDay: 'sunset',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_DesertCanyon',
  },
  {
    id: 'synthwave_grid',
    namePt: 'Horizonte Synthwave 80s',
    nameEn: 'Synthwave 80s Neon Grid',
    category: 'Show',
    shortDesc: 'Grade neon infinita rumo ao sol retrô fatiado com montanhas wireframe e cromado.',
    acousticProfile: 'Gated 80s Reverb · 1.7s · Analog Punch',
    skyTop: '#0d0424',
    skyHorizon: '#7e1d6e',
    fogColor: '#26083a',
    primaryAccent: '#f43f5e',
    secondaryAccent: '#22d3ee',
    floorColor: '#120824',
    defaultTimeOfDay: 'sunset',
    ue5LevelPath: '/Game/ParadiddleMultiplayer/Arenas/M_Arena_SynthwaveGrid',
  },
];

export function getArenaById(id?: string): MultiplayerArenaDef {
  return MULTIPLAYER_ARENAS.find((a) => a.id === id) || MULTIPLAYER_ARENAS[0];
}

export interface SlotTransform {
  x: number;
  z: number;
  y: number;
  rotY: number;
}

/**
 * Computes deterministic 3D coordinates (meters) for up to 6 simultaneous drum kits
 * matching both Three.js preview and UE 5.4 ParadiddleMultiplayer spawn offsets (*100 cm).
 */
export function computeStageSlotTransforms(
  formation: VrStageFormation,
  slotCount: number,
): SlotTransform[] {
  const count = Math.max(2, Math.min(6, slotCount));
  const out: SlotTransform[] = [];

  if (formation === 'concert_line') {
    const spacing = count <= 4 ? 2.5 : 2.15;
    const totalW = (count - 1) * spacing;
    for (let i = 0; i < count; i++) {
      const x = -totalW / 2 + i * spacing;
      const centerDist = Math.abs(i - (count - 1) / 2);
      out.push({ x, y: centerDist < 1 ? 0.32 : 0.14, z: -1.8 + centerDist * 0.25, rotY: 0 });
    }
    return out;
  }

  if (formation === 'face_off') {
    const half = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const isLeft = i < half;
      const rowIdx = isLeft ? i : i - half;
      const rowLen = isLeft ? half : count - half;
      const z = (rowIdx - (rowLen - 1) / 2) * 2.55;
      out.push({
        x: isLeft ? -3.1 : 3.1,
        y: 0.18,
        z,
        rotY: isLeft ? Math.PI / 2 : -Math.PI / 2,
      });
    }
    return out;
  }

  if (formation === 'circle_360') {
    const radius = count <= 4 ? 3.5 : 4.2;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(ang) * radius;
      const z = Math.sin(ang) * radius;
      out.push({
        x,
        y: 0.18,
        z,
        rotY: Math.atan2(-x, -z),
      });
    }
    return out;
  }

  // Default: 'semicircle' — drummers arranged in a scenic arc facing front/center
  const radius = count <= 4 ? 4.2 : 4.8;
  const spread = Math.PI * 0.82;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const ang = Math.PI + (t - 0.5) * spread;
    const x = Math.sin(ang) * radius;
    const z = Math.cos(ang) * radius * 0.78 + 1.0;
    const elev = i === 0 || i === count - 1 ? 0.12 : 0.26;
    out.push({
      x,
      y: elev,
      z,
      rotY: Math.atan2(-x, 2.2 - z),
    });
  }
  return out;
}
