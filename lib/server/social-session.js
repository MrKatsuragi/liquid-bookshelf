import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
// Social sessions do not perform an unrelated feedback/admin permission query.
export async function socialSession() {
 const jar=await cookies(),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return{client:null,user:null};
 const client=createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll:values=>values.forEach(({name,value,options})=>jar.set(name,value,options))}});
 const {data,error}=await client.auth.getUser();return{client,user:error?null:data?.user};
}
