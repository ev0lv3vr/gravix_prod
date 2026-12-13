'use client';

import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';
import Link from 'next/link';

interface ToolLayoutProps {
  formPanel: ReactNode;
  resultsPanel: ReactNode;
  className?: string;
}

export function ToolLayout({ formPanel, resultsPanel, className }: ToolLayoutProps) {
  return (
    <div className={cn('flex flex-col', className)}>
      <Link href="/calculators" className="flex h-11 lg:h-8 items-center justify-center bg-brand-800/50 text-xs text-blue-300 hover:underline">
        Estimate consumption and cost per bond →
      </Link>

      {/* Two-panel layout */}
      <div className="flex flex-col lg:flex-row min-h-[calc(100dvh-108px)] lg:min-h-[calc(100dvh-96px)]">
        {/* Form Panel - Left 45% */}
        <div className="w-full lg:w-[45%] bg-brand-800 p-4 sm:p-6 lg:p-8 lg:overflow-y-auto">
          {formPanel}
        </div>

        {/* Divider - Desktop only */}
        <div className="hidden lg:block w-px bg-[#1F2937]" />

        {/* Results Panel - Right 55% */}
        <div className="w-full lg:w-[55%] bg-[#0A1628] p-4 sm:p-6 lg:p-8 lg:overflow-y-auto">
          {resultsPanel}
        </div>
      </div>
    </div>
  );
}
