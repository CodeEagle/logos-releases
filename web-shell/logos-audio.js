/**
 * 《言灵大陆：异乡旅人》零资产体积 Web Audio 四域动态音景与演武战鼓打击合成器 (`web-shell/logos-audio.js`)
 *
 * 纯 Web Audio API 实时合成（0 KB 外部音频包体积，首屏零网络负担）：
 * 1. 动态自然声景：雾桥溪流底噪、细雨淅沥 + 雷雨远雷轰鸣、瑞雪寒风共鸣、夏夜草甸虫鸣；
 * 2. 四域文化调式随步流转：
 *    - 奥尔德 (`alde`)：凯尔特多利亚竖琴与五度泛音；
 *    - 粤港 (`yue`)：岭南清亮羽/徵五声丝弦；
 *    - 和州 (`washu`)：都节音阶 (Hirajoshi) 筝音与风铃泛音；
 *    - 神州 (`shenzhou`)：古琴宫商五声沉厚泛音；
 *    跨入新文化街区时自动奏响轻柔的地域风物迎宾双音；
 * 3. 演武战鼓脉冲与全套拟音：随连击与破韧加速的低频战鼓心跳、四象挥斩、金铁弹反、破韧碎甲与受击闷响。
 */

const REALM_SCALES_HZ = {
  // 奥尔德：D Dorian (D4 E4 F4 G4 A4 B4 C5 D5 F5 A5)
  alde: [293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33, 698.46, 880.0],
  // 粤港：岭南清亮五声 (G4 A4 C5 D5 E5 G5 A5 C6)
  yue: [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  // 和州：都节/平调子音阶 (D4 Eb4 G4 A4 Bb4 D5 Eb5 G5 A5)
  washu: [293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25, 783.99, 880.0],
  // 神州：古琴宫商五声 (C4 D4 E4 G4 A4 C5 D5 E5 G5)
  shenzhou: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
};

const DISTRICT_TO_REALM = {
  south_gate: "alde",
  well_plaza: "alde",
  blacksmith: "alde",
  guild: "alde",
  east_market: "yue",
  tavern: "yue",
  apothecary: "washu",
  cathedral: "washu",
  camp: "shenzhou",
  outpost: "shenzhou",
};

const COMBAT_MOTIF_HZ = [146.83, 174.61, 220.0, 261.63, 293.66, 349.23, 440.0];

export function resolveRealmFromContext(districtId = "", dominantFaction = "alde") {
  if (districtId && DISTRICT_TO_REALM[districtId]) {
    return DISTRICT_TO_REALM[districtId];
  }
  if (dominantFaction && REALM_SCALES_HZ[dominantFaction]) {
    return dominantFaction;
  }
  return "alde";
}

export function createLogosAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let streamGain = null;
  let rainGain = null;
  let snowGain = null;
  let enabled = true;
  let unlocked = false;

  let currentRealm = "";
  let nextNoteAt = 0;
  let nextDrumAt = 0;
  let nextCricketAt = 0;
  let nextThunderAt = 0;
  let nextFootstepAt = 0;

  function buildNoiseBuffer(audioCtx, seconds = 2.0, pink = true) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.96300 * b1 + white * 0.296516;
        b2 = 0.57000 * b2 + white * 1.052691;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      } else {
        data[i] = white * 0.35;
      }
    }
    return buf;
  }

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = enabled ? 0.58 : 0.0;
    masterGain.connect(ctx.destination);

    const pinkBuf = buildNoiseBuffer(ctx, 2.4, true);
    const whiteBuf = buildNoiseBuffer(ctx, 2.0, false);

    // 1. 运河潺潺溪流声床
    const streamSrc = ctx.createBufferSource();
    streamSrc.buffer = pinkBuf;
    streamSrc.loop = true;
    const streamFilter = ctx.createBiquadFilter();
    streamFilter.type = "bandpass";
    streamFilter.frequency.value = 540;
    streamFilter.Q.value = 0.85;
    streamGain = ctx.createGain();
    streamGain.gain.value = 0.0;
    streamSrc.connect(streamFilter).connect(streamGain).connect(masterGain);
    streamSrc.start();

    // 2. 烟雨淅沥声床
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = whiteBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 2100;
    rainFilter.Q.value = 0.65;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter).connect(rainGain).connect(masterGain);
    rainSrc.start();

    // 3. 瑞雪寒风轻吟声床
    const snowSrc = ctx.createBufferSource();
    snowSrc.buffer = pinkBuf;
    snowSrc.loop = true;
    const snowFilter = ctx.createBiquadFilter();
    snowFilter.type = "bandpass";
    snowFilter.frequency.value = 360;
    snowFilter.Q.value = 2.4;
    snowGain = ctx.createGain();
    snowGain.gain.value = 0.0;
    snowSrc.connect(snowFilter).connect(snowGain).connect(masterGain);
    snowSrc.start();

    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === "suspended") {
      c.resume().catch(() => {});
    }
    unlocked = true;
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(enabled ? 0.58 : 0.0, ctx.currentTime, 0.08);
    }
  }

  function playPluck(freq, startOffset = 0, duration = 1.6, peak = 0.075, type = "sine", harmonicRatio = 2.0) {
    if (!enabled || !unlocked || !ctx) return;
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * harmonicRatio, t0);

    const og = ctx.createGain();
    og.gain.setValueAtTime(peak * 0.24, t0);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.52);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    overtone.connect(og).connect(g);
    g.connect(masterGain);
    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + duration + 0.04);
    overtone.stop(t0 + duration + 0.04);
  }

  function playRealmPhrase(realm) {
    const scale = REALM_SCALES_HZ[realm] || REALM_SCALES_HZ.alde;
    const baseIdx = Math.floor(Math.random() * Math.max(1, scale.length - 3));
    if (realm === "washu") {
      // 和州筝与风铃：清脆泛音 + 小二度/四度留白
      playPluck(scale[baseIdx], 0, 2.35, 0.046, "triangle", 2.98);
      if (Math.random() > 0.3) {
        playPluck(scale[baseIdx + 2], 0.42, 2.5, 0.038, "sine", 2.98);
      }
    } else if (realm === "yue") {
      // 粤港茶肆丝弦：轻快连珠双拨
      playPluck(scale[baseIdx], 0, 1.65, 0.048, "triangle", 2.0);
      playPluck(scale[baseIdx + 1], 0.22, 1.7, 0.04, "sine", 2.0);
      if (Math.random() > 0.45) {
        playPluck(scale[baseIdx + 3], 0.48, 1.9, 0.036, "sine", 2.0);
      }
    } else if (realm === "shenzhou") {
      // 神州古琴宫商：低八度五度共鸣 + 悠长余韵
      playPluck(scale[baseIdx] * 0.5, 0, 3.1, 0.044, "sine", 1.5);
      playPluck(scale[baseIdx + 2], 0.34, 2.7, 0.04, "sine", 2.0);
    } else {
      // 奥尔德多利亚竖琴
      playPluck(scale[baseIdx], 0, 2.25, 0.046, "sine", 2.0);
      if (Math.random() > 0.35) {
        playPluck(scale[baseIdx + 2], 0.38, 2.4, 0.038, "sine", 2.0);
      }
    }
  }

  function playRealmWelcomeMotif(realm) {
    const scale = REALM_SCALES_HZ[realm] || REALM_SCALES_HZ.alde;
    const harm = realm === "washu" ? 2.98 : realm === "shenzhou" ? 1.5 : 2.0;
    playPluck(scale[2] || 392.0, 0.02, 1.35, 0.042, "sine", harm);
    playPluck(scale[5] || 587.33, 0.16, 1.65, 0.045, "sine", harm);
  }

  function playWarDrum(accent = false) {
    if (!enabled || !unlocked || !ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(accent ? 116 : 86, t0);
    osc.frequency.exponentialRampToValueAtTime(accent ? 44 : 36, t0 + 0.24);
    g.gain.setValueAtTime(accent ? 0.095 : 0.062, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.26);
    osc.connect(g).connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.28);
  }

  function playThunderRumble() {
    if (!enabled || !unlocked || !ctx) return;
    const t0 = ctx.currentTime;
    const buf = buildNoiseBuffer(ctx, 1.8, true);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(145, t0);
    lp.frequency.exponentialRampToValueAtTime(52, t0 + 1.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.22, t0 + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.75);
    src.connect(lp).connect(g).connect(masterGain);
    src.start(t0);
  }

  function playCricketChirp() {
    if (!enabled || !unlocked || !ctx) return;
    for (let i = 0; i < 3; i += 1) {
      playPluck(4350 + (i % 2) * 140, i * 0.055, 0.045, 0.014, "sine");
    }
  }

  function playFootstep(sprint = false) {
    if (!enabled || !unlocked || !ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(sprint ? 148 : 118, t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.065);
    g.gain.setValueAtTime(sprint ? 0.048 : 0.032, t0);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.07);
    osc.connect(g).connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.08);
  }

  return {
    unlock,
    setEnabled,
    isEnabled: () => enabled,

    playStepTarget() {
      unlock();
      playPluck(587.33, 0, 0.45, 0.06, "sine");
      playPluck(880.0, 0.06, 0.65, 0.05, "sine");
    },

    playSpiritChime() {
      unlock();
      const notes = [880.0, 1174.66, 1318.51, 1760.0];
      notes.forEach((hz, i) => playPluck(hz, i * 0.075, 1.35, 0.075, "sine"));
    },

    playMysteryChord() {
      unlock();
      const chord = [293.66, 440.0, 587.33, 739.99, 1174.66];
      chord.forEach((hz, i) => playPluck(hz, i * 0.09, 2.1, 0.07, "triangle"));
    },

    playSlash(kind = "slash_holy") {
      unlock();
      if (!enabled || !ctx) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buildNoiseBuffer(ctx, 0.24, false);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(kind === "slash_flame" ? 920 : kind === "slash_wind" ? 1650 : 1280, t0);
      bp.frequency.exponentialRampToValueAtTime(340, t0 + 0.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      src.connect(bp).connect(g).connect(masterGain);
      src.start(t0);

      const tone =
        kind === "slash_flame" ? 329.63 : kind === "slash_wind" ? 587.33 : kind === "slash_frost" ? 783.99 : 523.25;
      playPluck(tone, 0.01, 0.35, 0.06, "triangle");
    },

    playParryClang(perfect = false) {
      unlock();
      playPluck(1046.5, 0, perfect ? 1.15 : 0.55, perfect ? 0.13 : 0.088, "triangle", 2.42);
      playPluck(1567.98, 0.015, perfect ? 1.28 : 0.6, perfect ? 0.105 : 0.068, "sine", 2.0);
      if (perfect) {
        playPluck(2093.0, 0.045, 1.45, 0.09, "sine", 2.0);
      }
    },

    playPostureBreakShatter() {
      unlock();
      playWarDrum(true);
      [587.33, 783.99, 1174.66].forEach((hz, i) => playPluck(hz, i * 0.035, 0.95, 0.085, "triangle", 2.5));
    },

    playPlayerHitThud() {
      unlock();
      if (!enabled || !ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(132, t0);
      osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.18);
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g).connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.22);
    },

    playExecutionBoom() {
      unlock();
      if (!enabled || !ctx) return;
      const t0 = ctx.currentTime;
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(118, t0);
      sub.frequency.exponentialRampToValueAtTime(34, t0 + 0.58);
      sg.gain.setValueAtTime(0.25, t0);
      sg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.6);
      sub.connect(sg).connect(masterGain);
      sub.start(t0);
      sub.stop(t0 + 0.62);
      [440, 554.37, 659.25, 880].forEach((hz, i) => playPluck(hz, 0.04 + i * 0.04, 1.4, 0.078, "triangle"));
    },

    syncEnvironment({
      stageMode = "town",
      districtId = "",
      dominantFaction = "alde",
      combatPhase = "idle",
      comboCount = 0,
      weather = "clear",
      fireflyGlow = 0,
      snowAmount = 0,
      rainIntensity = 0,
      isWalking = false,
      sprint = false,
    } = {}) {
      if (!enabled || !unlocked || !ctx) return;
      const now = ctx.currentTime;
      const inTown = stageMode !== "combat";

      streamGain.gain.setTargetAtTime(inTown ? 0.042 : 0.012, now, 0.4);
      rainGain.gain.setTargetAtTime(inTown ? rainIntensity * 0.11 : rainIntensity * 0.04, now, 0.4);
      snowGain.gain.setTargetAtTime(inTown ? snowAmount * 0.065 : 0.0, now, 0.5);

      const nextRealm = resolveRealmFromContext(districtId, dominantFaction);
      if (inTown && nextRealm !== currentRealm) {
        const hadPrior = Boolean(currentRealm);
        currentRealm = nextRealm;
        if (hadPrior) {
          playRealmWelcomeMotif(nextRealm);
          nextNoteAt = now + 2.6;
        }
      }

      if (weather === "thunder" && now > nextThunderAt) {
        nextThunderAt = now + 7.5 + Math.random() * 9.0;
        playThunderRumble();
      }

      if (inTown && fireflyGlow > 0.25 && now > nextCricketAt) {
        nextCricketAt = now + 2.6 + Math.random() * 3.8;
        playCricketChirp();
      }

      if (inTown && isWalking && now > nextFootstepAt) {
        nextFootstepAt = now + (sprint ? 0.25 : 0.36);
        playFootstep(sprint);
      }

      // 演武模式：随连击与破韧阶段律动的低频战鼓脉冲
      if (!inTown && now > nextDrumAt) {
        const intense = combatPhase === "broken" || combatPhase === "chant" || comboCount >= 3;
        nextDrumAt = now + (intense ? 0.62 : 0.96);
        playWarDrum(intense);
      }

      if (now > nextNoteAt) {
        if (inTown) {
          nextNoteAt = now + 4.2 + Math.random() * 3.2;
          playRealmPhrase(currentRealm || "alde");
        } else {
          nextNoteAt = now + 2.5 + Math.random() * 1.6;
          const hz = COMBAT_MOTIF_HZ[Math.floor(Math.random() * COMBAT_MOTIF_HZ.length)];
          playPluck(hz, 0, 0.9, 0.042, "triangle", 1.5);
        }
      }
    },
  };
}
