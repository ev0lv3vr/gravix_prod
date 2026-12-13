import { authReturnPath } from '@/lib/authReturn';
import { RetryLink } from './RetryLink';

export const metadata = {
  title: 'Sign in again',
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
};

export default function AuthErrorPage({ searchParams }: {
  searchParams: { reason?: string | string[]; next?: string | string[] };
}) {
  const next = authReturnPath(typeof searchParams.next === 'string' ? searchParams.next : '');
  return <RetryLink next={next} missingVerifier={searchParams.reason === 'browser'} />;
}
