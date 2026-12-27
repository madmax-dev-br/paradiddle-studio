import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Camera, Flame, Sparkles, Users, Volume2 } from 'lucide-react';
import {
  computeStageSlotTransforms,
  getArenaById,
  LIGHTING_MOOD_META,
  PLAYER_SLOT_COLORS,
  VrArenaId,
  VrLightingMood,
  VrStageFormation,
  VrTimeOfDay,
} from '../data/multiplayerArenas';

export interface ArenaSlotPlayer {
  playerId: string;
  slotIndex: number;
  displayName: string;
  platform: string;
  difficulty: string;
  effectiveScore: number;
  accuracy: number;
  isFireMode: boolean;
  eliminated: boolean;
  isRelayTurn?: boolean;
}

interface MultiplayerArena3DProps {
  arenaId: VrArenaId;
  formation: VrStageFormation;
  maxPlayers: number;
  lightingMood: VrLightingMood;
  timeOfDay: VrTimeOfDay;
  fxPyro: boolean;
  fxLasers: boolean;
  crowdIntensity: number;
  bpm?: number;
  players?: ArenaSlotPlayer[];
  compact?: boolean;
}

type CamPreset = 'hero' | 'stage' | 'top';

function buildMiniDrumKit(accentHex: string, occupied: boolean, isFire: boolean, eliminated: boolean): {
  group: THREE.Group;
  leftStick: THREE.Object3D;
  rightStick: THREE.Object3D;
  ringMat: THREE.MeshBasicMaterial;
  pyroFlame?: THREE.Mesh;
} {
  const group = new THREE.Group();
  const accent = new THREE.Color(eliminated ? '#ef4444' : isFire ? '#f59e0b' : accentHex);
  const opacity = occupied ? 1 : 0.34;
  const transparent = !occupied;

  // Stage Riser Pad
  const riserGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.16, 24);
  const riserMat = new THREE.MeshStandardMaterial({
    color: occupied ? '#18181f' : '#121218',
    metalness: 0.45,
    roughness: 0.55,
    transparent,
    opacity: occupied ? 0.96 : 0.45,
  });
  const riser = new THREE.Mesh(riserGeo, riserMat);
  riser.position.y = 0.08;
  group.add(riser);

  // Glowing LED Perimeter Ring
  const ringGeo = new THREE.TorusGeometry(0.99, 0.032, 10, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: occupied ? 0.95 : 0.38,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.165;
  group.add(ring);

  const shellMat = new THREE.MeshStandardMaterial({
    color: occupied ? accent.clone().multiplyScalar(0.55) : '#3f3f46',
    metalness: 0.55,
    roughness: 0.32,
    transparent,
    opacity,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: occupied ? '#e4e4e7' : '#71717a',
    roughness: 0.6,
    transparent,
    opacity,
  });
  const cymbalMat = new THREE.MeshStandardMaterial({
    color: occupied ? '#e8c166' : '#8a7a50',
    metalness: 0.85,
    roughness: 0.22,
    transparent,
    opacity,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#a1a1aa',
    metalness: 0.8,
    roughness: 0.25,
    transparent,
    opacity,
  });

  // Kick Drum
  const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.38, 18), shellMat);
  kick.rotation.x = Math.PI / 2;
  kick.position.set(0, 0.48, 0.32);
  group.add(kick);

  // Snare
  const snare = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 16), headMat);
  snare.position.set(-0.24, 0.68, 0.05);
  group.add(snare);

  // High & Mid Toms
  const tom1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.13, 14), shellMat);
  tom1.position.set(-0.16, 0.9, 0.32);
  tom1.rotation.x = 0.35;
  group.add(tom1);

  const tom2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 14), shellMat);
  tom2.position.set(0.18, 0.88, 0.32);
  tom2.rotation.x = 0.35;
  group.add(tom2);

  // Floor Tom
  const floorTom = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 16), shellMat);
  floorTom.position.set(0.42, 0.56, 0.02);
  group.add(floorTom);

  // Hi-Hat & Crash/Ride Cymbals + Stands
  const addCymbal = (x: number, y: number, z: number, r: number, tilt: number) => {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, y - 0.16, 6), chromeMat);
    stand.position.set(x, (y + 0.16) / 2, z);
    group.add(stand);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.03, 0.016, 16), cymbalMat);
    disc.position.set(x, y, z);
    disc.rotation.x = tilt;
    group.add(disc);
  };
  addCymbal(-0.48, 0.95, 0.12, 0.18, 0.08);
  addCymbal(-0.44, 1.24, 0.38, 0.24, 0.26);
  addCymbal(0.46, 1.22, 0.36, 0.26, 0.24);
  addCymbal(0.56, 1.02, 0.14, 0.24, 0.18);

  // Stylized VR Drummer Silhouette (Headset + Torso + Animated Drumsticks)
  const leftStick = new THREE.Group();
  const rightStick = new THREE.Group();
  leftStick.position.set(-0.22, 0.88, -0.18);
  rightStick.position.set(0.22, 0.88, -0.18);

  if (occupied) {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: eliminated ? '#3f1d22' : '#27272f',
      roughness: 0.55,
      metalness: 0.2,
    });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.48, 12), bodyMat);
    torso.position.set(0, 0.86, -0.34);
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), bodyMat);
    head.position.set(0, 1.24, -0.32);
    group.add(head);

    // Glowing Quest VR Visor
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.09, 0.09),
      new THREE.MeshBasicMaterial({ color: accent }),
    );
    visor.position.set(0, 1.24, -0.2);
    group.add(visor);

    const stickGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.42, 6);
    stickGeo.rotateX(Math.PI / 2);
    stickGeo.translate(0, 0, 0.18);
    const stickMat = new THREE.MeshBasicMaterial({ color: isFire ? '#fde047' : '#f4f4f5' });
    leftStick.add(new THREE.Mesh(stickGeo, stickMat));
    rightStick.add(new THREE.Mesh(stickGeo, stickMat));
  }
  group.add(leftStick, rightStick);

  // Optional Fire Mode Aura Cone
  let pyroFlame: THREE.Mesh | undefined;
  if (occupied && isFire && !eliminated) {
    const flameGeo = new THREE.ConeGeometry(0.95, 1.7, 16, 1, true);
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#ff6b2b',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    pyroFlame = new THREE.Mesh(flameGeo, flameMat);
    pyroFlame.position.y = 0.95;
    group.add(pyroFlame);
  }

  return { group, leftStick, rightStick, ringMat, pyroFlame };
}

export const MultiplayerArena3D: React.FC<MultiplayerArena3DProps> = ({
  arenaId,
  formation,
  maxPlayers,
  lightingMood,
  timeOfDay,
  fxPyro,
  fxLasers,
  crowdIntensity,
  bpm = 120,
  players = [],
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [camPreset, setCamPreset] = useState<CamPreset>('hero');
  const camPresetRef = useRef<CamPreset>('hero');
  camPresetRef.current = camPreset;

  const orbitRef = useRef({ yaw: 0.16, pitch: 0.28, dragging: false, lastX: 0, lastY: 0 });
  const arena = getArenaById(arenaId);
  const playersKey = JSON.stringify(
    players.map((p) => [p.playerId, p.slotIndex, p.isFireMode, p.eliminated, p.isRelayTurn]),
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = Math.max(320, el.clientWidth);
    const height = Math.max(220, el.clientHeight);

    const scene = new THREE.Scene();
    const mood = LIGHTING_MOOD_META[lightingMood];
    const effectiveTime = timeOfDay === 'auto' ? arena.defaultTimeOfDay : timeOfDay;

    const primaryHex = mood.primary || arena.primaryAccent;
    const secondaryHex = mood.secondary || arena.secondaryAccent;

    // Sky / Fog adjustments by Time of Day
    const fogColor = new THREE.Color(arena.fogColor);
    const skyTop = new THREE.Color(arena.skyTop);
    const skyHorizon = new THREE.Color(arena.skyHorizon);
    if (effectiveTime === 'day') {
      skyTop.lerp(new THREE.Color('#2563eb'), 0.55);
      skyHorizon.lerp(new THREE.Color('#93c5fd'), 0.48);
      fogColor.lerp(new THREE.Color('#7aa2d6'), 0.42);
    } else if (effectiveTime === 'sunset') {
      skyTop.lerp(new THREE.Color('#2a1548'), 0.35);
      skyHorizon.lerp(new THREE.Color('#f97316'), 0.45);
      fogColor.lerp(new THREE.Color('#6b2a1c'), 0.35);
    } else if (effectiveTime === 'night') {
      skyTop.multiplyScalar(0.75);
      fogColor.multiplyScalar(0.8);
    }

    scene.background = fogColor;
    scene.fog = new THREE.FogExp2(fogColor.getHex(), arena.id === 'deep_space_station' ? 0.012 : 0.022);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 180);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = effectiveTime === 'day' ? 1.25 : 1.1;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    // Gradient Sky Dome
    const skyGeo = new THREE.SphereGeometry(85, 24, 16);
    const skyPos = skyGeo.attributes.position;
    const skyColors: number[] = [];
    for (let i = 0; i < skyPos.count; i++) {
      const y = skyPos.getY(i);
      const t = Math.max(0, Math.min(1, (y + 18) / 80));
      const c = skyHorizon.clone().lerp(skyTop, Math.pow(t, 0.72));
      skyColors.push(c.r, c.g, c.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
    const skyMesh = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false }),
    );
    scene.add(skyMesh);

    // Base Lighting
    const hemi = new THREE.HemisphereLight(
      skyHorizon.getHex(),
      new THREE.Color(arena.floorColor).getHex(),
      effectiveTime === 'day' ? 1.35 : 0.78,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', effectiveTime === 'day' ? 1.45 : 0.9);
    keyLight.position.set(8, 16, 10);
    scene.add(keyLight);

    const accentLight1 = new THREE.PointLight(primaryHex, 26, 26);
    accentLight1.position.set(-7, 6.5, -4);
    scene.add(accentLight1);

    const accentLight2 = new THREE.PointLight(secondaryHex, 24, 26);
    accentLight2.position.set(7, 6.5, -4);
    scene.add(accentLight2);

    // Main Stage Platform
    const stageRadius = formation === 'concert_line' ? 8.2 : 6.8;
    const stageMat = new THREE.MeshStandardMaterial({
      color: arena.floorColor,
      metalness: arena.id === 'deep_space_station' || arena.id === 'cyberpunk_rooftop' ? 0.65 : 0.25,
      roughness: arena.id === 'cyberpunk_rooftop' || arena.id === 'nordic_aurora' ? 0.22 : 0.65,
    });
    const stageMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(stageRadius, stageRadius + 0.5, 0.36, arena.id === 'volcano_obsidian' ? 8 : 40),
      stageMat,
    );
    stageMesh.position.y = -0.18;
    scene.add(stageMesh);

    // Glowing Stage Trim
    const stageTrim = new THREE.Mesh(
      new THREE.TorusGeometry(stageRadius, 0.05, 8, 48),
      new THREE.MeshBasicMaterial({ color: primaryHex }),
    );
    stageTrim.rotation.x = Math.PI / 2;
    stageTrim.position.y = 0.01;
    scene.add(stageTrim);

    // Ground Plane outside Stage
    const groundMesh = new THREE.Mesh(
      new THREE.CircleGeometry(72, 40),
      new THREE.MeshStandardMaterial({
        color:
          arena.id === 'volcano_obsidian'
            ? '#b91c1c'
            : arena.id === 'deep_space_station'
              ? '#02040a'
              : new THREE.Color(arena.floorColor).multiplyScalar(0.68),
        emissive: arena.id === 'volcano_obsidian' ? '#dc2626' : '#000000',
        emissiveIntensity: arena.id === 'volcano_obsidian' ? 0.85 : 0,
        roughness: 0.9,
      }),
    );
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -0.4;
    if (arena.id !== 'deep_space_station') {
      scene.add(groundMesh);
    }

    // =========================================================================
    // UNIQUE 3D ARCHITECTURE FOR ALL 10 VR ARENAS
    // =========================================================================
    const animatedProps: Array<(t: number, beatPulse: number) => void> = [];

    // Helper: Starfield
    const addStars = (count: number, minR = 35, maxR = 72) => {
      const pts: number[] = [];
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.55;
        const r = minR + Math.random() * (maxR - minR);
        pts.push(r * Math.sin(phi) * Math.cos(theta), Math.abs(r * Math.cos(phi)) + 3, r * Math.sin(phi) * Math.sin(theta));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      scene.add(
        new THREE.Points(
          geo,
          new THREE.PointsMaterial({ color: '#e2e8f0', size: 0.35, fog: false, transparent: true, opacity: 0.85 }),
        ),
      );
    };

    // Helper: Floating Particles (dust, snow, rain, embers)
    const addWeatherParticles = (colorHex: string, count: number, mode: 'rise' | 'fall' | 'drift') => {
      const pts = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pts[i * 3] = (Math.random() - 0.5) * 32;
        pts[i * 3 + 1] = Math.random() * 14;
        pts[i * 3 + 2] = (Math.random() - 0.5) * 32;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const mat = new THREE.PointsMaterial({
        color: colorHex,
        size: mode === 'fall' ? 0.16 : 0.22,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const points = new THREE.Points(geo, mat);
      scene.add(points);
      animatedProps.push(() => {
        const arr = geo.attributes.position.array as Float32Array;
        for (let i = 0; i < count; i++) {
          if (mode === 'rise') {
            arr[i * 3 + 1] += 0.045;
            if (arr[i * 3 + 1] > 14) arr[i * 3 + 1] = 0.1;
          } else if (mode === 'fall') {
            arr[i * 3 + 1] -= 0.14;
            if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 14;
          } else {
            arr[i * 3] += 0.03;
            if (arr[i * 3] > 16) arr[i * 3] = -16;
          }
        }
        geo.attributes.position.needsUpdate = true;
      });
    };

    if (arena.id === 'stadium_show' || arena.id === 'festival_sunset') {
      // Concert Truss Arch + Towers + Giant LED Screen + PA Stacks
      const trussMat = new THREE.MeshStandardMaterial({ color: '#27272f', metalness: 0.8, roughness: 0.3 });
      for (const sx of [-7.2, 7.2]) {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.5, 0.65), trussMat);
        tower.position.set(sx, 4.75, -5.8);
        scene.add(tower);
        const pa = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 3.2, 0.9),
          new THREE.MeshStandardMaterial({ color: '#111116', roughness: 0.7 }),
        );
        pa.position.set(sx * 1.15, 3.5, -5.2);
        scene.add(pa);
      }
      const headerBeam = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.65, 0.65), trussMat);
      headerBeam.position.set(0, 9.2, -5.8);
      scene.add(headerBeam);

      const ledMat = new THREE.MeshBasicMaterial({ color: primaryHex, transparent: true, opacity: 0.45 });
      const ledWall = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 4.8), ledMat);
      ledWall.position.set(0, 5.2, -6.1);
      scene.add(ledWall);
      animatedProps.push((t, beat) => {
        ledMat.opacity = 0.28 + beat * 0.35 + Math.sin(t * 2) * 0.06;
      });

      if (arena.id === 'festival_sunset') {
        // Sunset Giant Sun & Surrounding Hills
        const sun = new THREE.Mesh(
          new THREE.SphereGeometry(7.5, 24, 18),
          new THREE.MeshBasicMaterial({ color: '#fb923c', fog: false }),
        );
        sun.position.set(0, 8, -56);
        scene.add(sun);
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const hill = new THREE.Mesh(
            new THREE.ConeGeometry(12 + (i % 3) * 4, 8 + (i % 4) * 2.5, 7),
            new THREE.MeshStandardMaterial({ color: '#27191b', roughness: 1 }),
          );
          hill.position.set(Math.cos(ang) * 40, 3, Math.sin(ang) * 40);
          scene.add(hill);
        }
      } else {
        addStars(180);
      }
    } else if (arena.id === 'deep_space_station') {
      addStars(650, 26, 75);
      // Giant Glowing Earth Planet below the glass observation deck
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(18, 32, 24),
        new THREE.MeshStandardMaterial({
          color: '#1d4ed8',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.65,
          roughness: 0.55,
        }),
      );
      planet.position.set(0, -21, -24);
      scene.add(planet);

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(18.9, 28, 20),
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.16,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
        }),
      );
      halo.position.copy(planet.position);
      scene.add(halo);

      // Rotating Orbital Station Ring
      const stationRing = new THREE.Mesh(
        new THREE.TorusGeometry(13.5, 0.28, 10, 64),
        new THREE.MeshStandardMaterial({
          color: '#334155',
          emissive: secondaryHex,
          emissiveIntensity: 0.45,
          metalness: 0.85,
          roughness: 0.2,
        }),
      );
      stationRing.rotation.x = Math.PI / 2.2;
      stationRing.position.set(0, 4.5, -3);
      scene.add(stationRing);

      animatedProps.push((t) => {
        planet.rotation.y = t * 0.04;
        stationRing.rotation.z = t * 0.12;
      });
      addWeatherParticles('#7dd3fc', 90, 'drift');
    } else if (arena.id === 'mars_outpost') {
      addStars(160);
      // Red Martian Rocky Mesas & Geodesic Habitat Domes + Phobos & Deimos
      const rockMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.95 });
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const r = 18 + (i % 4) * 6;
        const h = 4 + (i % 5) * 2.5;
        const rock = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 5.5, h, 7), rockMat);
        rock.position.set(Math.cos(ang) * r, h / 2 - 0.5, Math.sin(ang) * r);
        scene.add(rock);
      }
      // Geodesic Colony Domes
      const domeMat = new THREE.MeshStandardMaterial({
        color: '#fed7aa',
        emissive: '#f97316',
        emissiveIntensity: 0.35,
        wireframe: true,
      });
      for (const [dx, dz, rad] of [
        [-11, -13, 3.8],
        [12, -11, 2.8],
      ] as const) {
        const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(rad, 2), domeMat);
        dome.position.set(dx, 0.2, dz);
        scene.add(dome);
      }
      // Twin Moons
      const phobos = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.4, 1),
        new THREE.MeshStandardMaterial({ color: '#d6b4a1', roughness: 0.9 }),
      );
      phobos.position.set(-14, 18, -32);
      scene.add(phobos);
      const deimos = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.8, 1),
        new THREE.MeshStandardMaterial({ color: '#e5d1c5', roughness: 0.9 }),
      );
      deimos.position.set(16, 22, -38);
      scene.add(deimos);
      addWeatherParticles('#fdba74', 120, 'drift');
    } else if (arena.id === 'cyberpunk_rooftop') {
      // Megacity Neon Skyscrapers + Glowing Windows + Rain
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2;
        const dist = 16 + (i % 3) * 7;
        const h = 14 + (i % 5) * 6;
        const bldg = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, h, 3.4),
          new THREE.MeshStandardMaterial({ color: '#0f101a', metalness: 0.6, roughness: 0.35 }),
        );
        bldg.position.set(Math.cos(ang) * dist, h / 2 - 8, Math.sin(ang) * dist);
        scene.add(bldg);

        const neonStrip = new THREE.Mesh(
          new THREE.BoxGeometry(3.55, 0.22, 3.55),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? primaryHex : secondaryHex }),
        );
        neonStrip.position.set(bldg.position.x, h - 8.5, bldg.position.z);
        scene.add(neonStrip);
      }
      addWeatherParticles('#67e8f9', 220, 'fall');
    } else if (arena.id === 'volcano_obsidian') {
      // Jagged Obsidian Spires + Rising Magma Embers
      const obsMat = new THREE.MeshStandardMaterial({
        color: '#18131a',
        metalness: 0.55,
        roughness: 0.4,
      });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const dist = 12 + (i % 3) * 5;
        const h = 6 + (i % 4) * 3.5;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, h, 5), obsMat);
        spire.position.set(Math.cos(ang) * dist, h / 2 - 0.5, Math.sin(ang) * dist);
        scene.add(spire);
      }
      addWeatherParticles('#fb923c', 180, 'rise');
    } else if (arena.id === 'jazz_club_lounge') {
      // Intimate Circular Brick Wall + Warm Hanging Tungsten Edison Bulbs
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(13.5, 13.5, 10, 28, 1, true),
        new THREE.MeshStandardMaterial({ color: '#2b1812', roughness: 0.9, side: THREE.BackSide }),
      );
      wall.position.y = 4.5;
      scene.add(wall);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const bx = Math.cos(ang) * 5.8;
        const bz = Math.sin(ang) * 5.8;
        const cord = new THREE.Mesh(
          new THREE.CylinderGeometry(0.015, 0.015, 3.5, 5),
          new THREE.MeshBasicMaterial({ color: '#18181b' }),
        );
        cord.position.set(bx, 6.5, bz);
        scene.add(cord);
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 10),
          new THREE.MeshBasicMaterial({ color: '#fde68a' }),
        );
        bulb.position.set(bx, 4.7, bz);
        scene.add(bulb);
      }
    } else if (arena.id === 'nordic_aurora') {
      addStars(380);
      // Snow-Capped Fjord Peaks + Undulating Translucent Aurora Ribbons + Snowfall
      const peakMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const h = 9 + (i % 4) * 3.5;
        const peak = new THREE.Mesh(new THREE.ConeGeometry(7.5, h, 5), peakMat);
        peak.position.set(Math.cos(ang) * 28, h / 2 - 0.5, Math.sin(ang) * 28);
        scene.add(peak);
      }
      const auroraRibbons: THREE.Mesh[] = [];
      for (let r = 0; r < 3; r++) {
        const ribbonGeo = new THREE.PlaneGeometry(36, 7.5, 24, 2);
        const ribbonMat = new THREE.MeshBasicMaterial({
          color: r % 2 === 0 ? '#34d399' : '#818cf8',
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
        ribbon.position.set((r - 1) * 5, 13 + r * 1.8, -22 - r * 4);
        ribbon.rotation.y = (r - 1) * 0.22;
        scene.add(ribbon);
        auroraRibbons.push(ribbon);
      }
      animatedProps.push((t) => {
        auroraRibbons.forEach((ribbon, idx) => {
          const pos = ribbon.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            pos.setZ(i, Math.sin(x * 0.18 + t * (0.9 + idx * 0.25)) * 2.4);
          }
          pos.needsUpdate = true;
        });
      });
      addWeatherParticles('#e0f2fe', 160, 'fall');
    } else if (arena.id === 'desert_canyon') {
      addStars(320);
      // Layered Red Rock Canyon Monoliths
      const canyonMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.92 });
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const h = 7 + (i % 4) * 3;
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, h, 6), canyonMat);
        mesa.position.set(Math.cos(ang) * 22, h / 2 - 0.5, Math.sin(ang) * 22);
        scene.add(mesa);
      }
    } else if (arena.id === 'synthwave_grid') {
      addStars(260);
      // Infinite Neon Grid + Retro Sun + Wireframe Mountains
      const grid = new THREE.GridHelper(90, 45, new THREE.Color(primaryHex), new THREE.Color(secondaryHex));
      grid.position.y = -0.35;
      scene.add(grid);
      const retroSun = new THREE.Mesh(
        new THREE.CircleGeometry(11, 32),
        new THREE.MeshBasicMaterial({ color: '#fb7185', fog: false }),
      );
      retroSun.position.set(0, 10, -48);
      scene.add(retroSun);
      for (let i = 0; i < 10; i++) {
        const x = -38 + i * 8.5;
        const mtn = new THREE.Mesh(
          new THREE.ConeGeometry(6.5, 7 + (i % 3) * 3.5, 4),
          new THREE.MeshBasicMaterial({ color: secondaryHex, wireframe: true }),
        );
        mtn.position.set(x, 3, -34);
        scene.add(mtn);
      }
    }

    // =========================================================================
    // AUDIO-REACTIVE DMX LASERS & PYRO JETS + CROWD ENERGY GLOW
    // =========================================================================
    const laserBeams: THREE.Mesh[] = [];
    if (fxLasers) {
      for (let i = 0; i < 6; i++) {
        const beamGeo = new THREE.ConeGeometry(0.75, 16, 12, 1, true);
        beamGeo.translate(0, -8, 0);
        const beamMat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? primaryHex : secondaryHex,
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(-6 + i * 2.4, 9.2, -5.5);
        scene.add(beam);
        laserBeams.push(beam);
      }
    }

    const pyroJets: THREE.Mesh[] = [];
    if (fxPyro) {
      for (let i = 0; i < 4; i++) {
        const ang = -0.9 + i * 0.6;
        const jetGeo = new THREE.ConeGeometry(0.45, 2.8, 12, 1, true);
        jetGeo.translate(0, 1.4, 0);
        const jetMat = new THREE.MeshBasicMaterial({
          color: '#ff7a1a',
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const jet = new THREE.Mesh(jetGeo, jetMat);
        jet.position.set(Math.sin(ang) * (stageRadius - 0.35), 0.05, Math.cos(ang) * (stageRadius - 0.35));
        scene.add(jet);
        pyroJets.push(jet);
      }
    }

    if (crowdIntensity > 0 && arena.id !== 'deep_space_station') {
      const crowdCount = Math.round(crowdIntensity * 2.2);
      const pts: number[] = [];
      for (let i = 0; i < crowdCount; i++) {
        const ang = (Math.random() - 0.5) * Math.PI * 1.15;
        const r = stageRadius + 2.2 + Math.random() * 10;
        pts.push(Math.sin(ang) * r, 0.35 + Math.random() * 0.75, Math.cos(ang) * r);
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const cMat = new THREE.PointsMaterial({
        color: '#fde68a',
        size: 0.24,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
      });
      const crowdPts = new THREE.Points(cGeo, cMat);
      scene.add(crowdPts);
      animatedProps.push((t, beat) => {
        crowdPts.position.y = Math.abs(Math.sin(t * (bpm / 30))) * 0.14 + beat * 0.08;
      });
    }

    // =========================================================================
    // 6 SIMULTANEOUS DRUMMER SLOTS IN CHOSEN STAGE FORMATION
    // =========================================================================
    const safeMax = Math.max(2, Math.min(6, maxPlayers));
    const slotTransforms = computeStageSlotTransforms(formation, safeMax);
    const slotByIndex = new Map<number, ArenaSlotPlayer>();
    players.forEach((p, idx) => {
      const s = Number.isFinite(p.slotIndex) ? p.slotIndex : idx;
      if (s >= 0 && s < safeMax) slotByIndex.set(s, p);
    });

    const kitAnimations: Array<{
      leftStick: THREE.Object3D;
      rightStick: THREE.Object3D;
      phase: number;
      occupied: boolean;
      eliminated: boolean;
      pyroFlame?: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      isRelayTurn: boolean;
    }> = [];

    slotTransforms.forEach((tf, idx) => {
      const occupant = slotByIndex.get(idx);
      const isOccupied = Boolean(occupant) || (players.length === 0 && idx < Math.min(safeMax, 3));
      const color = PLAYER_SLOT_COLORS[idx % PLAYER_SLOT_COLORS.length];
      const kit = buildMiniDrumKit(
        color,
        isOccupied,
        Boolean(occupant?.isFireMode),
        Boolean(occupant?.eliminated),
      );
      kit.group.position.set(tf.x, tf.y, tf.z);
      kit.group.rotation.y = tf.rotY;
      scene.add(kit.group);

      kitAnimations.push({
        leftStick: kit.leftStick,
        rightStick: kit.rightStick,
        phase: idx * 1.15,
        occupied: isOccupied,
        eliminated: Boolean(occupant?.eliminated),
        pyroFlame: kit.pyroFlame,
        ringMat: kit.ringMat,
        isRelayTurn: Boolean(occupant?.isRelayTurn),
      });
    });

    // Animation loop
    let raf = 0;
    const startTime = performance.now();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - startTime) / 1000;
      const beatSec = 60 / Math.max(60, Math.min(220, bpm));
      const beatFrac = (t % beatSec) / beatSec;
      const beatPulse = Math.pow(Math.max(0, 1 - beatFrac * 2.6), 2);

      // Camera positioning (Hero orbit / Stage close / Top formation)
      const preset = camPresetRef.current;
      if (!orbitRef.current.dragging && preset === 'hero') {
        orbitRef.current.yaw += 0.0022;
      }
      if (preset === 'top') {
        camera.position.lerp(new THREE.Vector3(0, 14.5, 4.5), 0.08);
        camera.lookAt(0, 0.5, 0);
      } else if (preset === 'stage') {
        camera.position.lerp(new THREE.Vector3(0, 3.2, 7.6), 0.08);
        camera.lookAt(0, 1.1, -1.2);
      } else {
        const dist = 12.2;
        const yaw = orbitRef.current.yaw;
        const pitch = Math.max(0.14, Math.min(0.95, orbitRef.current.pitch));
        const tx = Math.sin(yaw) * Math.cos(pitch) * dist;
        const ty = Math.sin(pitch) * dist + 1.4;
        const tz = Math.cos(yaw) * Math.cos(pitch) * dist;
        camera.position.lerp(new THREE.Vector3(tx, ty, tz), 0.12);
        camera.lookAt(0, 1.1, -0.4);
      }

      // Sweep DMX lasers & pulse pyro jets on beat
      laserBeams.forEach((b, idx) => {
        b.rotation.z = Math.sin(t * 1.1 + idx * 0.9) * 0.48;
        b.rotation.x = Math.cos(t * 0.8 + idx * 0.6) * 0.25 + 0.25;
      });
      pyroJets.forEach((jet, idx) => {
        const pulse = 0.55 + beatPulse * 0.85 + Math.sin(t * 9 + idx) * 0.12;
        jet.scale.set(1, pulse, 1);
      });

      // Animate drumsticks on occupied kits
      kitAnimations.forEach((k) => {
        if (k.occupied && !k.eliminated) {
          const speed = (bpm / 60) * Math.PI * 2;
          k.leftStick.rotation.x = -0.25 + Math.abs(Math.sin(t * speed * 0.5 + k.phase)) * 0.58;
          k.rightStick.rotation.x = -0.25 + Math.abs(Math.cos(t * speed * 0.5 + k.phase)) * 0.58;
        }
        if (k.pyroFlame) {
          k.pyroFlame.scale.y = 0.85 + Math.sin(t * 14 + k.phase) * 0.2;
        }
        if (k.isRelayTurn) {
          k.ringMat.opacity = 0.55 + Math.abs(Math.sin(t * 5)) * 0.45;
        }
      });

      animatedProps.forEach((fn) => fn(t, beatPulse));
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    const onResize = () => {
      if (!el) return;
      const w = Math.max(320, el.clientWidth);
      const h = Math.max(220, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    };
  }, [
    arena,
    formation,
    maxPlayers,
    lightingMood,
    timeOfDay,
    fxPyro,
    fxLasers,
    crowdIntensity,
    bpm,
    playersKey,
  ]);

  const handlePointerDown = (e: React.PointerEvent) => {
    orbitRef.current.dragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    setCamPreset('hero');
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.yaw -= dx * 0.008;
    orbitRef.current.pitch = Math.max(0.14, Math.min(0.95, orbitRef.current.pitch + dy * 0.006));
  };
  const handlePointerUp = () => {
    orbitRef.current.dragging = false;
  };

  return (
    <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
      {/* Top Stage Header Overlay */}
      <div className="px-3.5 py-2.5 bg-[#0d0d10] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: arena.primaryAccent }}
          />
          <span className="text-xs font-semibold text-zinc-100 truncate">
            Palco 3D Ao Vivo · {arena.namePt}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono text-zinc-300 shrink-0">
            {arena.category}
          </span>
        </div>

        <div className="flex items-center gap-1 text-[10px]">
          {(
            [
              ['hero', 'Órbita'],
              ['stage', 'Palco'],
              ['top', 'Formação'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setCamPreset(id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded transition cursor-pointer ${
                camPreset === id
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'bg-[#18181c] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Camera className="w-3 h-3" />
              <span>{lbl}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Three.js 3D Stage Canvas */}
      <div
        className={`relative w-full select-none cursor-grab active:cursor-grabbing ${
          compact ? 'h-[260px]' : 'h-[310px]'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div ref={containerRef} className="w-full h-full" />

        {/* Bottom-left Stage Spec Pill */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          <span className="px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-200 inline-flex items-center gap-1">
            <Users className="w-3 h-3 text-[#ff6448]" />
            <span>
              {players.length > 0 ? `${players.length}/${maxPlayers}` : `${maxPlayers} slots VR`}
            </span>
          </span>
          {fxLasers && (
            <span className="px-2 py-0.5 rounded bg-black/75 border border-white/15 text-sky-300 inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>DMX Lasers</span>
            </span>
          )}
          {fxPyro && (
            <span className="px-2 py-0.5 rounded bg-black/75 border border-white/15 text-amber-300 inline-flex items-center gap-1">
              <Flame className="w-3 h-3" />
              <span>Pirotecnia</span>
            </span>
          )}
          <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-300">
            <Volume2 className="w-3 h-3 text-emerald-300" />
            <span>{arena.acousticProfile}</span>
          </span>
        </div>

        {/* Bottom-right Drag Hint */}
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 border border-white/10 text-[10px] text-zinc-400">
          Arraste para girar o cenário 3D
        </div>
      </div>

      {/* 6 Simultaneous Drummer Slots Strip */}
      <div className="px-3.5 py-2 bg-[#0d0d10] border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
        {Array.from({ length: Math.max(2, Math.min(6, maxPlayers)) }).map((_, i) => {
          const occupant = players.find((p) => p.slotIndex === i);
          const color = PLAYER_SLOT_COLORS[i % PLAYER_SLOT_COLORS.length];
          return (
            <div
              key={i}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono ${
                occupant
                  ? 'bg-[#18181c] border-white/15 text-zinc-100'
                  : 'bg-[#09090b] border-white/[0.06] text-zinc-500'
              }`}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span>Slot {i + 1}:</span>
              <span className={occupant ? 'font-semibold text-zinc-100' : 'text-zinc-500'}>
                {occupant ? occupant.displayName : 'Livre'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
