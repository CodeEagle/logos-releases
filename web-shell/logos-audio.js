/**
 * 《言灵大陆：异乡旅人》零资产体积 Web Audio 程序化奇幻音景与演武打击音效合成器 (`web-shell/logos-audio.js`)
 *
 * 纯 Web Audio API 实时合成（0 KB 外部音频包体积，首屏零网络负担）：
 * 1. 动态自然声景：雾桥溪流底噪、细雨淅沥 + 雷雨远雷轰鸣、瑞雪寒风共鸣、夏夜草甸虫鸣；
 * 2. 空灵留白旋律：五声调式竖琴/钢片琴泛音琶音（间隔 4.5s~7.5s 自然呼吸留白，决斗态转为紧张低音弦脉冲）；
 * 3. 全套交互与战斗拟音：地面点选风铃、草石脚步、语灵风铃清音、真名古碑和弦、四象挥斩破空、金铁弹反锵鸣与破韧震爆。
 */

const TOWN_PENTATONIC_HZ = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];
const COMBAT_MOTIF_HZ = [146.83, 174.61, 220.0, 261.63, 293.66, 349.23];

export function createLogosAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let streamGain = null;
  let rainGain = null;
  let snowGain = null;
  let enabled = true;
  let unlocked = false;

  let nextNoteAt = 0;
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

  function playPluck(freq, startOffset = 0, duration = 1.6, peak = 0.075, type = "sine") {
    if (!enabled || !unlocked || !ctx) return;
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, t0);

    const og = ctx.createGain();
    og.gain.setValueAtTime(peak * 0.22, t0);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.55);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(g);
    overtone.connect(og).connect(g);
    g.connect(masterGain);
    osc.start(t0);
    overtone.start(t0);
    osc.stop(t0 + duration + 0.04);
    overtone.stop(t0 + duration + 0.04);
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
      g.gain.setValueAtTime(0.14, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      src.connect(bp).connect(g).connect(masterGain);
      src.start(t0);

      const tone =
        kind === "slash_flame" ? 329.63 : kind === "slash_wind" ? 587.33 : kind === "slash_frost" ? 783.99 : 523.25;
      playPluck(tone, 0.01, 0.35, 0.055, "triangle");
    },

    playParryClang(perfect = false) {
      unlock();
      playPluck(1046.5, 0, perfect ? 1.1 : 0.55, perfect ? 0.12 : 0.085, "triangle");
      playPluck(1567.98, 0.015, perfect ? 1.25 : 0.6, perfect ? 0.1 : 0.065, "sine");
      if (perfect) {
        playPluck(2093.0, 0.05, 1.4, 0.085, "sine");
      }
    },

    playExecutionBoom() {
      unlock();
      if (!enabled || !ctx) return;
      const t0 = ctx.currentTime;
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(112, t0);
      sub.frequency.exponentialRampToValueAtTime(36, t0 + 0.55);
      sg.gain.setValueAtTime(0.24, t0);
      sg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.58);
      sub.connect(sg).connect(masterGain);
      sub.start(t0);
      sub.stop(t0 + 0.6);
      [440, 554.37, 659.25, 880].forEach((hz, i) => playPluck(hz, 0.04 + i * 0.04, 1.4, 0.075, "triangle"));
    },

    syncEnvironment({
      stageMode = "town",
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

      if (now > nextNoteAt) {
        if (inTown) {
          nextNoteAt = now + 4.4 + Math.random() * 3.4;
          const baseIdx = Math.floor(Math.random() * (TOWN_PENTATONIC_HZ.length - 2));
          playPluck(TOWN_PENTATONIC_HZ[baseIdx], 0, 2.2, 0.045, "sine");
          if (Math.random() > 0.35) {
            playPluck(TOWN_PENTATONIC_HZ[baseIdx + 2], 0.38, 2.4, 0.038, "sine");
          }
        } else {
          nextNoteAt = now + 2.8 + Math.random() * 1.8;
          const hz = COMBAT_MOTIF_HZ[Math.floor(Math.random() * COMBAT_MOTIF_HZ.length)];
          playPluck(hz, 0, 0.9, 0.04, "triangle");
        }
      }
    },
  };
}
