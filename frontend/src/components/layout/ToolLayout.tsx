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
      <Link href="/calculators" className="flex h-8 items-center justify-center bg-brand-800/50 text-xs text-blue-300 hover:underline">
        Estimate consumption and cost per bond →
      </Link>

      {/* Two-panel layout */}
      <div className="flex flex-col md:flex-row min-h-[calc(100vh-64px-32px)]">
        {/* Form Panel - Left 45% */}
        <div className="w-full md:w-[45%] bg-brand-800 p-6 md:p-8 overflow-y-auto">
          {formPanel}
        </div>

        {/* Divider - Desktop only */}
        <div className="hidden md:block w-px bg-[#1F2937]" />

        {/* Results Panel - Right 55% */}
        <div className="w-full md:w-[55%] bg-[#0A1628] p-6 md:p-8 overflow-y-auto">
          {resultsPanel}
        </div>
      </div>
    </div>
  );
}
