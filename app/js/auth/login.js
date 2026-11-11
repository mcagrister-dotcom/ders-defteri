'use strict';

import { view } from '../dom.js';
import { esc } from '../format.js';
import { getClient, getProfile, signOut, acceptInvite, savePendingInvite, takePendingInvite, trError } from './client.js';

const TABS = [
  ['teacher', 'Öğretmen'],
  ['student', 'Öğrenci'],
  ['guardian', 'Veli'],
];
const INTRO = {
  teacher: 'Tüm öğrencilerini, programı ve ücretleri yönet.',
  student: 'Kendi derslerini ve ödevini gör.',
  guardian: 'Çocuğunun (veya çocuklarının) derslerini ve durumunu takip et.',
};

const ui = { tab: 'teacher', mode: 'login', msg: '', error: '', busy: false };

export async function renderLogin() {
  view.innerHTML = '<div class="card empty" style="margin-top:40px">Yükleniyor…</div>';
  let profile = null;
  try { profile = await getProfile(); } catch { /* oturum yok sayılır */ }
  if (profile) { goHome(profile.role); return; }
  draw();
}

function goHome(role) { location.hash = role === 'teacher' ? '#/' : '#/hesap'; }

function draw() {
  const { tab, mode } = ui;
  const signup = mode === 'signup';
  const needsCode = signup && tab !== 'teacher';
  view.innerHTML = `
    <div class="auth-wrap">
      <div class="portal-head"><div class="brand"><img class="brand-mark" src="/icon-512.png" width="30" height="30" alt="" /><span class="brand-name">Muzikurs</span></div></div>
      <div class="card auth-card">
        <div class="seg" role="tablist" aria-label="Hesap türü">
          ${TABS.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}
        </div>
        <h1 class="auth-title">${signup ? 'Hesap oluştur' : 'Giriş yap'}</h1>
        <p class="muted">${INTRO[tab]}</p>
        <form id="auth-form" class="auth-form" novalidate>
          ${needsCode ? `<label class="field">Davet kodu<input name="code" required autocomplete="off" placeholder="Öğretmeninin gönderdiği kod" /></label>` : ''}
          ${signup ? `<label class="field">Ad soyad<input name="name" required autocomplete="name" /></label>` : ''}
          ${signup && tab === 'student' ? `<label class="check-row auth-declare"><input type="checkbox" name="adult" /><span>18 yaşını doldurdum.<br><small class="muted">18 yaşından küçükse boş bırak; öğretmeninin velinin hesabını önce bağlamış olması gerekir.</small></span></label>` : ''}
          <label class="field">E-posta<input name="email" type="email" required autocomplete="email" /></label>
          <label class="field">Şifre<input name="password" type="password" required minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" /></label>
          <p class="auth-error" role="alert" ${ui.error ? '' : 'hidden'}>${esc(ui.error)}</p>
          <p class="auth-note" ${ui.msg ? '' : 'hidden'}>${esc(ui.msg)}</p>
          <button class="primary" type="submit" ${ui.busy ? 'disabled' : ''}>${signup ? 'Hesap oluştur' : 'Giriş yap'}</button>
        </form>
        <p class="small muted auth-switch">
          ${signup ? 'Zaten hesabın var mı?' : (tab === 'teacher' ? 'Hesabın yok mu?' : 'Davet kodun var mı?')}
          <button type="button" class="ghost sm" data-mode="${signup ? 'login' : 'signup'}">${signup ? 'Giriş yap' : (tab === 'teacher' ? 'Kayıt ol' : 'Hesap oluştur')}</button>
        </p>
        <p class="small muted"><a href="#/">Hesapsız kullanmaya devam et</a></p>
      </div>
    </div>`;
  view.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    Object.assign(ui, { tab: b.dataset.tab, mode: 'login', error: '', msg: '' }); draw();
  }));
  view.querySelector('[data-mode]').addEventListener('click', e => {
    Object.assign(ui, { mode: e.currentTarget.dataset.mode, error: '', msg: '' }); draw();
  });
  view.querySelector('#auth-form').addEventListener('submit', submit);
}

function fail(error) { Object.assign(ui, { busy: false, error, msg: '' }); draw(); }

async function submit(e) {
  e.preventDefault();
  if (ui.busy) return;
  const f = new FormData(e.target);
  const email = String(f.get('email') || '').trim();
  const password = String(f.get('password') || '');
  const name = String(f.get('name') || '').trim();
  const code = String(f.get('code') || '').trim();
  const adult = f.get('adult') === 'on';
  const signup = ui.mode === 'signup';

  if (!email || !password) return fail('E-posta ve şifre gerekli.');
  if (password.length < 8) return fail('Şifre en az 8 karakter olmalı.');
  if (signup && !name) return fail('Adını yaz.');
  if (signup && ui.tab !== 'teacher' && !code) return fail('Davet kodu gerekli.');

  ui.busy = true; ui.error = ''; ui.msg = '';
  try {
    const sb = await getClient();
    if (signup) {
      const { data, error } = await sb.auth.signUp({
        email, password,
        options: { data: { full_name: name, ...(ui.tab === 'teacher' ? { signup_as: 'teacher' } : {}) } },
      });
      if (error) throw error;
      if (!data.session) {
        /* E-posta doğrulaması açık: kodu saklayıp ilk girişte uygularız. */
        if (ui.tab !== 'teacher') savePendingInvite(code, adult);
        Object.assign(ui, { busy: false, mode: 'login', msg: 'Hesabın oluşturuldu. E-postana gelen bağlantıyla doğrula, sonra giriş yap.' });
        return draw();
      }
      if (ui.tab !== 'teacher') await acceptInvite(code, adult);
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const pending = takePendingInvite();
      if (pending) { try { await acceptInvite(pending.code, pending.adult); } catch (err) { ui.msg = trError(err); } }
    }
    const profile = await getProfile();
    /* Sekme ile hesap rolü uyuşmuyorsa girişi reddet: üç giriş ayrıdır. */
    if (profile && profile.role !== 'pending' && profile.role !== ui.tab) {
      await signOut();
      const label = { teacher: 'öğretmen', student: 'öğrenci', guardian: 'veli' }[profile.role];
      return fail(`Bu bir ${label} hesabı. Üstteki sekmeden "${TABS.find(t => t[0] === profile.role)[1]}" seçip tekrar dene.`);
    }
    ui.busy = false;
    goHome(profile?.role || ui.tab);
  } catch (err) {
    fail(trError(err));
  }
}
