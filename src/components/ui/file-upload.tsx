'use client';

import { FileText, UploadCloud, X } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';
import { useFieldControl } from './field';
import { IconButton } from './button';

export interface FileUploadProps {
  /** Accepted extensions, matching the server's upload policy, e.g. ['.pdf', '.jpg', '.png']. */
  accept: readonly string[];
  maxBytes: number;
  value: File | null;
  onValueChange: (file: File | null) => void;
  /** Called with a person-readable message when a chosen file is rejected before upload. */
  onReject?: (message: string) => void;
  disabled?: boolean;
  id?: string;
  className?: string;
}

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Pick or drop one file. Checks type and size in the browser for quick feedback; the API re-checks
 * everything (allow-list, magic bytes, size), so these checks are a convenience, not the control.
 */
export function FileUpload({
  accept,
  maxBytes,
  value,
  onValueChange,
  onReject,
  disabled,
  id,
  className,
}: FileUploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const control = useFieldControl({ id });
  const types = accept.map((a) => a.replace('.', '').toUpperCase()).join(', ');

  function choose(file: File | undefined) {
    if (!file) return;
    const extension = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`;
    if (!accept.includes(extension)) {
      onReject?.(`Choose a ${types} file.`);
      return;
    }
    if (file.size > maxBytes) {
      onReject?.(`The file is ${sizeLabel(file.size)}. The limit is ${sizeLabel(maxBytes)}.`);
      return;
    }
    if (file.size === 0) {
      onReject?.('The file is empty.');
      return;
    }
    onValueChange(file);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) choose(event.dataTransfer.files[0]);
  }

  if (value) {
    return (
      <div
        className={cn(
          'border-line bg-paper flex items-center gap-3 rounded-md border p-3',
          className
        )}
      >
        <FileText className="text-crimson size-6 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-ink truncate font-semibold">{value.name}</p>
          <p className="text-body-s text-ink-3">{sizeLabel(value.size)}</p>
        </div>
        <IconButton
          label={`Remove ${value.name}`}
          icon={<X />}
          variant="tertiary"
          disabled={disabled}
          onClick={() => {
            onValueChange(null);
            if (input.current) input.current.value = '';
          }}
        />
      </div>
    );
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        'border-line-strong bg-paper flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed px-4 py-8 text-center',
        'hover:border-crimson hover:bg-crimson-soft/40 has-[:focus-visible]:border-crimson transition-colors',
        dragging && 'border-crimson bg-crimson-soft/60',
        disabled && 'pointer-events-none opacity-50',
        className
      )}
    >
      <UploadCloud className="text-crimson size-8" aria-hidden="true" />
      <span className="text-ink font-semibold">
        Choose a file <span className="text-ink-2 font-normal">or drag it here</span>
      </span>
      <span className="text-body-s text-ink-3">
        {types} · up to {sizeLabel(maxBytes)}
      </span>
      <input
        ref={input}
        type="file"
        className="sr-only"
        accept={accept.join(',')}
        disabled={disabled}
        onChange={(e) => choose(e.target.files?.[0])}
        {...control}
      />
    </label>
  );
}
