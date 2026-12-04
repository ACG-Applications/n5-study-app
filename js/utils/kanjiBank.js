// ==================== KANJI BANK ====================
/* Shared by the flashcard and vocabulary cards.
 *
 * Ticking a character hides its furigana in every card, on every module that has
 * opted in with kanjiBank.apply(container) — the known set is deliberately
 * global, so a kanji marked once is marked everywhere.
 *
 * Two sets are kept: characters, and whole words for readings the characters do
 * not give away (今日 is not 今 + 日 read aloud).
 *
 * Storage: localStorage "knownKanjiChars" and "knownKanjiWords". */
(function () {
  const CHARS_KEY = "knownKanjiChars";
  const WORDS_KEY = "knownKanjiWords";
  const IRREGULAR = ["今日", "明日", "昨日", "一人", "一緒", "美味", "上手", "下手"];

  function loadSet(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveSet(key, set) {
    try {
      localStorage.setItem(key, JSON.stringify([...set]));
    } catch {
      /* private mode, ignore */
    }
  }

  const chars = loadSet(CHARS_KEY);
  const words = loadSet(WORDS_KEY);
  const roots = [];

  /** The ruby groups inside a container: their kanji run and its reading. */
  function groupsIn(root) {
    if (!root || !root.querySelectorAll) return [];
    return [...root.querySelectorAll("ruby")]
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

  /** Should this group's furigana be hidden? */
  function hides(base) {
    if (words.has(base)) return true;
    // Only kanji count: a word can carry kana of its own (食べ物), and those are
    // not characters anyone marks as known.
    const kanji = [...base].filter((c) => isKanjiChar(c));
    if (!kanji.length) return false;
    if (!kanji.every((c) => chars.has(c))) return false;
    // Several characters, one reading that the characters do not give away.
    if (kanji.length > 1 && IRREGULAR.some((w) => base.includes(w))) return false;
    return true;
  }

  function isKanjiChar(ch) {
    const code = ch.codePointAt(0);
    return (code >= 0x4e00 && code <= 0x9faf) || (code >= 0x3400 && code <= 0x4dbf);
  }

  function mark(root) {
    groupsIn(root).forEach(({ rb, base }) => {
      rb.classList.toggle("known", hides(base));
    });
  }

  /** Opt a container in: mark its ruby now, and keep it updated on every change. */
  function apply(root) {
    if (!root) return;
    root.dataset.kanjiBank = "on";
    if (!roots.includes(root)) roots.push(root);
    mark(root);
  }

  function refresh() {
    roots.forEach(mark);
    document.querySelectorAll(".kb-chip[data-k]").forEach((chip) => {
      chip.classList.toggle("is-known", chars.has(chip.dataset.k));
    });
    document.querySelectorAll(".kb-word[data-w]").forEach((chip) => {
      chip.classList.toggle("is-known", words.has(chip.dataset.w));
    });
    const summary = document.getElementById("kbSummary");
    if (summary) summary.textContent = chars.size ? `${chars.size} known` : "none yet";
  }

  function setChar(kanji, known) {
    if (known) chars.add(kanji);
    else chars.delete(kanji);
    saveSet(CHARS_KEY, chars);
    refresh();
  }

  function setWord(word, known) {
    if (known) words.add(word);
    else words.delete(word);
    saveSet(WORDS_KEY, words);
    refresh();
  }

  /** A clickable kanji button in the summary panel. */
  function panelButton(label, isOn, onClick, extraClass) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `kb-sum-item ${extraClass || ""} ${isOn ? "is-on" : ""}`.trim();
    item.textContent = label;
    item.onclick = onClick;
    return item;
  }

  /**
   * The list of everything marked, plus the kanji of the card you are looking at,
   * so a character can be marked or forgotten without hunting for a card.
   */
  function closePanel() {
    const panel = document.getElementById("kbSummaryPanel");
    const backdrop = document.getElementById("kbSummaryBackdrop");
    if (panel) panel.remove();
    if (backdrop) backdrop.remove();
  }

  function openPanel(contextRoot) {
    if (document.getElementById("kbSummaryPanel")) {
      closePanel();
      return;
    }
    closePanel();

    const backdrop = document.createElement("div");
    backdrop.id = "kbSummaryBackdrop";
    backdrop.onclick = closePanel;
    document.body.appendChild(backdrop);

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
      closePanel();
    };
    head.appendChild(close);
    panel.appendChild(head);

    const contextKanji = [];
    groupsIn(contextRoot).forEach(({ base }) => {
      [...base].forEach((c) => {
        if (!contextKanji.includes(c)) contextKanji.push(c);
      });
    });

    if (contextKanji.length) {
      const contextHead = document.createElement("div");
      contextHead.className = "kb-sum-sub";
      contextHead.textContent = "On this card";
      panel.appendChild(contextHead);
      const list = document.createElement("div");
      list.className = "kb-sum-list";
      contextKanji.forEach((kanji) => {
        list.appendChild(
          panelButton(kanji, chars.has(kanji), () => {
            setChar(kanji, !chars.has(kanji));
            openPanelRefresh(contextRoot);
          }),
        );
      });
      panel.appendChild(list);
    }

    const knownHead = document.createElement("div");
    knownHead.className = "kb-sum-sub";
    knownHead.textContent = `Marked known (${chars.size})`;
    panel.appendChild(knownHead);

    const charsList = document.createElement("div");
    charsList.className = "kb-sum-list";
    if (!chars.size) {
      const empty = document.createElement("span");
      empty.className = "kb-sum-empty";
      empty.textContent = "Nothing marked yet — tick a dot under a card.";
      charsList.appendChild(empty);
    }
    [...chars].forEach((kanji) => {
      charsList.appendChild(
        panelButton(kanji, true, () => {
          setChar(kanji, false);
          openPanelRefresh(contextRoot);
        }),
      );
    });
    panel.appendChild(charsList);

    if (words.size) {
      const wordsHead = document.createElement("div");
      wordsHead.className = "kb-sum-sub";
      wordsHead.textContent = "Marked as words";
      panel.appendChild(wordsHead);
      const wordsList = document.createElement("div");
      wordsList.className = "kb-sum-list";
      [...words].forEach((word) => {
        wordsList.appendChild(
          panelButton(word, true, () => {
            setWord(word, false);
            openPanelRefresh(contextRoot);
          }, "kb-sum-word"),
        );
      });
      panel.appendChild(wordsList);
    }

    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "kb-sum-reset";
    reset.textContent = "Forget everything";
    reset.onclick = () => {
      if (!confirm("Forget every kanji marked known?")) return;
      chars.clear();
      words.clear();
      saveSet(CHARS_KEY, chars);
      saveSet(WORDS_KEY, words);
      refresh();
      closePanel();
    };
    panel.appendChild(reset);

    document.body.appendChild(panel);
  }

  function openPanelRefresh(contextRoot) {
    const open = document.getElementById("kbSummaryPanel");
    if (!open) return;
    closePanel();
    openPanel(contextRoot);
  }

  /**
   * Build the chip row under a card: a summary button, a chip per kanji with a
   * dot for marking, and a dashed chip per compound word on the card.
   */
  function buildChips(container, kanjiList, contextRoot) {
    const summary = document.createElement("button");
    summary.type = "button";
    summary.id = "kbSummary";
    summary.className = "kb-summary";
    summary.title = "Kanji marked known — click to review or forget them";
    summary.onclick = (e) => {
      e.stopPropagation();
      openPanel(contextRoot);
    };
    container.appendChild(summary);

    kanjiList.forEach((kanji) => {
      const chip = document.createElement("span");
      chip.className = "kb-chip";
      chip.dataset.k = kanji;
      chip.title = `${kanji} — click the dot to mark it known, the kanji for stroke order`;

      const dot = document.createElement("span");
      dot.className = "kb-dot";
      dot.onclick = (e) => {
        e.stopPropagation();
        setChar(kanji, !chars.has(kanji));
      };

      const glyph = document.createElement("span");
      glyph.className = "kb-glyph";
      glyph.textContent = kanji;
      glyph.onclick = (e) => {
        e.stopPropagation();
        if (typeof showStrokeOrder === "function") {
          showStrokeOrder(kanji, kanji.codePointAt(0).toString(16).toUpperCase(), "");
        }
      };

      chip.appendChild(dot);
      chip.appendChild(glyph);
      container.appendChild(chip);
    });

    const seen = new Set();
    groupsIn(contextRoot)
      .filter(({ base }) => [...base].length > 1 && !seen.has(base))
      .forEach(({ base, reading }) => {
        seen.add(base);
        const chip = document.createElement("span");
        chip.className = "kb-word";
        chip.dataset.w = base;
        chip.title = `Mark the word ${base}${reading ? ` (${reading})` : ""} as known`;
        chip.textContent = reading ? `${base} ${reading}` : base;
        chip.onclick = (e) => {
          e.stopPropagation();
          setWord(base, !words.has(base));
        };
        container.appendChild(chip);
      });

    refresh();
  }

  window.kanjiBank = {
    apply,
    refresh,
    setChar,
    setWord,
    openPanel,
    buildChips,
    chars,
    words,
    hides,
  };
})();
// ==================== END KANJI BANK ====================
