import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { AlignCenter, AlignLeft, AlignRight, ImageOff, type LucideIcon } from 'lucide-react';
import { Spinner } from '../../components/ui';
import { useSignedUrl } from './hooks';

/**
 * Image inside the description that points at a card attachment (`<img data-attachment-id>`).
 * The HTML never holds a URL or the image bytes: the file lives in storage as a normal
 * attachment, and this view asks the API for a short-lived signed URL each time it renders
 * (so access control stays server-side). The server sanitizer only keeps the id attribute.
 */
export const ATTACHMENT_ID_PATTERN = /^[a-z0-9]{20,32}$/i;

export const AttachmentImage = Node.create({
  name: 'attachmentImage',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      attachmentId: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-attachment-id'),
        renderHTML: (attrs) => ({ 'data-attachment-id': attrs.attachmentId as string }),
      },
      align: {
        default: 'left',
        parseHTML: (el) => {
          const v = el.getAttribute('data-align');
          return v === 'center' || v === 'right' ? v : 'left';
        },
        renderHTML: (attrs) => ({ 'data-align': attrs.align as string }),
      },
      alt: {
        default: 'Gambar',
        parseHTML: (el) => el.getAttribute('alt') ?? 'Gambar',
        renderHTML: (attrs) => ({ alt: attrs.alt as string }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'img[data-attachment-id]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AttachmentImageView);
  },
});

type Align = 'left' | 'center' | 'right';
const ALIGNS: { value: Align; label: string; icon: LucideIcon }[] = [
  { value: 'left', label: 'Rata kiri', icon: AlignLeft },
  { value: 'center', label: 'Tengah', icon: AlignCenter },
  { value: 'right', label: 'Rata kanan', icon: AlignRight },
];

function AttachmentImageView({ node, selected, editor, updateAttributes }: NodeViewProps) {
  const align: Align = node.attrs.align === 'center' || node.attrs.align === 'right' ? node.attrs.align : 'left';
  const id = String(node.attrs.attachmentId ?? '');
  const valid = ATTACHMENT_ID_PATTERN.test(id);
  const signed = useSignedUrl(id, 'inline', valid);
  const alt = String(node.attrs.alt ?? 'Gambar');

  return (
    <NodeViewWrapper
      className={`my-2 flex ${align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : 'justify-start'}`}
      data-drag-handle
    >
      {signed.data ? (
        (() => {
          const img = (
            <img
              src={signed.data.url}
              alt={alt}
              draggable={false}
              className={`max-h-[480px] max-w-full rounded-xl border bg-canvas object-contain ${selected ? 'border-brand ring-2 ring-line-focus' : 'border-line'}`}
            />
          );
          // While editing, a click selects the image (so Backspace removes it); read-only opens it full size.
          return editor.isEditable ? (
            <span className="relative inline-block max-w-full" contentEditable={false}>
              {img}
              {selected && (
                <span
                  className="absolute left-1/2 top-2 z-10 flex -translate-x-1/2 gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-card-hover"
                  role="toolbar"
                  aria-label="Posisi gambar"
                >
                  {ALIGNS.map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={align === value}
                      // Keep the node selected (and the editor focused) while choosing.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => updateAttributes({ align: value })}
                      className={`rounded-md p-1.5 transition-colors hover:bg-canvas-deep ${align === value ? 'bg-brand-subtle text-brand' : 'text-ink-muted'}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </span>
              )}
            </span>
          ) : (
            <a href={signed.data.url} target="_blank" rel="noopener noreferrer" contentEditable={false}>
              {img}
            </a>
          );
        })()
      ) : signed.isError || !valid ? (
        <div className="inline-flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2 text-caption text-ink-subtle" contentEditable={false}>
          <ImageOff className="h-4 w-4" /> Gambar tidak tersedia
        </div>
      ) : (
        <div className="flex h-24 w-48 items-center justify-center rounded-xl border border-line bg-canvas" contentEditable={false}>
          <Spinner className="h-5 w-5 text-brand" />
        </div>
      )}
    </NodeViewWrapper>
  );
}
