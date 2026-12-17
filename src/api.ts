import type { CreateSongInput, PictureItem, Song, UpdateSongInput } from './types.ts';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchSongs(filter: 'active' | 'archived' | 'all' = 'all'): Promise<Song[]> {
  const param = filter === 'all' ? 'all' : filter === 'archived' ? 'true' : 'false';
  const data = await requestJson<{ songs: Song[] }>(`/api/songs?archived=${param}`);
  return data.songs;
}

export async function createSong(input: CreateSongInput): Promise<Song> {
  const data = await requestJson<{ song: Song }>('/api/songs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.song;
}

export async function updateSong(id: string, input: UpdateSongInput): Promise<Song> {
  const data = await requestJson<{ song: Song }>(`/api/songs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.song;
}

export async function deleteSong(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/songs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function fetchPictures(): Promise<PictureItem[]> {
  const data = await requestJson<{ pictures: PictureItem[] }>('/api/pictures');
  return data.pictures;
}

export async function uploadPicture(title: string, dataUrl: string): Promise<PictureItem> {
  const data = await requestJson<{ picture: PictureItem }>('/api/pictures', {
    method: 'POST',
    body: JSON.stringify({ title, dataUrl }),
  });
  return data.picture;
}

export async function uploadPictureFromUrl(title: string, url: string): Promise<PictureItem> {
  const data = await requestJson<{ picture: PictureItem }>('/api/pictures/from-url', {
    method: 'POST',
    body: JSON.stringify({ title, url }),
  });
  return data.picture;
}

export async function deletePicture(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/pictures/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
