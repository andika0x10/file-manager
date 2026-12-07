import React, { useEffect, useRef, useState } from 'react';
import { getRenameSelectionRange } from '../../shared/format';

interface InlineRenameInputProps {
  initialName: string;
  isDirectory: boolean;
  onCommit: (newName: string) => void;
  onCancel: () => void;
}

export const InlineRenameInput: React.FC<InlineRenameInputProps> = ({
  initialName,
  isDirectory,
  onCommit,
  onCancel,
}) => {
  const [value, setValue] = useState(initialName);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    const [start, end] = getRenameSelectionRange(initialName, isDirectory);
    el.setSelectionRange(start, end);
  }, [initialName, isDirectory]);

  const finish = (commit: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (commit) {
      onCommit(value);
    } else {
      onCancel();
    }
  };

  return (
    <input
      ref={inputRef}
      className="rename-input"
      value={value}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
    />
  );
};
