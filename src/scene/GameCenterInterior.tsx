import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { preloadSafeGLTF } from './safeTextureLoader';
import { calibrateHeroGlbAsset } from './heroAssetAndArchPolish';
import { LayeredZoneGroup } from './MallLodEngine';
import { StaticBakedModelGroup } from './staticModelLocalCache';
import { OpenFrontagePlanter } from './BlueprintNewShops';
import { BlenderVrmNpcModel } from './BlenderVrmNpcModel';
import { pickZoneNpcGlbUrl } from './npcGlbPool';
import { stepNpcSafeLocomotion, type NpcLocomotionState } from './npcRules';
import {
  getSharedMatteCushionGrainMap,
  getSharedPaddedDiskGeo,
  getSharedRoundedBoxGeo
} from './roundedCushionGeo';
import {
  BAR_COUNTER_TOP_Y,
  CLAW_MACHINE_ZONES,
  CLAW_STOOL_SEAT_Y,
  FISH_ARCADE_SEATS,
  FISH_ARCADE_TABLES,
  FISH_STOOL_SEAT_Y,
  getSeatedNpcsForFishTable,
  GUN_ARCADE_CABINETS,
  GUN_STOOL_SEAT_Y,
  isPlayerNearBilliardsTable,
  liveBarDrinksState,
  subscribeBarDrinks,
  type PlacedBarDrink,
  type SeatedFishCustomerNpcDef
} from './gameCenterState';
import { BILLIARDS_CHALLENGER_ROSTER, BILLIARDS_MODELS } from '../game/billiards/types';
import { livePlayerTransform } from './characterRefinement';
import { useGameStore } from '../store/useGameStore';
import { pickRandomFishingBackground } from '../game/fishShooter/types';
import { InteractiveClawMachine3D } from './InteractiveClawMachine3D';

/**
 * Generates crisp procedural CanvasTextures for the merged 40m × 15m GAME CENTER
 * (Ô 5 + corridor + Ô 6: X ∈ [13.0, 53.0], Z ∈ [-53.0, -38.0]).
 */
function createGameCenterTextures() {
  // 1. Grand Facade Backlit Marquee ("GAME CENTER" — AEON Dream Games red/white/neon style)
  const makeMarqueeTex = () => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const bg = ctx.createLinearGradient(0, 0, c.width, 0);
    bg.addColorStop(0, '#991b1b');
    bg.addColorStop(0.22, '#e11d48');
    bg.addColorStop(0.5, '#dc2626');
    bg.addColorStop(0.78, '#c026d3');
    bg.addColorStop(1, '#7e22ce');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle glossy arcade chevron sheen
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = -120; x < c.width + 120; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 12, c.height);
      ctx.lineTo(x - 44, c.height);
      ctx.closePath();
      ctx.fill();
    }

    // Top & bottom neon accent trim
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, c.width, 10);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, c.height - 10, c.width, 10);

    // Kicker
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 28px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText('★ SUPER AMUSEMENT · ARCADE · GẮP THÚ · ĐUA XE · BÁN XÈNG / XU ★', c.width / 2, 46);

    // Giant 3D-extruded "GAME CENTER" lettering
    ctx.font = '900 132px "Arial Black", "Segoe UI", sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#18181b';
    ctx.strokeText('GAME CENTER', c.width / 2, 154);

    const txtGrad = ctx.createLinearGradient(0, 92, 0, 210);
    txtGrad.addColorStop(0, '#ffffff');
    txtGrad.addColorStop(0.58, '#f8fafc');
    txtGrad.addColorStop(1, '#fde68a');
    ctx.fillStyle = txtGrad;
    ctx.fillText('GAME CENTER', c.width / 2, 150);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  // 2. Deep Charcoal-Graphite Herringbone & Geometric Basalt Tile Floor (Nền tối hơn, hoa văn gạch mới)
  const makeFloorTex = () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d')!;

    // Balanced medium slate-stone base ("sáng màu đá lát hơn 1 chút" so floor shadows & stone grain read crisply)
    const base = ctx.createLinearGradient(0, 0, 1024, 512);
    base.addColorStop(0, '#465062');
    base.addColorStop(0.5, '#3d4657');
    base.addColorStop(1, '#495466');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 512);

    // Stylish interlocking chevron / herringbone architectural stone tiles
    const stepX = 64;
    const stepY = 64;
    for (let gx = -64; gx < 1088; gx += stepX) {
      for (let gy = -64; gy < 576; gy += stepY) {
        const col = Math.floor(gx / stepX);
        const row = Math.floor(gy / stepY);
        const flip = (col & 1) === 0;
        const shadeIdx = (col * 3 + row * 5) & 3;
        const shades = ['#4b5668', '#3f4859', '#535f73', '#394252'];
        ctx.fillStyle = shades[shadeIdx];

        ctx.beginPath();
        if (flip) {
          ctx.moveTo(gx, gy + 16);
          ctx.lineTo(gx + stepX, gy);
          ctx.lineTo(gx + stepX, gy + stepY - 16);
          ctx.lineTo(gx, gy + stepY);
        } else {
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx + stepX, gy + 16);
          ctx.lineTo(gx + stepX, gy + stepY);
          ctx.lineTo(gx, gy + stepY - 16);
        }
        ctx.closePath();
        ctx.fill();

        // Crisp recessed dark-graphite grout outline
        ctx.strokeStyle = 'rgba(10, 13, 20, 0.72)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Subtle satin mineral sheen highlight along top bevel
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (flip) {
          ctx.moveTo(gx + 3, gy + 17);
          ctx.lineTo(gx + stepX - 3, gy + 2);
        } else {
          ctx.moveTo(gx + 3, gy + 2);
          ctx.lineTo(gx + stepX - 3, gy + 17);
        }
        ctx.stroke();
      }
    }

    // Subtle matte basalt mineral micro-speckle
    for (let i = 0; i < 650; i++) {
      const sx = (i * 173.3) % 1024;
      const sy = (i * 97.7) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(203, 213, 225, 0.05)' : 'rgba(9, 12, 18, 0.14)';
      ctx.fillRect(sx, sy, 2.5, 2.5);
    }

    // Subtle deep slate perimeter border band
    ctx.strokeStyle = '#181d27';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 988, 476);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  // 3. Token & Coin Bar Illuminated Front Panel ("QUẦY BÁN XÈNG · XU · ĐỔI QUÀ")
  const makeTokenBarFrontTex = () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 1024, 256);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#3b0764');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    // Neon diagonal equalizer bars
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.18)' : 'rgba(244,114,182,0.18)';
      ctx.fillRect(i * 44 + 8, 22, 16, 212);
    }

    // Glowing border frame
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 236);
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 980, 212);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = '900 58px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillText('QUẦY BÁN XÈNG · XU CHƠI GAME', 512, 96);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = '800 32px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.fillText('20K = 4 XU   ·   50K = 12 XU   ·   100K = 28 XU   ·   ĐỔI QUÀ VIP', 512, 178);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 4. Token Bar Overhead Neon Marquee ("TOKEN BAR · BÁN XÈNG / XU")
  const makeBarCanopyTex = () => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#140826';
    ctx.fillRect(0, 0, 1024, 160);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 1012, 148);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px "Arial Black", sans-serif';
    ctx.fillText('★ TOKEN BAR · BÁN XÈNG / XU ★', 512, 82);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 5. POS Computer Screen Texture (Token Sales UI)
  const makePosScreenTex = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 512, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px "Inter", sans-serif';
    ctx.fillText('GAME CENTER POS · BÁN XU', 18, 32);

    const cards = [
      { label: '4 XU', price: '20.000đ', color: '#0284c7', x: 18, y: 68 },
      { label: '12 XU', price: '50.000đ', color: '#9333ea', x: 180, y: 68 },
      { label: '28 XU', price: '100.000đ', color: '#db2777', x: 342, y: 68 },
      { label: '65 XU', price: '200.000đ', color: '#d97706', x: 18, y: 174 },
      { label: 'THẺ VIP', price: '500.000đ', color: '#059669', x: 180, y: 174 },
      { label: 'ĐỔI QUÀ', price: 'TICKET', color: '#e11d48', x: 342, y: 174 }
    ];
    for (const card of cards) {
      ctx.fillStyle = card.color;
      ctx.fillRect(card.x, card.y, 150, 90);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 24px "Arial", sans-serif';
      ctx.fillText(card.label, card.x + 14, card.y + 38);
      ctx.fillStyle = '#fef08a';
      ctx.font = '700 18px "Arial", sans-serif';
      ctx.fillText(card.price, card.x + 14, card.y + 70);
    }

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(18, 276, 476, 30);
    ctx.fillStyle = '#052e16';
    ctx.font = '900 18px "Arial", sans-serif';
    ctx.fillText('● SẴN SÀNG XUẤT XÈNG / QUÉT MÃ QR', 82, 297);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 6. Entrance Promo Standee ("HÔM NAY CÓ GÌ HOT! · 1 XU ĐÂY!" — Photo 3 style)
  const makeStandeeTex = (variant: 'hot' | 'vip') => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    if (variant === 'hot') {
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.5, '#bae6fd');
      g.addColorStop(1, '#fbcfe8');
    } else {
      g.addColorStop(0, '#581c87');
      g.addColorStop(0.5, '#7e22ce');
      g.addColorStop(1, '#ec4899');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = variant === 'hot' ? '#f43f5e' : '#fde047';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 496);

    ctx.textAlign = 'center';
    if (variant === 'hot') {
      ctx.fillStyle = '#e11d48';
      ctx.font = '900 40px "Arial Black", sans-serif';
      ctx.fillText('HÔM NAY', 128, 92);
      ctx.fillStyle = '#0284c7';
      ctx.font = '900 44px "Arial Black", sans-serif';
      ctx.fillText('CÓ GÌ', 128, 162);
      ctx.fillStyle = '#ea580c';
      ctx.font = '900 60px "Arial Black", sans-serif';
      ctx.fillText('HOT!', 128, 242);
      ctx.fillStyle = '#1e293b';
      ctx.font = '800 28px "Arial", sans-serif';
      ctx.fillText('★ 1 XU ĐÂY ★', 128, 330);
      ctx.fillText('GẮP THÚ SIÊU DỄ', 128, 386);
      ctx.fillText('QUẦY ĐỔI XÈNG', 128, 440);
    } else {
      ctx.fillStyle = '#fde047';
      ctx.font = '900 32px "Arial Black", sans-serif';
      ctx.fillText('MEMBERSHIP', 128, 96);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px "Arial Black", sans-serif';
      ctx.fillText('50.000đ', 128, 182);
      ctx.fillStyle = '#67e8f9';
      ctx.font = '800 28px "Arial", sans-serif';
      ctx.fillText('TẶNG THÊM XU', 128, 272);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "Arial", sans-serif';
      ctx.fillText('ĐUA XE · BÓNG RỔ', 128, 344);
      ctx.fillText('JAZZ HERO DRUM', 128, 392);
      ctx.fillText('TAIKO · AIR HOCKEY', 128, 440);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 7. Jazz Hero II Screen Texture (Photo 1 style)
  const makeJazzScreenTex = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(256, 128, 18, 256, 128, 280);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#38bdf8');
    g.addColorStop(0.75, '#4f46e5');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 58px "Arial Black", sans-serif';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    ctx.strokeText('JAZZ HERO II', 256, 122);
    ctx.fillText('JAZZ HERO II', 256, 122);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 24px "Arial", sans-serif';
    ctx.fillText('INSERT COIN · DRUM RHYTHM STAGE', 256, 190);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 8. Basketball 999 LED Scoreboard Texture (Photo 1 right side)
  const makeBasketballTex = () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 24px "Arial", sans-serif';
    ctx.fillText('STREET HOOPS', 128, 34);
    ctx.fillStyle = '#ff2a55';
    ctx.font = '900 58px "Courier New", monospace';
    ctx.fillText('999', 128, 96);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // 9. Arcade Fish Shooting Table Screen Texture: uses a random uploaded ocean background image auto-scaled to the tabletop + extracted PNG fishes!
  const makeFishTableScreenTex = (bgUrl?: string) => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 400;
    const ctx = c.getContext('2d')!;
    const chosenBgUrl = bgUrl ?? pickRandomFishingBackground();
    const bgImg = new Image();
    bgImg.src = chosenBgUrl;

    const drawBase = (loadedImgs: Array<{ img: HTMLImageElement; x: number; y: number; w: number; flip?: boolean }>) => {
      if (bgImg.complete && bgImg.naturalWidth > 0) {
        // Auto-scale uploaded ocean background image 1:1 across the entire tabletop surface!
        ctx.drawImage(bgImg, 0, 0, c.width, c.height);
      } else {
        ctx.fillStyle = '#074e78';
        ctx.fillRect(0, 0, c.width, c.height);
      }

      for (const item of loadedImgs) {
        if (!item.img.complete || item.img.naturalWidth <= 0) continue;
        const h = item.w * (item.img.naturalHeight / item.img.naturalWidth);
        ctx.save();
        ctx.translate(item.x, item.y);
        if (item.flip) ctx.scale(-1, 1);
        ctx.drawImage(item.img, -item.w / 2, -h / 2, item.w, h);
        ctx.restore();
      }
    };

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const placements: Array<{ url: string; x: number; y: number; w: number; flip?: boolean }> = [
      { url: '/textures/gameshop/Fishing/boss_great_shark.png', x: 318, y: 195, w: 175 },
      { url: '/textures/gameshop/Fishing/boss_blue_whale.png', x: 136, y: 128, w: 128 },
      { url: '/textures/gameshop/Fishing/manta_stingray.png', x: 506, y: 132, w: 112, flip: true },
      { url: '/textures/gameshop/Fishing/sea_turtle_green.png', x: 492, y: 274, w: 94, flip: true },
      { url: '/textures/gameshop/Fishing/octopus_giant.png', x: 142, y: 282, w: 92 },
      { url: '/textures/gameshop/Fishing/angelfish_royal.png', x: 268, y: 298, w: 68 },
      { url: '/textures/gameshop/Fishing/clownfish_nemo.png', x: 382, y: 110, w: 58, flip: true },
      { url: '/textures/gameshop/Fishing/clownfish_nemo.png', x: 432, y: 92, w: 50, flip: true },
      { url: '/textures/gameshop/Fishing/jellyfish_pink.png', x: 242, y: 102, w: 60 }
    ];

    const loaded = placements.map((p) => {
      const img = new Image();
      img.src = p.url;
      return { ...p, img };
    });

    drawBase(loaded);
    bgImg.onload = () => {
      drawBase(loaded);
      tex.needsUpdate = true;
    };
    for (const item of loaded) {
      item.img.onload = () => {
        drawBase(loaded);
        tex.needsUpdate = true;
      };
    }

    return tex;
  };

  // 10. X-SHOT / Gun Strike / AR Sniper Fruit-Shooting Screen Textures (with extracted PNG fruits & Red-X Black Bomb!)
  const makeGunScreenTex = (variant: 'desert' | 'hunters' | 'sniper') => {
    const c = document.createElement('canvas');
    c.width = variant === 'desert' ? 360 : 512;
    c.height = variant === 'desert' ? 512 : 320;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const spriteSpecs = [
      { url: '/textures/gameshop/Shooting/watermelon_half.png', rx: 0.24, ry: 0.34, rw: 0.19, rot: -0.25 },
      { url: '/textures/gameshop/Shooting/pineapple.png', rx: 0.77, ry: 0.32, rw: 0.17, rot: 0.22 },
      { url: '/textures/gameshop/Shooting/dragon_fruit.png', rx: 0.48, ry: 0.24, rw: 0.16, rot: -0.15 },
      { url: '/textures/gameshop/Shooting/orange_half.png', rx: 0.20, ry: 0.66, rw: 0.14, rot: 0.35 },
      { url: '/textures/gameshop/Shooting/kiwi_half.png', rx: 0.79, ry: 0.68, rw: 0.13, rot: -0.3 },
      { url: '/textures/gameshop/Shooting/strawberry.png', rx: 0.38, ry: 0.56, rw: 0.11, rot: 0.18 },
      { url: '/textures/gameshop/Shooting/black_bomb.png', rx: 0.63, ry: 0.52, rw: 0.16, rot: 0.12 }
    ];
    const loaded = spriteSpecs.map((sp) => {
      const img = new Image();
      img.src = sp.url;
      return { ...sp, img };
    });

    const paint = () => {
      const w = c.width;
      const h = c.height;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      if (variant === 'sniper') {
        g.addColorStop(0, '#0c4a6e');
        g.addColorStop(0.55, '#082f49');
        g.addColorStop(1, '#020617');
      } else if (variant === 'desert') {
        g.addColorStop(0, '#4a044e');
        g.addColorStop(0.52, '#1e1b4b');
        g.addColorStop(1, '#09090b');
      } else {
        g.addColorStop(0, '#3f1d0b');
        g.addColorStop(0.58, '#1c1917');
        g.addColorStop(1, '#09090b');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Dynamic arcade starburst rays
      ctx.save();
      ctx.translate(w * 0.5, h * 0.48);
      for (let i = 0; i < 18; i++) {
        ctx.rotate((Math.PI * 2) / 18);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(244, 114, 182, 0.06)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-22, Math.max(w, h));
        ctx.lineTo(22, Math.max(w, h));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      for (const s of loaded) {
        if (s.img.complete && s.img.naturalWidth > 0) {
          const dw = w * s.rw;
          const dh = dw * (s.img.naturalHeight / s.img.naturalWidth);
          ctx.save();
          ctx.translate(w * s.rx, h * s.ry);
          ctx.rotate(s.rot);
          ctx.drawImage(s.img, -dw * 0.5, -dh * 0.5, dw, dh);
          ctx.restore();
        }
      }

      if (variant === 'sniper') {
        // 4 tactical sniper scope circles across top (Reference Photo 8!)
        for (let i = 0; i < 4; i++) {
          const cx = 68 + i * 125;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cx, 54, 36, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - 36, 54);
          ctx.lineTo(cx + 36, 54);
          ctx.moveTo(cx, 18);
          ctx.lineTo(cx, 90);
          ctx.stroke();
        }
      } else {
        // Glowing target reticle ring
        const cx = w * 0.44;
        const cy = h * 0.44;
        ctx.strokeStyle = variant === 'desert' ? '#f472b6' : '#22d3ee';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.moveTo(cx - 48, cy);
        ctx.lineTo(cx + 48, cy);
        ctx.moveTo(cx, cy - 48);
        ctx.lineTo(cx, cy + 48);
        ctx.stroke();
      }

      ctx.strokeStyle = variant === 'desert' ? '#facc15' : '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      tex.needsUpdate = true;
    };

    paint();
    for (const s of loaded) {
      s.img.onload = paint;
    }
    return tex;
  };

  const fishBgA = pickRandomFishingBackground();
  const fishBgB = pickRandomFishingBackground(fishBgA);

  return {
    marquee: makeMarqueeTex(),
    floor: makeFloorTex(),
    tokenBarFront: makeTokenBarFrontTex(),
    barCanopy: makeBarCanopyTex(),
    posScreen: makePosScreenTex(),
    standeeHot: makeStandeeTex('hot'),
    standeeVip: makeStandeeTex('vip'),
    jazzScreen: makeJazzScreenTex(),
    basketballScore: makeBasketballTex(),
    fishTableScreenA: makeFishTableScreenTex(fishBgA),
    fishTableScreenB: makeFishTableScreenTex(fishBgB),
    gunDesertScreen: makeGunScreenTex('desert'),
    gunHuntersScreen: makeGunScreenTex('hunters'),
    arSniperScreen: makeGunScreenTex('sniper')
  };
}

/**
 * Live Animated Game Center Token Bar Staff NPC (Blender VRM->GLB: npc6.glb & npc7.glb)
 * standing behind the POS computers, typing on the token register, and waving warmly to visitors!
 */
function TokenBarStaffNpc({
  position,
  seed,
  modelUrl
}: {
  position: [number, number, number];
  seed: number;
  modelUrl: string;
}) {
  return (
    <group position={position} rotation={[0, 0, 0]}>
      <BlenderVrmNpcModel url={modelUrl} mode="cashier" seed={seed} />
    </group>
  );
}

/**
 * Live Animated Game Center Security Guard NPC (Blender BaoVe.vrm -> npc_baove.glb)
 * keeping watch near the arcade hall entrance via universal anti-clipping & anti-backward-walk rules.
 */
function GameCenterGuardNpc({ position }: { position: [number, number, number] }) {
  const groupRef = useRef<THREE.Group>(null);
  const walkWRef = useRef(0);
  const walkPRef = useRef(0);
  const locoRef = useRef<NpcLocomotionState & { wpIdx: number; pauseUntil: number }>({
    x: position[0],
    z: position[2],
    rotY: 0,
    walkWeight: 0,
    walkPhase: 0,
    wpIdx: 0,
    pauseUntil: 0
  });

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const st = locoRef.current;
    const waypoints: ReadonlyArray<[number, number]> = [
      [position[0] - 0.65, position[2]],
      [position[0] + 0.75, position[2]]
    ];
    if (t >= st.pauseUntil) {
      const [tx, tz] = waypoints[st.wpIdx % waypoints.length];
      const { arrived, blocked } = stepNpcSafeLocomotion(st, tx, tz, {
        npcId: 'gamecenter_guard_baove',
        gender: 'male',
        speed: 0.48,
        radius: 0.36,
        isStaff: true
      });
      if (arrived || blocked) {
        st.wpIdx = (st.wpIdx + 1) % waypoints.length;
        st.pauseUntil = t + 4.0;
      }
    } else {
      st.walkWeight += (0 - st.walkWeight) * 0.14;
    }
    walkWRef.current = st.walkWeight;
    walkPRef.current = st.walkPhase;
    groupRef.current.position.set(st.x, position[1], st.z);
    groupRef.current.rotation.y = st.rotY;
  });

  return (
    <group ref={groupRef} position={position}>
      <BlenderVrmNpcModel
        url="/models/npcs/npc_baove.glb"
        mode="guard"
        seed={799}
        heldProp="none"
        walkWeightRef={walkWRef}
        walkPhaseRef={walkPRef}
      />
    </group>
  );
}

/**
 * Animated Neon LED Ceiling Halo Rings for the Game Center.
 */
function AnimatedGameCenterLighting() {
  return (
    <group>
      {/* Suspended Purple/Cyan Glowing LED Halo Ceiling Rings */}
      {([20.5, 33.0, 45.5] as const).map((rx, idx) => (
        <group key={`halo-${idx}`} position={[rx, 4.78, -44.2]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.85, 0.14, 12, 36]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.28} metalness={0.35} />
          </mesh>
          <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.68, 0.06, 10, 36]} />
            <meshStandardMaterial
              color={idx === 1 ? '#f472b6' : '#a855f7'}
              emissive={idx === 1 ? '#ec4899' : '#c084fc'}
              emissiveIntensity={2.1}
            />
          </mesh>
          <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.15, 0.045, 10, 32]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#22d3ee"
              emissiveIntensity={1.9}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const LUXURY_BAR_GLB_URL = '/models/shops/game/quay_bar_game.glb?v=3';
const BILLIARDS_TABLE_GLB_URL = BILLIARDS_MODELS.tableGlb;

let _luxuryBarCache: THREE.Object3D | null = null;
let _luxuryBarPromise: Promise<THREE.Object3D | null> | null = null;
function loadLuxuryBarScene(): Promise<THREE.Object3D | null> {
  if (_luxuryBarCache) return Promise.resolve(_luxuryBarCache);
  if (_luxuryBarPromise) return _luxuryBarPromise;
  _luxuryBarPromise = preloadSafeGLTF(LUXURY_BAR_GLB_URL)
    .then((gltf) => {
      if (gltf?.scene) {
        calibrateHeroGlbAsset(gltf.scene);
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial;
            if (!std || std.name !== 'Mat_BlackGraniteCounter') continue;
            if (std.map) {
              std.map.wrapS = THREE.RepeatWrapping;
              std.map.wrapT = THREE.RepeatWrapping;
              std.map.colorSpace = THREE.SRGBColorSpace;
              std.map.anisotropy = 4;
              std.map.needsUpdate = true;
            }
            std.roughness = 0.16;
            std.metalness = 0.06;
            std.envMapIntensity = 0.95;
            std.emissive.setRGB(0, 0, 0);
            std.emissiveIntensity = 0;
            std.needsUpdate = true;
          }
        });
        _luxuryBarCache = gltf.scene;
        return gltf.scene;
      }
      return null;
    })
    .catch(() => null);
  return _luxuryBarPromise;
}

let _billiardsCache: THREE.Object3D | null = null;
let _billiardsPromise: Promise<THREE.Object3D | null> | null = null;
function loadBilliardsScene(): Promise<THREE.Object3D | null> {
  if (_billiardsCache) return Promise.resolve(_billiardsCache);
  if (_billiardsPromise) return _billiardsPromise;
  _billiardsPromise = preloadSafeGLTF(BILLIARDS_TABLE_GLB_URL)
    .then((gltf) => {
      if (gltf?.scene) {
        calibrateHeroGlbAsset(gltf.scene);
        _billiardsCache = gltf.scene;
        return gltf.scene;
      }
      return null;
    })
    .catch(() => null);
  return _billiardsPromise;
}

function BarDrinkGlass3D({ item }: { item: PlacedBarDrink }) {
  const { drink, x, z } = item;
  const kind = drink.glassKind;
  return (
    <group position={[x, BAR_COUNTER_TOP_Y + 0.002, z]}>
      {/* Matte dark bronze coaster casting/receiving shadow on patterned jade counter */}
      <mesh position={[0, 0.004, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.056, 0.058, 0.008, 18]} />
        <meshStandardMaterial color="#3b2618" roughness={0.68} metalness={0.18} />
      </mesh>
      {kind === 'cocktail' && (
        <group>
          <mesh position={[0, 0.014, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.034, 0.036, 0.008, 16]} />
            <meshPhysicalMaterial color="#e2f1ff" roughness={0.08} metalness={0.05} transparent opacity={0.68} />
          </mesh>
          <mesh position={[0, 0.068, 0]} castShadow>
            <cylinderGeometry args={[0.0045, 0.005, 0.105, 10]} />
            <meshPhysicalMaterial color="#e2f1ff" roughness={0.08} transparent opacity={0.72} />
          </mesh>
          <mesh position={[0, 0.145, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.052, 0.008, 0.068, 18]} />
            <meshPhysicalMaterial color="#ffffff" roughness={0.06} transparent opacity={0.45} />
          </mesh>
          <mesh position={[0, 0.144, 0]} castShadow>
            <cylinderGeometry args={[0.044, 0.01, 0.048, 16]} />
            <meshStandardMaterial color={drink.liquidColor} roughness={0.16} metalness={0.08} emissive={drink.liquidColor} emissiveIntensity={0.18} />
          </mesh>
          {/* Garnish citrus slice on rim */}
          <mesh position={[0.044, 0.175, 0]} rotation={[0.2, 0, -0.4]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.005, 12]} />
            <meshStandardMaterial color="#bef264" roughness={0.42} />
          </mesh>
        </group>
      )}
      {kind === 'tall' && (
        <group>
          <mesh position={[0, 0.088, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.036, 0.03, 0.16, 18]} />
            <meshPhysicalMaterial color="#f1f5f9" roughness={0.08} transparent opacity={0.42} />
          </mesh>
          <mesh position={[0, 0.078, 0]} castShadow>
            <cylinderGeometry args={[0.031, 0.026, 0.125, 16]} />
            <meshStandardMaterial color={drink.liquidColor} roughness={0.18} emissive={drink.liquidColor} emissiveIntensity={0.14} />
          </mesh>
          <mesh position={[0.01, 0.14, 0.004]} rotation={[0, 0, -0.18]} castShadow>
            <cylinderGeometry args={[0.0032, 0.0032, 0.14, 8]} />
            <meshStandardMaterial color="#fef08a" roughness={0.35} />
          </mesh>
        </group>
      )}
      {kind === 'beer' && (
        <group>
          <mesh position={[0, 0.082, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.042, 0.038, 0.15, 18]} />
            <meshPhysicalMaterial color="#f8fafc" roughness={0.1} transparent opacity={0.44} />
          </mesh>
          <mesh position={[0, 0.068, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.033, 0.11, 16]} />
            <meshStandardMaterial color={drink.liquidColor} roughness={0.2} emissive="#d97706" emissiveIntensity={0.14} />
          </mesh>
          <mesh position={[0, 0.132, 0]} castShadow>
            <cylinderGeometry args={[0.037, 0.036, 0.026, 16]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.78} />
          </mesh>
          <mesh position={[0.048, 0.082, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <torusGeometry args={[0.028, 0.006, 8, 14, Math.PI]} />
            <meshPhysicalMaterial color="#f8fafc" roughness={0.12} transparent opacity={0.62} />
          </mesh>
        </group>
      )}
      {kind === 'mug' && (
        <group>
          <mesh position={[0, 0.056, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.038, 0.034, 0.098, 18]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.06} />
          </mesh>
          <mesh position={[0, 0.094, 0]}>
            <cylinderGeometry args={[0.033, 0.033, 0.008, 16]} />
            <meshStandardMaterial color={drink.liquidColor} roughness={0.15} />
          </mesh>
          <mesh position={[0.042, 0.056, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <torusGeometry args={[0.022, 0.0055, 8, 14, Math.PI]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.28} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function PlacedBarDrinksLayer() {
  useSyncExternalStore(
    subscribeBarDrinks,
    () => liveBarDrinksState.version,
    () => liveBarDrinksState.version
  );
  const drinks = Object.values(liveBarDrinksState.drinksBySeat);
  if (drinks.length === 0) return null;
  return (
    <group name="gamecenter-bar-placed-drinks">
      {drinks.map((item) => (
        <BarDrinkGlass3D key={item.seatId} item={item} />
      ))}
    </group>
  );
}

/**
 * Luxury Jade-Onyx & Walnut Slatted Game Center Bar (Blender GLB: quay_bar_game.glb)
 * Features backlit jade marble countertop, fluted acrylic front, illuminated 3-tier liquor
 * cabinets with reflective glass bottles, POS terminal, open staff work bay, and 5 velvet stools.
 */
function LuxuryGameBar3D() {
  const [barObj, setBarObj] = useState<THREE.Object3D | null>(() =>
    _luxuryBarCache ? _luxuryBarCache.clone(true) : null
  );

  useEffect(() => {
    if (barObj) return;
    let cancelled = false;
    loadLuxuryBarScene().then((src) => {
      if (!cancelled && src) {
        setBarObj(src.clone(true));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [barObj]);

  return (
    <group name="gamecenter-luxury-bar-root">
      <group position={[33.0, 0, -50.1]}>
        {barObj && <primitive object={barObj} />}
        {/* Illuminated Liquor Cabinet Shelf Lights reflecting off the glass bottles */}
        <pointLight position={[-1.72, 2.08, -1.12]} color="#fff3d6" intensity={8.5} distance={4.8} decay={2} />
        <pointLight position={[1.72, 2.08, -1.12]} color="#fff3d6" intensity={8.5} distance={4.8} decay={2} />
        {/* Emerald Jade Monolith Accent Glow */}
        <pointLight position={[0, 1.68, -1.02]} color="#34d399" intensity={4.2} distance={4.6} decay={2} />
        {/* Warm Pendant Downlights over Jade Countertop & Drinks (with shadow casting) */}
        <pointLight
          position={[-1.55, 2.38, 1.05]}
          color="#ffe6b8"
          intensity={11}
          distance={8.5}
          decay={2}
        />
        <pointLight
          position={[1.55, 2.38, 1.05]}
          color="#ffe6b8"
          intensity={11}
          distance={8.5}
          decay={2}
        />
        <pointLight
          position={[0.0, 2.36, 1.12]}
          color="#fff4db"
          intensity={9}
          distance={7.0}
          decay={2}
        />
      </group>
      <PlacedBarDrinksLayer />
    </group>
  );
}

let _sharedBilliardsFloorShadowTex: THREE.CanvasTexture | null = null;
function getSharedBilliardsFloorShadowTex(): THREE.CanvasTexture {
  if (_sharedBilliardsFloorShadowTex) return _sharedBilliardsFloorShadowTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);

  ctx.save();
  ctx.filter = 'blur(18px)';
  ctx.fillStyle = 'rgba(4, 7, 14, 0.72)';
  ctx.beginPath();
  ctx.roundRect(58, 38, 396, 180, 40);
  ctx.fill();
  ctx.filter = 'blur(9px)';
  ctx.fillStyle = 'rgba(2, 4, 9, 0.46)';
  ctx.beginPath();
  ctx.roundRect(86, 56, 340, 144, 28);
  ctx.fill();
  ctx.restore();

  // 6 concentrated contact AO pools around the 6 fluted pedestal legs
  for (const lx of [102, 256, 410]) {
    for (const ly of [62, 194]) {
      const g = ctx.createRadialGradient(lx, ly, 3, lx, ly, 32);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0.82)');
      g.addColorStop(0.5, 'rgba(2, 4, 10, 0.38)');
      g.addColorStop(1.0, 'rgba(2, 4, 10, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedBilliardsFloorShadowTex = tex;
  return tex;
}

let _sharedGoldenLampConeGlowTex: THREE.CanvasTexture | null = null;
function getSharedGoldenLampConeGlowTex(): THREE.CanvasTexture {
  if (_sharedGoldenLampConeGlowTex) return _sharedGoldenLampConeGlowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0.0, 'rgba(255, 232, 162, 0.34)');
  grad.addColorStop(0.24, 'rgba(255, 214, 118, 0.22)');
  grad.addColorStop(0.58, 'rgba(251, 191, 76, 0.09)');
  grad.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedGoldenLampConeGlowTex = tex;
  return tex;
}

/**
 * Enlarged Realistic Tournament 9-Foot Pool Billiards Table (Blender GLB: ban_bia_chuyen_nghiep.glb?v=2)
 * Gilded bronze-gold fluted legs & aprons, emerald velvet felt, deep dark 3D pockets,
 * plus 2 suspended Golden Funnel Pendant Lamps ("2 phễu đèn vàng") dropping from the ceiling
 * with wide ethereal warm volumetric glow cones.
 */
function ProfessionalBilliardsTable3D() {
  const [tableObj, setTableObj] = useState<THREE.Object3D | null>(() =>
    _billiardsCache ? _billiardsCache.clone(true) : null
  );
  const glowTex = useMemo(() => getSharedGoldenLampConeGlowTex(), []);
  const floorShadowTex = useMemo(() => getSharedBilliardsFloorShadowTex(), []);
  const lastNearRef = useRef(false);

  useEffect(() => {
    if (tableObj) return;
    let cancelled = false;
    loadBilliardsScene().then((src) => {
      if (!cancelled && src) {
        setTableObj(src.clone(true));
      }
    });
    return () => {
      cancelled = true;
      if (lastNearRef.current) {
        useGameStore.getState().setNearbyBilliardsTable(false);
      }
    };
  }, [tableObj]);

  useFrame(() => {
    const onFloor1 = livePlayerTransform.y < 1.5;
    const nearNow =
      onFloor1 && isPlayerNearBilliardsTable(livePlayerTransform.x, livePlayerTransform.z);
    if (nearNow !== lastNearRef.current) {
      lastNearRef.current = nearNow;
      useGameStore.getState().setNearbyBilliardsTable(nearNow);
    }
  });

  return (
    <group name="gamecenter-billiards-zone" position={[33.0, 0, -43.2]}>
      {tableObj && <primitive object={tableObj} />}
      {/* Crisp Soft-Penumbra Floor Drop-Shadow & 6-Leg Contact Shadow cast by the 2 overhead golden lamps */}
      <mesh
        position={[0, 0.021, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={4}
      >
        <planeGeometry args={[4.52, 2.78]} />
        <meshBasicMaterial
          map={floorShadowTex}
          transparent
          opacity={0.92}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>
      {/* Twin Ceiling-Suspended Golden Conical Funnel Lamps ("2 phễu đèn vàng từ trên trần thả xuống") */}
      {([-0.90, 0.90] as const).map((lx, i) => (
        <group key={`golden-funnel-lamp-${i}`} position={[lx, 0, 0]}>
          {/* Ceiling Canopy Rosette at Y = 4.68m */}
          <mesh position={[0, 4.68, 0]}>
            <cylinderGeometry args={[0.075, 0.095, 0.036, 20]} />
            <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* Slender Brushed-Gold Suspension Rod dropping from Ceiling (4.68m) to Lamp Neck (2.60m) */}
          <mesh position={[0, 3.64, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 2.08, 10]} />
            <meshStandardMaterial color="#c99b3b" metalness={0.86} roughness={0.24} />
          </mesh>
          {/* Brass Socket Neck Cap */}
          <mesh position={[0, 2.58, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.064, 0.085, 20]} />
            <meshStandardMaterial color="#b8860b" metalness={0.90} roughness={0.20} />
          </mesh>
          {/* Outer Flared Golden Conical Funnel Shade (Y = 2.33m..2.56m) */}
          <mesh position={[0, 2.445, 0]} castShadow>
            <cylinderGeometry args={[0.064, 0.37, 0.23, 32, 1, true]} />
            <meshStandardMaterial
              color="#eab308"
              metalness={0.82}
              roughness={0.24}
              side={THREE.FrontSide}
            />
          </mesh>
          {/* Warm Radiant Inner Gold Reflector Liner */}
          <mesh position={[0, 2.443, 0]}>
            <cylinderGeometry args={[0.061, 0.364, 0.226, 32, 1, true]} />
            <meshStandardMaterial
              color="#fef3c7"
              emissive="#f59e0b"
              emissiveIntensity={1.65}
              roughness={0.32}
              side={THREE.BackSide}
            />
          </mesh>
          {/* Rolled Golden Lip Rim Ring */}
          <mesh position={[0, 2.33, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.368, 0.011, 10, 32]} />
            <meshStandardMaterial color="#facc15" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* Warm Glowing Frosted Bulb Globe inside Funnel */}
          <mesh position={[0, 2.41, 0]}>
            <sphereGeometry args={[0.068, 16, 14]} />
            <meshStandardMaterial
              color="#fffbeb"
              emissive="#fde68a"
              emissiveIntensity={3.2}
              toneMapped={false}
            />
          </mesh>
          {/* Wide Ethereal Volumetric Golden Glow Cone ("tỏa rộng nhưng vùng sáng glow mờ ảo") */}
          <mesh position={[0, 1.58, 0]}>
            <cylinderGeometry args={[0.35, 1.64, 1.50, 32, 1, true]} />
            <meshBasicMaterial
              map={glowTex}
              transparent
              opacity={0.88}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Warm Wide-Spread Illumination onto Table & Pockets */}
          <pointLight
            position={[0, 2.28, 0]}
            color="#ffe6a8"
            intensity={13.5}
            distance={8.2}
            decay={1.85}
          />
        </group>
      ))}
    </group>
  );
}

/**
 * 4-Sided Neon Claw Machine Island ("INS FOUR CATCHER / DREAMFUNS" — Photos 3 & 4)
 */
function ClawMachineIsland({
  position,
  accentA,
  accentB
}: {
  position: [number, number, number];
  accentA: string;
  accentB: string;
}) {
  const plushColors = ['#f472b6', '#fbbf24', '#38bdf8', '#a78bfa', '#34d399', '#fb7185'];
  return (
    <group position={position}>
      {/* Glowing floor base rim (rounded corners) */}
      <mesh position={[0, 0.025, 0]} geometry={getSharedRoundedBoxGeo(4.16, 0.05, 3.56, 0.06, 0.012)}>
        <meshStandardMaterial color={accentA} emissive={accentA} emissiveIntensity={1.5} />
      </mesh>
      {/* 2x2 clustered claw cabinets */}
      {([-0.96, 0.96] as const).map((cx, ci) =>
        ([-0.82, 0.82] as const).map((cz, ri) => {
          const neon = (ci + ri) % 2 === 0 ? accentA : accentB;
          return (
            <group key={`claw-${ci}-${ri}`} position={[cx, 0, cz]}>
              {/* Lower white glossy cabinet base + joystick shelf (smoothly beveled) */}
              <mesh position={[0, 0.44, 0]} geometry={getSharedRoundedBoxGeo(1.82, 0.88, 1.54, 0.048, 0.018)} castShadow receiveShadow>
                <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.12} />
              </mesh>
              {/* Prize Out Circular Illuminated White LED Ring Chute (Photo 3 & 4 style!) */}
              <mesh position={[0.40, 0.38, cz > 0 ? 0.785 : -0.785]}>
                <torusGeometry args={[0.20, 0.032, 8, 20]} />
                <meshStandardMaterial color="#ffffff" emissive={neon} emissiveIntensity={1.7} />
              </mesh>
              <mesh position={[0.40, 0.38, cz > 0 ? 0.78 : -0.78]}>
                <circleGeometry args={[0.18, 16]} />
                <meshStandardMaterial color="#0f172a" roughness={0.4} />
              </mesh>
              {/* Arcade Joystick & Coin Slot */}
              <mesh position={[-0.36, 0.92, cz > 0 ? 0.68 : -0.68]}>
                <sphereGeometry args={[0.045, 10, 10]} />
                <meshStandardMaterial color={neon} emissive={neon} emissiveIntensity={0.8} />
              </mesh>
              {/* Clear Acrylic Showcase Box */}
              <mesh position={[0, 1.48, 0]}>
                <boxGeometry args={[1.76, 1.18, 1.48]} />
                <meshStandardMaterial
                  color="#fce7f3"
                  transparent
                  opacity={0.22}
                  roughness={0.08}
                  metalness={0.15}
                  depthWrite={false}
                />
              </mesh>
              {/* Cute Plushies with Bear/Bunny Ears piled inside the glass case (Photo 1!) */}
              {plushColors.map((col, pi) => {
                const px = -0.50 + (pi % 3) * 0.50;
                const pz = pi < 3 ? -0.28 : 0.28;
                const py = 1.04 + (pi % 2) * 0.14;
                return (
                  <group key={`plush-${pi}`} position={[px, py, pz]}>
                    <mesh>
                      <sphereGeometry args={[0.16, 10, 10]} />
                      <meshStandardMaterial color={col} roughness={0.85} />
                    </mesh>
                    {/* Left & right cute plush ears */}
                    <mesh position={[-0.10, 0.14, 0]}>
                      <sphereGeometry args={[0.055, 8, 8]} />
                      <meshStandardMaterial color={col} roughness={0.85} />
                    </mesh>
                    <mesh position={[0.10, 0.14, 0]}>
                      <sphereGeometry args={[0.055, 8, 8]} />
                      <meshStandardMaterial color={col} roughness={0.85} />
                    </mesh>
                  </group>
                );
              })}
              {/* Chrome Claw Gantry Rail + 3-Prong Mechanical Steel Claw (Photo 5!) */}
              <mesh position={[0, 1.98, 0]}>
                <boxGeometry args={[1.64, 0.05, 0.06]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
              </mesh>
              <group position={[0.18, 1.72, 0.05]}>
                <mesh position={[0, 0.14, 0]}>
                  <cylinderGeometry args={[0.055, 0.045, 0.18, 10]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.92} roughness={0.18} />
                </mesh>
                {[0, 1, 2].map((prong) => {
                  const pa = (prong / 3) * Math.PI * 2;
                  return (
                    <mesh
                      key={prong}
                      position={[Math.cos(pa) * 0.08, -0.05, Math.sin(pa) * 0.08]}
                      rotation={[Math.sin(pa) * 0.38, 0, -Math.cos(pa) * 0.38]}
                    >
                      <cylinderGeometry args={[0.012, 0.012, 0.24, 6]} />
                      <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.14} />
                    </mesh>
                  );
                })}
              </group>
              {/* 4 Vertical Glowing Neon Corner LED Strips */}
              {([-0.89, 0.89] as const).map((lx) =>
                ([-0.75, 0.75] as const).map((lz) => (
                  <mesh key={`led-${lx}-${lz}`} position={[lx, 1.48, lz]}>
                    <boxGeometry args={[0.055, 1.24, 0.055]} />
                    <meshStandardMaterial color={neon} emissive={neon} emissiveIntensity={1.9} />
                  </mesh>
                ))
              )}
              {/* Illuminated Header Canopy (rounded corners) */}
              <mesh position={[0, 2.22, 0]} geometry={getSharedRoundedBoxGeo(1.86, 0.32, 1.58, 0.045, 0.018)} castShadow>
                <meshStandardMaterial color="#1e1b4b" roughness={0.3} />
              </mesh>
              <mesh position={[0, 2.22, cz > 0 ? 0.8 : -0.8]} geometry={getSharedRoundedBoxGeo(1.68, 0.22, 0.03, 0.022, 0.008)}>
                <meshStandardMaterial color={neon} emissive={neon} emissiveIntensity={1.6} />
              </mesh>
            </group>
          );
        })
      )}
      {/* Center Crown Signboard ("DREAMFUNS · INS SQUARE") */}
      <mesh position={[0, 2.66, 0]} geometry={getSharedRoundedBoxGeo(2.5, 0.56, 2.1, 0.05, 0.02)} castShadow>
        <meshStandardMaterial color="#0f172a" roughness={0.32} />
      </mesh>
      <mesh position={[0, 2.66, 1.06]} geometry={getSharedRoundedBoxGeo(2.32, 0.42, 0.03, 0.024, 0.008)}>
        <meshStandardMaterial color={accentB} emissive={accentB} emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

const ARCADE_PACK_GLB_URL = '/models/shops/game/arcade_machines_pack.glb';
let _arcadePackCache: Record<string, THREE.Object3D> | null = null;
let _arcadePackPromise: Promise<Record<string, THREE.Object3D>> | null = null;

function loadArcadePackParts(): Promise<Record<string, THREE.Object3D>> {
  if (_arcadePackCache) return Promise.resolve(_arcadePackCache);
  if (_arcadePackPromise) return _arcadePackPromise;
  const promise = preloadSafeGLTF(ARCADE_PACK_GLB_URL)
    .then((gltf) => {
      const map: Record<string, THREE.Object3D> = {};
      if (gltf?.scene) {
        calibrateHeroGlbAsset(gltf.scene);
        gltf.scene.traverse((obj: THREE.Object3D) => {
          if (obj.name && obj.name.startsWith('Arcade_')) {
            map[obj.name] = obj;
          }
        });
      }
      _arcadePackCache = map;
      return map;
    })
    .catch(() => ({}));
  _arcadePackPromise = promise;
  return promise;
}

function ArcadePackGlbInstance({
  partName,
  position = [0, 0, 0],
  rotationY = 0,
  scale = [1, 1, 1],
  screenTex,
  screenPos = [0, 1.44, 0.425],
  screenSize = [1.08, 0.62]
}: {
  partName: string;
  position?: [number, number, number];
  rotationY?: number;
  scale?: [number, number, number];
  screenTex?: THREE.Texture;
  screenPos?: [number, number, number];
  screenSize?: [number, number];
}) {
  const [meshObj, setMeshObj] = useState<THREE.Object3D | null>(() => {
    const srcObj = _arcadePackCache?.[partName];
    return srcObj ? srcObj.clone(true) : null;
  });

  useEffect(() => {
    if (meshObj) return;
    let cancelled = false;
    loadArcadePackParts().then((parts) => {
      if (cancelled) return;
      const srcObj = parts[partName];
      if (srcObj) setMeshObj(srcObj.clone(true));
    });
    return () => {
      cancelled = true;
    };
  }, [partName, meshObj]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {meshObj ? <primitive object={meshObj} /> : null}
      {screenTex ? (
        <mesh position={screenPos}>
          <planeGeometry args={screenSize} />
          <meshStandardMaterial
            map={screenTex}
            emissive="#ffffff"
            emissiveMap={screenTex}
            emissiveIntensity={0.45}
            roughness={0.18}
          />
        </mesh>
      ) : null}
    </group>
  );
}

/** Pre-built Blender Draco GLB UFO Dome Claw Machine */
function UfoDomeClawMachine({ position }: { position: [number, number, number]; accent?: string }) {
  return <ArcadePackGlbInstance partName="Arcade_Ufo_Dome_Claw" position={position} scale={[1.35, 1.05, 1.35]} />;
}

/**
 * Styled Arcade Stool:
 * - Red plush rounded seat cushion (đệm ngồi màu đỏ)
 * - Polished stainless steel Inox pedestal column & footrest ring (thân dưới màu ánh thép Inox)
 * - Glossy cobalt-blue round floor base (đế tròn dưới sàn màu xanh lam)
 */
function BlueRoundArcadeStool3D({
  position,
  rotationY = 0,
  seatTopY = 0.50
}: {
  position: [number, number, number];
  rotationY?: number;
  seatTopY?: number;
}) {
  const baseH = 0.042;
  const cushionH = 0.088;
  const stemH = Math.max(0.18, seatTopY - baseH - cushionH + 0.015);
  const stemCenterY = baseH + stemH * 0.5;
  const cushionCenterY = seatTopY - cushionH * 0.5;
  const footrestY = Math.max(0.14, baseH + stemH * 0.38);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 1. Round floor base — glossy cobalt blue (Đế tròn dưới sàn màu xanh lam) */}
      <mesh position={[0, baseH * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.175, 0.215, baseH, 24]} />
        <meshStandardMaterial color="#1d4ed8" metalness={0.35} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.008, 0]} receiveShadow>
        <cylinderGeometry args={[0.218, 0.222, 0.016, 24]} />
        <meshStandardMaterial color="#1e3a8a" metalness={0.4} roughness={0.3} />
      </mesh>

      {/* 2. Pedestal column, collar & footrest ring — polished stainless steel Inox (Thân dưới ánh thép Inox) */}
      <mesh position={[0, stemCenterY, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.036, stemH, 18]} />
        <meshStandardMaterial color="#dce2ea" metalness={0.92} roughness={0.14} />
      </mesh>
      <mesh position={[0, baseH + 0.018, 0]}>
        <cylinderGeometry args={[0.056, 0.068, 0.036, 18]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
      </mesh>
      <mesh position={[0, footrestY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.145, 0.011, 10, 24]} />
        <meshStandardMaterial color="#e5eaf0" metalness={0.94} roughness={0.12} />
      </mesh>
      {/* 3 radial Inox footrest struts */}
      {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, i) => (
        <mesh
          key={i}
          position={[Math.cos(ang) * 0.072, footrestY, Math.sin(ang) * 0.072]}
          rotation={[0, -ang, Math.PI / 2]}
        >
          <cylinderGeometry args={[0.008, 0.008, 0.14, 8]} />
          <meshStandardMaterial color="#dce2ea" metalness={0.92} roughness={0.15} />
        </mesh>
      ))}
      {/* Chrome under-seat mounting cup */}
      <mesh position={[0, cushionCenterY - cushionH * 0.5 - 0.014, 0]}>
        <cylinderGeometry args={[0.125, 0.048, 0.028, 20]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.18} />
      </mesh>

      {/* 3. Plush rounded seat cushion — vibrant crimson red with matte cushion-grain texture (vân đệm mờ) */}
      <mesh
        position={[0, cushionCenterY, 0]}
        geometry={getSharedPaddedDiskGeo(0.178, cushionH, 0.024, 28)}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          color="#dc2626"
          roughness={0.70}
          metalness={0.04}
          bumpMap={getSharedMatteCushionGrainMap()}
          bumpScale={0.008}
          roughnessMap={getSharedMatteCushionGrainMap()}
        />
      </mesh>
      <mesh position={[0, cushionCenterY + cushionH * 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.174, 0.007, 8, 24]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.62} metalness={0.05} />
      </mesh>
    </group>
  );
}

/** Pre-built Blender Draco GLB X-Shot Top Gun Dual-Pistol Cabinet */
function XShotTopGunCabinet3D({
  position,
  screenTex
}: {
  position: [number, number, number];
  screenTex: THREE.Texture;
}) {
  return (
    <ArcadePackGlbInstance
      partName="Arcade_Gun_XShot"
      position={position}
      screenTex={screenTex}
      screenPos={[0, 1.42, 0.422]}
      screenSize={[1.08, 0.62]}
    />
  );
}

/** Pre-built Blender Draco GLB Gun Strike Dual-Rifle Cabinet */
function GunStrikeCabinet3D({
  position,
  screenTex
}: {
  position: [number, number, number];
  screenTex: THREE.Texture;
  accent?: string;
}) {
  return (
    <ArcadePackGlbInstance
      partName="Arcade_Gun_Strike"
      position={position}
      screenTex={screenTex}
      screenPos={[0, 1.44, 0.432]}
      screenSize={[1.12, 0.64]}
    />
  );
}

/** Pre-built Blender Draco GLB AR Sniper Heavy-Rifle Cabinet */
function ArSniperCabinet3D({
  position,
  screenTex
}: {
  position: [number, number, number];
  screenTex: THREE.Texture;
}) {
  return (
    <ArcadePackGlbInstance
      partName="Arcade_Gun_Sniper"
      position={position}
      screenTex={screenTex}
      screenPos={[0, 1.44, 0.432]}
      screenSize={[1.08, 0.64]}
    />
  );
}

/**
 * Live Customer NPC (Blender VRM->GLB from Game Center's 10-model random pool) seated on a Royal-Blue Round Chrome Stool
 * at a Fish Shooting Table — animates left hand steering the joystick & right hand tapping fire!
 */
function SeatedFishArcadeCustomerNpc({ npc }: { npc: SeatedFishCustomerNpcDef }) {
  const seat = useMemo(
    () => FISH_ARCADE_SEATS.find((s) => s.id === npc.seatId) ?? null,
    [npc.seatId]
  );

  const modelUrl = useMemo(
    () => pickZoneNpcGlbUrl('o5-o6-game-center', npc.seed),
    [npc.seed]
  );

  if (!seat) return null;

  return (
    <group position={[seat.seatX, 0, seat.seatZ]} rotation={[0, seat.facingRotY, 0]}>
      <BlenderVrmNpcModel
        url={modelUrl}
        mode="seated_arcade"
        seed={npc.seed}
        seatHeight={FISH_STOOL_SEAT_Y}
      />
    </group>
  );
}

const FISH_TABLE_GLB_URL = '/models/shops/game/fish_arcade_assets.glb';

/**
 * Blender 3D Smooth-Beveled Arcade Fish Shooting Table ("Máy Bắn Cá Siêu Thị 3D"):
 * - Loads smooth rounded & beveled `Fish_Table_Chassis` from `/models/shops/game/fish_arcade_assets.glb`
 *   with baked ocean wave/shark decals, 4 rounded player control pods, ball-top joysticks, domed buttons & coin bowls
 * - Adds chasing/blinking RGB LED perimeter bulbs ("đèn nháy"), neon underglow,
 *   tempered touch-screen glass with live animated swimming fish/caustics,
 *   4 Royal-Blue Round Chrome Stools, AND 2 Randomly Seated Customer NPCs playing live!
 */
function FishShootingArcadeTable({
  tableId,
  position,
  accentA,
  accentB,
  screenTex
}: {
  tableId: 'fish-table-1' | 'fish-table-2';
  position: [number, number, number];
  accentA: string;
  accentB: string;
  screenTex: THREE.CanvasTexture;
}) {
  const gltf = useGLTF(FISH_TABLE_GLB_URL);
  const smoothChassis = useMemo(() => {
    let found: THREE.Object3D | null = null;
    gltf.scene.traverse((obj) => {
      if (obj.name === 'Fish_Table_Chassis') {
        found = obj;
      }
    });
    if (!found) return null;
    const cloned = (found as THREE.Object3D).clone(true);
    cloned.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf.scene]);

  const seatedNpcs = useMemo(() => getSeatedNpcsForFishTable(tableId), [tableId]);
  const ledStripMatARef = useRef<THREE.MeshStandardMaterial>(null);
  const ledStripMatBRef = useRef<THREE.MeshStandardMaterial>(null);
  const bulbGroupRef = useRef<THREE.Group>(null);
  const liveRippleRef = useRef<THREE.Mesh>(null);

  const bulbPositions = useMemo(() => {
    const pts: Array<[number, number, string]> = [];
    const palette = ['#38bdf8', '#f472b6', '#facc15', '#34d399'];
    for (let i = 0; i < 6; i++) {
      const bx = -1.35 + (i / 5) * 2.7;
      pts.push([bx, 0.86, palette[i % 4]]);
      pts.push([bx, -0.86, palette[(i + 2) % 4]]);
    }
    for (let j = 0; j < 4; j++) {
      const bz = -0.58 + (j / 3) * 1.16;
      pts.push([-1.52, bz, palette[(j + 1) % 4]]);
      pts.push([1.52, bz, palette[(j + 3) % 4]]);
    }
    return pts;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ledStripMatARef.current) {
      ledStripMatARef.current.emissiveIntensity = 1.45 + Math.sin(t * 5.2) * 0.65;
    }
    if (ledStripMatBRef.current) {
      ledStripMatBRef.current.emissiveIntensity = 1.45 + Math.cos(t * 5.2) * 0.65;
    }
    if (bulbGroupRef.current) {
      const ch = bulbGroupRef.current.children;
      const activeIdx = Math.floor(t * 8) % Math.max(1, ch.length);
      for (let i = 0; i < ch.length; i++) {
        const mesh = ch[i] as THREE.Mesh;
        const dist = Math.min(Math.abs(i - activeIdx), ch.length - Math.abs(i - activeIdx));
        mesh.scale.setScalar(dist <= 2 ? 1.38 : 0.88);
      }
    }
    if (liveRippleRef.current) {
      const u = (t * 0.65) % 1;
      liveRippleRef.current.scale.setScalar(0.4 + u * 1.35);
      const mat = liveRippleRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - u) * 0.48;
    }
  });

  return (
    <group>
      <group position={position}>
        {/* Grounded Blender chassis: local minY=-0.400 -> sits flush on Y=0.000 floor, recessed screen shelf Y=0.732, outer bezel top Y=0.766 */}
        {smoothChassis && (
          <group position={[0, 0.352, 0]} scale={[1, 0.88, 1]}>
            <primitive object={smoothChassis} />
          </group>
        )}

        <mesh position={[0, 0.022, 0]}>
          <boxGeometry args={[3.38, 0.036, 2.20]} />
          <meshStandardMaterial
            ref={ledStripMatARef}
            color={accentA}
            emissive={accentA}
            emissiveIntensity={1.8}
            toneMapped={false}
          />
        </mesh>

        {/* Flush recessed touch-screen display tucked snugly inside the 2.34m × 1.44m white bezel well (zero floating!) */}
        <mesh position={[0, 0.732, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.36, 1.46]} />
          <meshStandardMaterial
            map={screenTex}
            emissive="#ffffff"
            emissiveMap={screenTex}
            emissiveIntensity={1.05}
            roughness={0.12}
          />
        </mesh>
        <mesh ref={liveRippleRef} position={[0.12, 0.735, -0.06]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.30, 28]} />
          <meshBasicMaterial color="#67e8f9" transparent opacity={0.4} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.742, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.36, 1.46]} />
          <meshPhysicalMaterial
            color="#e0f2fe"
            transparent
            opacity={0.16}
            roughness={0.04}
            metalness={0.1}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            depthWrite={false}
          />
        </mesh>

        {/* Chasing RGB cabochon bulbs mounted flush on top of the Y=0.766 white perimeter bezel */}
        <group ref={bulbGroupRef}>
          {bulbPositions.map(([bx, bz, bCol], idx) => (
            <mesh key={`bulb-${idx}`} position={[bx, 0.768, bz]} scale={[1, 0.65, 1]}>
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={bCol}
                emissiveIntensity={2.3}
                toneMapped={false}
              />
            </mesh>
          ))}
        </group>

        {([-1.69, 1.69] as const).map((sx, si) => (
          <mesh key={`bolster-neon-${si}`} position={[sx, 0.725, 0]}>
            <boxGeometry args={[0.028, 0.026, 1.56]} />
            <meshStandardMaterial
              ref={si === 0 ? ledStripMatBRef : undefined}
              color={accentB}
              emissive={accentB}
              emissiveIntensity={1.9}
              toneMapped={false}
            />
          </mesh>
        ))}

        {([-0.78, 0.78] as const).map((cx, ci) =>
          ([1, -1] as const).map((zSign, zi) => (
            <BlueRoundArcadeStool3D
              key={`fish-stool-${ci}-${zi}`}
              position={[cx, 0, zSign * 1.72]}
              rotationY={zSign > 0 ? Math.PI : 0}
              seatTopY={FISH_STOOL_SEAT_Y}
            />
          ))
        )}
      </group>

      {seatedNpcs.map((npc) => (
        <SeatedFishArcadeCustomerNpc key={npc.npcId} npc={npc} />
      ))}
    </group>
  );
}

useGLTF.preload(FISH_TABLE_GLB_URL);

/**
 * Merged 40m × 15m GAME CENTER (Ô 5 + corridor + Ô 6: X ∈ [13.0, 53.0], Z ∈ [-53.0, -38.0])
 * Styled after AEON Mall Dream Games, Gigamall Jazzy Paradise, and SkyNext Arcade,
 * featuring a dazzling LED + Halogen Token/Coin Bar with POS computers and live staff!
 */
export function GameCenterInterior() {
  const tex = useMemo(() => createGameCenterTextures(), []);

  return (
    <LayeredZoneGroup
      name="shop-o5-o6-game-center"
      centerX={33.0}
      centerZ={-45.5}
      nearDist={38}
      midDist={72}
      shell={
        <group>
          {/* Full 40m × 15m Glossy Arcade & Checkered Floor */}
          <mesh position={[33.0, 0.015, -45.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[40.0, 15.0]} />
            <meshStandardMaterial map={tex.floor} roughness={0.22} metalness={0.18} />
          </mesh>

          {/* Grand Backlit "GAME CENTER" Fascia Marquee spanning 24m across South frontage */}
          <group position={[33.0, 4.38, -37.92]}>
            <mesh castShadow>
              <boxGeometry args={[24.4, 1.18, 0.32]} />
              <meshStandardMaterial color="#18181b" roughness={0.35} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.17]}>
              <planeGeometry args={[24.0, 1.06]} />
              <meshStandardMaterial
                map={tex.marquee}
                emissive="#ffffff"
                emissiveMap={tex.marquee}
                emissiveIntensity={0.85}
                roughness={0.25}
              />
            </mesh>
            <mesh position={[0, 0, -0.17]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[24.0, 1.06]} />
              <meshStandardMaterial
                map={tex.marquee}
                emissive="#ffffff"
                emissiveMap={tex.marquee}
                emissiveIntensity={0.55}
                roughness={0.3}
              />
            </mesh>
          </group>

          {/* Two Sleek Frontage Planters framing West & East corners while keeping wide open arcade entry */}
          <OpenFrontagePlanter position={[14.9, 0, -38.08]} length={2.5} />
          <OpenFrontagePlanter position={[51.1, 0, -38.08]} length={2.5} />

          {/* Animated Neon Ceiling Halo Rings */}
          <AnimatedGameCenterLighting />
        </group>
      }
      midDetail={
        <group>
          <StaticBakedModelGroup cacheKey="shop-o5-o6-game-center-static-v8">
            {/* ============================================================
                1. WEST WING: PLAYABLE CLAW MACHINE STOOLS
                ============================================================ */}
            {CLAW_MACHINE_ZONES.map((zone) => (
              <BlueRoundArcadeStool3D
                key={`claw-stool-${zone.id}`}
                position={[zone.seatX, 0, zone.seatZ]}
                rotationY={Math.PI}
                seatTopY={CLAW_STOOL_SEAT_Y}
              />
            ))}

            {/* ============================================================
                2. EAST WING: 3 PLAYABLE GUN SHOOTING CABINETS + STOOLS
                ============================================================ */}
            <XShotTopGunCabinet3D
              position={[GUN_ARCADE_CABINETS[0].x, 0, GUN_ARCADE_CABINETS[0].z]}
              screenTex={tex.gunDesertScreen}
            />
            <BlueRoundArcadeStool3D
              position={[GUN_ARCADE_CABINETS[0].seatX, 0, GUN_ARCADE_CABINETS[0].seatZ]}
              rotationY={Math.PI}
              seatTopY={GUN_STOOL_SEAT_Y}
            />
            <GunStrikeCabinet3D
              position={[GUN_ARCADE_CABINETS[1].x, 0, GUN_ARCADE_CABINETS[1].z]}
              screenTex={tex.gunHuntersScreen}
              accent="#f43f5e"
            />
            <BlueRoundArcadeStool3D
              position={[GUN_ARCADE_CABINETS[1].seatX, 0, GUN_ARCADE_CABINETS[1].seatZ]}
              rotationY={Math.PI}
              seatTopY={GUN_STOOL_SEAT_Y}
            />
            <ArSniperCabinet3D
              position={[GUN_ARCADE_CABINETS[2].x, 0, GUN_ARCADE_CABINETS[2].z]}
              screenTex={tex.arSniperScreen}
            />
            <BlueRoundArcadeStool3D
              position={[GUN_ARCADE_CABINETS[2].seatX, 0, GUN_ARCADE_CABINETS[2].seatZ]}
              rotationY={Math.PI}
              seatTopY={GUN_STOOL_SEAT_Y}
            />

            {/* Carnival Striped Umbrella Ceiling Canopies with Warm Rim Bulbs */}
            {([
              [17.5, -45.5],
              [48.5, -45.5]
            ] as const).map(([ux, uz], ui) => (
              <group key={`umbrella-${ui}`} position={[ux, 4.72, uz]}>
                <mesh>
                  <coneGeometry args={[2.4, 0.72, 12]} />
                  <meshStandardMaterial color={ui === 0 ? '#0d9488' : '#db2777'} roughness={0.55} />
                </mesh>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((bi) => {
                  const a = (bi / 12) * Math.PI * 2;
                  return (
                    <mesh key={bi} position={[Math.cos(a) * 2.34, -0.36, Math.sin(a) * 2.34]}>
                      <sphereGeometry args={[0.07, 8, 8]} />
                      <meshStandardMaterial color="#fffbeb" emissive="#fde047" emissiveIntensity={2.2} />
                    </mesh>
                  );
                })}
              </group>
            ))}
          </StaticBakedModelGroup>

          {/* Luxury Jade-Onyx Game Center Bar GLB + Cabinet Lighting + Placed 3D Drinks */}
          <LuxuryGameBar3D />

          {/* Professional 9-Foot Chinese Pool Billiards Table GLB + Overhead Tournament Light */}
          <ProfessionalBilliardsTable3D />

          {/* Live 60-FPS Interactive 3D Claw Machines (outside StaticBakedModelGroup so 3D plushies & gantry animate live!) */}
          {CLAW_MACHINE_ZONES.map((zone) => (
            <InteractiveClawMachine3D
              key={zone.id}
              zoneId={zone.id}
              position={[zone.x, 0, zone.z]}
              theme={zone.theme}
            />
          ))}

          {/* Live Blender-3D Smooth-Beveled Fish Shooting Arcade Tables + Blinking LEDs + 2 Seated Customer NPCs each! */}
          {FISH_ARCADE_TABLES.map((tbl) => (
            <FishShootingArcadeTable
              key={tbl.id}
              tableId={tbl.id}
              position={[tbl.x, 0, tbl.z]}
              accentA={tbl.accentPrimary}
              accentB={tbl.accentSecondary}
              screenTex={tbl.id === 'fish-table-1' ? tex.fishTableScreenA : tex.fishTableScreenB}
            />
          ))}
        </group>
      }
      nearDetail={
        <group>
          {/* 2 Live Animated Bartender & Token Bar Staff NPCs standing inside the new Bar Staff Bay */}
          <TokenBarStaffNpc position={[31.65, 0, -50.08]} seed={701} modelUrl="/models/npcs/npc6.glb" />
          <TokenBarStaffNpc position={[34.35, 0, -50.08]} seed={702} modelUrl="/models/npcs/npc7.glb" />
          {/* Random Solo Challenger NPC standing beside the Billiards Table holding a Tournament Pool Cue */}
          <BilliardsSoloChallengerNpc />
          {/* Live Game Center Entrance Security Guard (Blender BaoVe.vrm -> npc_baove.glb) */}
          <GameCenterGuardNpc position={[27.2, 0, -40.8]} />
        </group>
      }
    />
  );
}

/**
 * Random Solo Challenger NPC standing ready beside the Professional Billiards Table
 * holding the international 58-inch Tournament Pool Cue (`gay_bia_quoc_te.glb`).
 */
function BilliardsSoloChallengerNpc() {
  const npcIdx = useGameStore((s) => s.activeBilliardsNpcIndex);
  const isBilliardsOpen = useGameStore((s) => s.isBilliardsOpen);
  const challenger =
    BILLIARDS_CHALLENGER_ROSTER[Math.abs(npcIdx) % BILLIARDS_CHALLENGER_ROSTER.length];

  if (isBilliardsOpen) return null;

  return (
    <group position={[33.0, 0, -44.78]} rotation={[0, 0, 0]}>
      <BlenderVrmNpcModel
        url={challenger.modelUrl}
        mode="sales_present"
        seed={738 + npcIdx}
        heldProp="pool_cue"
      />
    </group>
  );
}
