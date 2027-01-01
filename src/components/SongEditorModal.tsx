import React, { useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, X } from 'lucide-react';
import type { CreateSongInput, ImagePosition, PictureItem, Song } from '../types.ts';
import {
  CHORUS_MARKER,
  getPictureIdForSlide,
  hasChorusMarkers,
  hasManualPageBreaks,
  PAGE_BREAK_MARKER,
  splitLyricsIntoSlides,
} from '../utils/slideSplitter.ts';
import { PictureUploadWidget } from './PictureUploadWidget.tsx';

interface SongEditorModalProps {
  initialSong?: Song | null;
  pictures: PictureItem[];
  onPictureUploaded: (pic: PictureItem) => void;
  onSave: (input: CreateSongInput) => Promise<void>;
  onClose: () => void;
}

export const SongEditorModal: React.FC<SongEditorModalProps> = ({
  initialSong,
  pictures,
  onPictureUploaded,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(initialSong?.title ?? '');
  const [subtitle, setSubtitle] = useState(initialSong?.subtitle ?? '');
  const [lyrics, setLyrics] = useState(initialSong?.lyrics ?? '');
  const [hasChorus, setHasChorus] = useState<boolean>(Boolean(initialSong?.chorus?.trim()));
  const [chorus, setChorus] = useState(initialSong?.chorus ?? '');
  const [previewShowChorus, setPreviewShowChorus] = useState(true);
  const [imagePosition, setImagePosition] = useState<ImagePosition>(
    initialSong?.imagePosition ?? 'right',
  );
  const [pictureIds, setPictureIds] = useState<string[]>(
    initialSong?.pictureIds ?? (pictures[0] ? [pictures[0].id] : []),
  );
  const [wordsPerSlide, setWordsPerSlide] = useState<number>(initialSong?.wordsPerSlide ?? 22);
  const [showUploader, setShowUploader] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lyricsRef = useRef<HTMLTextAreaElement | null>(null);
  const chorusRef = useRef<HTMLTextAreaElement | null>(null);

  const activeChorus = hasChorus ? chorus : '';
  const usingManualBreaks = useMemo(
    () => hasManualPageBreaks(lyrics) || hasManualPageBreaks(activeChorus),
    [lyrics, activeChorus],
  );
  const usingManualChorus = useMemo(
    () => hasChorus && hasChorusMarkers(lyrics),
    [hasChorus, lyrics],
  );

  const previewSlides = useMemo(
    () =>
      splitLyricsIntoSlides(lyrics, wordsPerSlide, {
        chorus: activeChorus,
        showChorus: previewShowChorus,
      }),
    [lyrics, wordsPerSlide, activeChorus, previewShowChorus],
  );

  const insertMarkerIntoField = (
    el: HTMLTextAreaElement | null,
    currentValue: string,
    setValue: React.Dispatch<React.SetStateAction<string>>,
    marker: string,
  ) => {
    if (!el) {
      setValue((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : '\n'}${marker}\n`);
      return;
    }

    const start = el.selectionStart ?? currentValue.length;
    const end = el.selectionEnd ?? start;
    const before = currentValue.slice(0, start);
    const after = currentValue.slice(end);
    const prefix = before.length === 0 || before.endsWith('\n') ? '' : '\n';
    const suffix = '\n';
    const insertText = `${prefix}${marker}${suffix}`;
    const nextValue = `${before}${insertText}${after}`;
    const nextCursor = before.length + insertText.length;

    setValue(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleInsertPageBreak = () => {
    insertMarkerIntoField(lyricsRef.current, lyrics, setLyrics, PAGE_BREAK_MARKER);
  };

  const handleInsertChorusMarker = () => {
    insertMarkerIntoField(lyricsRef.current, lyrics, setLyrics, CHORUS_MARKER);
  };

  const handleInsertChorusPageBreak = () => {
    insertMarkerIntoField(chorusRef.current, chorus, setChorus, PAGE_BREAK_MARKER);
  };

  const pictureMap = useMemo(() => {
    const map = new Map<string, PictureItem>();
    for (const pic of pictures) {
      map.set(pic.id, pic);
    }
    return map;
  }, [pictures]);

  const togglePicture = (id: string) => {
    setPictureIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleUploaded = (pic: PictureItem) => {
    onPictureUploaded(pic);
    setPictureIds((prev) => [...prev, pic.id]);
    setShowUploader(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Please enter a song title.');
      return;
    }
    if (!lyrics.trim()) {
      setError('Please enter the song lyrics.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        subtitle: subtitle.trim(),
        lyrics: lyrics.trim(),
        chorus: hasChorus ? chorus.trim() : '',
        imagePosition,
        pictureIds,
        wordsPerSlide,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save song.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="song-editor-heading"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="song-editor-heading" className="text-xl font-semibold text-slate-900">
              {initialSong ? 'Edit Song' : 'Add New Song'}
            </h2>
            <p className="text-xs text-slate-500">
              Type <span className="font-mono font-semibold text-slate-700">{PAGE_BREAK_MARKER}</span> wherever you want a slide break, or let slides auto-split on sentence endings.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          <div className="space-y-5 p-6 lg:col-span-7 lg:border-r lg:border-slate-200">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-800">
                Song Title
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={160}
                  placeholder="e.g., I Am a Child of God"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  required
                />
              </label>

              <label className="block text-sm font-medium text-slate-800">
                Author or Note (Optional)
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  maxLength={160}
                  placeholder="e.g., Children's Songbook p. 2"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="song-lyrics-textarea" className="text-sm font-medium text-slate-800">
                  Lyrics
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {hasChorus && (
                    <button
                      type="button"
                      onClick={handleInsertChorusMarker}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#0284C7] hover:bg-sky-50 hover:text-[#0369A1] whitespace-nowrap shrink-0"
                    >
                      <span aria-hidden="true">{CHORUS_MARKER}</span>
                      Insert Chorus
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleInsertPageBreak}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#0284C7] hover:bg-sky-50 hover:text-[#0369A1] whitespace-nowrap shrink-0"
                  >
                    <span className="font-mono font-semibold text-[#0284C7]" aria-hidden="true">
                      {PAGE_BREAK_MARKER}
                    </span>
                    Insert Page Break
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {usingManualBreaks
                  ? `Manual breaks active — slides break only at ${PAGE_BREAK_MARKER} unless a section is too long to fit.`
                  : `Separate verses with blank lines, or add ${PAGE_BREAK_MARKER} anywhere to control exact slide breaks.`}
                {hasChorus && (
                  <>
                    {' '}
                    {usingManualChorus
                      ? `Chorus inserts only at ${CHORUS_MARKER}.`
                      : `Use ${CHORUS_MARKER} to place the chorus exactly where you want it.`}
                  </>
                )}
              </p>
              <textarea
                id="song-lyrics-textarea"
                ref={lyricsRef}
                value={lyrics}
                onChange={(e) => setLyrics(e.target.value)}
                rows={8}
                maxLength={20000}
                placeholder={`Paste or type your song lyrics here...\nUse ${PAGE_BREAK_MARKER} to force a new slide.`}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#0284C7] focus:outline-none"
                required
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={hasChorus}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setHasChorus(next);
                      if (next) setPreviewShowChorus(true);
                    }}
                    className="h-4 w-4 rounded border-slate-300 accent-[#0284C7]"
                  />
                  Include repeating chorus
                </label>
                {hasChorus && (
                  <button
                    type="button"
                    onClick={handleInsertChorusPageBreak}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#0284C7] hover:bg-sky-50 hover:text-[#0369A1] whitespace-nowrap shrink-0"
                  >
                    <span className="font-mono font-semibold text-[#0284C7]" aria-hidden="true">
                      {PAGE_BREAK_MARKER}
                    </span>
                    Insert Page Break
                  </button>
                )}
              </div>

              {hasChorus ? (
                <div className="mt-2">
                  <p className="text-xs text-slate-500">
                    {usingManualChorus ? (
                      <>
                        Manual placement active — chorus inserts only where you placed{' '}
                        <span aria-hidden="true">{CHORUS_MARKER}</span> in the lyrics.
                      </>
                    ) : (
                      <>
                        Repeats after each verse (blank lines or{' '}
                        <span className="font-mono font-semibold text-slate-700">{PAGE_BREAK_MARKER}</span>),
                        or place <span aria-hidden="true">{CHORUS_MARKER}</span> in the lyrics to insert it only there.
                      </>
                    )}{' '}
                    You can hide or show the chorus anytime while presenting.
                  </p>
                  <textarea
                    id="song-chorus-textarea"
                    ref={chorusRef}
                    value={chorus}
                    onChange={(e) => setChorus(e.target.value)}
                    rows={4}
                    maxLength={10000}
                    placeholder="Type or paste the repeating chorus lyrics here..."
                    className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#0284C7] focus:outline-none"
                  />
                </div>
              ) : (
                <p className="mt-1 pl-6.5 text-xs text-slate-500">
                  Turn on for songs with a chorus repeated after every verse.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <label htmlFor="words-per-slide-range">Target Words Per Slide</label>
                  <span className="font-mono tabular-nums text-slate-900">
                    {wordsPerSlide} words
                  </span>
                </div>
                <input
                  id="words-per-slide-range"
                  type="range"
                  min={10}
                  max={36}
                  step={2}
                  value={wordsPerSlide}
                  onChange={(e) => setWordsPerSlide(Number(e.target.value))}
                  className="mt-2 w-full accent-[#0284C7]"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                  {usingManualBreaks ? (
                    <span>Overflow fallback only (when a {PAGE_BREAK_MARKER} slide is too long)</span>
                  ) : (
                    <>
                      <span>Larger text</span>
                      <span>Fewer slides</span>
                    </>
                  )}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">
                  Picture Placement on Slide
                </span>
                <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1">
                  {(['left', 'right', 'alternate'] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setImagePosition(pos)}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                        imagePosition === pos
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-medium text-slate-800">
                    Slide Pictures ({pictureIds.length} selected)
                  </span>
                  <p className="text-xs text-slate-500">
                    {hasChorus && chorus.trim().length > 0 && pictureIds.length > 1
                      ? 'The last selected picture is used for every chorus slide; the others cycle across verses.'
                      : 'Selected pictures cycle across the slides in order.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUploader((v) => !v)}
                  className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] whitespace-nowrap shrink-0"
                >
                  {showUploader ? 'Hide Uploader' : '+ Upload New Picture'}
                </button>
              </div>

              {showUploader && (
                <PictureUploadWidget compact onUploaded={handleUploaded} />
              )}

              {pictures.length === 0 ? (
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                  No pictures in your library yet. Upload one above to display alongside slides.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {pictures.map((pic) => {
                    const orderIdx = pictureIds.indexOf(pic.id);
                    const selected = orderIdx !== -1;
                    return (
                      <button
                        key={pic.id}
                        type="button"
                        onClick={() => togglePicture(pic.id)}
                        className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                          selected
                            ? 'border-[#0284C7] ring-2 ring-[#0284C7]/25'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="aspect-4/3 w-full bg-slate-100">
                          <img
                            src={pic.url}
                            alt={pic.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-2">
                          <span className="truncate text-xs font-medium text-slate-800">
                            {pic.title}
                            {selected &&
                              hasChorus &&
                              chorus.trim().length > 0 &&
                              orderIdx === pictureIds.length - 1 && (
                                <span className="font-normal text-[#0369A1]"> · Chorus</span>
                              )}
                          </span>
                          {selected && (
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0284C7] font-mono text-[11px] font-semibold text-white tabular-nums">
                              {orderIdx + 1}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="flex flex-col bg-slate-50 p-6 lg:col-span-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {usingManualBreaks ? 'Manual Slide Preview' : 'Auto-Generated Slide Preview'}
                </h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  · {previewSlides.length} {previewSlides.length === 1 ? 'slide' : 'slides'}
                </span>
              </div>
              {hasChorus && chorus.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setPreviewShowChorus((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {previewShowChorus ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Hide Chorus
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Show Chorus
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {previewSlides.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                  Type or paste lyrics on the left to preview how slides split at sentence endings.
                </div>
              ) : (
                previewSlides.map((slide, idx) => {
                  const assignedPicId = getPictureIdForSlide(
                    pictureIds,
                    previewSlides,
                    idx,
                    hasChorus && chorus.trim().length > 0,
                  );
                  const assignedPic = assignedPicId ? pictureMap.get(assignedPicId) : null;
                  const slideSide =
                    imagePosition === 'alternate'
                      ? idx % 2 === 0
                        ? 'Right'
                        : 'Left'
                      : imagePosition === 'left'
                        ? 'Left'
                        : 'Right';

                  return (
                    <div
                      key={slide.key}
                      className={`rounded-xl border p-4 ${
                        slide.isChorus
                          ? 'border-sky-200 bg-sky-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          Slide {idx + 1}
                          {slide.isChorus ? ' · Chorus' : ''}
                        </span>
                        <span className="tabular-nums">
                          {slide.wordCount} words
                          {assignedPic ? ` · Image on ${slideSide}` : ''}
                        </span>
                      </div>
                      <div className="flex items-start gap-3">
                        {assignedPic && (
                          <img
                            src={assignedPic.url}
                            alt={assignedPic.title}
                            referrerPolicy="no-referrer"
                            className="h-14 w-20 shrink-0 rounded-md border border-slate-200 object-cover"
                          />
                        )}
                        <p className="whitespace-pre-line font-display text-sm leading-relaxed text-slate-900">
                          {slide.text}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-5 py-2 text-sm font-medium text-white hover:bg-[#0369A1] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving...' : initialSong ? 'Save Changes' : 'Save Song'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
