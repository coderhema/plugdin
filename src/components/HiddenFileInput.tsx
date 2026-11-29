import type { ChangeEvent, Ref } from 'react';
import { ACCEPT_ATTR } from '../services/knowledge/ingest';

interface HiddenFileInputProps {
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  accept?: string;
  label: string;
  disabled?: boolean;
  onFiles: (files: FileList | null) => void;
}

/**
 * A 1×1 opacity-0 file input, meant to be hooked up with htmlFor on a label.
 * Avoids Tailwind `sr-only` clipping, which on some Android Chrome builds
 * (including Samsung Internet / Samsung Chrome) swallows the file picker.
 * The value is cleared after each change so the same file can be chosen again.
 */
export function HiddenFileInput({
  id,
  inputRef,
  accept = ACCEPT_ATTR,
  label,
  disabled,
  onFiles,
}: HiddenFileInputProps) {
  return (
    <input
      id={id}
      ref={inputRef}
      type="file"
      multiple
      accept={accept}
      disabled={disabled}
      aria-label={label}
      className="plugdin-file-input"
      onChange={(e: ChangeEvent<HTMLInputElement>) => {
        onFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );
}
