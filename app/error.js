'use client';
import CrashScreen from '@/components/crash-screen';

// Next.js error boundary for the page: a crash shows CrashScreen instead of a blank page.
export default function Error({ error }) {
  return <CrashScreen error={error} />;
}
