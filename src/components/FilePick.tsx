import { useRef, type ReactNode } from 'react';

interface Props {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
  /** Accessible name when the visible content isn't enough. */
  label?: string;
  title?: string;
  role?: 'menuitem';
  children: ReactNode;
}

/**
 * A real button that opens the file picker. A <label> around a hidden input can't be
 * reached with Tab or VoiceOver's "activate", so this keeps file pickers accessible.
 */
export function FilePick({ accept, multiple, onFiles, className, label, title, role, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" role={role} className={className} aria-label={label} title={title} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
