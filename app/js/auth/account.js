'use strict';

import { view } from '../dom.js';
import { esc, fmtDate } from '../format.js';
import { toast } from '../toast.js';
import { getClient, getProfile, signOut, acceptInvite, takePendingInvite, trError } from './client.js';

/* Öğrenci / veli hesabı: yalnızca kendine bağlı öğrencileri gösterir.
   Hangi satırların görüneceğine veritabanı karar verir (satır düzeyi yetki); burada filtre yok. */
export async function renderAccount() {
  view.innerHTML = '<div class="card empty" style="margin-top:40px">Yükleniyor…</div>';
  let profile;
  try { profile = await getProfile(); } catch (err) { return showError(trError(err)); }
  if (!profile) { location.hash = '#/giris'; return; }
  if (profile.role === 'teacher') { location.hash = '#/'; return; }

  const pending = takePendingInvite();
  if (pending) { try { await acceptInvite(pending.code, pending.adult); profile = await getProfile(); } catch (err) { toast(trError(err)); } }

  const sb = await getClient();
  const { data: students, error } = await sb.from('students').select('id, name, instrument, level').order('name');
  if (error) return showError(trError(error));
  const ids = (students || []).map(s => s.id);
  let lessons = [];
  if (ids.length) {
    const r = await sb.from('lessons').select('student_id, starts_at, status').in('student_id', ids)
      .eq('status', 'planned').gte('starts_at', new Date().toISOString()).order('starts_at').limit(30);
    lessons = r.data || [];
  }
  draw(profile, students || [], lessons);
}

function showError(msg) {
  view.innerHTML = `<div class="card empty" style="margin-top:40px">${esc(msg)}<p><button type="button" id="back">Giriş sayfasına dön</button></p></div>`;
  view.querySelector('#back').addEventListener('click', () => { location.hash = '#/giris'; });
}

function nextLesson(lessons, sid) {
  const l = lessons.find(x => x.student_id === sid);
  if (!l) return 'Planlanmış ders yok';
  const d = new Date(l.starts_at);
  const day = fmtDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  return `Sıradaki ders: ${day}, ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
}

function draw(profile, students, lessons) {
  const roleLabel = profile.role === 'guardian' ? 'Veli' : profile.role === 'student' ? 'Öğrenci' : 'Hesap';
  view.innerHTML = `
    <div class="auth-wrap">
      <div class="portal-head">
        <div class="brand"><img class="brand-mark" src="/icon-512.png" width="30" height="30" alt="" /><span class="brand-name">Muzikurs</span></div>
        <button type="button" class="sm" id="logout">Çıkış yap</button>
      </div>
      <div class="portal-hero">
        <h1>Merhaba ${esc((profile.full_name || '').split(' ')[0] || '')}</h1>
        <p class="muted">${esc(roleLabel)} hesabı · ${esc(profile.email)}</p>
      </div>
      ${students.length ? students.map(s => `
        <div class="card account-student">
          <h2>${esc(s.name)}</h2>
          <p class="muted small">${esc([s.instrument, s.level].filter(Boolean).join(' · ') || 'Çalgı bilgisi yok')}</p>
          <p>${esc(nextLesson(lessons, s.id))}</p>
        </div>`).join('') : `
        <div class="card empty">Bu hesaba bağlı öğrenci yok. Öğretmeninden aldığın davet kodunu aşağıya gir.</div>`}
      ${profile.role !== 'student' ? `
        <form class="card auth-form" id="invite-form">
          <h3>Davet kodu ekle</h3>
          <p class="muted small">Başka bir çocuğunu eklemek için öğretmeninden yeni bir kod iste.</p>
          <label class="field">Davet kodu<input name="code" required autocomplete="off" /></label>
          <button class="primary" type="submit">Ekle</button>
        </form>` : ''}
      <p class="small muted">Burada yalnızca sana bağlı öğrencilerin bilgileri görünür.</p>
    </div>`;
  view.querySelector('#logout').addEventListener('click', async () => { await signOut(); location.hash = '#/giris'; });
  const form = view.querySelector('#invite-form');
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const code = new FormData(form).get('code');
    if (!String(code).trim()) return;
    try { await acceptInvite(String(code)); toast('Öğrenci eklendi'); renderAccount(); }
    catch (err) { toast(trError(err)); }
  });
}
