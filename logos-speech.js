/**
 * 《言灵大陆：异乡旅人》模块化多语种 TTS 选音防抖分片引擎与语音识别协调器 (`web-shell/logos-speech.js`)
 * 异步 `voiceschanged` 缓存、BCP-47 `_` -> `-` 规范化、28 项机械搞怪音黑名单、粤语防误回退普通话、
 * `45ms` 序列防抖、`activeUtterance` 模块级防 GC、长句标点分片、iOS 手势解锁、IPA/释义清洗与 BGM 闪避。
 */

export const VOICE_BLACKLIST = [
  "Albert", "Bad News", "Bahh", "Bells", "Boing", "Bubbles", "Cellos",
  "Eddy", "Flo", "Fred", "Good News", "Grandma", "Grandpa", "Jester",
  "Junior", "Kathy", "Organ", "Ralph", "Reed", "Rocko", "Sandy",
  "Shelley", "Superstar", "Trinoids", "Whisper", "Wobble", "Zarvox", "eSpeak",
];

const BLACKLIST_RE = new RegExp(
  `\\b(?:${VOICE_BLACKLIST.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`,
  "i",
);
const DECORATIVE_BRACKETS_RE = /[「」『』【】〖〗〔〕《》〈〉]/g;
const EMOJI_AND_GLYPH_RE = /(?:\p{Extended_Pictographic}|\uFE0F|\u200D|[✦✧⚔🛡🏮🌧❄✨🔊🔇⚡🔋🧭🔄⚠])/gu;
const IPA_SLASH_RE = /(?:^|[\s(（\[])\/(?![0-9]+\b)[^/\s][^/\r\n]{0,48}\/(?=$|[\s)）\],.!?，。！？；;:])/g;
const IPA_BRACKET_RE = /\[[^\]\r\n]*[ˈˌːəɪʊɛæɑɔʌθðʃʒŋɡɹɾɯɲɕʑ][^\]\r\n]*\]/g;

// Module-scope reference prevents Chrome V8 GC from collecting active SpeechSynthesisUtterance mid-sentence.
let activeUtterance = null;
export const getActiveUtterance = () => activeUtterance;

export function normalizeSpeechLang(rawLang = "en-US") {
  const cleaned = String(rawLang || "en-US").trim().replace(/_/g, "-");
  const lower = cleaned.toLowerCase();
  if (lower === "yue" || lower.startsWith("yue-") || lower === "zh-hk" || lower === "zh-hant-hk" || lower === "zh-mo") {
    return { family: "yue", bcp47: "zh-HK" };
  }
  if (lower === "ja" || lower.startsWith("ja-")) {
    return { family: "ja", bcp47: cleaned.includes("-") ? cleaned : "ja-JP" };
  }
  if (lower === "zh" || lower.startsWith("zh-") || lower.startsWith("cmn")) {
    return { family: "zh", bcp47: "zh-CN" };
  }
  if (lower === "en" || lower.startsWith("en-")) {
    return { family: "en", bcp47: cleaned.includes("-") ? cleaned : "en-US" };
  }
  return { family: "en", bcp47: cleaned || "en-US" };
}

export function isBlacklistedVoice(voice) {
  if (!voice) return true;
  return BLACKLIST_RE.test(`${voice.name || ""} ${voice.voiceURI || ""}`);
}

export function isCantoneseVoice(voice) {
  if (!voice) return false;
  const vLang = String(voice.lang || "").replace(/_/g, "-").toLowerCase();
  const vMeta = `${voice.name || ""} ${voice.voiceURI || ""}`.toLowerCase();
  if (/^(?:yue\b|zh-(?:hk|mo)\b|zh-hant-hk\b)/.test(vLang)) return true;
  return /\b(?:sin-?ji|cantonese|hong\s*kong)\b/.test(vMeta) || /(?:zh[-_.]hk|\byue\b)/.test(vMeta);
}

export function scoreVoiceForFamily(voice, family, targetBcp47 = "en-US") {
  if (!voice || isBlacklistedVoice(voice)) return -1;
  const vLang = String(voice.lang || "").replace(/_/g, "-").toLowerCase();
  const vMeta = `${voice.name || ""} ${voice.voiceURI || ""}`;
  const qualityBonus =
    (/\b(?:enhanced|premium|natural|neural)\b/i.test(vMeta) ? 44 : 0) +
    (/\bsiri\b/i.test(vMeta) ? 30 : 0) +
    (voice.localService ? 6 : 0) -
    (/\bcompact\b/i.test(vMeta) ? 14 : 0);

  if (family === "yue") {
    if (!isCantoneseVoice(voice)) return -1;
    let score = 100 + qualityBonus;
    if (/\bsin-?ji\b/i.test(vMeta)) score += 90;
    if (vLang.startsWith("zh-hk") || vLang.startsWith("yue")) score += 45;
    if (/\bgoogle\b/i.test(vMeta)) score += 28;
    return score;
  }
  if (family === "zh") {
    if (!/^(?:zh|cmn)\b/.test(vLang) || isCantoneseVoice(voice)) return -1;
    let score = 100 + qualityBonus;
    if (/\bting-?ting\b/i.test(vMeta)) score += 90;
    if (vLang === "zh-cn" || vLang.startsWith("zh-hans")) score += 48;
    if (/\b(?:google|lixia|meijia)\b/i.test(vMeta)) score += 26;
    return score;
  }
  if (family === "ja") {
    if (!vLang.startsWith("ja")) return -1;
    let score = 100 + qualityBonus;
    if (/\bkyoko\b/i.test(vMeta)) score += 92;
    else if (/\bo-?ren\b/i.test(vMeta)) score += 86;
    else if (/\b(?:otoya|hattori|google)\b/i.test(vMeta)) score += 42;
    if (vLang === "ja-jp") score += 18;
    return score;
  }
  if (!vLang.startsWith("en")) return -1;
  let score = 100 + qualityBonus;
  if (/\bsamantha\b/i.test(vMeta)) score += 92;
  else if (/\bdaniel\b/i.test(vMeta)) score += 88;
  else if (/\bkaren\b/i.test(vMeta)) score += 84;
  else if (/\bgoogle\b/i.test(vMeta)) score += 56;
  if (vLang === targetBcp47.toLowerCase()) score += 22;
  else if (vLang === "en-us" || vLang === "en-gb" || vLang === "en-au") score += 12;
  return score;
}

export function pickBestVoice(voices, rawLang = "en-US") {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const { family, bcp47 } = normalizeSpeechLang(rawLang);
  let bestVoice = null, bestScore = -1;
  for (const v of voices) {
    const sc = scoreVoiceForFamily(v, family, bcp47);
    if (sc > bestScore) { bestScore = sc; bestVoice = v; }
  }
  return bestVoice;
}

export function sanitizeSpeechText(rawText, langFamily = "en") {
  let txt = String(rawText || "");
  if (!txt) return "";
  txt = txt
    .replace(IPA_SLASH_RE, " ")
    .replace(IPA_BRACKET_RE, " ")
    .replace(EMOJI_AND_GLYPH_RE, " ")
    .replace(DECORATIVE_BRACKETS_RE, "");
  if (langFamily !== "zh" && langFamily !== "yue") {
    txt = txt.replace(/[（(]([^()（）]*)[)）]/g, (full, inner) => {
      if (!/[\u3400-\u9fff]/.test(inner)) return full;
      if (langFamily === "ja" && /[\u3040-\u30ff]/.test(inner) && !/[·•]/.test(inner)) return full;
      return " ";
    });
    if (langFamily === "en") txt = txt.replace(/\s*[·•]\s*[\u3400-\u9fff][^\r\n.!?]*/g, " ");
  }
  return txt.replace(/\s+/g, " ").trim();
}

export function splitSpeechChunks(cleanText, maxChunkChars = 110) {
  const src = String(cleanText || "").trim();
  if (!src) return [];
  const rawSentences = src.match(/[^.!?。！？；;…]+[.!?。！？；;…]+|[^.!?。！？；;…]+$/g) || [src];
  const chunks = [];
  for (const part of rawSentences) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxChunkChars) { chunks.push(trimmed); continue; }
    const subClauses = trimmed.match(/[^,，、:：]+[,，、:：]+|[^,，、:：]+$/g) || [trimmed];
    let buf = "";
    for (const cl of subClauses) {
      const piece = cl.trim();
      if (!piece) continue;
      if (buf && buf.length + 1 + piece.length > maxChunkChars) { chunks.push(buf); buf = piece; }
      else buf = buf ? `${buf} ${piece}` : piece;
    }
    if (buf) chunks.push(buf);
  }
  return chunks;
}

export function createLogosSpeechEngine({ getAudioEngine = null, statusEl = null } = {}) {
  const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  let enabled = true, iosUnlocked = false, cachedVoices = [], activeVoiceName = "";
  let speakSeq = 0, debounceTimer = 0, duckWatchdogTimer = 0;

  const setDucking = (active) => {
    clearTimeout(duckWatchdogTimer);
    duckWatchdogTimer = 0;
    const audio = typeof getAudioEngine === "function" ? getAudioEngine() : null;
    audio?.setSpeechDucking?.(Boolean(active));
    if (active) {
      duckWatchdogTimer = setTimeout(() => {
        const a = typeof getAudioEngine === "function" ? getAudioEngine() : null;
        a?.setSpeechDucking?.(false);
      }, 16000);
    }
  };
  const updateStatus = (text) => { if (statusEl) statusEl.textContent = text; };

  const refreshVoices = () => {
    if (!synth || typeof synth.getVoices !== "function") return cachedVoices;
    try {
      const list = synth.getVoices() || [];
      if (list.length > 0) cachedVoices = Array.from(list);
    } catch {}
    return cachedVoices;
  };
  if (synth) {
    refreshVoices();
    if (typeof synth.addEventListener === "function") synth.addEventListener("voiceschanged", refreshVoices);
    else synth.onvoiceschanged = refreshVoices;
  }

  function cancel() {
    speakSeq += 1;
    clearTimeout(debounceTimer);
    debounceTimer = 0;
    activeUtterance = null;
    setDucking(false);
    if (synth) { try { synth.cancel(); } catch {} }
  }

  function unlock() {
    if (iosUnlocked || !synth || typeof SpeechSynthesisUtterance === "undefined") return;
    iosUnlocked = true;
    refreshVoices();
    if (synth.speaking || synth.pending) return;
    try {
      const silent = new SpeechSynthesisUtterance("");
      silent.volume = 0;
      silent.rate = 1;
      synth.speak(silent);
    } catch {}
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (!enabled) {
      cancel();
      updateStatus("🔇 已静音（仅字幕模式）");
    } else {
      updateStatus(`🔊 奇幻音景与四语配音就绪${activeVoiceName ? ` · ${activeVoiceName}` : ""}`);
    }
  }

  async function speak(params = {}) {
    const { family, bcp47 } = normalizeSpeechLang(params?.lang || "en-US");
    const speed = Math.max(0.55, Math.min(1.85, Number(params?.speed) || 1.0));
    const cleanText = sanitizeSpeechText(params?.text || "", family);
    const voices = cachedVoices.length > 0 ? cachedVoices : refreshVoices();
    const chosenVoice = pickBestVoice(voices, params?.lang || bcp47);
    activeVoiceName = chosenVoice?.name || `${bcp47} Default`;

    if (!cleanText) return { ok: true, spoken: false, voice: activeVoiceName };
    updateStatus(`🔊 [${bcp47} · ${activeVoiceName}] ${cleanText}`);
    if (!enabled || !synth || typeof SpeechSynthesisUtterance === "undefined") {
      return { ok: true, spoken: false, voice: activeVoiceName };
    }
    const chunks = splitSpeechChunks(cleanText);
    if (chunks.length === 0) return { ok: true, spoken: false, voice: activeVoiceName };

    const seq = ++speakSeq;
    clearTimeout(debounceTimer);
    try { if (synth.speaking || synth.pending || activeUtterance) synth.cancel(); } catch {}

    debounceTimer = setTimeout(() => {
      if (seq !== speakSeq || !enabled) return;
      let idx = 0;
      const playNextChunk = () => {
        if (seq !== speakSeq || !enabled || idx >= chunks.length) {
          if (seq === speakSeq) { activeUtterance = null; setDucking(false); }
          return;
        }
        try {
          synth.resume?.();
          const utter = new SpeechSynthesisUtterance(chunks[idx++]);
          utter.lang = chosenVoice?.lang ? String(chosenVoice.lang).replace(/_/g, "-") : bcp47;
          utter.rate = speed;
          if (chosenVoice) utter.voice = chosenVoice;
          utter.onstart = () => { if (seq === speakSeq) setDucking(true); };
          utter.onend = () => { if (seq === speakSeq) playNextChunk(); };
          utter.onerror = () => { if (seq === speakSeq) { activeUtterance = null; setDucking(false); } };
          activeUtterance = utter;
          setDucking(true);
          synth.speak(utter);
        } catch {
          activeUtterance = null;
          setDucking(false);
        }
      };
      playNextChunk();
    }, 45);
    return { ok: true, spoken: true, voice: activeVoiceName };
  }

  async function listen(params = {}) {
    cancel();
    const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
    if (!Recognition) return { ok: false, transcript: "", reason: "unsupported" };
    const { bcp47 } = normalizeSpeechLang(params?.lang || "en-US");
    updateStatus(`🎙 [${bcp47}] 正在聆听口语跟读…`);
    return new Promise((resolve) => {
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        const vTag = activeVoiceName ? ` (${activeVoiceName})` : "";
        if (payload.ok && payload.transcript) updateStatus(`🎙 [${bcp47}] "${payload.transcript}"${vTag}`);
        else if (enabled) updateStatus(`🔊 奇幻音景与四语配音就绪${vTag}`);
        resolve(payload);
      };
      try {
        const rec = new Recognition();
        rec.lang = bcp47;
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        const timer = setTimeout(() => { try { rec.stop(); } catch {} finish({ ok: false, transcript: "", reason: "timeout" }); }, 6000);
        rec.onresult = (ev) => { clearTimeout(timer); finish({ ok: true, transcript: String(ev.results?.[0]?.[0]?.transcript || "") }); };
        rec.onerror = () => { clearTimeout(timer); finish({ ok: false, transcript: "", reason: "error" }); };
        rec.start();
      } catch {
        finish({ ok: false, transcript: "", reason: "exception" });
      }
    });
  }

  return {
    unlock, cancel, setEnabled,
    isEnabled: () => enabled,
    getActiveVoiceName: () => activeVoiceName,
    speak, listen,
  };
}
