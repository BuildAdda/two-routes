'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { MediaFolder } from '@tworoutes/shared';
import { Alert, Button, Checkbox, DataTable, Input, Select, Textarea, type Column } from '@tworoutes/ui';
import { api, errorMessage, fieldErrors } from '@tworoutes/ui/api';
import { Drawer, ListState, Toolbar, useList } from './kit';
import { useConfirm, useToast } from './feedback';
import { ImageUrlPicker } from './media/ImagePicker';
import { RichTextEditor } from './RichTextEditor';
import { FIX_FIELDS_MSG, isHttpUrl, validateWith, type SafeParser } from '@/lib/validate';

export type FieldDef =
  | { name: string; label: string; type: 'text' | 'number' | 'url' | 'datetime'; required?: boolean; hint?: string; full?: boolean }
  | { name: string; label: string; type: 'textarea'; rows?: number; required?: boolean; hint?: string }
  | { name: string; label: string; type: 'html'; required?: boolean; hint?: string }
  | { name: string; label: string; type: 'checkbox'; hint?: string }
  | { name: string; label: string; type: 'select'; options: { value: string; label: string }[]; required?: boolean; hint?: string }
  | { name: string; label: string; type: 'tags'; hint?: string }
  | { name: string; label: string; type: 'image'; folder?: MediaFolder; required?: boolean; hint?: string; altField?: string };

type Row = Record<string, unknown> & { _id: string };

function getPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[key] : undefined), obj);
}
function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split('.');
  let cur = obj;
  for (const key of keys.slice(0, -1)) {
    cur[key] = (cur[key] as Record<string, unknown>) ?? {};
    cur = cur[key] as Record<string, unknown>;
  }
  const last = keys[keys.length - 1];
  if (last) cur[last] = value;
}
const capitalise = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const rootKey = (name: string) => name.split('.')[0] ?? name;

const toLocal = (v: unknown) => {
  if (typeof v !== 'string' || !v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  // datetime-local wants local time without zone.
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Image picker that writes its URL into a hidden form input (keeps CrudManager's FormData flow). */
function PickerField({ field, initial, error, onAlt, onDirty }: { field: Extract<FieldDef, { type: 'image' }>; initial: string; error?: string; onAlt?: (alt: string) => void; onDirty: () => void }) {
  const [url, setUrl] = useState<string | undefined>(initial || undefined);
  return (
    <div className="sm:col-span-2">
      <ImageUrlPicker
        label={field.label}
        help={field.hint}
        value={url}
        required={field.required}
        folder={field.folder}
        error={error}
        onChange={(u) => {
          setUrl(u);
          onDirty();
        }}
        onPickAsset={(a) => onAlt?.(a.alt)}
      />
      <input type="hidden" name={field.name} value={url ?? ''} />
    </div>
  );
}

function HtmlField({ field, initial, error, onDirty }: { field: Extract<FieldDef, { type: 'html' }>; initial: string; error?: string; onDirty: () => void }) {
  const [html, setHtml] = useState(initial);
  return (
    <div className="sm:col-span-2">
      <RichTextEditor
        label={field.label}
        help={error ?? field.hint ?? 'Use the toolbar for headings, bold, lists and links.'}
        value={html}
        onChange={(h) => {
          setHtml(h);
          onDirty();
        }}
      />
      <input type="hidden" name={field.name} value={html} />
    </div>
  );
}

/** Generic list + create/edit drawer for admin-managed content (blog, FAQs, stores, banners, templates…). */
export function CrudManager({
  endpoint,
  entity,
  columns,
  fields,
  defaults = {},
  extraActions,
  schema,
}: {
  endpoint: string;
  entity: string;
  columns: Column<Row>[];
  fields: FieldDef[];
  defaults?: Record<string, unknown>;
  extraActions?: ReactNode;
  /** Shared zod schema the API validates this entity with; checked before sending. */
  schema?: SafeParser;
}) {
  const list = useList<Row>(endpoint);
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [altValues, setAltValues] = useState<Record<string, string>>({});
  const submitting = useRef(false);

  const current: Record<string, unknown> = editing === 'new' ? defaults : (editing ?? {});
  const open = (row: Row | 'new') => {
    setEditing(row);
    setDirty(false);
    setError(null);
    setErrors({});
    setAltValues({});
  };
  const close = async () => {
    if (dirty && !(await confirm({ title: 'Close without saving?', message: 'Your changes will be lost.', confirmLabel: 'Close without saving' }))) return;
    setEditing(null);
    setDirty(false);
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current || !editing) return;
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {};
    const local: Record<string, string> = {};
    for (const f of fields) {
      const raw = fd.get(f.name);
      const text = typeof raw === 'string' ? raw : '';
      let value: unknown;
      if (f.type === 'checkbox') value = raw === 'on';
      else if (f.type === 'number') {
        const t = text.trim();
        value = t === '' ? undefined : Number(t);
        if (typeof value === 'number' && !Number.isFinite(value)) local[f.name] = 'Please enter a number';
      } else if (f.type === 'tags') value = text.split(',').map((t) => t.trim()).filter(Boolean);
      else if (f.type === 'datetime') {
        const d = text ? new Date(text) : null;
        // An unparsable date used to throw a RangeError here and silently kill the save.
        if (d && Number.isNaN(d.getTime())) local[f.name] = 'Please pick a valid date and time';
        value = d && !Number.isNaN(d.getTime()) ? d.toISOString() : undefined;
      } else if (f.type === 'html') value = raw === null ? undefined : text;
      else value = raw === null ? undefined : text.trim();
      if (value !== undefined) setPath(body, f.name, value);

      if (local[f.name]) continue;
      const required = 'required' in f && f.required;
      if (required && (value === undefined || value === '' || (Array.isArray(value) && value.length === 0))) {
        local[f.name] = f.type === 'image' ? 'Please choose an image' : f.type === 'select' ? 'Please choose an option' : 'Please fill this in';
      } else if (f.type === 'url' && typeof value === 'string' && value && !isHttpUrl(value)) {
        local[f.name] = 'Please enter a full web address starting with https://';
      }
    }
    const start = getPath(body, 'startAt');
    const end = getPath(body, 'endAt');
    if (typeof start === 'string' && typeof end === 'string' && !local.endAt && new Date(end) <= new Date(start)) local.endAt = 'The end must be after the start';

    const found = Object.keys(local).length > 0 ? local : schema ? validateWith(schema, body) : null;
    if (found) {
      setErrors(found);
      setError(found._form ?? FIX_FIELDS_MSG);
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError(null);
    setErrors({});
    try {
      if (editing === 'new') await api(endpoint, { body });
      else await api(`${endpoint}/${editing._id}`, { method: 'PUT', body });
      toast.success(`${capitalise(entity)} saved`);
      setEditing(null);
      setDirty(false);
      list.reload();
    } catch (err) {
      console.error(`[admin] save ${entity} failed`, { endpoint }, err);
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function remove(row: Row) {
    const name = String(row.title ?? row.name ?? row.question ?? row.key ?? `this ${entity}`);
    const ok = await confirm({ title: `Delete ${entity}?`, message: `“${name}” will be deleted. This cannot be undone.`, confirmLabel: `Delete ${entity}` });
    if (!ok) return;
    try {
      await api(`${endpoint}/${row._id}`, { method: 'DELETE' });
      toast.success(`${capitalise(entity)} deleted`);
      list.reload();
    } catch (err) {
      console.error(`[admin] delete ${entity} failed`, { endpoint, id: row._id }, err);
      toast.error(errorMessage(err));
    }
  }

  const allColumns: Column<Row>[] = [
    ...columns,
    {
      key: '_actions',
      label: '',
      className: 'text-right',
      render: (row) => (
        <span className="inline-flex gap-1">
          <button type="button" className="h-11 rounded-lg px-3 text-sm font-semibold text-teal hover:bg-teal-50" onClick={(e) => (e.stopPropagation(), open(row))}>
            Edit
          </button>
          <button type="button" className="h-11 rounded-lg px-3 text-sm font-semibold text-red-600 hover:bg-red-50" onClick={(e) => (e.stopPropagation(), void remove(row))}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  const markDirty = () => setDirty(true);

  return (
    <>
      <Toolbar
        onSearch={list.setQ}
        placeholder={`Search ${entity}s`}
        actions={
          <>
            {extraActions}
            <Button onClick={() => open('new')}>+ New {entity}</Button>
          </>
        }
      />
      <ListState list={list}>{(items) => <DataTable rows={items} columns={allColumns} empty={`No ${entity}s yet`} />}</ListState>

      <Drawer title={editing === 'new' ? `New ${entity}` : `Edit ${entity}`} open={editing !== null} onClose={() => void close()} wide>
        <form key={editing === 'new' ? 'new' : (editing?._id ?? 'x')} onSubmit={onSubmit} onInput={markDirty} noValidate className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => {
            const value = getPath(current, f.name);
            const err = errors[f.name] ?? errors[rootKey(f.name)];
            switch (f.type) {
              case 'checkbox':
                return (
                  <div key={f.name} className="sm:col-span-2">
                    <Checkbox name={f.name} label={f.label} defaultChecked={Boolean(value)} onChange={markDirty} />
                    {f.hint && <p className="ml-8 mt-1 text-sm text-ink-mute">{f.hint}</p>}
                  </div>
                );
              case 'textarea':
                return <Textarea key={f.name} name={f.name} label={f.label} rows={f.rows ?? 4} defaultValue={String(value ?? '')} hint={f.hint} error={err} required={f.required} className="sm:col-span-2" />;
              case 'html':
                return <HtmlField key={f.name} field={f} initial={String(value ?? '')} error={err} onDirty={markDirty} />;
              case 'select':
                return <Select key={f.name} name={f.name} label={f.label} options={f.options} defaultValue={String(value ?? f.options[0]?.value ?? '')} hint={f.hint} error={err} onChange={markDirty} />;
              case 'tags':
                return <Input key={f.name} name={f.name} label={f.label} defaultValue={Array.isArray(value) ? value.join(', ') : ''} hint={f.hint ?? 'Separate with commas'} error={err} className="sm:col-span-2" />;
              case 'image': {
                const altField = f.altField;
                return (
                  <PickerField
                    key={f.name}
                    field={f}
                    initial={String(value ?? '')}
                    error={err}
                    onDirty={markDirty}
                    onAlt={
                      altField
                        ? (alt) => {
                            const input = document.querySelector<HTMLInputElement>(`form input[name="${altField}"]`);
                            if (input && !input.value && alt) {
                              input.value = alt;
                              setAltValues((v) => ({ ...v, [altField]: alt }));
                            }
                          }
                        : undefined
                    }
                  />
                );
              }
              case 'datetime':
                return <Input key={f.name} name={f.name} label={f.label} type="datetime-local" defaultValue={toLocal(value)} hint={f.hint} error={err} />;
              default:
                return (
                  <Input
                    key={f.name + (altValues[f.name] ?? '')}
                    name={f.name}
                    label={f.label}
                    type={f.type}
                    defaultValue={altValues[f.name] ?? (value === undefined || value === null ? '' : String(value))}
                    required={f.required}
                    hint={f.hint}
                    error={err}
                    className={f.full ? 'sm:col-span-2' : undefined}
                  />
                );
            }
          })}
          {error && (
            <div className="sm:col-span-2">
              <Alert tone="error">{error}</Alert>
            </div>
          )}
          <div className="sticky bottom-0 -mx-5 flex gap-2 border-t border-line bg-white px-5 py-3 sm:col-span-2">
            <Button type="submit" loading={saving}>
              Save
            </Button>
            <Button variant="ghost" onClick={() => void close()}>
              Cancel
            </Button>
          </div>
        </form>
      </Drawer>
    </>
  );
}
