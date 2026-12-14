'use client';

import type { FormEventHandler, ReactNode } from 'react';
import { useFormReady } from '@/hooks/useFormReady';

export function HydratedForm({ children, onSubmit, className }: {
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  className: string;
}) {
  const ready = useFormReady();

  return (
    <form onSubmit={onSubmit} aria-busy={!ready}>
      <fieldset disabled={!ready} className={`min-w-0 ${className}`}>
        {children}
      </fieldset>
    </form>
  );
}
