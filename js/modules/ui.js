// ==================== UI RENDERING (SIMPLIFIED) ====================
let activeSprintIndex = 0;

// DOM Elements
const sprintSelect = document.getElementById("sprintSelect");
const progressText = document.getElementById("progressText");
const progressBar = document.getElementById("progressBar");

// Populate Sprint Dropdown
function populateSprintSelect() {
  sprintSelect.innerHTML = "";
  sprints.forEach((sp, idx) => {
    const option = document.createElement("option");
    option.value = idx;
    option.textContent = `${sp.displayName} (${sp.start + 1}-${sp.end + 1})`;
    if (idx === activeSprintIndex) option.selected = true;
    sprintSelect.appendChild(option);
  });
}

// Update Progress Display
function updateProgressDisplay() {
  const { start, end } = sprints[activeSprintIndex];
  let total = end - start + 1;
  let mastered = 0;
  for (let i = start; i <= end; i++) {
    if (masteredSet.has(i)) mastered++;
  }
  const percent = Math.round((mastered / total) * 100);
  progressText.innerText = `${mastered} / ${total} (${percent}%)`;
  progressBar.style.width = `${percent}%`;
}

// Override updateStats to also update progress bar
const originalUpdateStats = updateStats;
updateStats = function () {
  originalUpdateStats();
  updateProgressDisplay();
};

// Sprint Change Handler
sprintSelect.addEventListener("change", (e) => {
  activeSprintIndex = parseInt(e.target.value);
  updateProgressDisplay();
  // Update flashcard view if open
  if (typeof updateFlashcardsForSprint === "function")
    updateFlashcardsForSprint();
  // Update story mode's current sprint variable
  if (typeof currentStorySprint !== "undefined") {
    currentStorySprint = activeSprintIndex;
  }
});

// Mastered Controls - Check if elements exist before setting onclick
const showMasteredBtn = document.getElementById("showMasteredBtn");
if (showMasteredBtn) {
  showMasteredBtn.onclick = () => {
    showMastered = true;
    if (typeof updateFlashcardsForSprint === "function")
      updateFlashcardsForSprint();
  };
}

const hideMasteredBtn = document.getElementById("hideMasteredBtn");
if (hideMasteredBtn) {
  hideMasteredBtn.onclick = () => {
    showMastered = false;
    if (typeof updateFlashcardsForSprint === "function")
      updateFlashcardsForSprint();
  };
}

const resetMasteredBtn = document.getElementById("resetMasteredBtn");
if (resetMasteredBtn) {
  resetMasteredBtn.onclick = () => {
    resetMastered();
    if (typeof updateFlashcardsForSprint === "function")
      updateFlashcardsForSprint();
  };
}

// CSV Export - Check if element exists
const csvBtn = document.getElementById("csvBtn");
if (csvBtn) {
  csvBtn.onclick = () => {
    let csv = [["Sentence", "Reading", "Translation", "Grammar"]];
    sentencesData.forEach((s) =>
      csv.push([s.jp, s.reading, s.translation, s.grammarHint || ""]),
    );
    const blob = new Blob(
      [
        "\uFEFF" +
          csv
            .map((r) =>
              r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","),
            )
            .join("\n"),
      ],
      { type: "text/csv" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `n5_sentences_${sprints[activeSprintIndex].name}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
}

// ─── Directions Button ───
const directionsBtn = document.getElementById("directionsBtn");
if (directionsBtn) {
  directionsBtn.addEventListener("click", function () {
    window.open("directions.html", "_blank");
  });
}

// ─── Export/Import: the learner's whole state ───
// A backup that leaves the kanji bank behind is not a backup. These are the keys
// that represent progress; adding a new one here is the only step needed.
const BACKUP_KEYS = [
  "n5_mastered",
  "vocabMastered",
  "masteredAdjectives",
  "masteredAdverbs",
  "masteredGrammar",
  "masteredKanji",
  "masteredParticles",
  "masteredVerbs",
  "attemptedAdjectives",
  "attemptedAdverbs",
  "attemptedGrammar",
  "attemptedKanji",
  "attemptedParticles",
  "attemptedVerbs",
  "knownKanjiChars",
  "knownKanjiWords",
  "n5.voiceURI",
  "n5.voiceName",
];

const BACKUP_LABELS = {
  "n5_mastered": "mastered sentences",
  vocabMastered: "vocabulary",
  knownKanjiChars: "kanji marked known",
  knownKanjiWords: "words marked known",
  "n5.voiceURI": "chosen voice",
};

function readStoredValue(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw; // a plain string, like the voice URI
    }
  } catch {
    return null;
  }
}

function writeStoredValue(key, value) {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {
    /* storage disabled: nothing to do */
  }
}

const exportMasteredBtn = document.getElementById("exportMasteredBtn");
if (exportMasteredBtn) {
  exportMasteredBtn.onclick = () => {
    const store = {};
    BACKUP_KEYS.forEach((key) => {
      const value = readStoredValue(key);
      if (value !== null) store[key] = value;
    });
    if (typeof masteredSet !== "undefined") store["n5_mastered"] = [...masteredSet];

    const payload = {
      app: "n5-study-app",
      version: 2,
      exportedAt: new Date().toISOString(),
      store,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    a.download = "n5-progress-" + stamp + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
}

const importMasteredBtn = document.getElementById("importMasteredBtn");
if (importMasteredBtn) {
  importMasteredBtn.onclick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        let data;
        try {
          data = JSON.parse(event.target.result);
        } catch {
          alert("That file is not valid JSON.");
          return;
        }

        // Version 1 was a bare array of mastered sentence indexes.
        const legacy = Array.isArray(data);
        if (!legacy && data.app && data.app !== "n5-study-app") {
          if (!confirm("This file was not made by the N5 app. Import it anyway?")) return;
        }

        const store = legacy ? { "n5_mastered": data } : data.store || {};
        const keys = Object.keys(store);
        if (!keys.length) {
          alert("That file has no progress in it.");
          return;
        }

        const described = keys
          .map((key) => "· " + (BACKUP_LABELS[key] || key))
          .join("\n");
        if (
          !confirm(
            "Replace your progress with this backup?\n\n" +
              described +
              "\n\nAnything saved on this device now will be lost.",
          )
        ) {
          return;
        }

        keys.forEach((key) => writeStoredValue(key, store[key]));
        location.reload();
      };
      reader.readAsText(file);
    };
    input.click();
  };
}

// ========== PRINT FUNCTIONALITY REMOVED - Now handled by print.js ==========
// The print button and modal are now controlled by print.js
// This prevents conflicts with the new print module

// Initialize App
function init() {
  loadMastered();
  injectWordMeanings();
  populateSprintSelect();
  updateProgressDisplay();
}

init();

// ==================== APP LINKS TOGGLE ====================
function initAppLinksToggle() {
  const toggleBtn = document.getElementById("toggleAppLinks");
  const section = document.querySelector(".app-links-section");

  if (toggleBtn && section) {
    toggleBtn.addEventListener("click", function () {
      section.classList.toggle("collapsed");
      this.textContent = section.classList.contains("collapsed")
        ? "▶ Expand"
        : "▼ Collapse";
    });
  }
}

// Initialize when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAppLinksToggle);
} else {
  initAppLinksToggle();
}

// Conversation Practice button
document.getElementById("conversationBtn").addEventListener("click", () => {
  const sprintIndex = activeSprintIndex || 0;
  const sprintName =
    sprints[sprintIndex]?.displayName || "Sprint " + (sprintIndex + 1);
  const url = `standalone/conversation-practice.html?sprint=${sprintIndex}&name=${encodeURIComponent(sprintName)}`;
  window.open(url, "_blank");
});

// ============================================================
// FLASHCARD BUTTON - ADDED
// ============================================================
const flashBtn = document.getElementById("flashcardBtn");
if (flashBtn) {
  flashBtn.onclick = function () {
    console.log("🃏 Flashcard button clicked");

    if (typeof waitForData === "function") {
      waitForData(function () {
        console.log("📦 Data ready, initializing flashcards");

        if (typeof rebuildFlash === "function") {
          rebuildFlash();
          if (flashIndices && flashIndices.length > 0) {
            if (typeof showFlash === "function") {
              showFlash(0);
              console.log("✅ showFlash called with first card");
            }
          }
        }

        const modal = document.getElementById("flashcardModal");
        if (modal) {
          modal.classList.add("show");
          modal.style.display = "flex";
          modal.style.visibility = "visible";
          modal.style.opacity = "1";
          modal.style.zIndex = "99999";
          modal.style.position = "fixed";
          modal.style.top = "0";
          modal.style.left = "0";
          modal.style.width = "100vw";
          modal.style.height = "100vh";
          modal.style.background = "rgba(0,0,0,0.7)";
          modal.style.alignItems = "center";
          modal.style.justifyContent = "center";
          modal.style.padding = "20px";
          console.log("✅ Flashcard modal opened");
        }
      });
    } else {
      console.error("❌ waitForData not found");
    }
  };
  console.log("✅ Flashcard button initialized");
}

// ============================================================
// VOCAB BUTTON - ADDED
// ============================================================
const vocabBtn = document.getElementById("vocabBtn");
if (vocabBtn) {
  vocabBtn.onclick = function () {
    console.log("📖 Vocab button clicked");

    if (typeof waitForData === "function") {
      waitForData(function () {
        console.log("📦 Data ready, initializing vocab");

        if (typeof initVocabDeck === "function") {
          initVocabDeck();
          console.log(
            "✅ Vocab initialized with",
            typeof vocabDeck !== "undefined" ? vocabDeck.length : 0,
            "words",
          );
        }

        const modal = document.getElementById("vocabModal");
        if (modal) {
          modal.classList.add("show");
          modal.classList.add("show");
          modal.style.display = "flex";
          modal.style.visibility = "visible";
          modal.style.opacity = "1";
          modal.style.zIndex = "99998";
          modal.style.position = "fixed";
          modal.style.top = "0";
          modal.style.left = "0";
          modal.style.width = "100vw";
          modal.style.height = "100vh";
          modal.style.background = "rgba(0,0,0,0.7)";
          modal.style.alignItems = "center";
          modal.style.justifyContent = "center";
          modal.style.padding = "20px";
          console.log("✅ Vocab modal opened");
        }
      });
    } else {
      console.error("❌ waitForData not found");
    }
  };
  console.log("✅ Vocab button initialized");
}

// ============================================================
// WORD SEARCH BUTTON - Opens modal in main page
// ============================================================
const wordSearchBtn = document.getElementById("wordSearchBtn");
if (wordSearchBtn) {
  wordSearchBtn.onclick = function () {
    console.log("🔍 Word Search button clicked");
    const modal = document.getElementById("wordSearchModal");
    if (modal) {
      modal.style.display = "flex";
      modal.classList.add("show");
      modal.style.visibility = "visible";
      modal.style.opacity = "1";
      modal.style.zIndex = "99999";
      modal.style.position = "fixed";
      modal.style.top = "0";
      modal.style.left = "0";
      modal.style.width = "100vw";
      modal.style.height = "100vh";
      modal.style.background = "rgba(0,0,0,0.85)";
      modal.style.alignItems = "center";
      modal.style.justifyContent = "center";
      modal.style.padding = "20px";
      console.log("✅ Word Search modal opened");
    } else {
      console.error("❌ wordSearchModal not found");
    }
  };
  console.log("✅ Word Search button initialized");
}

// Word Search close button
document.getElementById("wsCloseBtn")?.addEventListener("click", function () {
  const modal = document.getElementById("wordSearchModal");
  if (modal) {
    modal.style.display = "none";
    modal.classList.remove("show");
    modal.style.visibility = "hidden";
    modal.style.opacity = "0";
  }
});

// Click outside to close
document
  .getElementById("wordSearchModal")
  ?.addEventListener("click", function (e) {
    if (e.target === this) {
      this.style.display = "none";
      this.classList.remove("show");
      this.style.visibility = "hidden";
      this.style.opacity = "0";
    }
  });

// ============================================================
// STORY MODE BUTTON - FIXED
// ============================================================
const storyBtn = document.getElementById("storyModeBtn");
if (storyBtn) {
  storyBtn.onclick = function () {
    console.log("📖 Story Mode button clicked");

    // Get current sprint from the dropdown
    const sprintSelect = document.getElementById("sprintSelect");
    const currentSprint = sprintSelect ? parseInt(sprintSelect.value) : 0;
    console.log("Current sprint:", currentSprint);

    // Set the global currentStorySprint variable
    if (typeof currentStorySprint !== "undefined") {
      window.currentStorySprint = currentSprint;
      currentStorySprint = currentSprint;
    } else {
      window.currentStorySprint = currentSprint;
    }
    console.log("✅ currentStorySprint set to:", currentStorySprint);

    // Now call showStory
    if (typeof showStory === "function") {
      showStory();
      console.log("✅ showStory called");
    } else if (typeof window.showStory === "function") {
      window.showStory();
      console.log("✅ window.showStory called");
    } else {
      console.error("❌ showStory function not found");
      alert("Story Mode module not loaded. Please refresh.");
      return;
    }

    // 🔥 OPEN THE MODAL - THIS WAS MISSING!
    const modal = document.getElementById("storyModal");
    if (modal) {
      modal.style.display = "flex";
      modal.classList.add("show");
      modal.style.visibility = "visible";
      modal.style.opacity = "1";
      modal.style.zIndex = "99999";
      modal.style.position = "fixed";
      modal.style.top = "0";
      modal.style.left = "0";
      modal.style.width = "100vw";
      modal.style.height = "100vh";
      modal.style.background = "rgba(0,0,0,0.85)";
      modal.style.alignItems = "center";
      modal.style.justifyContent = "center";
      modal.style.padding = "20px";
      console.log("✅ Story modal opened");
    } else {
      console.error("❌ storyModal not found");
    }
  };
  console.log("✅ Story Mode button initialized");
}
