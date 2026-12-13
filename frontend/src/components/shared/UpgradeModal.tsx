'use client';

import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUsageTracking } from '@/hooks/useUsageTracking';

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpgrade: () => void;
}

export function UpgradeModal({ open, onOpenChange, onUpgrade }: UpgradeModalProps) {
  const { used, limit } = useUsageTracking();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Monthly analysis limit reached</DialogTitle>
          <DialogDescription>
            You have used {used} of {limit} free analyses. Review subscription prices and features before upgrading.
          </DialogDescription>
        </DialogHeader>
        <Button onClick={onUpgrade}>Compare plans</Button>
        <Link href="/calculators" className="text-center text-sm text-blue-300 hover:underline">Use the free production calculator</Link>
      </DialogContent>
    </Dialog>
  );
}
