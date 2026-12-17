export interface LyricToken {
  text: string;
  isWord: boolean;
  wordIndex: number; // -1 for whitespace
}

export interface LyricLine {
  tokens: LyricToken[];
}

export interface LyricSlide {
  index: number;
  text: string;
  lines: LyricLine[];
  wordCount: number;
}

export type HiddenWordsMap = Record<number, number[]>;

const SENTENCE_END_RE = /[.!?]["'”’)\]]*\s*$/;
const CLAUSE_END_RE = /[;,:—–-]["'”’)\]]*\s*$/;

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

function splitLongLinesGroup(lines: string[], maxWords: number): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineWords = countWords(line);

    if (current.length > 0 && (currentWords + lineWords > maxWords || current.length >= 4)) {
      chunks.push(current);
      current = [line];
      currentWords = lineWords;
    } else {
      current.push(line);
      currentWords += lineWords;

      // Prefer breaking cleanly after clause-ending punctuation if already substantial
      if (
        currentWords >= Math.ceil(maxWords * 0.65) &&
        CLAUSE_END_RE.test(line) &&
        i < lines.length - 1
      ) {
        chunks.push(current);
        current = [];
        currentWords = 0;
      }
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  // If a single line is still way over maxWords (e.g., pasted as one long paragraph without newlines)
  const finalChunks: string[][] = [];
  for (const chunk of chunks) {
    const joined = chunk.join(' ');
    if (chunk.length === 1 && countWords(joined) > Math.max(maxWords * 1.4, 34)) {
      const sentenceMatches = joined.match(/[^.!?]+[.!?]+["'”’)\]]*|[^.!?]+$/g) ?? [joined];
      let buf = '';
      for (const s of sentenceMatches) {
        const trimmed = s.trim();
        if (!trimmed) continue;
        if (buf && countWords(buf) + countWords(trimmed) > maxWords) {
          finalChunks.push([buf]);
          buf = trimmed;
        } else {
          buf = buf ? `${buf} ${trimmed}` : trimmed;
        }
      }
      if (buf) {
        if (countWords(buf) > Math.max(maxWords * 1.4, 34)) {
          const words = buf.split(/\s+/);
          for (let w = 0; w < words.length; w += maxWords) {
            finalChunks.push([words.slice(w, w + maxWords).join(' ')]);
          }
        } else {
          finalChunks.push([buf]);
        }
      }
    } else {
      finalChunks.push(chunk);
    }
  }

  return finalChunks;
}

function tokenizeSlideText(text: string): { lines: LyricLine[]; wordCount: number } {
  const rawLines = text.split('\n');
  let wordCounter = 0;
  const lines: LyricLine[] = rawLines.map((line) => {
    const parts = line.split(/(\s+)/);
    const tokens: LyricToken[] = [];
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        tokens.push({ text: part, isWord: false, wordIndex: -1 });
      } else {
        tokens.push({ text: part, isWord: true, wordIndex: wordCounter++ });
      }
    }
    return { tokens };
  });

  return { lines, wordCount: wordCounter };
}

export function splitLyricsIntoSlides(lyrics: string, targetWordsPerSlide = 22): LyricSlide[] {
  const normalized = lyrics.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const maxWords = Math.max(8, Math.min(60, Math.round(targetWordsPerSlide)));
  const softMaxWords = Math.round(maxWords * 1.25);
  const maxLinesPerSlide = 5;

  // 1. Split into stanzas separated by blank lines
  const stanzas = normalized.split(/\n\s*\n+/);
  const slideTextBlocks: string[] = [];

  for (const stanza of stanzas) {
    const rawLines = stanza
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (rawLines.length === 0) continue;

    // 2. Group lines into sentence units so slides end at sentence structures
    const sentenceUnits: string[][] = [];
    let currentUnit: string[] = [];

    for (const line of rawLines) {
      currentUnit.push(line);
      if (SENTENCE_END_RE.test(line)) {
        sentenceUnits.push(currentUnit);
        currentUnit = [];
      }
    }
    if (currentUnit.length > 0) {
      sentenceUnits.push(currentUnit);
    }

    // 3. Pack complete sentence units onto slides within target word/line budget
    let currentSlideLines: string[] = [];
    let currentSlideWords = 0;

    for (const unit of sentenceUnits) {
      const unitWords = countWords(unit.join(' '));
      const unitLinesCount = unit.length;

      if (unitWords > softMaxWords || unitLinesCount > maxLinesPerSlide) {
        if (currentSlideLines.length > 0) {
          slideTextBlocks.push(currentSlideLines.join('\n'));
          currentSlideLines = [];
          currentSlideWords = 0;
        }
        const subChunks = splitLongLinesGroup(unit, maxWords);
        for (const chunk of subChunks) {
          slideTextBlocks.push(chunk.join('\n'));
        }
        continue;
      }

      const wouldExceedWords = currentSlideWords + unitWords > softMaxWords;
      const wouldExceedLines = currentSlideLines.length + unitLinesCount > maxLinesPerSlide;

      if (currentSlideLines.length > 0 && (wouldExceedWords || wouldExceedLines)) {
        slideTextBlocks.push(currentSlideLines.join('\n'));
        currentSlideLines = [...unit];
        currentSlideWords = unitWords;
      } else {
        currentSlideLines.push(...unit);
        currentSlideWords += unitWords;
      }
    }

    if (currentSlideLines.length > 0) {
      slideTextBlocks.push(currentSlideLines.join('\n'));
    }
  }

  return slideTextBlocks.map((block, index) => {
    const { lines, wordCount } = tokenizeSlideText(block);
    return {
      index,
      text: block,
      lines,
      wordCount,
    };
  });
}

export function hideMoreWordsOnSlides(
  slides: LyricSlide[],
  currentHidden: HiddenWordsMap,
  additionalPerSlide: number,
): HiddenWordsMap {
  const count = Math.max(0, Math.round(additionalPerSlide));
  const next: HiddenWordsMap = {};

  for (const slide of slides) {
    const existingSet = new Set<number>(currentHidden[slide.index] ?? []);
    if (count > 0) {
      const available: number[] = [];
      for (let i = 0; i < slide.wordCount; i++) {
        if (!existingSet.has(i)) {
          available.push(i);
        }
      }
      // Fisher-Yates shuffle
      for (let i = available.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = available[i];
        available[i] = available[j];
        available[j] = tmp;
      }
      const toHide = Math.min(count, available.length);
      for (let i = 0; i < toHide; i++) {
        existingSet.add(available[i]);
      }
    }
    next[slide.index] = Array.from(existingSet).sort((a, b) => a - b);
  }

  return next;
}

export function hideAllWordsOnSlides(slides: LyricSlide[]): HiddenWordsMap {
  const next: HiddenWordsMap = {};
  for (const slide of slides) {
    next[slide.index] = Array.from({ length: slide.wordCount }, (_, i) => i);
  }
  return next;
}

export function getHiddenStats(
  slides: LyricSlide[],
  hiddenMap: HiddenWordsMap,
): { totalWords: number; hiddenWords: number; remainingWords: number; allHidden: boolean } {
  let totalWords = 0;
  let hiddenWords = 0;
  for (const slide of slides) {
    totalWords += slide.wordCount;
    const set = new Set(hiddenMap[slide.index] ?? []);
    hiddenWords += Math.min(slide.wordCount, set.size);
  }
  const remainingWords = Math.max(0, totalWords - hiddenWords);
  return {
    totalWords,
    hiddenWords,
    remainingWords,
    allHidden: totalWords > 0 && remainingWords === 0,
  };
}
