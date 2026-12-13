'use client';

import { createContext, useContext } from 'react';
import type { TeamMember } from '@/lib/investigations';

export const InvestigationTeam = createContext<TeamMember[]>([]);

export function useMemberName() {
  const team = useContext(InvestigationTeam);
  return (userId?: string | null) => {
    if (!userId) return 'Unassigned';
    return team.find(member => member.user_id === userId)?.display_name || userId.slice(0, 8);
  };
}
