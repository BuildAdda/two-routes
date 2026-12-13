'use client';

// Section builder: ordered list of page sections with drag / up-down reorder,
// show-hide, duplicate, delete and an "Add section" dialog.

import { useMemo, useState, type ReactNode } from 'react';
import { BLOCK_TYPES, type Block, type BlockType } from '@tworoutes/shared';
import { Button, cn } from '@tworoutes/ui';
import { Modal, useConfirm } from '../feedback';
import { ErrorScope, IconButton, Icons, SortableList, arrayMove, useHasErrors } from '../form';
import { AnchorField, BlockFields } from './BlockFields';
import { BLOCK_META, BlockIcon, blockMeta, blockSummary, newBlock } from './catalog';
import { shortId } from '@/lib/site';

function AddSectionDialog({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (t: BlockType) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Add a section" description="Choose what kind of section to add. You can change its text right after." size="xl">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BLOCK_TYPES.map((t) => (
          <li key={t}>
            <button
              type="button"
              onClick={() => onAdd(t)}
              className="flex h-full w-full items-start gap-3 rounded-xl border border-line bg-white p-4 text-left transition hover:border-teal hover:bg-teal-50 focus-visible:ring-4"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy">
                <BlockIcon type={t} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-navy">{BLOCK_META[t].name}</span>
                <span className="mt-0.5 block text-sm text-ink-mute">{BLOCK_META[t].description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function SectionCard({
  block,
  index,
  count,
  handle,
  dragging,
  open: openProp,
  onToggleOpen,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: {
  block: Block;
  index: number;
  count: number;
  handle: ReactNode;
  dragging: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onChange: (b: Block) => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const hasErrors = useHasErrors(`blocks.${index}`);
  const open = openProp || hasErrors;
  const meta = blockMeta(block.type);
  const summary = blockSummary(block);
  const bodyId = `section-${block.id}`;
  return (
    <div className={cn('rounded-2xl border bg-white shadow-card', dragging && 'shadow-pop', hasErrors ? 'border-red-300' : 'border-line', !block.visible && 'opacity-75')}>
      <div className="flex items-center gap-1 px-1.5 py-1">
        {handle}
        <button type="button" onClick={onToggleOpen} aria-expanded={open} aria-controls={bodyId} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left hover:bg-surface">
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-50 sm:flex text-navy">
            <BlockIcon type={block.type} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold text-navy">
              {index + 1}. {meta.name}
              {!block.visible && <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-sm font-medium text-ink-mute">Hidden</span>}
              {hasErrors && <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-sm font-medium text-red-700">Needs fixing</span>}
            </span>
            {summary && <span className="block truncate text-sm text-ink-mute">{summary}</span>}
          </span>
          <span className={cn('shrink-0 text-ink-mute transition', open && 'rotate-90')}>{Icons.chevron}</span>
        </button>
        <div className="hidden items-center sm:flex">
          <IconButton label={block.visible ? 'Hide this section on the website' : 'Show this section on the website'} onClick={() => onChange({ ...block, visible: !block.visible })}>
            {block.visible ? Icons.eye : Icons.eyeOff}
          </IconButton>
          <IconButton label="Move up" onClick={() => onMove(index - 1)} disabled={index === 0}>
            {Icons.up}
          </IconButton>
          <IconButton label="Move down" onClick={() => onMove(index + 1)} disabled={index === count - 1}>
            {Icons.down}
          </IconButton>
          <IconButton label="Duplicate section" onClick={onDuplicate}>
            {Icons.copy}
          </IconButton>
          <IconButton label="Delete section" tone="danger" onClick={onDelete}>
            {Icons.trash}
          </IconButton>
        </div>
      </div>
      {/* Phone: actions on their own row so every button stays 44px. */}
      <div className="flex items-center justify-between border-t border-line px-1.5 sm:hidden">
        <IconButton label={block.visible ? 'Hide this section on the website' : 'Show this section on the website'} onClick={() => onChange({ ...block, visible: !block.visible })}>
          {block.visible ? Icons.eye : Icons.eyeOff}
        </IconButton>
        <IconButton label="Move up" onClick={() => onMove(index - 1)} disabled={index === 0}>
          {Icons.up}
        </IconButton>
        <IconButton label="Move down" onClick={() => onMove(index + 1)} disabled={index === count - 1}>
          {Icons.down}
        </IconButton>
        <IconButton label="Duplicate section" onClick={onDuplicate}>
          {Icons.copy}
        </IconButton>
        <IconButton label="Delete section" tone="danger" onClick={onDelete}>
          {Icons.trash}
        </IconButton>
      </div>
      {open && (
        <div id={bodyId} className="space-y-5 border-t border-line p-4 sm:p-5">
          <p className="text-sm text-ink-mute">{meta.description}</p>
          <ErrorScope path={`blocks.${index}`}>
            <BlockFields block={block} onChange={onChange} />
            <details className="rounded-xl border border-line px-3 py-2">
              <summary className="min-h-11 cursor-pointer py-2.5 text-[15px] font-medium text-navy">More options</summary>
              <div className="pb-2 pt-2">
                <AnchorField value={block.anchor} onChange={(anchor) => onChange({ ...block, anchor: anchor || undefined })} />
              </div>
            </details>
          </ErrorScope>
        </div>
      )}
    </div>
  );
}

export function SectionBuilder({ blocks, onChange }: { blocks: Block[]; onChange: (b: Block[]) => void }) {
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpenIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= blocks.length) return;
    onChange(arrayMove(blocks, from, to));
  };
  const add = (t: BlockType) => {
    const b = newBlock(t);
    onChange([...blocks, b]);
    setOpenIds((s) => new Set(s).add(b.id));
    setAdding(false);
    window.setTimeout(() => document.getElementById(`section-${b.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const ids = useMemo(() => blocks.map((b) => b.id), [blocks]);
  const duplicate = (i: number) => {
    const source = blocks[i];
    if (!source) return;
    const copy = { ...(JSON.parse(JSON.stringify(source)) as Block), id: shortId() };
    const next = [...blocks];
    next.splice(i + 1, 0, copy);
    onChange(next);
  };
  const remove = async (i: number) => {
    const b = blocks[i];
    if (!b) return;
    const ok = await confirm({ title: 'Delete this section?', message: `“${blockMeta(b.type).name}${blockSummary(b) ? ` – ${blockSummary(b)}` : ''}” will be removed from the page when you save.`, confirmLabel: 'Delete section' });
    if (ok) onChange(blocks.filter((_, j) => j !== i));
  };

  return (
    <div className="space-y-3">
      {blocks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center">
          <p className="font-semibold text-navy">This page has no sections yet</p>
          <p className="mt-1 text-[15px] text-ink-mute">Add a hero banner, some text or a list of steps to get started.</p>
        </div>
      ) : (
        <SortableList
          ids={ids}
          onMove={move}
          renderItem={(i, handle, dragging) => {
            const block = blocks[i];
            if (!block) return null;
            return (
            <SectionCard
              block={block}
              index={i}
              count={blocks.length}
              handle={handle}
              dragging={dragging}
              open={openIds.has(block.id)}
              onToggleOpen={() => toggle(block.id)}
              onChange={(b) => onChange(blocks.map((x, j) => (j === i ? b : x)))}
              onMove={(to) => move(i, to)}
              onDuplicate={() => duplicate(i)}
              onDelete={() => void remove(i)}
            />
            );
          }}
        />
      )}
      <Button variant="secondary" block onClick={() => setAdding(true)} disabled={blocks.length >= 40}>
        + Add section
      </Button>
      {blocks.length >= 40 && <p className="text-sm text-ink-mute">A page can have up to 40 sections.</p>}
      <AddSectionDialog open={adding} onClose={() => setAdding(false)} onAdd={add} />
    </div>
  );
}
