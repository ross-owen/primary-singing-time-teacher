import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Upload } from 'lucide-react';
import { uploadPicture, uploadPictureFromUrl } from '../api.ts';
import type { PictureItem } from '../types.ts';

interface PictureUploadWidgetProps {
  onUploaded: (picture: PictureItem) => void;
  compact?: boolean;
}

type InputMode = 'file' | 'url';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export const PictureUploadWidget: React.FC<PictureUploadWidgetProps> = ({
  onUploaded,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<InputMode>('file');
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (file: File | undefined) => {
    setError(null);
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Please choose a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedFile(file);
        setPreviewUrl(reader.result);
        if (!title.trim()) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          setTitle(cleanName.slice(0, 80));
        }
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveFile = async () => {
    if (!previewUrl || !selectedFile || uploading) return;

    setUploading(true);
    setError(null);
    try {
      const saved = await uploadPicture(title.trim() || 'Uploaded Picture', previewUrl);
      onUploaded(saved);
      setTitle('');
      setSelectedFile(null);
      setPreviewUrl(null);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload picture.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveUrl = async () => {
    if (uploading) return;
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      setError('Please paste an image URL.');
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const saved = await uploadPictureFromUrl(title.trim(), trimmed);
      onUploaded(saved);
      setTitle('');
      setImageUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import image from URL.');
    } finally {
      setUploading(false);
    }
  };

  const handleCancelFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setTitle('');
    setError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const switchMode = (next: InputMode) => {
    setMode(next);
    setError(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">Add Picture to Library</span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => switchMode('file')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'file'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => switchMode('url')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'url'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            From URL
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleFileSelect(e.target.files?.[0])}
      />

      {mode === 'url' ? (
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-700">
            Image URL
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  void handleSaveUrl();
                }
              }}
              placeholder="https://example.com/picture.jpg"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
            />
          </label>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="block flex-1 text-xs font-medium text-slate-700">
              Picture Title (Optional)
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleSaveUrl();
                  }
                }}
                maxLength={120}
                placeholder="e.g., Jesus and the Children"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => void handleSaveUrl()}
              disabled={uploading}
              className="rounded-lg bg-[#0284C7] px-4 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {uploading ? 'Saving...' : 'Save from URL'}
            </button>
          </div>
        </div>
      ) : !previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-lg border border-dashed text-center transition-colors ${
            compact ? 'px-4 py-3.5' : 'px-6 py-6'
          } ${
            isDragging
              ? 'border-[#0284C7] bg-sky-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
          }`}
        >
          <ImagePlus className="mb-1.5 h-5 w-5 text-[#0284C7]" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-800">
            Drop an image or choose a file
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            PNG, JPG, WebP, or GIF up to 5 MB · Saved in database
          </p>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Choose Image
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <img
              src={previewUrl}
              alt="Selected upload preview"
              className="h-20 w-28 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Picture Title
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      void handleSaveFile();
                    }
                  }}
                  maxLength={120}
                  placeholder="e.g., Jesus Teaching Children"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0284C7] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelFile}
              disabled={uploading}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSaveFile()}
              disabled={uploading}
              className="rounded-lg bg-[#0284C7] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#0369A1] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {uploading ? 'Saving...' : 'Save to Library'}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
};
