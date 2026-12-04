// ==================== VOICE PICKER ====================
/* One setting, applied to every module.
 *
 * The app speaks from thirteen modules and about 128 call sites, each with its
 * own speakText. Rather than touch any of them, this wraps speechSynthesis.speak
 * once: any utterance that arrives without a voice gets the chosen one. Rates and
 * pitches each module set are left alone.
 *
 * The picker lists Japanese voices only, offline-capable ones first, and falls
 * back to "Automatic" silently if a stored voice is no longer installed. */
(function () {
  const URI_KEY = "n5.voiceURI";
  const NAME_KEY = "n5.voiceName";

  const read = (key) => {
    try {
      return localStorage.getItem(key) || "";
    } catch {
      return "";
    }
  };

  const write = (key, value) => {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      /* private mode: the choice just will not persist */
    }
  };

  /** Windows ships Sayaka/Haruka/Ayumi/Ichiro, macOS Kyoko/Otoya. */
  const PREFER = [/sayaka/i, /kyoko/i, /haruka/i, /ayumi/i, /ichiro/i, /otoya/i];

  const isJapanese = (voice) => (voice.lang || "").toLowerCase().startsWith("ja");

  const rank = (voice) => {
    const index = PREFER.findIndex((pattern) => pattern.test(voice.name || ""));
    return index < 0 ? PREFER.length : index;
  };

  /** Japanese voices, local first, then the ones this app's users usually have. */
  function japaneseVoices() {
    const all = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
    return all.filter(isJapanese).sort((a, b) => {
      if (a.localService !== b.localService) return a.localService ? -1 : 1;
      const difference = rank(a) - rank(b);
      if (difference !== 0) return difference;
      return (a.name || "").localeCompare(b.name || "");
    });
  }

  let chosen = null;

  function resolve() {
    const stored = read(URI_KEY);
    if (!stored) {
      chosen = null;
      return;
    }
    // A voice from another machine is simply not here; Automatic takes over.
    chosen = japaneseVoices().find((voice) => voice.voiceURI === stored) || null;
  }

  /** Every utterance from every module passes through here. */
  function installWrapper() {
    const synth = window.speechSynthesis;
    if (!synth || synth.__n5VoiceWrapped) return;
    const nativeSpeak = synth.speak.bind(synth);
    synth.speak = function (utterance) {
      try {
        if (chosen && utterance && !utterance.voice) utterance.voice = chosen;
      } catch {
        /* a bad utterance is the caller's problem, not ours */
      }
      return nativeSpeak(utterance);
    };
    synth.__n5VoiceWrapped = true;
  }

  /**
   * "Microsoft Sayaka - Japanese (Japan)" is how the browser names a voice, not
   * how anyone picks one: drop the language qualifier and the vendor, keep the
   * speaker, and show the vendor only when there is no speaker name (Google).
   */
  function prettyName(voice) {
    let name = (voice.name || "").trim();
    name = name.replace(/\s*[-–—]\s*(Japanese|日本語).*$/i, "").trim();
    // Edge spells the same thing inside the name: "Nanami Online (Natural)".
    name = name.replace(/\s*\(Natural\)$/i, "").replace(/\s+Online\b/gi, "").trim();
    const vendor = name.match(/^(Microsoft|Apple|Google|Amazon|Chrome OS)\s+(.*)$/i);
    if (vendor) {
      const rest = vendor[2].trim();
      name = /[\u3040-\u30ff\u4e00-\u9faf]/.test(rest) ? vendor[1] : rest;
    }
    return voice.localService ? name : name + " (online)";
  }

  function buildPicker(select) {
    const current = read(URI_KEY);
    select.innerHTML = "";

    const automatic = document.createElement("option");
    automatic.value = "";
    automatic.textContent = "Auto Voice";
    select.appendChild(automatic);

    const voices = japaneseVoices();
    voices.forEach((voice) => {
      const option = document.createElement("option");
      option.value = voice.voiceURI;
      option.textContent = prettyName(voice);
      option.title = voice.name;
      select.appendChild(option);
    });

    select.value = voices.some((voice) => voice.voiceURI === current) ? current : "";
    select.disabled = voices.length === 0;
    select.title = voices.length
      ? "Speech voice for every Japanese audio in the app"
      : "This browser reports no Japanese voices";
  }

  function mountPicker() {
    if (document.getElementById("voiceSelect")) return;
    const search = document.getElementById("globalSearchInput");
    const anchor = search ? search.closest(".global-search-wrapper") || search : null;

    let host = null;
    let reference = null;
    if (anchor && anchor.parentNode) {
      host = anchor.parentNode;
      reference = anchor;
    } else {
      // Directions and other pages: sit beside their own controls.
      const sibling = document.getElementById("autoPlayBtn") || document.getElementById("furiganaToggle");
      if (sibling && sibling.parentNode) {
        host = sibling.parentNode;
        reference = sibling.nextSibling;
      }
    }
    if (!host) return;

    const label = document.createElement("label");
    label.className = "voice-picker";
    label.innerHTML = "🗣 ";
    const select = document.createElement("select");
    select.id = "voiceSelect";
    select.setAttribute("aria-label", "Speech voice");
    select.onchange = function () {
      const uri = this.value;
      if (!uri) {
        write(URI_KEY, "");
        write(NAME_KEY, "");
        chosen = null;
        return;
      }
      const match = japaneseVoices().find((voice) => voice.voiceURI === uri);
      write(URI_KEY, uri);
      write(NAME_KEY, match ? match.name : "");
      chosen = match || null;
    };
    label.appendChild(select);
    host.insertBefore(label, reference);
    buildPicker(select);
  }

  function refresh() {
    resolve();
    const select = document.getElementById("voiceSelect");
    if (select) buildPicker(select);
  }

  installWrapper();
  refresh();

  const synth = window.speechSynthesis;
  if (synth) {
    synth.addEventListener("voiceschanged", refresh);
    // Chrome answers with an empty list at first; check again shortly after.
    window.setTimeout(refresh, 300);
    window.setTimeout(refresh, 1200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountPicker);
  } else {
    mountPicker();
  }

  window.voicePicker = {
    refresh,
    voices: japaneseVoices,
    /** The voice the learner chose, or null for Automatic. */
    selected: () => chosen,
  };
})();
// ==================== END VOICE PICKER ====================
