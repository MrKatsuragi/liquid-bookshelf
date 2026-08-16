import { NextResponse } from 'next/server';
import { normalizeCountryCode } from '@/lib/book-search/country';

export const runtime = 'nodejs';

export async function GET(request) {
  const country = normalizeCountryCode(
    request.headers.get('x-vercel-ip-country') || '',
  );
  return NextResponse.json({ country: country || null });
}
