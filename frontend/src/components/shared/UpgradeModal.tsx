'use client';

import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUsageTracking } from '@/hooks/useUsageTracking';

interface UpgradeModalProps {
  kind?: 'analysis' | 'spec';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpgrade: () => void;
}

export function UpgradeModal({ kind = 'analysis', open, onOpenChange, onUpgrade }: UpgradeModalProps) {
  const { used, limit, isExhausted } = useUsageTracking(kind);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Monthly {kind === 'spec' ? 'specification' : 'analysis'} limit reached</DialogTitle>
          <DialogDescription>
            {isExhausted && `You have used ${used} of ${limit} this month. `}
            Wait for the next reset or compare plans. Your inputs are still here.
          </DialogDescription>
        </DialogHeader>
        <Button onClick={onUpgrade}>Compare plans</Button>
        <Link href="/calculators" className="text-center text-sm text-blue-300 hover:underline">Use the free production calculator</Link>
      </DialogContent>
    </Dialog>
  );
}
