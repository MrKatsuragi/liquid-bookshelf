import { handleTesterRequest } from '@/lib/server/tester';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = (request) => handleTesterRequest(request);
export const POST = (request) => handleTesterRequest(request);
