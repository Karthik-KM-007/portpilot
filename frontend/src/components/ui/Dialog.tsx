import React, { useEffect, useId, useRef } from 'react';
import { Button } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  /** Buttons. Leave out for a notice with one "Close" button. */
  actions?: React.ReactNode;
}

export const Dialog: React.FC<DialogProps> = ({ open, onClose, title, description, children, actions }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="p-7">
        <h2 id={titleId} className="hull text-2xl leading-8">
          {title}
        </h2>
        {description && <p className="mt-1.5 text-ink-2">{description}</p>}
        {children && <div className="mt-5">{children}</div>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">{actions ?? <Button onClick={onClose}>Close</Button>}</div>
      </div>
    </dialog>
  );
};
