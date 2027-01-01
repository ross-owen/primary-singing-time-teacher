import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ListMusic,
  Maximize2,
  Minimize2,
  Minus,
  Music,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { PictureItem, Song } from '../types.ts';
import {
  getHiddenStats,
  getPictureIdForSlide,
  hideAllWordsOnSlides,
  hideMoreWordsOnSlides,
  splitLyricsIntoSlides,
  type HiddenWordsMap,
} from '../utils/slideSplitter.ts';

interface PresentationModeProps {
  song: Song;
  allSongs: Song[];
  pictures: PictureItem[];
  initialWordsToHide: number;
  onSelectSong: (song: Song) => void;
  onExit: () => void;
}

const SLIDE_BG = '#F8FAFC';
const HIDE_STEP_PRESETS = [1, 2, 3, 5, 8];

export const PresentationMode: React.FC<PresentationModeProps> = ({
  song,
  allSongs,
  pictures,
  initialWordsToHide,
  onSelectSong,
  onExit,
}) => {
  const hasChorus = Boolean(song.chorus && song.chorus.trim().length > 0);
  const [showChorus, setShowChorus] = useState(true);

  const slides = useMemo(
    () =>
      splitLyricsIntoSlides(song.lyrics, song.wordsPerSlide, {
        chorus: song.chorus,
        showChorus,
      }),
    [song.lyrics, song.wordsPerSlide, song.chorus, showChorus],
  );

  const pictureMap = useMemo(() => {
    const map = new Map<string, PictureItem>();
    for (const pic of pictures) {
      map.set(pic.id, pic);
    }
    return map;
  }, [pictures]);

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [showEndRoundPanel, setShowEndRoundPanel] = useState(false);
  const [roundNumber, setRoundNumber] = useState(initialWordsToHide > 0 ? 1 : 0);
  const [wordsToHideStep, setWordsToHideStep] = useState<number>(
    initialWordsToHide > 0 ? initialWordsToHide : 2,
  );
  const [hiddenMap, setHiddenMap] = useState<HiddenWordsMap>(() => {
    if (initialWordsToHide > 0) {
      return hideMoreWordsOnSlides(slides, {}, initialWordsToHide);
    }
    return {};
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    Boolean(typeof document !== 'undefined' && document.fullscreenElement),
  );
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [songPickerQuery, setSongPickerQuery] = useState('');
  const [highlightedPickerIndex, setHighlightedPickerIndex] = useState(0);
  const pickerItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [hideStepNotice, setHideStepNotice] = useState<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const pickerSongs = useMemo(() => {
    const active = allSongs.filter((s) => !s.archived);
    const q = songPickerQuery.trim().toLowerCase();
    if (!q) return active;
    return active.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.lyrics.toLowerCase().includes(q) ||
        (s.chorus ?? '').toLowerCase().includes(q),
    );
  }, [allSongs, songPickerQuery]);

  const openSongPicker = useCallback(() => {
    const active = allSongs.filter((s) => !s.archived);
    const currentIdx = active.findIndex((s) => s.id === song.id);
    setSongPickerQuery('');
    setHighlightedPickerIndex(currentIdx >= 0 ? currentIdx : 0);
    setShowSongPicker(true);
  }, [allSongs, song.id]);

  const selectPickerSong = useCallback(
    (candidate: Song) => {
      onSelectSong(candidate);
      setShowSongPicker(false);
      setSongPickerQuery('');
    },
    [onSelectSong],
  );

  // Keep highlighted song index valid when search results change
  useEffect(() => {
    if (!showSongPicker) return;
    setHighlightedPickerIndex((idx) => {
      if (pickerSongs.length === 0) return 0;
      return idx >= pickerSongs.length ? 0 : idx;
    });
  }, [pickerSongs.length, showSongPicker]);

  // Keep highlighted song scrolled into view while navigating with keyboard/clicker
  useEffect(() => {
    if (!showSongPicker) return;
    const el = pickerItemRefs.current[highlightedPickerIndex];
    if (el) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedPickerIndex, showSongPicker]);

  // Clamp slide index if toggling chorus shrinks the slide deck
  useEffect(() => {
    setCurrentSlideIndex((idx) => {
      if (slides.length === 0) return 0;
      return idx >= slides.length ? slides.length - 1 : idx;
    });
  }, [slides.length]);

  // Reset state whenever a new song is selected
  useEffect(() => {
    const nextSlides = splitLyricsIntoSlides(song.lyrics, song.wordsPerSlide, {
      chorus: song.chorus,
      showChorus: true,
    });
    setShowChorus(true);
    setCurrentSlideIndex(0);
    setShowEndRoundPanel(false);
    setRoundNumber(initialWordsToHide > 0 ? 1 : 0);
    setHiddenMap(
      initialWordsToHide > 0
        ? hideMoreWordsOnSlides(nextSlides, {}, initialWordsToHide)
        : {},
    );
    setShowSongPicker(false);
    setSongPickerQuery('');
  }, [song.id, song.lyrics, song.chorus, song.wordsPerSlide, initialWordsToHide]);

  // Listen to native fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  const handleExit = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onExit();
  }, [onExit]);

  const stats = useMemo(() => getHiddenStats(slides, hiddenMap), [slides, hiddenMap]);

  const handleHideMoreWords = useCallback(
    (amount: number, restartFromFirstSlide: boolean) => {
      setHiddenMap((prev) => hideMoreWordsOnSlides(slides, prev, amount));
      setRoundNumber((r) => r + 1);
      setShowEndRoundPanel(false);
      if (restartFromFirstSlide) {
        setCurrentSlideIndex(0);
      }
    },
    [slides],
  );

  const goToNext = useCallback(() => {
    if (showEndRoundPanel) {
      if (stats.allHidden) {
        setShowEndRoundPanel(false);
        setCurrentSlideIndex(0);
      } else {
        handleHideMoreWords(wordsToHideStep, true);
      }
      return;
    }
    if (currentSlideIndex < slides.length - 1) {
      setCurrentSlideIndex((idx) => idx + 1);
    } else {
      setShowEndRoundPanel(true);
    }
  }, [
    showEndRoundPanel,
    stats.allHidden,
    handleHideMoreWords,
    wordsToHideStep,
    currentSlideIndex,
    slides.length,
  ]);

  const goToPrev = useCallback(() => {
    if (showEndRoundPanel) {
      setShowEndRoundPanel(false);
      return;
    }
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((idx) => idx - 1);
    }
  }, [currentSlideIndex, showEndRoundPanel]);

  const cycleHideStep = useCallback(() => {
    const next = HIDE_STEP_PRESETS.find((n) => n > wordsToHideStep) ?? HIDE_STEP_PRESETS[0];
    setWordsToHideStep(next);
    setHideStepNotice(next);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setHideStepNotice(null);
    }, 1800);
  }, [wordsToHideStep]);

  // Keyboard and clicker navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isTyping =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      const isBlackScreenKey =
        e.key === 'b' ||
        e.key === 'B' ||
        e.key === '.' ||
        e.code === 'KeyB' ||
        e.code === 'Period' ||
        e.code === 'NumpadDecimal';

      // Clicker long-press Back often sends F5 / Shift+F5 (PowerPoint "Start Slideshow"),
      // which would otherwise reload the page and kick the user back to the main library.
      if ((e.key === 'F5' || e.code === 'F5') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!e.repeat) {
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
          } else {
            document.exitFullscreen().catch(() => {});
          }
        }
        return;
      }

      if (showSongPicker) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowSongPicker(false);
          setSongPickerQuery('');
          return;
        }
        if (
          e.key === 'ArrowDown' ||
          e.key === 'PageDown' ||
          (e.key === 'ArrowRight' && !isTyping)
        ) {
          e.preventDefault();
          if (pickerSongs.length > 0) {
            setHighlightedPickerIndex((idx) => (idx + 1) % pickerSongs.length);
          }
          return;
        }
        if (
          e.key === 'ArrowUp' ||
          e.key === 'PageUp' ||
          (e.key === 'ArrowLeft' && !isTyping)
        ) {
          e.preventDefault();
          if (pickerSongs.length > 0) {
            setHighlightedPickerIndex(
              (idx) => (idx - 1 + pickerSongs.length) % pickerSongs.length,
            );
          }
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = pickerSongs[highlightedPickerIndex];
          if (chosen) {
            selectPickerSong(chosen);
          }
          return;
        }
        if (!isTyping && (e.key === ' ' || isBlackScreenKey)) {
          if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
          e.preventDefault();
          const chosen = pickerSongs[highlightedPickerIndex];
          if (chosen) {
            selectPickerSong(chosen);
          }
          return;
        }
        return;
      }

      if (isTyping) {
        return;
      }
      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === 'PageDown' ||
        e.key === ' '
      ) {
        e.preventDefault();
        goToNext();
      } else if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageUp'
      ) {
        e.preventDefault();
        goToPrev();
      } else if (isBlackScreenKey) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        cycleHideStep();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    showSongPicker,
    pickerSongs,
    highlightedPickerIndex,
    selectPickerSong,
    goToNext,
    goToPrev,
    cycleHideStep,
  ]);

  const handleHideAllRemaining = (restartFromFirstSlide: boolean) => {
    setHiddenMap(hideAllWordsOnSlides(slides));
    setRoundNumber((r) => r + 1);
    setShowEndRoundPanel(false);
    if (restartFromFirstSlide) {
      setCurrentSlideIndex(0);
    }
  };

  const handleResetText = () => {
    setHiddenMap({});
    setRoundNumber(0);
    setShowEndRoundPanel(false);
    setCurrentSlideIndex(0);
  };

  const currentSlide = slides[currentSlideIndex];
  const hiddenSetForCurrentSlide = new Set<number>(
    currentSlide ? (hiddenMap[currentSlide.key] ?? []) : [],
  );

  // Resolve side picture for current slide (last selected picture reserved for chorus)
  const slidePicture = useMemo(() => {
    const picId = getPictureIdForSlide(song.pictureIds ?? [], slides, currentSlideIndex, hasChorus);
    return picId ? (pictureMap.get(picId) ?? null) : null;
  }, [song.pictureIds, slides, currentSlideIndex, hasChorus, pictureMap]);

  const effectiveSide: 'left' | 'right' =
    song.imagePosition === 'alternate'
      ? currentSlideIndex % 2 === 0
        ? 'right'
        : 'left'
      : song.imagePosition === 'left'
        ? 'left'
        : 'right';

  const hasValidPicture = Boolean(slidePicture && !failedImages[slidePicture.id]);

  const mainRef = useRef<HTMLElement | null>(null);
  const lyricsColRef = useRef<HTMLDivElement | null>(null);
  const measurerRef = useRef<HTMLDivElement | null>(null);
  const [fittedFontSize, setFittedFontSize] = useState<number>(48);

  const measureBestFontSize = useCallback(() => {
    const mainEl = mainRef.current;
    const colEl = lyricsColRef.current;
    const measurerEl = measurerRef.current;
    if (!mainEl || !colEl || !measurerEl || slides.length === 0) return;

    const colWidth = colEl.clientWidth;
    const availHeight = mainEl.clientHeight - 64;
    if (colWidth <= 0 || availHeight <= 0) return;

    measurerEl.style.width = `${colWidth}px`;
    const slideNodes = Array.from(measurerEl.children) as HTMLElement[];
    if (slideNodes.length === 0) return;

    const fitsAt = (sizePx: number): boolean => {
      measurerEl.style.fontSize = `${sizePx}px`;
      for (const node of slideNodes) {
        if (node.scrollHeight > availHeight || node.scrollWidth > colWidth + 2) {
          return false;
        }
      }
      return true;
    };

    let lo = 22;
    let hi = 112;
    let best = lo;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (fitsAt(mid)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    setFittedFontSize(best);
  }, [slides]);

  // Measure before paint whenever slides, layout, or end-round visibility changes
  useLayoutEffect(() => {
    if (showEndRoundPanel) return;
    measureBestFontSize();
  }, [showEndRoundPanel, hasValidPicture, currentSlideIndex, measureBestFontSize]);

  // Re-measure on window/container resize (e.g., entering fullscreen or casting to a TV) and font load
  useEffect(() => {
    if (showEndRoundPanel) return;
    const handleResize = () => measureBestFontSize();
    window.addEventListener('resize', handleResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      if (mainRef.current) observer.observe(mainRef.current);
      if (lyricsColRef.current) observer.observe(lyricsColRef.current);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureBestFontSize();
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [showEndRoundPanel, measureBestFontSize]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col select-none"
      style={{ backgroundColor: SLIDE_BG }}
    >
      {/* Top minimal header strip */}
      <header className="flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white/80 px-6 py-3 backdrop-blur-xs">
        <div className="flex min-w-0 items-center gap-3">
          <Music className="h-5 w-5 shrink-0 text-[#0284C7]" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold text-slate-900">
              {song.title}
            </h1>
            {song.subtitle && (
              <p className="truncate text-xs text-slate-500">{song.subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
          <span className="font-mono tabular-nums">
            Round {roundNumber} · {stats.hiddenWords}/{stats.totalWords} hidden
          </span>

          <button
            type="button"
            onClick={openSongPicker}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
            Choose Song
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit
          </button>
        </div>
      </header>

      {/* Main Slide Canvas */}
      <main
        ref={mainRef}
        className="relative flex flex-1 items-center justify-center overflow-hidden px-6 py-6 md:px-10 lg:px-14"
      >
        {showEndRoundPanel ? (
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="text-center">
              <p className="font-mono text-xs font-medium text-[#0284C7] tabular-nums">
                Round {roundNumber} Complete · {stats.hiddenWords} of {stats.totalWords} Words Hidden
              </p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-slate-900">
                {stats.allHidden
                  ? 'All Words Are Hidden!'
                  : 'Ready to Hide More Words?'}
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                {stats.allHidden
                  ? 'Every word across all slides is hidden. Sing it from memory, reset the text, or choose another song.'
                  : 'Previously hidden words stay invisible, and additional random words will be hidden on every slide.'}
              </p>
            </div>

            {!stats.allHidden && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <p className="text-center text-xs font-medium text-slate-700">
                  How many more words to hide on each slide?
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {HIDE_STEP_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setWordsToHideStep(n)}
                      className={`rounded-lg px-4 py-2 font-mono text-sm font-medium tabular-nums transition-colors ${
                        wordsToHideStep === n
                          ? 'bg-[#0284C7] text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      +{n}
                    </button>
                  ))}

                  <div className="ml-2 flex items-center rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => setWordsToHideStep((v) => Math.max(1, v - 1))}
                      aria-label="Decrease words to hide"
                      className="px-2.5 py-2 text-slate-600 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={wordsToHideStep}
                      onChange={(e) =>
                        setWordsToHideStep(Math.max(1, Math.min(40, Number(e.target.value) || 1)))
                      }
                      aria-label="Custom number of words to hide per slide"
                      className="w-12 text-center font-mono text-sm font-medium text-slate-900 tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setWordsToHideStep((v) => Math.min(40, v + 1))}
                      aria-label="Increase words to hide"
                      className="px-2.5 py-2 text-slate-600 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleHideMoreWords(wordsToHideStep, true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0284C7] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0369A1] whitespace-nowrap"
                  >
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                    Hide +{wordsToHideStep} Words/Slide & Sing Again
                  </button>
                  <button
                    type="button"
                    onClick={() => handleHideAllRemaining(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    Hide All Remaining
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {hasChorus && (
                <button
                  type="button"
                  onClick={() => setShowChorus((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  {showChorus ? (
                    <>
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      Hide Chorus
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Show Chorus
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowEndRoundPanel(false);
                  setCurrentSlideIndex(0);
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Replay Current Round
              </button>
              <button
                type="button"
                onClick={handleResetText}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset All Text
              </button>
              <button
                type="button"
                onClick={openSongPicker}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <ListMusic className="h-4 w-4" aria-hidden="true" />
                Choose Song
              </button>
            </div>

            <p className="mt-4 text-center text-xs text-slate-500">
              {stats.allHidden
                ? 'Clicker: Forward replays from Slide 1 · Back returns to the last slide'
                : `Clicker: Forward hides +${wordsToHideStep} words/slide & restarts · Black Screen cycles count · Back returns`}
            </p>
          </div>
        ) : !currentSlide ? (
          <p className="text-base text-slate-500">This song does not have any lyrics yet.</p>
        ) : (
          <div className="mx-auto grid w-full max-w-[92rem] grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {hasValidPicture && slidePicture && effectiveSide === 'left' && (
              <div className="flex items-center justify-center lg:col-span-5">
                <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <img
                    src={slidePicture.url}
                    alt={slidePicture.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [slidePicture.id]: true }))
                    }
                    className="aspect-4/3 w-full rounded-xl object-cover"
                  />
                </div>
              </div>
            )}

            {/* Lyrics Column */}
            <div
              ref={lyricsColRef}
              className={`flex min-w-0 flex-col justify-center ${
                hasValidPicture ? 'lg:col-span-7 text-left' : 'lg:col-span-12 text-center mx-auto w-full max-w-6xl'
              }`}
            >
              <div
                className="font-display font-semibold tracking-tight leading-[1.28]"
                style={{ fontSize: `${fittedFontSize}px` }}
              >
                {currentSlide.lines.map((line, lineIdx) => {
                  if (line.tokens.length === 0) {
                    return <div key={lineIdx} className="h-[0.6em]" aria-hidden="true" />;
                  }
                  return (
                    <p key={lineIdx} className="mb-[0.32em] last:mb-0">
                      {line.tokens.map((token, tokenIdx) => {
                        if (!token.isWord) {
                          return <span key={tokenIdx}>{token.text}</span>;
                        }
                        const isHidden = hiddenSetForCurrentSlide.has(token.wordIndex);
                        return (
                          <span
                            key={tokenIdx}
                            aria-hidden={isHidden ? 'true' : undefined}
                            style={{
                              color: isHidden ? SLIDE_BG : '#0F172A',
                            }}
                            className="transition-colors duration-200"
                          >
                            {token.text}
                          </span>
                        );
                      })}
                    </p>
                  );
                })}
              </div>
            </div>

            {hasValidPicture && slidePicture && effectiveSide === 'right' && (
              <div className="flex items-center justify-center lg:col-span-5">
                <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
                  <img
                    src={slidePicture.url}
                    alt={slidePicture.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [slidePicture.id]: true }))
                    }
                    className="aspect-4/3 w-full rounded-xl object-cover"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Hidden measurer matching real lyric typography to find max consistent size */}
        {!showEndRoundPanel && slides.length > 0 && (
          <div
            ref={measurerRef}
            aria-hidden="true"
            className="pointer-events-none invisible fixed left-0 top-0 -z-10 font-display font-semibold tracking-tight leading-[1.28]"
          >
            {slides.map((slide) => (
              <div key={slide.key}>
                {slide.lines.map((line, lineIdx) => {
                  if (line.tokens.length === 0) {
                    return <div key={lineIdx} className="h-[0.6em]" />;
                  }
                  return (
                    <p key={lineIdx} className="mb-[0.32em] last:mb-0">
                      {line.tokens.map((token) => token.text).join('')}
                    </p>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        {hideStepNotice !== null && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-slate-900/92 px-5 py-2.5 text-sm font-medium text-white shadow-lg"
          >
            Next round: hide <span className="font-mono font-semibold tabular-nums">+{hideStepNotice}</span>{' '}
            {hideStepNotice === 1 ? 'word' : 'words'}/slide
          </div>
        )}
      </main>

      {/* Bottom Presentation Control Bar */}
      <footer className="border-t border-slate-200/90 bg-white/95 px-4 py-3 backdrop-blur-xs md:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          {/* Slide Navigation */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goToPrev}
              disabled={!showEndRoundPanel && currentSlideIndex === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prev
            </button>

            <span className="px-2 font-mono text-sm font-medium text-slate-700 tabular-nums whitespace-nowrap">
              {showEndRoundPanel
                ? `End · ${slides.length} / ${slides.length}`
                : `Slide ${currentSlideIndex + 1} / ${slides.length}${currentSlide?.isChorus ? ' · Chorus' : ''}`}
            </span>

            <button
              type="button"
              onClick={goToNext}
              disabled={showEndRoundPanel}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {currentSlideIndex === slides.length - 1 ? 'Finish Round' : 'Next'}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Progressive Word Hiding & Chorus Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {hasChorus && (
              <button
                type="button"
                onClick={() => setShowChorus((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {showChorus ? (
                  <>
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                    Hide Chorus
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    Show Chorus
                  </>
                )}
              </button>
            )}

            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setWordsToHideStep((v) => Math.max(1, v - 1))}
                aria-label="Fewer words per slide"
                className="px-2.5 py-2 text-slate-600 hover:bg-slate-200/60"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="px-2 font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                {wordsToHideStep}/slide
              </span>
              <button
                type="button"
                onClick={() => setWordsToHideStep((v) => Math.min(40, v + 1))}
                aria-label="More words per slide"
                className="px-2.5 py-2 text-slate-600 hover:bg-slate-200/60"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleHideMoreWords(wordsToHideStep, false)}
              disabled={stats.allHidden}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0284C7] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#0369A1] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <EyeOff className="h-4 w-4" aria-hidden="true" />
              Hide +{wordsToHideStep} More
            </button>

            <button
              type="button"
              onClick={() => handleHideAllRemaining(false)}
              disabled={stats.allHidden}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Hide All
            </button>

            <button
              type="button"
              onClick={handleResetText}
              disabled={stats.hiddenWords === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset Text
            </button>
          </div>
        </div>
      </footer>

      {showSongPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="choose-song-heading"
          onClick={() => {
            setShowSongPicker(false);
            setSongPickerQuery('');
          }}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="choose-song-heading" className="font-display text-xl font-semibold text-slate-900">
                  Choose a Song
                </h2>
                <p className="text-xs text-slate-500">
                  Switch songs immediately without leaving presentation mode.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSongPicker(false);
                  setSongPickerQuery('');
                }}
                aria-label="Close song picker"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <label className="relative block">
                <span className="sr-only">Search songs</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={songPickerQuery}
                  onChange={(e) => {
                    setSongPickerQuery(e.target.value);
                    setHighlightedPickerIndex(0);
                  }}
                  placeholder="Search by title or lyrics..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-3" role="listbox" aria-label="Songs">
              {pickerSongs.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  {songPickerQuery.trim()
                    ? 'No songs match your search.'
                    : 'No active songs available.'}
                </p>
              ) : (
                pickerSongs.map((candidate, idx) => {
                  const candidateHasChorus = Boolean(candidate.chorus?.trim());
                  const candidateSlides = splitLyricsIntoSlides(
                    candidate.lyrics,
                    candidate.wordsPerSlide,
                    { chorus: candidate.chorus, showChorus: true },
                  );
                  const isCurrent = candidate.id === song.id;
                  const isHighlighted = idx === highlightedPickerIndex;

                  return (
                    <button
                      key={candidate.id}
                      ref={(el) => {
                        pickerItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      onMouseEnter={() => setHighlightedPickerIndex(idx)}
                      onClick={() => selectPickerSong(candidate)}
                      className={`flex w-full items-center justify-between gap-4 rounded-xl border px-4 py-3 text-left transition-colors ${
                        isHighlighted
                          ? 'border-[#0284C7] bg-sky-50 ring-2 ring-[#0284C7]/20'
                          : isCurrent
                            ? 'border-sky-200 bg-sky-50/40 hover:bg-sky-50'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className={`truncate font-display text-base font-semibold ${
                          isHighlighted || isCurrent ? 'text-[#0369A1]' : 'text-slate-900'
                        }`}>
                          {candidate.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                          {candidate.subtitle && (
                            <>
                              <span className="truncate max-w-52">{candidate.subtitle}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="font-mono tabular-nums">
                            {candidateSlides.length} {candidateSlides.length === 1 ? 'slide' : 'slides'}
                          </span>
                          {candidateHasChorus && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Repeating chorus</span>
                            </>
                          )}
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="shrink-0 text-xs font-medium text-[#0369A1]">
                          Current
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-2.5 text-center text-xs text-slate-500">
              Arrow Up/Down (or clicker Forward/Back) to move · Enter, Space, or B to select · Esc to close
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
