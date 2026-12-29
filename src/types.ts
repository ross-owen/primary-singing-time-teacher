export type ImagePosition = 'left' | 'right' | 'alternate';

export interface Song {
  id: string;
  title: string;
  subtitle: string;
  lyrics: string;
  chorus: string;
  imagePosition: ImagePosition;
  pictureIds: string[];
  wordsPerSlide: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSongInput {
  title: string;
  subtitle?: string;
  lyrics: string;
  chorus?: string;
  imagePosition?: ImagePosition;
  pictureIds?: string[];
  wordsPerSlide?: number;
}

export interface UpdateSongInput {
  title?: string;
  subtitle?: string;
  lyrics?: string;
  chorus?: string;
  imagePosition?: ImagePosition;
  pictureIds?: string[];
  wordsPerSlide?: number;
  archived?: boolean;
}

export interface PictureItem {
  id: string;
  title: string;
  mimeType: string;
  byteSize: number;
  url: string;
  createdAt: string;
}
