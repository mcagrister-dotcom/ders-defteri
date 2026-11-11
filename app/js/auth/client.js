'use strict';

import { SUPABASE_URL, SUPABASE_KEY, SUPABASE_JS, PENDING_INVITE_KEY } from './config.js';

/* Supabase istemcisi yalnızca giriş sayfaları açılınca yüklenir; hesapsız kullanım etkilenmez. */
let clientPromise = null;
export function getClient() {
  if (!clientPromise) {
    clientPromise = import(SUPABASE_JS).then(({ createClient }) => createClient(SUPABASE_URL, SUPABASE_KEY));
  }
  return clientPromise;
}

export async function getSession() {
  const sb = await getClient();
  const { data } = await sb.auth.getSession();
  return data.session;
}

/* Oturumdaki kişinin profili (rol dahil); oturum yoksa null. */
export async function getProfile() {
  const session = await getSession();
  if (!session) return null;
  const sb = await getClient();
  const { data, error } = await sb.from('profiles').select('id, role, full_name').eq('id', session.user.id).maybeSingle();
  if (error) throw error;
  return data ? { ...data, email: session.user.email } : null;
}

export async function signOut() {
  const sb = await getClient();
  await sb.auth.signOut();
}

/* Davet kodunu kabul eder (sunucu işlevi: kodu doğrular, rolü ve bağlantıyı atar). */
export async function acceptInvite(code, adult = false) {
  const sb = await getClient();
  const { data, error } = await sb.rpc('accept_invite', { p_token: code.trim(), p_adult: !!adult });
  if (error) throw error;
  return data;
}

/* Bekleyen davet: kod ile birlikte öğrencinin "18 yaşını doldurdum" beyanı da saklanır. */
export const savePendingInvite = (code, adult = false) => {
  try { localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ code: code.trim(), adult: !!adult })); } catch { /* yok say */ }
};
export const takePendingInvite = () => {
  try {
    const raw = localStorage.getItem(PENDING_INVITE_KEY);
    localStorage.removeItem(PENDING_INVITE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};

/* Supabase hata iletilerini Türkçeleştirir; bilinmeyeni olduğu gibi gösterir. */
export function trError(err) {
  const m = String(err?.message || err || '');
  if (/Invalid login credentials/i.test(m)) return 'E-posta veya şifre hatalı.';
  if (/already registered|already been registered/i.test(m)) return 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.';
  if (/Email not confirmed/i.test(m)) return 'E-postanı henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla.';
  if (/rate limit|too many/i.test(m)) return 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.';
  if (/Password should be/i.test(m)) return 'Şifre en az 8 karakter olmalı.';
  if (/Failed to fetch|NetworkError|import/i.test(m)) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.';
  return m || 'Bir şey ters gitti.';
}
