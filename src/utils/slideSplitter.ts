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
  key: string;
  text: string;
  lines: LyricLine[];
  wordCount: number;
  isChorus?: boolean;
}

export interface SlideSplitOptions {
  chorus?: string;
  showChorus?: boolean;
}

export type HiddenWordsMap = Record<string, number[]>;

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

export const PAGE_BREAK_MARKER = '¶';
export const CHORUS_MARKER = '🅲';

// Generous safety cap used only when manual ¶ breaks are present so a slide
// only auto-splits if it genuinely has too much text to fit cleanly on screen.
const MANUAL_OVERFLOW_MAX_WORDS = 56;
const MANUAL_OVERFLOW_MAX_LINES = 8;

export function hasManualPageBreaks(lyrics: string): boolean {
  return lyrics.includes(PAGE_BREAK_MARKER);
}

export function hasChorusMarkers(lyrics: string): boolean {
  return lyrics.includes(CHORUS_MARKER);
}

function autoSplitBlock(
  text: string,
  maxWords: number,
  maxLinesPerSlide: number,
): string[] {
  const softMaxWords = Math.round(maxWords * 1.25);
  const stanzas = text.split(/\n\s*\n+/);
  const slideTextBlocks: string[] = [];

  for (const stanza of stanzas) {
    const rawLines = stanza
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (rawLines.length === 0) continue;

    // Group lines into sentence units so slides end at sentence structures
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

    // Pack complete sentence units onto slides within word/line budget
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

  return slideTextBlocks;
}

function normalizeManualSection(raw: string): string {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitTextIntoSlideBlocks(text: string, maxWords: number): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const slideTextBlocks: string[] = [];

  if (hasManualPageBreaks(normalized)) {
    const sections = normalized.split(PAGE_BREAK_MARKER);
    const overflowWordTarget = Math.max(maxWords, Math.floor(MANUAL_OVERFLOW_MAX_WORDS * 0.75));

    for (const rawSection of sections) {
      const section = normalizeManualSection(rawSection);
      if (!section) continue;

      const sectionWords = countWords(section);
      const nonEmptyLines = section
        .split('\n')
        .filter((line) => line.trim().length > 0).length;

      if (
        sectionWords <= MANUAL_OVERFLOW_MAX_WORDS &&
        nonEmptyLines <= MANUAL_OVERFLOW_MAX_LINES
      ) {
        slideTextBlocks.push(section);
      } else {
        // Only break inside a manual ¶ section if it exceeds the slide overflow limit
        const overflowSlides = autoSplitBlock(
          section,
          overflowWordTarget,
          MANUAL_OVERFLOW_MAX_LINES,
        );
        slideTextBlocks.push(...overflowSlides);
      }
    }
  } else {
    slideTextBlocks.push(...autoSplitBlock(normalized, maxWords, 5));
  }

  return slideTextBlocks;
}

function splitLyricsIntoVerseBlocks(normalizedLyrics: string): string[] {
  const stanzaBlocks = normalizedLyrics
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter((block) => block.replaceAll(PAGE_BREAK_MARKER, '').trim().length > 0);

  if (stanzaBlocks.length > 1) {
    return stanzaBlocks;
  }

  if (hasManualPageBreaks(normalizedLyrics)) {
    const manualBlocks = normalizedLyrics
      .split(PAGE_BREAK_MARKER)
      .map((block) => normalizeManualSection(block))
      .filter((block) => block.length > 0);
    if (manualBlocks.length > 0) {
      return manualBlocks;
    }
  }

  return stanzaBlocks;
}

export function splitLyricsIntoSlides(
  lyrics: string,
  targetWordsPerSlide = 22,
  options?: SlideSplitOptions,
): LyricSlide[] {
  const normalizedLyrics = lyrics.replace(/\r\n/g, '\n').trim();
  if (!normalizedLyrics) return [];

  const maxWords = Math.max(8, Math.min(60, Math.round(targetWordsPerSlide)));
  const normalizedChorus = (options?.chorus ?? '').replace(/\r\n/g, '\n').trim();
  const showChorus = options?.showChorus !== false;

  const rawSlides: Array<{ key: string; text: string; isChorus: boolean }> = [];

  if (!normalizedChorus) {
    const cleaned = normalizedLyrics.replaceAll(CHORUS_MARKER, '').trim();
    const blocks = splitTextIntoSlideBlocks(cleaned, maxWords);
    blocks.forEach((text, i) => {
      rawSlides.push({ key: `v-0-${i}`, text, isChorus: false });
    });
  } else if (hasChorusMarkers(normalizedLyrics)) {
    const chorusBlocks = showChorus
      ? splitTextIntoSlideBlocks(normalizedChorus.replaceAll(CHORUS_MARKER, ''), maxWords)
      : [];
    const sections = normalizedLyrics.split(CHORUS_MARKER);

    sections.forEach((sectionText, partIdx) => {
      const cleanedSection = sectionText.trim();
      if (cleanedSection.replaceAll(PAGE_BREAK_MARKER, '').trim().length > 0) {
        const verseSlides = splitTextIntoSlideBlocks(cleanedSection, maxWords);
        verseSlides.forEach((text, sIdx) => {
          rawSlides.push({ key: `v-${partIdx}-${sIdx}`, text, isChorus: false });
        });
      }

      if (partIdx < sections.length - 1 && showChorus && chorusBlocks.length > 0) {
        chorusBlocks.forEach((text, cIdx) => {
          rawSlides.push({ key: `c-${partIdx}-${cIdx}`, text, isChorus: true });
        });
      }
    });
  } else {
    const verseBlocks = splitLyricsIntoVerseBlocks(normalizedLyrics);
    const chorusBlocks = showChorus
      ? splitTextIntoSlideBlocks(normalizedChorus.replaceAll(CHORUS_MARKER, ''), maxWords)
      : [];

    verseBlocks.forEach((verseText, vIdx) => {
      const verseSlides = splitTextIntoSlideBlocks(verseText, maxWords);
      verseSlides.forEach((text, sIdx) => {
        rawSlides.push({ key: `v-${vIdx}-${sIdx}`, text, isChorus: false });
      });

      if (showChorus && chorusBlocks.length > 0) {
        chorusBlocks.forEach((text, cIdx) => {
          rawSlides.push({ key: `c-${vIdx}-${cIdx}`, text, isChorus: true });
        });
      }
    });
  }

  return rawSlides.map((entry, index) => {
    const { lines, wordCount } = tokenizeSlideText(entry.text);
    return {
      index,
      key: entry.key,
      text: entry.text,
      lines,
      wordCount,
      isChorus: entry.isChorus,
    };
  });
}

export function hideMoreWordsOnSlides(
  slides: LyricSlide[],
  currentHidden: HiddenWordsMap,
  additionalPerSlide: number,
): HiddenWordsMap {
  const count = Math.max(0, Math.round(additionalPerSlide));
  const next: HiddenWordsMap = { ...currentHidden };

  for (const slide of slides) {
    const existingSet = new Set<number>(currentHidden[slide.key] ?? []);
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
    next[slide.key] = Array.from(existingSet).sort((a, b) => a - b);
  }

  return next;
}

export function hideAllWordsOnSlides(slides: LyricSlide[]): HiddenWordsMap {
  const next: HiddenWordsMap = {};
  for (const slide of slides) {
    next[slide.key] = Array.from({ length: slide.wordCount }, (_, i) => i);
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
    const set = new Set(hiddenMap[slide.key] ?? []);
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

export function getPictureIdForSlide(
  pictureIds: string[],
  slides: LyricSlide[],
  slideIndex: number,
  hasChorus: boolean,
): string | null {
  if (!pictureIds || pictureIds.length === 0) return null;
  const slide = slides[slideIndex];
  if (!slide) return null;

  if (!hasChorus || pictureIds.length === 1) {
    return pictureIds[slideIndex % pictureIds.length];
  }

  if (slide.isChorus) {
    return pictureIds[pictureIds.length - 1];
  }

  const versePool = pictureIds.slice(0, -1);
  let verseOrder = 0;
  for (let i = 0; i < slideIndex; i++) {
    if (!slides[i].isChorus) {
      verseOrder++;
    }
  }
  return versePool[verseOrder % versePool.length];
}
