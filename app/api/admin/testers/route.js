import { handleTesterAdminRequest } from '@/lib/server/tester';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = (request) => handleTesterAdminRequest(request);
export const POST = (request) => handleTesterAdminRequest(request);
