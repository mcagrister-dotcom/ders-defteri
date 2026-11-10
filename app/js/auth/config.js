'use strict';

/* Supabase bağlantı bilgisi. Yayınlanabilir (publishable) anahtar herkese açık olacak şekilde tasarlanmıştır;
   veriyi koruyan şey anahtar değil, veritabanındaki satır düzeyi yetki kurallarıdır. */
export const SUPABASE_URL = 'https://tmpaboyjpboelvdzyjou.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_H60sRWks4LWxf05auGM4qA_CG0lQZCr';
export const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

/* Doğrulama e-postası beklenirken davet kodunu saklamak için. */
export const PENDING_INVITE_KEY = 'muzikurs-bekleyen-davet';
