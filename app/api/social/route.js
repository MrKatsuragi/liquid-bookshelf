import { socialSession } from '@/lib/server/social-session';
import { handleSocialRequest } from '@/lib/social/backend';
export const runtime='nodejs';
export const GET=request=>handleSocialRequest(request,{environment:process.env,session:socialSession});
export const POST=request=>handleSocialRequest(request,{environment:process.env,session:socialSession});
