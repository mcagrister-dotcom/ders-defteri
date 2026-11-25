'use strict';

import { signOut } from './client.js';
import { toast } from '../toast.js';

/* Menüdeki hesap bağlantısı: oturum açıksa "Çıkış yap" görünür; oturum yoksa gizli (giriş #/giris adresinden).
   Oturum varlığı yerel depolamadaki Supabase anahtarına bakılarak anlaşılır; böylece hesapsız
   kullanıcılar için Supabase kodu hiç yüklenmez. */
const link = document.querySelector('.nav a[data-route="login"]');

const hasSession = () => {
  try { return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token')); }
  catch { return false; }
};

function refresh() {
  if (!link) return;
  const signedIn = hasSession();
  link.querySelector('.ico').textContent = signedIn ? '⎋' : '☺';
  link.querySelector('span:last-child').textContent = signedIn ? 'Çıkış yap' : 'Hesap girişi';
  link.setAttribute('href', signedIn ? '#/' : '#/giris');
  link.dataset.signedIn = signedIn ? '1' : '';
  link.hidden = !signedIn; // hesap girişi henüz herkese açık değil; yalnızca oturumu olana çıkış bağlantısı görünür
}

export function initAuthNav() {
  if (!link) return;
  link.addEventListener('click', async e => {
    if (!link.dataset.signedIn) return;
    e.preventDefault();
    try { await signOut(); toast('Çıkış yapıldı'); }
    catch { toast('Çıkış yapılamadı, tekrar dene'); }
    refresh();
    location.hash = '#/giris';
  });
  window.addEventListener('hashchange', refresh);
  window.addEventListener('storage', refresh);
  refresh();
}
