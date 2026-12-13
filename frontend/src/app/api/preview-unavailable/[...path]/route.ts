import { PREVIEW_OFFLINE } from '@/lib/env';

// Keep background reads local when a preview has no staging API.
// No writes, forwarding or request body handling.
export function GET() {
  return Response.json({ error: 'Service unavailable' }, {
    status: PREVIEW_OFFLINE ? 503 : 404,
    headers: { 'Cache-Control': 'no-store' },
  });
}
