import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Music,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createSong,
  deletePicture,
  deleteSong,
  fetchPictures,
  fetchSongs,
  updateSong,
} from './api.ts';
import { PictureUploadWidget } from './components/PictureUploadWidget.tsx';
import { PresentationMode } from './components/PresentationMode.tsx';
import { SongEditorModal } from './components/SongEditorModal.tsx';
import type { CreateSongInput, PictureItem, Song } from './types.ts';
import { splitLyricsIntoSlides } from './utils/slideSplitter.ts';

type ActiveTab = 'songs' | 'archived' | 'pictures';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('songs');
  const [songs, setSongs] = useState<Song[]>([]);
  const [pictures, setPictures] = useState<PictureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [initialHideCount, setInitialHideCount] = useState<number>(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [presentingSong, setPresentingSong] = useState<Song | null>(null);

  const [confirmDeleteSongId, setConfirmDeleteSongId] = useState<string | null>(null);
  const [confirmDeletePicId, setConfirmDeletePicId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedSongs, loadedPictures] = await Promise.all([
        fetchSongs('all'),
        fetchPictures(),
      ]);
      setSongs(loadedSongs);
      setPictures(loadedPictures);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const pictureMap = useMemo(() => {
    const map = new Map<string, PictureItem>();
    for (const pic of pictures) {
      map.set(pic.id, pic);
    }
    return map;
  }, [pictures]);

  const activeSongs = useMemo(() => songs.filter((s) => !s.archived), [songs]);
  const archivedSongs = useMemo(() => songs.filter((s) => s.archived), [songs]);

  const filteredSongs = useMemo(() => {
    const list = activeTab === 'archived' ? archivedSongs : activeSongs;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.lyrics.toLowerCase().includes(q) ||
        (s.chorus ?? '').toLowerCase().includes(q),
    );
  }, [activeTab, activeSongs, archivedSongs, searchQuery]);

  const handleStartPresentation = (song: Song) => {
    if (typeof document !== 'undefined' && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    setPresentingSong(song);
  };

  const handleSaveSong = async (input: CreateSongInput) => {
    if (editingSong) {
      const updated = await updateSong(editingSong.id, input);
      setSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } else {
      const created = await createSong(input);
      setSongs((prev) => [created, ...prev]);
    }
  };

  const handleToggleArchive = async (song: Song) => {
    setBusyId(song.id);
    setError(null);
    try {
      const updated = await updateSong(song.id, { archived: !song.archived });
      setSongs((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update song.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSong = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deleteSong(id);
      setSongs((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteSongId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete song.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePicture = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deletePicture(id);
      setPictures((prev) => prev.filter((p) => p.id !== id));
      setSongs((prev) =>
        prev.map((s) => ({
          ...s,
          pictureIds: s.pictureIds.filter((pid) => pid !== id),
        })),
      );
      setConfirmDeletePicId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete picture.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePictureUploaded = (pic: PictureItem) => {
    setPictures((prev) => [pic, ...prev]);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#songs"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('songs');
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Primary Sing
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('songs')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'songs'
                  ? 'border-[#0284C7] text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Songs ({activeSongs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('archived')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'archived'
                  ? 'border-[#0284C7] text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Hidden ({archivedSongs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pictures')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'pictures'
                  ? 'border-[#0284C7] text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Picture Library ({pictures.length})
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingSong(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0369A1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Song
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadData}
              className="font-medium underline hover:text-red-950"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'pictures' ? (
          <section className="space-y-6">
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900">
                    Picture Library
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    Upload and store artwork for your Primary song slides. Images appear beside the lyrics during presentation.
                  </p>
                </div>
                <PictureUploadWidget onUploaded={handlePictureUploaded} />
              </div>

              <div className="lg:col-span-8">
                {loading ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    Loading picture library...
                  </div>
                ) : pictures.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                    No pictures saved yet. Upload an image to get started.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {pictures.map((pic) => {
                      const usedCount = songs.filter((s) => s.pictureIds.includes(pic.id)).length;
                      const confirming = confirmDeletePicId === pic.id;
                      return (
                        <article
                          key={pic.id}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                        >
                          <div className="aspect-4/3 w-full bg-slate-100">
                            <img
                              src={pic.url}
                              alt={pic.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="p-4">
                            <h2 className="truncate font-sans text-sm font-semibold text-slate-900">
                              {pic.title}
                            </h2>
                            <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                              {formatBytes(pic.byteSize)} · Used in {usedCount}{' '}
                              {usedCount === 1 ? 'song' : 'songs'}
                            </p>

                            <div className="mt-3 flex items-center justify-end gap-2">
                              {confirming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePicId(null)}
                                    disabled={busyId === pic.id}
                                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePicture(pic.id)}
                                    disabled={busyId === pic.id}
                                    className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                                  >
                                    {busyId === pic.id ? 'Removing...' : 'Confirm'}
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePicId(pic.id)}
                                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section className="space-y-8">
            {/* Top Workspace Split: Controls on Left, Quick Picture Uploader on Right */}
            <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
                <div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900">
                    {activeTab === 'archived' ? 'Hidden Songs' : 'Primary Song Library'}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {activeTab === 'archived'
                      ? 'Unhide songs to return them to your active teaching list or remove them permanently.'
                      : 'Select any song to launch full-screen presentation slides with progressive word hiding.'}
                  </p>
                </div>

                <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <label className="relative block flex-1">
                    <span className="sr-only">Search songs</span>
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by song title or lyrics..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                    />
                  </label>

                  {activeTab === 'songs' && (
                    <div className="shrink-0">
                      <span className="block text-xs font-medium text-slate-600">
                        Words hidden at start (per slide)
                      </span>
                      <div className="mt-1.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                        {[0, 1, 2, 3, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setInitialHideCount(n)}
                            className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                              initialHideCount === n
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5">
                <PictureUploadWidget compact onUploaded={handlePictureUploaded} />
              </div>
            </div>

            {/* Song Cards */}
            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
                Loading songs...
              </div>
            ) : filteredSongs.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
                <Music className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-800">
                  {searchQuery.trim()
                    ? 'No songs match your search.'
                    : activeTab === 'archived'
                      ? 'No hidden songs.'
                      : 'No active songs yet.'}
                </p>
                {activeTab === 'songs' && !searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSong(null);
                      setEditorOpen(true);
                    }}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-sm font-medium text-white hover:bg-[#0369A1]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Your First Song
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredSongs.map((song) => {
                  const hasChorus = Boolean(song.chorus && song.chorus.trim().length > 0);
                  const slides = splitLyricsIntoSlides(song.lyrics, song.wordsPerSlide, {
                    chorus: song.chorus,
                    showChorus: true,
                  });
                  const totalWords = slides.reduce((sum, s) => sum + s.wordCount, 0);
                  const songPictures = song.pictureIds
                    .map((id) => pictureMap.get(id))
                    .filter((p): p is PictureItem => Boolean(p));
                  const confirmingDelete = confirmDeleteSongId === song.id;

                  return (
                    <article
                      key={song.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-lg font-semibold text-slate-900">
                            {song.title}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            {song.subtitle && (
                              <>
                                <span className="truncate max-w-52">{song.subtitle}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span className="font-mono tabular-nums">
                              {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{totalWords} words</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">Image {song.imagePosition}</span>
                            {hasChorus && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Repeating chorus</span>
                              </>
                            )}
                          </div>

                          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">
                            {song.lyrics.replace(/\s*[¶🅲]\s*/g, ' ').trim()}
                          </p>
                        </div>

                        {songPictures.length > 0 ? (
                          <div className="flex shrink-0 -space-x-2">
                            {songPictures.slice(0, 3).map((pic) => (
                              <img
                                key={pic.id}
                                src={pic.url}
                                alt={pic.title}
                                referrerPolicy="no-referrer"
                                className="h-14 w-16 rounded-lg border-2 border-white object-cover shadow-xs"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                            <ImageIcon className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                        {!song.archived ? (
                          <button
                            type="button"
                            onClick={() => handleStartPresentation(song)}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#0284C7] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0369A1] whitespace-nowrap shrink-0"
                          >
                            <Play className="h-4 w-4" aria-hidden="true" />
                            Start Song
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(song)}
                            disabled={busyId === song.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Unhide Song
                          </button>
                        )}

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSong(song);
                              setEditorOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>

                          {!song.archived && (
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(song)}
                              disabled={busyId === song.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                            >
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Hide
                            </button>
                          )}

                          {confirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSongId(null)}
                                disabled={busyId === song.id}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSong(song.id)}
                                disabled={busyId === song.id}
                                className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap"
                              >
                                {busyId === song.id ? 'Removing...' : 'Delete'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSongId(song.id)}
                              aria-label={`Remove ${song.title}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {editorOpen && (
        <SongEditorModal
          initialSong={editingSong}
          pictures={pictures}
          onPictureUploaded={handlePictureUploaded}
          onSave={handleSaveSong}
          onClose={() => {
            setEditorOpen(false);
            setEditingSong(null);
          }}
        />
      )}

      {presentingSong && (
        <PresentationMode
          song={presentingSong}
          allSongs={songs}
          pictures={pictures}
          initialWordsToHide={initialHideCount}
          onSelectSong={(nextSong) => setPresentingSong(nextSong)}
          onExit={() => setPresentingSong(null)}
        />
      )}
    </div>
  );
}
