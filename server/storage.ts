import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import type {
  CreateSongInput,
  ImagePosition,
  PictureItem,
  Song,
  UpdateSongInput,
} from '../src/types.ts';
import { SEED_PICTURES, SEED_SONGS } from './seedData.ts';

const { Pool } = pg;

export interface PictureBinary {
  mimeType: string;
  data: Buffer;
}

export interface StorageAdapter {
  init(): Promise<void>;
  listSongs(filter?: 'active' | 'archived' | 'all'): Promise<Song[]>;
  getSong(id: string): Promise<Song | null>;
  createSong(input: CreateSongInput): Promise<Song>;
  updateSong(id: string, input: UpdateSongInput): Promise<Song | null>;
  deleteSong(id: string): Promise<boolean>;
  listPictures(): Promise<PictureItem[]>;
  createPicture(title: string, mimeType: string, data: Buffer): Promise<PictureItem>;
  getPictureBinary(id: string): Promise<PictureBinary | null>;
  deletePicture(id: string): Promise<boolean>;
}

const ASSETS_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

async function readSeedImageBuffer(filename: string): Promise<Buffer | null> {
  const resolved = path.resolve(ASSETS_IMAGES_DIR, filename);
  if (!resolved.startsWith(ASSETS_IMAGES_DIR + path.sep)) {
    return null;
  }
  try {
    return await fs.readFile(resolved);
  } catch {
    return null;
  }
}

function makePictureUrl(id: string): string {
  return `/api/pictures/${encodeURIComponent(id)}/image`;
}

function normalizeImagePosition(val: unknown): ImagePosition {
  if (val === 'left' || val === 'right' || val === 'alternate') {
    return val;
  }
  return 'right';
}

function normalizeWordsPerSlide(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 22;
  return Math.max(8, Math.min(60, Math.round(num)));
}

function normalizePictureIds(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(item))
    .slice(0, 50);
}

interface SongRow {
  id: string;
  title: string;
  subtitle: string;
  lyrics: string;
  chorus?: string;
  image_position: string;
  picture_ids: unknown;
  words_per_slide: number;
  archived: boolean;
  created_at: Date | string;
  updated_at: Date | string;
}

interface PictureRow {
  id: string;
  title: string;
  mime_type: string;
  byte_size: number;
  created_at: Date | string;
}

function mapSongRow(row: SongRow): Song {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle ?? '',
    lyrics: row.lyrics,
    chorus: row.chorus ?? '',
    imagePosition: normalizeImagePosition(row.image_position),
    pictureIds: normalizePictureIds(row.picture_ids),
    wordsPerSlide: normalizeWordsPerSlide(row.words_per_slide),
    archived: Boolean(row.archived),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapPictureRow(row: PictureRow): PictureItem {
  return {
    id: row.id,
    title: row.title,
    mimeType: row.mime_type,
    byteSize: Number(row.byte_size),
    url: makePictureUrl(row.id),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export class PostgresStorage implements StorageAdapter {
  private pool: pg.Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    this.pool = connectionString
      ? new Pool({ connectionString })
      : new Pool({
          host: process.env.PGHOST || 'localhost',
          port: Number(process.env.PGPORT || 5432),
          database: process.env.PGDATABASE || 'primarymusic',
          user: process.env.PGUSER || 'primarymusic',
          password: process.env.PGPASSWORD || 'primarymusic_local',
        });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS pictures (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_size INTEGER NOT NULL,
        image_data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        lyrics TEXT NOT NULL,
        chorus TEXT NOT NULL DEFAULT '',
        image_position TEXT NOT NULL DEFAULT 'right' CHECK (image_position IN ('left', 'right', 'alternate')),
        picture_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        words_per_slide INTEGER NOT NULL DEFAULT 22 CHECK (words_per_slide BETWEEN 8 AND 60),
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await this.pool.query(
      `ALTER TABLE songs ADD COLUMN IF NOT EXISTS chorus TEXT NOT NULL DEFAULT '';`,
    );

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const seedCheck = await this.pool.query<{ value: string }>(
      'SELECT value FROM app_meta WHERE key = $1',
      ['seeded_v1'],
    );

    if (seedCheck.rowCount === 0) {
      for (const pic of SEED_PICTURES) {
        const buffer = await readSeedImageBuffer(pic.filename);
        if (buffer) {
          await this.pool.query(
            `INSERT INTO pictures (id, title, mime_type, byte_size, image_data)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (id) DO NOTHING`,
            [pic.id, pic.title, pic.mimeType, buffer.length, buffer],
          );
        }
      }

      for (const song of SEED_SONGS) {
        await this.pool.query(
          `INSERT INTO songs (id, title, subtitle, lyrics, chorus, image_position, picture_ids, words_per_slide, archived)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, FALSE)
           ON CONFLICT (id) DO NOTHING`,
          [
            song.id,
            song.title,
            song.subtitle,
            song.lyrics,
            (song.chorus ?? '').trim(),
            song.imagePosition,
            JSON.stringify(song.pictureIds),
            song.wordsPerSlide,
          ],
        );
      }

      await this.pool.query(
        `INSERT INTO app_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        ['seeded_v1', new Date().toISOString()],
      );
    }
  }

  async listSongs(filter: 'active' | 'archived' | 'all' = 'active'): Promise<Song[]> {
    let result: pg.QueryResult<SongRow>;
    if (filter === 'active') {
      result = await this.pool.query<SongRow>(
        'SELECT * FROM songs WHERE archived = FALSE ORDER BY updated_at DESC, title ASC',
      );
    } else if (filter === 'archived') {
      result = await this.pool.query<SongRow>(
        'SELECT * FROM songs WHERE archived = TRUE ORDER BY updated_at DESC, title ASC',
      );
    } else {
      result = await this.pool.query<SongRow>(
        'SELECT * FROM songs ORDER BY archived ASC, updated_at DESC, title ASC',
      );
    }
    return result.rows.map(mapSongRow);
  }

  async getSong(id: string): Promise<Song | null> {
    const result = await this.pool.query<SongRow>('SELECT * FROM songs WHERE id = $1', [id]);
    if (result.rows.length === 0) return null;
    return mapSongRow(result.rows[0]);
  }

  async createSong(input: CreateSongInput): Promise<Song> {
    const id = `song-${crypto.randomUUID()}`;
    const result = await this.pool.query<SongRow>(
      `INSERT INTO songs (id, title, subtitle, lyrics, chorus, image_position, picture_ids, words_per_slide, archived)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, FALSE)
       RETURNING *`,
      [
        id,
        input.title.trim(),
        (input.subtitle ?? '').trim(),
        input.lyrics.trim(),
        (input.chorus ?? '').trim(),
        normalizeImagePosition(input.imagePosition),
        JSON.stringify(normalizePictureIds(input.pictureIds)),
        normalizeWordsPerSlide(input.wordsPerSlide),
      ],
    );
    return mapSongRow(result.rows[0]);
  }

  async updateSong(id: string, input: UpdateSongInput): Promise<Song | null> {
    const existing = await this.getSong(id);
    if (!existing) return null;

    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    const nextSubtitle = input.subtitle !== undefined ? input.subtitle.trim() : existing.subtitle;
    const nextLyrics = input.lyrics !== undefined ? input.lyrics.trim() : existing.lyrics;
    const nextChorus = input.chorus !== undefined ? input.chorus.trim() : existing.chorus;
    const nextPos =
      input.imagePosition !== undefined
        ? normalizeImagePosition(input.imagePosition)
        : existing.imagePosition;
    const nextPics =
      input.pictureIds !== undefined
        ? normalizePictureIds(input.pictureIds)
        : existing.pictureIds;
    const nextWords =
      input.wordsPerSlide !== undefined
        ? normalizeWordsPerSlide(input.wordsPerSlide)
        : existing.wordsPerSlide;
    const nextArchived = input.archived !== undefined ? Boolean(input.archived) : existing.archived;

    const result = await this.pool.query<SongRow>(
      `UPDATE songs
       SET title = $2,
           subtitle = $3,
           lyrics = $4,
           chorus = $5,
           image_position = $6,
           picture_ids = $7::jsonb,
           words_per_slide = $8,
           archived = $9,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        nextTitle,
        nextSubtitle,
        nextLyrics,
        nextChorus,
        nextPos,
        JSON.stringify(nextPics),
        nextWords,
        nextArchived,
      ],
    );

    if (result.rows.length === 0) return null;
    return mapSongRow(result.rows[0]);
  }

  async deleteSong(id: string): Promise<boolean> {
    const result = await this.pool.query('DELETE FROM songs WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  }

  async listPictures(): Promise<PictureItem[]> {
    const result = await this.pool.query<PictureRow>(
      'SELECT id, title, mime_type, byte_size, created_at FROM pictures ORDER BY created_at DESC',
    );
    return result.rows.map(mapPictureRow);
  }

  async createPicture(title: string, mimeType: string, data: Buffer): Promise<PictureItem> {
    const id = `pic-${crypto.randomUUID()}`;
    const result = await this.pool.query<PictureRow>(
      `INSERT INTO pictures (id, title, mime_type, byte_size, image_data)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, mime_type, byte_size, created_at`,
      [id, title.trim(), mimeType, data.length, data],
    );
    return mapPictureRow(result.rows[0]);
  }

  async getPictureBinary(id: string): Promise<PictureBinary | null> {
    const result = await this.pool.query<{ mime_type: string; image_data: Buffer }>(
      'SELECT mime_type, image_data FROM pictures WHERE id = $1',
      [id],
    );
    if (result.rows.length === 0) return null;
    return {
      mimeType: result.rows[0].mime_type,
      data: result.rows[0].image_data,
    };
  }

  async deletePicture(id: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query('DELETE FROM pictures WHERE id = $1', [id]);
      if ((result.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        return false;
      }
      // Remove deleted pictureId from any songs referencing it
      await client.query(
        `UPDATE songs
         SET picture_ids = COALESCE(
           (SELECT jsonb_agg(elem)
            FROM jsonb_array_elements_text(picture_ids) AS elem
            WHERE elem <> $1),
           '[]'::jsonb
         ),
         updated_at = NOW()
         WHERE picture_ids ? $1`,
        [id],
      );
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

interface LocalDbShape {
  seeded: boolean;
  songs: Song[];
  pictures: Array<Omit<PictureItem, 'url'> & { fileName: string }>;
}

export class LocalFileStorage implements StorageAdapter {
  private baseDir = path.resolve(process.cwd(), 'data');
  private picturesDir = path.resolve(process.cwd(), 'data', 'pictures');
  private dbFile = path.resolve(process.cwd(), 'data', 'library.json');
  private writeQueue: Promise<unknown> = Promise.resolve();

  private async readDb(): Promise<LocalDbShape> {
    try {
      const raw = await fs.readFile(this.dbFile, 'utf8');
      return JSON.parse(raw) as LocalDbShape;
    } catch {
      return { seeded: false, songs: [], pictures: [] };
    }
  }

  private async writeDb(data: LocalDbShape): Promise<void> {
    await fs.mkdir(this.picturesDir, { recursive: true });
    await fs.writeFile(this.dbFile, JSON.stringify(data, null, 2), 'utf8');
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.writeQueue.then(fn, fn);
    this.writeQueue = run.catch(() => {});
    return run;
  }

  async init(): Promise<void> {
    await fs.mkdir(this.picturesDir, { recursive: true });
    const db = await this.readDb();
    if (!db.seeded) {
      const now = new Date().toISOString();
      const seededPictures: LocalDbShape['pictures'] = [];
      for (const pic of SEED_PICTURES) {
        const buf = await readSeedImageBuffer(pic.filename);
        if (buf) {
          const fileName = `${pic.id}.jpg`;
          const targetPath = path.resolve(this.picturesDir, fileName);
          if (targetPath.startsWith(this.picturesDir + path.sep)) {
            await fs.writeFile(targetPath, buf);
            seededPictures.push({
              id: pic.id,
              title: pic.title,
              mimeType: pic.mimeType,
              byteSize: buf.length,
              fileName,
              createdAt: now,
            });
          }
        }
      }

      const seededSongs: Song[] = SEED_SONGS.map((s) => ({
        ...s,
        chorus: (s.chorus ?? '').trim(),
        archived: false,
        createdAt: now,
        updatedAt: now,
      }));

      await this.writeDb({
        seeded: true,
        songs: seededSongs,
        pictures: seededPictures,
      });
    }
  }

  async listSongs(filter: 'active' | 'archived' | 'all' = 'active'): Promise<Song[]> {
    const db = await this.readDb();
    const filtered = db.songs
      .map((s) => ({ ...s, chorus: s.chorus ?? '' }))
      .filter((s) => {
        if (filter === 'active') return !s.archived;
        if (filter === 'archived') return s.archived;
        return true;
      });
    return filtered.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getSong(id: string): Promise<Song | null> {
    const db = await this.readDb();
    const found = db.songs.find((s) => s.id === id);
    return found ? { ...found, chorus: found.chorus ?? '' } : null;
  }

  async createSong(input: CreateSongInput): Promise<Song> {
    return this.enqueue(async () => {
      const db = await this.readDb();
      const now = new Date().toISOString();
      const song: Song = {
        id: `song-${crypto.randomUUID()}`,
        title: input.title.trim(),
        subtitle: (input.subtitle ?? '').trim(),
        lyrics: input.lyrics.trim(),
        chorus: (input.chorus ?? '').trim(),
        imagePosition: normalizeImagePosition(input.imagePosition),
        pictureIds: normalizePictureIds(input.pictureIds),
        wordsPerSlide: normalizeWordsPerSlide(input.wordsPerSlide),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      db.songs.unshift(song);
      await this.writeDb(db);
      return song;
    });
  }

  async updateSong(id: string, input: UpdateSongInput): Promise<Song | null> {
    return this.enqueue(async () => {
      const db = await this.readDb();
      const idx = db.songs.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      const existing = db.songs[idx];
      const updated: Song = {
        ...existing,
        title: input.title !== undefined ? input.title.trim() : existing.title,
        subtitle: input.subtitle !== undefined ? input.subtitle.trim() : existing.subtitle,
        lyrics: input.lyrics !== undefined ? input.lyrics.trim() : existing.lyrics,
        chorus: input.chorus !== undefined ? input.chorus.trim() : (existing.chorus ?? ''),
        imagePosition:
          input.imagePosition !== undefined
            ? normalizeImagePosition(input.imagePosition)
            : existing.imagePosition,
        pictureIds:
          input.pictureIds !== undefined
            ? normalizePictureIds(input.pictureIds)
            : existing.pictureIds,
        wordsPerSlide:
          input.wordsPerSlide !== undefined
            ? normalizeWordsPerSlide(input.wordsPerSlide)
            : existing.wordsPerSlide,
        archived: input.archived !== undefined ? Boolean(input.archived) : existing.archived,
        updatedAt: new Date().toISOString(),
      };
      db.songs[idx] = updated;
      await this.writeDb(db);
      return updated;
    });
  }

  async deleteSong(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const db = await this.readDb();
      const before = db.songs.length;
      db.songs = db.songs.filter((s) => s.id !== id);
      if (db.songs.length === before) return false;
      await this.writeDb(db);
      return true;
    });
  }

  async listPictures(): Promise<PictureItem[]> {
    const db = await this.readDb();
    return db.pictures
      .map((p) => ({
        id: p.id,
        title: p.title,
        mimeType: p.mimeType,
        byteSize: p.byteSize,
        url: makePictureUrl(p.id),
        createdAt: p.createdAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createPicture(title: string, mimeType: string, data: Buffer): Promise<PictureItem> {
    return this.enqueue(async () => {
      const db = await this.readDb();
      const id = `pic-${crypto.randomUUID()}`;
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : mimeType === 'image/gif' ? 'gif' : 'jpg';
      const fileName = `${id}.${ext}`;
      const filePath = path.resolve(this.picturesDir, fileName);
      if (!filePath.startsWith(this.picturesDir + path.sep)) {
        throw new Error('Invalid picture path');
      }
      await fs.writeFile(filePath, data);
      const item = {
        id,
        title: title.trim(),
        mimeType,
        byteSize: data.length,
        fileName,
        createdAt: new Date().toISOString(),
      };
      db.pictures.unshift(item);
      await this.writeDb(db);
      return {
        id: item.id,
        title: item.title,
        mimeType: item.mimeType,
        byteSize: item.byteSize,
        url: makePictureUrl(item.id),
        createdAt: item.createdAt,
      };
    });
  }

  async getPictureBinary(id: string): Promise<PictureBinary | null> {
    const db = await this.readDb();
    const pic = db.pictures.find((p) => p.id === id);
    if (!pic) return null;
    const filePath = path.resolve(this.picturesDir, pic.fileName);
    if (!filePath.startsWith(this.picturesDir + path.sep)) {
      return null;
    }
    try {
      const data = await fs.readFile(filePath);
      return { mimeType: pic.mimeType, data };
    } catch {
      return null;
    }
  }

  async deletePicture(id: string): Promise<boolean> {
    return this.enqueue(async () => {
      const db = await this.readDb();
      const pic = db.pictures.find((p) => p.id === id);
      if (!pic) return false;
      db.pictures = db.pictures.filter((p) => p.id !== id);
      db.songs = db.songs.map((s) => ({
        ...s,
        pictureIds: s.pictureIds.filter((pid) => pid !== id),
      }));
      const filePath = path.resolve(this.picturesDir, pic.fileName);
      if (filePath.startsWith(this.picturesDir + path.sep)) {
        await fs.unlink(filePath).catch(() => {});
      }
      await this.writeDb(db);
      return true;
    });
  }
}

export function createStorage(): StorageAdapter {
  const hasPostgres = Boolean(process.env.DATABASE_URL || process.env.PGHOST);
  if (hasPostgres) {
    return new PostgresStorage();
  }
  return new LocalFileStorage();
}
