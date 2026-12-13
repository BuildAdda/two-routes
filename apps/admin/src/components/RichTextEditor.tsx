'use client';

// Simple "Word page" editor built on TipTap. Small toolbar only:
// Heading, Bold, Italic, Bullet list, Numbered list, Link, Table, Undo/Redo.
// Output is HTML (the API sanitises it again before saving).

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import { cn } from '@tworoutes/ui';
import { HelpText, useFieldError } from './form';

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn('flex h-11 min-w-11 items-center justify-center rounded-lg px-2 text-[15px] disabled:opacity-30', active ? 'bg-navy text-white' : 'text-navy hover:bg-navy-50')}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, allowTable }: { editor: Editor; allowTable: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      link: e.isActive('link'),
      table: e.isActive('table'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      href: (e.getAttributes('link').href as string | undefined) ?? '',
    }),
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('');
  const linkInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (linkOpen) linkInput.current?.focus();
  }, [linkOpen]);

  const applyLink = () => {
    const url = href.trim();
    if (!url) editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else {
      const safe = /^(https?:|mailto:|tel:|\/|#)/.test(url) ? url : `https://${url}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
    }
    setLinkOpen(false);
  };

  const uid = useId();
  const block = s.h2 ? 'h2' : s.h3 ? 'h3' : 'p';
  // Unique ids: a page can have several text editors.
  return (
    <div className="sticky top-14 z-10 border-b border-line bg-white/95 backdrop-blur">
      <div className="flex flex-wrap items-center gap-0.5 p-1" role="toolbar" aria-label="Text formatting">
        <label className="sr-only" htmlFor={`${uid}-block`}>
          Text style
        </label>
        <select
          id={`${uid}-block`}
          value={block}
          onChange={(e) => {
            const v = e.target.value;
            const chain = editor.chain().focus();
            if (v === 'p') chain.setParagraph().run();
            else chain.setHeading({ level: v === 'h2' ? 2 : 3 }).run();
          }}
          className="h-11 rounded-lg border border-line bg-white px-2 text-[15px] text-navy"
        >
          <option value="p">Normal text</option>
          <option value="h2">Heading</option>
          <option value="h3">Sub-heading</option>
        </select>
        <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
        <ToolButton label="Bold" active={s.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
          <b>B</b>
        </ToolButton>
        <ToolButton label="Italic" active={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <i className="font-serif">I</i>
        </ToolButton>
        <ToolButton label="Bullet list" active={s.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 6h11M9 12h11M9 18h11" />
            <circle cx="4" cy="6" r="1" fill="currentColor" />
            <circle cx="4" cy="12" r="1" fill="currentColor" />
            <circle cx="4" cy="18" r="1" fill="currentColor" />
          </svg>
        </ToolButton>
        <ToolButton label="Numbered list" active={s.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M10 6h10M10 12h10M10 18h10" />
            <text x="2" y="8" fontSize="7" fill="currentColor" stroke="none">
              1
            </text>
            <text x="2" y="14" fontSize="7" fill="currentColor" stroke="none">
              2
            </text>
            <text x="2" y="20" fontSize="7" fill="currentColor" stroke="none">
              3
            </text>
          </svg>
        </ToolButton>
        <ToolButton
          label="Link"
          active={s.link}
          onClick={() => {
            setHref(s.href);
            setLinkOpen((o) => !o);
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
          </svg>
        </ToolButton>
        {allowTable && (
          <>
            <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
            {!s.table ? (
              <ToolButton label="Insert table" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
                <span className="text-sm font-medium">Table</span>
              </ToolButton>
            ) : (
              <>
                <ToolButton label="Add row" onClick={() => editor.chain().focus().addRowAfter().run()}>
                  <span className="text-sm">+ Row</span>
                </ToolButton>
                <ToolButton label="Add column" onClick={() => editor.chain().focus().addColumnAfter().run()}>
                  <span className="text-sm">+ Col</span>
                </ToolButton>
                <ToolButton label="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>
                  <span className="text-sm">− Row</span>
                </ToolButton>
                <ToolButton label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>
                  <span className="text-sm text-red-600">Delete table</span>
                </ToolButton>
              </>
            )}
          </>
        )}
        <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
        <ToolButton label="Undo" disabled={!s.canUndo} onClick={() => editor.chain().focus().undo().run()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
          </svg>
        </ToolButton>
        <ToolButton label="Redo" disabled={!s.canRedo} onClick={() => editor.chain().focus().redo().run()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M15 14l5-5-5-5" />
            <path d="M20 9H10a6 6 0 0 0 0 12h3" />
          </svg>
        </ToolButton>
      </div>
      {linkOpen && (
        <div className="flex flex-col gap-2 border-t border-line p-2 sm:flex-row sm:items-center">
          <label className="sr-only" htmlFor={`${uid}-link`}>
            Link address
          </label>
          <input
            id={`${uid}-link`}
            ref={linkInput}
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
              if (e.key === 'Escape') setLinkOpen(false);
            }}
            placeholder="https://… or /contact"
            className="h-11 flex-1 rounded-lg border border-line px-3 text-[15px]"
          />
          <div className="flex gap-2">
            <button type="button" onClick={applyLink} className="h-11 rounded-lg bg-navy px-4 text-[15px] font-semibold text-white">
              Apply
            </button>
            {s.link && (
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().extendMarkRange('link').unsetLink().run();
                  setLinkOpen(false);
                }}
                className="h-11 rounded-lg border border-line px-4 text-[15px] text-red-600"
              >
                Remove link
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function RichTextEditor({
  label,
  help,
  value,
  onChange,
  path,
  allowTable = true,
  minHeight = 320,
  page = false,
}: {
  label: string;
  help?: ReactNode;
  value: string;
  onChange: (html: string) => void;
  path?: string;
  allowTable?: boolean;
  minHeight?: number;
  /** Word-like white "page" look (policies). */
  page?: boolean;
}) {
  const id = useId();
  const error = useFieldError(path);
  const lastEmitted = useRef(value);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        code: false,
        blockquote: false,
        horizontalRule: false,
        strike: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https', HTMLAttributes: { rel: 'noopener noreferrer' } },
      }),
      ...(allowTable ? [TableKit.configure({ table: { resizable: false } })] : []),
    ],
    content: value || '',
    editorProps: {
      attributes: {
        id,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': label,
        class: cn('prose-tr rte-content focus:outline-none', page ? 'px-5 py-6 sm:px-14 sm:py-12' : 'px-4 py-3'),
      },
    },
    onUpdate: ({ editor: e }) => {
      const html = e.isEmpty ? '' : e.getHTML();
      lastEmitted.current = html;
      latestOnChange.current(html);
    },
  });

  // External change (e.g. "Import from Word" or Undo changes) → load into the editor.
  useEffect(() => {
    if (!editor || value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(value || '', { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[15px] font-medium text-ink" onClick={() => editor?.commands.focus()}>
        {label}
      </label>
      <div className={cn('rounded-xl border', error ? 'border-red-400' : 'border-line', page ? 'bg-surface p-2 sm:p-4' : 'bg-white')}>
        {editor && <Toolbar editor={editor} allowTable={allowTable} />}
        <div className={cn(page && 'mx-auto mt-3 max-w-[816px] bg-white shadow-pop')} style={{ minHeight }}>
          {editor ? <EditorContent editor={editor} /> : <p className="px-4 py-3 text-[15px] text-ink-mute">Loading editor…</p>}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      ) : help ? (
        <HelpText>{help}</HelpText>
      ) : null}
    </div>
  );
}
