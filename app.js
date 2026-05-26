/**
 * Van Agendamento — Helpers compartilhados
 * Os dados agora vivem no servidor (SQLite via Express).
 * Este arquivo contém apenas utilitários de UI.
 */

const API_BASE = ''; // mesmo origin

// ────────────────────────────────────────────────
// API HELPERS
// ────────────────────────────────────────────────

async function apiGetSlots() {
  const res = await fetch(`${API_BASE}/api/slots`);
  if (!res.ok) throw new Error('Falha ao buscar horários');
  return res.json(); // { slots, date, fixedSlots }
}

async function apiBook(name, slots) {
  const res = await fetch(`${API_BASE}/api/book`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ name, slots }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao confirmar');
  return data;
}

async function apiCancel(name, slot) {
  const res = await fetch(`${API_BASE}/api/book`, {
    method:  'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(slot ? { name, slot } : { name }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao cancelar');
  return data;
}

// ────────────────────────────────────────────────
// SESSÃO LOCAL (apenas para lembrar o nome/slot do
// cliente no mesmo dispositivo — não é dado crítico)
// ────────────────────────────────────────────────

const SESSION_KEY = 'van_client_session_v3';

function getTodayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s.date !== getTodayString()) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s; // { name, slots: [], date }
  } catch {
    return null;
  }
}

function saveSession(name, slots) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ name, slots, date: getTodayString() }));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

// ────────────────────────────────────────────────
// TOAST
// ────────────────────────────────────────────────

function showToast(message, type = 'success', duration = 3500) {
  const emojis    = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${emojis[type] || '💬'}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'toast-out 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ────────────────────────────────────────────────
// CLOCK
// ────────────────────────────────────────────────

function startClock(elementId) {
  function update() {
    const el = document.getElementById(elementId);
    if (!el) return;
    const now = new Date();
    el.textContent = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(n => String(n).padStart(2, '0'))
      .join(':');
  }
  update();
  setInterval(update, 1000);
}

// ────────────────────────────────────────────────
// DATE PT-BR
// ────────────────────────────────────────────────

function formatDatePTBR() {
  return new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day:     '2-digit',
    month:   'long',
    year:    'numeric',
  });
}

// ────────────────────────────────────────────────
// RESET À MEIA-NOITE (UI)
// ────────────────────────────────────────────────

function scheduleUIResetAtMidnight(onReset) {
  function msUntilMidnight() {
    const now  = new Date();
    const next = new Date(now);
    next.setHours(24, 0, 10, 0);
    return next - now;
  }

  setTimeout(() => {
    clearSession();
    if (typeof onReset === 'function') onReset();
    scheduleUIResetAtMidnight(onReset);
  }, msUntilMidnight());
}
