'use client';

import { useEffect, useState } from 'react';

// Edits made to server-rendered fields before React attaches their handlers
// can disappear on the next render. Enable input on the first client commit.
export function useFormReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
}
