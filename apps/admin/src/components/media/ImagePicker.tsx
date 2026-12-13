'use client';

// <ImagePicker>: choose a picture from the image library (or upload a new
// one) for any page, section, banner, blog post, store or brand setting.

import { useId, useState, type ReactNode } from 'react';
import type { ImageRef, MediaFolder } from '@tworoutes/shared';
import { Button } from '@tworoutes/ui';
import { Modal } from '../feedback';
import { FormField, TextField, useFieldError } from '../form';
import { MediaLibrary, type Asset } from './MediaLibrary';
import { idOf } from '@/lib/site';

function PickerModal({ open, onClose, onPick, folder, selectedUrl, title }: { open: boolean; onClose: () => void; onPick: (a: Asset) => void; folder?: MediaFolder; selectedUrl?: string; title: string }) {
  return (
    <Modal open={open} onClose={onClose} title={title} description="Tap a picture to use it, or upload a new one." size="xl">
      {open && <MediaLibrary mode="pick" defaultFolder={folder} selectedUrl={selectedUrl} onPick={onPick} />}
    </Modal>
  );
}

function Preview({ url, alt, onChoose, onRemove, required, label }: { url?: string; alt?: string; onChoose: () => void; onRemove: () => void; required: boolean; label: string }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {url ? (
        <span className="flex h-28 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-[repeating-conic-gradient(#f3f4f6_0_25%,#fff_0_50%)] bg-[length:16px_16px] sm:w-44">
          <img src={url} alt={alt ?? ''} className="max-h-full max-w-full object-contain" />
        </span>
      ) : (
        <button type="button" onClick={onChoose} className="flex h-28 w-full shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-surface text-sm text-ink-mute hover:border-teal hover:text-teal sm:w-44">
          <span aria-hidden="true" className="text-2xl">
            +
          </span>
          No image yet
        </button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onChoose} aria-label={`${url ? 'Replace' : 'Choose'} ${label}`}>
          {url ? 'Replace' : 'Choose image'}
        </Button>
        {url && !required && (
          <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={onRemove} aria-label={`Remove ${label}`}>
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}

/** Picks an ImageRef ({ url, alt, width, height, mediaId }). */
export function ImagePicker({
  label,
  help,
  value,
  onChange,
  folder,
  required = false,
  path,
}: {
  label: string;
  help?: ReactNode;
  value: ImageRef | undefined;
  onChange: (v: ImageRef | undefined) => void;
  folder?: MediaFolder;
  required?: boolean;
  path?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const error = useFieldError(path);
  const altError = useFieldError(path ? `${path}.alt` : undefined);
  const urlError = useFieldError(path ? `${path}.url` : undefined);
  const hasImage = Boolean(value?.url);
  const shownError = !hasImage && (error || urlError) ? 'Please choose an image' : error && !altError ? error : undefined;
  return (
    <FormField label={label} help={help} error={shownError} htmlFor={id} required={required}>
      <div id={id} className="space-y-3 rounded-xl border border-line p-3">
        <Preview url={value?.url || undefined} alt={value?.alt} onChoose={() => setOpen(true)} onRemove={() => onChange(undefined)} required={required} label={label} />
        {value && hasImage && (
          <TextField
            label="Picture description (alt text)"
            help="Describe what is in the picture. Read aloud to blind visitors and used by Google."
            value={value.alt}
            onChange={(alt) => onChange({ ...value, alt })}
            path={path ? `${path}.alt` : undefined}
            max={160}
            counter
            required
          />
        )}
      </div>
      <PickerModal
        open={open}
        onClose={() => setOpen(false)}
        folder={folder}
        selectedUrl={value?.url}
        title={`Choose: ${label}`}
        onPick={(a) => {
          onChange({ url: a.url, alt: a.alt || value?.alt || '', width: a.width, height: a.height, mediaId: idOf(a) || undefined });
          setOpen(false);
        }}
      />
    </FormField>
  );
}

/** Same picker for fields that store only a URL string (banners, blog cover, store logo, favicon, social image). */
export function ImageUrlPicker({
  label,
  help,
  value,
  onChange,
  folder,
  required = false,
  error: errorProp,
  path,
  onPickAsset,
}: {
  label: string;
  help?: ReactNode;
  value: string | undefined;
  onChange: (url: string | undefined) => void;
  folder?: MediaFolder;
  required?: boolean;
  error?: string;
  path?: string;
  /** Receives the chosen asset too (e.g. to copy its alt text). */
  onPickAsset?: (a: Asset) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ctxError = useFieldError(path);
  const error = errorProp ?? ctxError;
  return (
    <FormField label={label} help={help} error={error} htmlFor={id} required={required}>
      <div id={id} className="rounded-xl border border-line p-3">
        <Preview url={value} onChoose={() => setOpen(true)} onRemove={() => onChange(undefined)} required={required} label={label} />
      </div>
      <PickerModal
        open={open}
        onClose={() => setOpen(false)}
        folder={folder}
        selectedUrl={value}
        title={`Choose: ${label}`}
        onPick={(a) => {
          onChange(a.url);
          onPickAsset?.(a);
          setOpen(false);
        }}
      />
    </FormField>
  );
}
