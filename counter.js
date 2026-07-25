/**
 * Speech Word Counter
 *
 * Rules:
 *  - Raw input is cleaned before counting:
 *      • Section headers  (Opening, Body, Closing, Introduction, Conclusion,
 *        Transition, Summary, Hook, Call to action, …)  on their own line
 *        or followed by a colon, are removed.
 *      • Sentence / line numbers at the start of a line  (1. / 2) / (3) / 1-)
 *        are stripped.
 *      • Parenthetical stage directions  (pause) / [ad lib] / {emphasis}
 *        are removed.
 *      • Lines that become empty after the above steps are dropped.
 *  - Words are split by whitespace (one or more spaces / newlines).
 *  - Sentences are delimited by sentence-ending punctuation: . ? ! … or their
 *    combinations (e.g. "?!", "...").  Mid-word hyphens, commas, colons, etc.
 *    are treated as part of the word / ignored for counting purposes.
 *  - Empty "sentences" produced by consecutive delimiters are skipped.
 */

// ── Text cleaner ─────────────────────────────────────────────────────────────

/**
 * Common speech-script section header keywords (case-insensitive).
 * A line matching one of these (optionally followed by a colon and/or number)
 * is considered a structural label and removed.
 */
const SECTION_KEYWORDS = [
  'opening', 'introduction', 'intro',
  'body', 'main', 'main body',
  'closing', 'conclusion', 'outro',
  'transition', 'transitions',
  'summary', 'recap',
  'hook', 'attention grabber',
  'call to action', 'cta',
  'preview', 'review',
  'point', 'sub-?point', 'subpoint',
  'section', 'part',
];

const SECTION_RE = new RegExp(
  '^\\s*(' + SECTION_KEYWORDS.join('|') + ')\\s*(?:\\d+)?\\s*[:\\-]?\\s*$',
  'i'
);

/**
 * Remove structural noise from a raw speech script.
 * Returns { cleaned: string, removedLines: number }
 * @param {string} raw
 * @returns {{ cleaned: string, removedLines: number }}
 */
function cleanText(raw) {
  const lines = raw.split(/\r?\n/);
  let removedLines = 0;

  const kept = lines.map(line => {
    let l = line;

    // 1. Remove parenthetical annotations: (text), [text], {text}
    l = l.replace(/[(\[{][^\)\]\}]{0,80}[)\]}]/g, '');

    // 2. Strip leading sentence/line numbers: "1." "2)" "(3)" "1-" "1 "
    l = l.replace(/^\s*(?:\(?\d+[.):\-\s]\)?\s*)+/, '');

    // 3. Remove pure section-header lines
    if (SECTION_RE.test(l)) {
      removedLines++;
      return null; // drop this line
    }

    // 4. If the line is now blank, count as removed only if it was non-blank originally
    if (l.trim() === '' && line.trim() !== '') removedLines++;

    return l;
  });

  // Filter nulls and collapse runs of blank lines into a single blank
  const cleaned = kept
    .filter(l => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleaned, removedLines };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Count the words in a string.
 * Splits on whitespace; filters out empty tokens so extra spaces are harmless.
 * @param {string} text
 * @returns {number}
 */
function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Split a speech text into individual sentences.
 * Sentence endings: .  ?  !  …  (and combinations like ?! or ...)
 * Ellipsis "..." is treated as a single delimiter.
 * @param {string} text
 * @returns {string[]} non-empty sentence strings
 */
function splitSentences(text) {
  // Normalise line-breaks to spaces so multi-line input works smoothly
  const normalised = text.replace(/\r?\n/g, ' ');

  // Split on sequences of sentence-ending punctuation.
  // The regex keeps splitting on '.', '?', '!' or '…' (and their combos).
  const raw = normalised.split(/[.?!…]+/);

  // Trim each piece and drop blanks
  return raw.map(s => s.trim()).filter(Boolean);
}

// ── Core logic ────────────────────────────────────────────────────────────────

/**
 * Analyse a speech text and return structured results.
 * @param {string} text
 * @returns {{ total: number, sentences: Array<{ index: number, text: string, words: number }> }}
 */
function analyseText(text) {
  const sentences = splitSentences(text);

  const sentenceData = sentences.map((s, i) => ({
    index: i + 1,
    text: s,
    words: countWords(s),
  }));

  const total = sentenceData.reduce((sum, s) => sum + s.words, 0);

  return { total, sentences: sentenceData };
}

// ── UI ────────────────────────────────────────────────────────────────────────

const inputEl         = document.getElementById('inputText');
const countBtn        = document.getElementById('countBtn');
const clearBtn        = document.getElementById('clearBtn');
const summaryEl       = document.getElementById('summary');
const totalEl         = document.getElementById('totalCount');
const resultsEl       = document.getElementById('results');
const tableBody       = document.getElementById('tableBody');
const cleanedPreview  = document.getElementById('cleanedPreview');
const cleanedTextEl   = document.getElementById('cleanedText');
const removedBadgeEl  = document.getElementById('removedBadge');

function render() {
  const raw = inputEl.value;

  if (!raw.trim()) {
    summaryEl.classList.add('hidden');
    resultsEl.classList.add('hidden');
    cleanedPreview.classList.add('hidden');
    return;
  }

  // ── Step 1: clean raw input ──
  const { cleaned, removedLines } = cleanText(raw);

  // Show cleaned preview
  cleanedTextEl.textContent = cleaned;
  if (removedLines > 0) {
    removedBadgeEl.textContent = `${removedLines} line${removedLines > 1 ? 's' : ''} removed`;
    removedBadgeEl.classList.remove('hidden');
  } else {
    removedBadgeEl.textContent = '';
    removedBadgeEl.classList.add('hidden');
  }
  cleanedPreview.classList.remove('hidden');

  // ── Step 2: analyse cleaned text ──
  const { total, sentences } = analyseText(cleaned);

  // ── Summary ──
  totalEl.textContent = total;
  summaryEl.classList.remove('hidden');

  // ── Table ──
  tableBody.innerHTML = '';

  if (sentences.length === 0) {
    resultsEl.classList.add('hidden');
    return;
  }

  sentences.forEach(({ index, text, words }) => {
    const tr = document.createElement('tr');

    // ── Column 1: sentence number ──
    const tdNum = document.createElement('td');
    tdNum.textContent = index;

    // ── Column 2: word count label (outside chips) + word chips ──
    const tdText = document.createElement('td');
    tdText.className = 'sentence-cell';

    // Word count label at the top, outside the chip area
    const countLabel = document.createElement('div');
    countLabel.className = 'sentence-word-count';
    countLabel.textContent = `${words} words`;
    tdText.appendChild(countLabel);

    // Chip container
    const chipWrap = document.createElement('div');
    chipWrap.className = 'chip-wrap';

    const tokens = text.trim().split(/\s+/).filter(Boolean);
    tokens.forEach((token, i) => {
      // Wrapper: number outside + word chip inside
      const wrapper = document.createElement('span');
      wrapper.className = 'word-wrapper';

      // Number sits above the chip, outside the green box
      const num = document.createElement('span');
      num.className = 'word-num';
      num.textContent = i + 1;

      // The green chip contains only the word
      const chip = document.createElement('span');
      chip.className = 'word-chip';
      chip.textContent = token;

      wrapper.appendChild(num);
      wrapper.appendChild(chip);
      chipWrap.appendChild(wrapper);
    });

    tdText.appendChild(chipWrap);

    tr.append(tdNum, tdText);
    tableBody.appendChild(tr);
  });

  resultsEl.classList.remove('hidden');
}

function clearAll() {
  inputEl.value = '';
  summaryEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  cleanedPreview.classList.add('hidden');
}

// ── Events ────────────────────────────────────────────────────────────────────
countBtn.addEventListener('click', render);
clearBtn.addEventListener('click', clearAll);

// Also update on Enter key inside textarea (Ctrl/Cmd + Enter)
inputEl.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') render();
});
