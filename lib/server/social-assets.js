import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {resolveSupabaseServerSecret} from './username-auth.js';
// Created only after the local-only gate and freshly validated user session.
export function socialAssetAdmin(){const secret=resolveSupabaseServerSecret();return secret?createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(url,options)=>fetch(url,{...options,signal:options?.signal?AbortSignal.any([options.signal,AbortSignal.timeout(7000)]):AbortSignal.timeout(7000)})}}):null;}
