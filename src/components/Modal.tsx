"use client";

import { useEffect, useRef } from "react";

export default function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      // A close event queued by an earlier unmount (React dev double-mount) can arrive after
      // the dialog has reopened; only treat it as a real close if the dialog is actually closed.
      onClose={() => {
        if (!ref.current?.open) onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto max-h-[92vh] w-[calc(100%-1.5rem)] ${wide ? "max-w-5xl" : "max-w-2xl"} overflow-hidden rounded-2xl border border-line bg-panel p-0 text-text backdrop:bg-black/70`}
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        <button onClick={onClose} className="rounded-md px-2 py-1 text-muted hover:text-text" aria-label="Close">✕</button>
      </div>
      <div className="scroll-thin max-h-[calc(92vh-56px)] overflow-y-auto p-4">{children}</div>
    </dialog>
  );
}
