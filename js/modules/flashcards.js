// ==================== FLASHCARD MODULE ====================
let flashIndices = [],
  flashPos = 0;
let flashFuriganaHidden = false;
let flashShuffled = false;
let flashTranslationRevealed = false;

const flashJpDiv = document.getElementById("flashJp");
const flashTransDiv = document.getElementById("flashTranslation");
const flashModal = document.getElementById("flashcardModal");

// ==================== DATA VALIDATION ====================

function ensureFlashcardData() {
  const checks = [
    { name: "sentencesData", exists: typeof sentencesData !== "undefined" },
    { name: "sprints", exists: typeof sprints !== "undefined" },
    { name: "masteredSet", exists: typeof masteredSet !== "undefined" },
  ];

  const missing = checks.filter((c) => !c.exists);
  if (missing.length > 0) {
    console.warn(
      "⚠️ Missing flashcard data:",
      missing.map((m) => m.name).join(", "),
    );
    return false;
  }
  return true;
}

function rebuildFlash() {
  if (!ensureFlashcardData()) {
    console.warn("⚠️ Cannot rebuild flashcards: data missing");
    return;
  }

  const { start, end } = sprints[activeSprintIndex];
  flashIndices = [];
  for (let i = start; i <= end; i++) {
    if (sentencesData[i]) {
      const isMastered = masteredSet.has(i);
      if (
        (typeof showMastered !== "undefined" && showMastered) ||
        !isMastered
      ) {
        flashIndices.push(i);
      }
    }
  }

  // If no cards, show all sentences in sprint
  if (!flashIndices.length) {
    for (let i = start; i <= end; i++) {
      if (sentencesData[i]) flashIndices.push(i);
    }
  }

  flashShuffled = false;
  flashPos = 0;
}

// ==================== KANJI HELPER FUNCTIONS ====================

function getUnicodeHex(kanji) {
  return kanji.codePointAt(0).toString(16).toUpperCase();
}

function getKanjiDefinition(kanji) {
  // Uses the global getWordMeaning from helpers.js
  if (typeof getWordMeaning === "function") {
    const meaning = getWordMeaning(kanji);
    if (meaning) return meaning;
  }

  if (typeof kanjiData !== "undefined" && kanjiData.length) {
    const found = kanjiData.find((k) => k.kanji === kanji);
    if (found) return found.meaning;
  }

  return null;
}

function extractKanjiFromSentence(text) {
  if (!text) return [];
  const clean = text.replace(/[（(][^）)]*[）)]/g, "");
  const matches = clean.match(/[\u4e00-\u9faf\u3400-\u4dbf]/g);
  return matches ? [...new Set(matches)] : [];
}

// ==================== KANJI BANK ====================
/* The chips under a card double as a bank: tick a character you can read and its
   furigana stops appearing in every card, not just this one. Two sets are kept -
   characters, and whole words for readings that do not follow from the
   characters (know 今 and 日 and you still cannot read 今日). */
const KB_CHARS_KEY = "knownKanjiChars";
const KB_WORDS_KEY = "knownKanjiWords";
const KB_IRREGULAR = ["今日", "明日", "昨日", "一人", "一緒", "美味", "上手", "下手"];

function kbLoadSet(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function kbSaveSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    /* private mode, ignore */
  }
}

const kbChars = kbLoadSet(KB_CHARS_KEY);
const kbWords = kbLoadSet(KB_WORDS_KEY);

function kbGroups() {
  if (!flashJpDiv) return [];
  return [...flashJpDiv.querySelectorAll("ruby")]
    .map((rb) => {
      const base = [...rb.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.nodeValue)
        .join("")
        .trim();
      const rt = rb.querySelector("rt");
      return { rb, base, reading: rt ? rt.textContent.trim() : "" };
    })
    .filter((g) => g.base);
}

/** Should this furigana group be hidden because the learner knows it? */
function kbHides(base) {
  if (kbWords.has(base)) return true;
  const chars = [...base];
  if (!chars.every((c) => kbChars.has(c))) return false;
  // Several characters, one reading that the characters do not give away.
  if (chars.length > 1 && KB_IRREGULAR.includes(base)) return false;
  return true;
}

function kanjiBankApply() {
  kbGroups().forEach(({ rb, base }) => {
    rb.classList.toggle("known", kbHides(base));
  });
  document.querySelectorAll("#flashKanjiChips .kb-chip[data-k]").forEach((chip) => {
    chip.classList.toggle("is-known", kbChars.has(chip.dataset.k));
  });
  document.querySelectorAll("#flashKanjiChips .kb-word[data-w]").forEach((chip) => {
    chip.classList.toggle("is-known", kbWords.has(chip.dataset.w));
  });
  const summary = document.getElementById("kbSummary");
  if (summary) {
    summary.textContent = kbChars.size
      ? `${kbChars.size} known`
      : "none yet";
  }
}

function kbSetChar(kanji, known) {
  if (known) kbChars.add(kanji);
  else kbChars.delete(kanji);
  kbSaveSet(KB_CHARS_KEY, kbChars);
  kanjiBankApply();
}

function kbSetWord(word, known) {
  if (known) kbWords.add(word);
  else kbWords.delete(word);
  kbSaveSet(KB_WORDS_KEY, kbWords);
  kanjiBankApply();
}

/** A list of everything marked, so a kanji from another card can still be undone. */
function kbOpenSummary() {
  const existing = document.getElementById("kbSummaryPanel");
  if (existing) {
    existing.remove();
    return;
  }
  const panel = document.createElement("div");
  panel.id = "kbSummaryPanel";

  const head = document.createElement("div");
  head.className = "kb-sum-head";
  head.innerHTML = "<strong>Known kanji</strong>";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "kb-sum-close";
  close.textContent = "✕";
  close.onclick = (e) => {
    e.stopPropagation();
    panel.remove();
  };
  head.appendChild(close);
  panel.appendChild(head);

  const chars = document.createElement("div");
  chars.className = "kb-sum-list";
  if (!kbChars.size) {
    const empty = document.createElement("span");
    empty.className = "kb-sum-empty";
    empty.textContent = "Nothing marked yet — tick a chip below a card.";
    chars.appendChild(empty);
  }
  [...kbChars].forEach((kanji) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "kb-sum-item";
    item.title = `Forget ${kanji}`;
    item.textContent = kanji;
    item.onclick = () => {
      kbSetChar(kanji, false);
      kbRerenderSummary();
    };
    chars.appendChild(item);
  });
  panel.appendChild(chars);

  if (kbWords.size) {
    const words = document.createElement("div");
    words.className = "kb-sum-list";
    [...kbWords].forEach((word) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "kb-sum-item kb-sum-word";
      item.title = `Forget ${word}`;
      item.textContent = word;
      item.onclick = () => {
        kbSetWord(word, false);
        kbRerenderSummary();
      };
      words.appendChild(item);
    });
    panel.appendChild(words);
  }

  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "kb-sum-reset";
  reset.textContent = "Forget everything";
  reset.onclick = () => {
    if (!confirm("Forget every kanji marked known in flashcards?")) return;
    kbChars.clear();
    kbWords.clear();
    kbSaveSet(KB_CHARS_KEY, kbChars);
    kbSaveSet(KB_WORDS_KEY, kbWords);
    kanjiBankApply();
    panel.remove();
  };
  panel.appendChild(reset);

  document.body.appendChild(panel);
}

function kbRerenderSummary() {
  const open = document.getElementById("kbSummaryPanel");
  if (!open) return;
  open.remove();
  kbOpenSummary();
}
// ==================== END KANJI BANK ====================

// ==================== KANJI CHIPS ====================

function addKanjiChips() {
  const idx = flashIndices[flashPos];
  if (idx === undefined) return;

  const sentence = sentencesData[idx].jp || "";
  const kanjiList = extractKanjiFromSentence(sentence);

  const counterP = document.querySelector("#flashcardModal p");
  if (!counterP) return;

  const existing = document.getElementById("flashKanjiChips");
  if (existing) existing.remove();

  if (kanjiList.length === 0) return;

  const container = document.createElement("span");
  container.id = "flashKanjiChips";

  // The label is the way into the bank: what is marked, and how to undo it.
  const label = document.createElement("button");
  label.type = "button";
  label.id = "kbSummary";
  label.className = "kb-summary";
  label.title = "Kanji marked known — click to review or forget them";
  label.onclick = (e) => {
    e.stopPropagation();
    kbOpenSummary();
  };
  container.appendChild(label);

  kanjiList.forEach((kanji) => {
    const chip = document.createElement("span");
    chip.className = "kb-chip";
    chip.dataset.k = kanji;
    chip.title = `${kanji} — click the dot to mark it known, the kanji for stroke order`;

    const dot = document.createElement("span");
    dot.className = "kb-dot";
    dot.onclick = (e) => {
      e.stopPropagation();
      kbSetChar(kanji, !kbChars.has(kanji));
    };

    const glyph = document.createElement("span");
    glyph.className = "kb-glyph";
    glyph.textContent = kanji;
    glyph.onclick = (e) => {
      e.stopPropagation();
      if (typeof showStrokeOrder === "function") {
        showStrokeOrder(kanji, getUnicodeHex(kanji), "");
      }
    };

    chip.appendChild(dot);
    chip.appendChild(glyph);
    container.appendChild(chip);
  });

  // Word chips: one per compound on this card, so a reading that the characters
  // do not give away can be marked as the word it is.
  const seenWords = new Set();
  kbGroups()
    .filter(({ base }) => [...base].length > 1 && !seenWords.has(base))
    .forEach(({ base, reading }) => {
      if ([...base].some((c) => !kanjiList.includes(c))) return;
      seenWords.add(base);
      const chip = document.createElement("span");
      chip.className = "kb-word";
      chip.dataset.w = base;
      chip.title = `Mark the word ${base}${reading ? ` (${reading})` : ""} as known`;
      chip.textContent = reading ? `${base} ${reading}` : base;
      chip.onclick = (e) => {
        e.stopPropagation();
        kbSetWord(base, !kbWords.has(base));
      };
      container.appendChild(chip);
    });

  counterP.appendChild(container);
  kanjiBankApply();
}

// ==================== END KANJI CHIPS ====================


function updateFlashcardTitle() {
  const sprintName = sprints[activeSprintIndex].displayName;
  const modalTitle = document.getElementById("flashcardTitle");
  if (modalTitle) {
    modalTitle.innerHTML = `📇 ${sprintName} · Flashcards`;
  }
}

function shuffleFlashcards() {
  if (!flashIndices.length) return;
  for (let i = flashIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flashIndices[i], flashIndices[j]] = [flashIndices[j], flashIndices[i]];
  }
  flashShuffled = true;
  flashPos = 0;
  showFlash(flashPos);
}

function resetFlashcardOrder() {
  rebuildFlash();
  if (flashIndices.length) showFlash(0);
}

// Note: getWordMeaning and wrapWordWithTooltip are provided globally by helpers.js

// Restored to build tooltips for flashcards
function wrapWordsWithTooltips(sentence) {
  if (!sentence || !sentence.jp) return "";

  const parts = sentence.jp.split(/\s+/);
  let result = "";

  for (const part of parts) {
    const meaning = typeof getWordMeaning === "function" ? getWordMeaning(part) : null;

    if (meaning) {
      result += wrapWordWithTooltip(part, meaning);
    } else {
      let displayPart = part;
      displayPart = displayPart.replace(
        /([\u4e00-\u9faf\u3400-\u4dbf]+)（([^（）]+)）/g,
        (_, kanji, furigana) => `<ruby>${kanji}<rt>${furigana}</rt></ruby>`,
      );
      displayPart = displayPart.replace(
        /([\u4e00-\u9faf\u3400-\u4dbf]+)\(([^()]+)\)/g,
        (_, kanji, furigana) => `<ruby>${kanji}<rt>${furigana}</rt></ruby>`,
      );
      result += displayPart;
    }
    result += " ";
  }

  return result.trim();
}

function showFlash(pos) {
  if (!flashIndices.length || pos >= flashIndices.length) return;
  const idx = flashIndices[pos];
  const s = sentencesData[idx];
  const wrappedHtml = wrapWordsWithTooltips(s);
  flashJpDiv.innerHTML = wrappedHtml;
  flashJpDiv.classList.toggle("hide-furigana", flashFuriganaHidden);
  flashTransDiv.innerHTML = "???";
  document.getElementById("flashIndex").innerText = pos + 1;
  document.getElementById("flashTotal").innerText = flashIndices.length;
  flashJpDiv.onclick = () => speakText(s.reading);
  flashTranslationRevealed = false;
  const revealBtn = document.getElementById("revealTransBtn");
  if (revealBtn) revealBtn.innerText = "🔎 Reveal";

  const furiBtn = document.getElementById("flashFuriToggleBtn");
  if (furiBtn) {
    furiBtn.innerText = flashFuriganaHidden
      ? "🔤 Furigana On"
      : "🔤 Furigana Off";
  }

  addKanjiChips();
}

function updateFlashcardsForSprint() {
  if (flashModal && flashModal.style.display === "flex") {
    rebuildFlash();
    updateFlashcardTitle();
    if (flashIndices.length) showFlash(0);
  }
}

// ==================== EVENT LISTENERS ====================

// Speed Controls
document.getElementById("flashSpeed075Btn").onclick = function () {
  currentSpeechRate = 0.75;
  this.style.backgroundColor = "#6c8b6b";
  document.getElementById("flashSpeed100Btn").style.backgroundColor = "#555";
};

document.getElementById("flashSpeed100Btn").onclick = function () {
  currentSpeechRate = 1.0;
  this.style.backgroundColor = "#6c8b6b";
  document.getElementById("flashSpeed075Btn").style.backgroundColor = "#555";
};

// Flashcard Button - WAIT FOR DATA
document.getElementById("flashcardBtn").onclick = function () {
  if (typeof waitForData === "function") {
    waitForData(function () {
      rebuildFlash();
      updateFlashcardTitle();
      if (flashIndices.length) showFlash(0);
      flashModal.style.display = "flex";
    });
  } else {
    // Fallback: try direct
    rebuildFlash();
    updateFlashcardTitle();
    if (flashIndices.length) showFlash(0);
    flashModal.style.display = "flex";
  }
};

// Other flashcard controls
document.getElementById("flashShuffleBtn").onclick = shuffleFlashcards;
document.getElementById("flashResetOrderBtn").onclick = resetFlashcardOrder;

document.getElementById("revealTransBtn").onclick = function () {
  const idx = flashIndices[flashPos];
  const btn = this;
  if (!flashTranslationRevealed) {
    if (idx !== undefined)
      flashTransDiv.innerHTML = sentencesData[idx].translation;
    flashTranslationRevealed = true;
    btn.innerText = "🙈 Hide";
  } else {
    flashTransDiv.innerHTML = "???";
    flashTranslationRevealed = false;
    btn.innerText = "🔎 Reveal";
  }
};

document.getElementById("nextFlashBtn").onclick = function () {
  if (flashIndices.length) {
    flashPos = (flashPos + 1) % flashIndices.length;
    showFlash(flashPos);
  }
};

document.getElementById("prevFlashBtn").onclick = function () {
  if (flashIndices.length) {
    flashPos = (flashPos - 1 + flashIndices.length) % flashIndices.length;
    showFlash(flashPos);
  }
};

document.getElementById("closeFlashBtn").onclick = function () {
  const modal = document.getElementById("flashcardModal");
  if (modal) {
    modal.style.display = "none";
    modal.classList.remove("show");
    modal.style.visibility = "hidden";
    modal.style.opacity = "0";
    console.log("✅ Flashcard modal closed");
  }
  if (typeof window.speechSynthesis !== "undefined") {
    window.speechSynthesis.cancel();
  }
};

document.getElementById("flashAudioBtn").onclick = function () {
  const idx = flashIndices[flashPos];
  if (idx !== undefined) speakText(sentencesData[idx].reading);
};

document.getElementById("flashFuriToggleBtn").onclick = function () {
  flashFuriganaHidden = !flashFuriganaHidden;
  flashJpDiv.classList.toggle("hide-furigana", flashFuriganaHidden);
  this.innerText = flashFuriganaHidden ? "🔤 Furigana On" : "🔤 Furigana Off";
};

// Set default speed button highlight
document.getElementById("flashSpeed100Btn").style.backgroundColor = "#6c8b6b";

console.log("🃏 Flashcard module loaded");