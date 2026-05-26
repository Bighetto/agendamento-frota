const express  = require('express');
const Database = require('better-sqlite3');
const path     = require('path');
const cors     = require('cors');

const app  = express();
const PORT = process.env.PORT || 3000;

// ────────────────────────────────────────────────
// HORÁRIOS FIXOS — altere aqui conforme necessário
// ────────────────────────────────────────────────
const FIXED_SLOTS = [
  '13:20', '13:50', '14:10', '14:40',
  '14:55', '15:25', '15:40', '16:10',
  '16:25', '16:55', '17:10',
];

const SLOT_LABELS = {
  '13:20': 'Clube / CV3',
  '13:50': 'Lago / Reserva',
  '14:10': 'Clube / CV3',
  '14:40': 'Lago / Reserva',
  '14:55': 'Clube / CV3 / CV4',
  '15:25': 'Lago / Reserva',
  '15:40': 'Clube / CV3',
  '16:10': 'Lago / Reserva',
  '16:25': 'Clube / CV3 / CV4',
  '16:55': 'Lago / Reserva',
  '17:10': 'Clube / CV3',
};

// ────────────────────────────────────────────────
// BANCO DE DADOS
// ────────────────────────────────────────────────
const db = new Database(path.join(__dirname, 'agendamento.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS bookings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    slot       TEXT    NOT NULL,
    date       TEXT    NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  DROP INDEX IF EXISTS idx_name_date;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_name_date_slot
    ON bookings(name, date, slot);
`);

// ────────────────────────────────────────────────
// RESET DIÁRIO À MEIA-NOITE
// ────────────────────────────────────────────────
function getToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function msUntilMidnight() {
  const now  = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 5, 0); // 5s após meia-noite para garantir
  return next - now;
}

function scheduleDailyReset() {
  setTimeout(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    const deleted = db.prepare('DELETE FROM bookings WHERE date < ?').run(getToday());
    console.log(`[RESET] ${new Date().toISOString()} — ${deleted.changes} agendamentos removidos.`);
    scheduleDailyReset(); // agenda o próximo
  }, msUntilMidnight());
}

scheduleDailyReset();

// ────────────────────────────────────────────────
// MIDDLEWARE
// ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ────────────────────────────────────────────────
// ROTAS DA API
// ────────────────────────────────────────────────

/** GET /api/slots — retorna todos os horários com quem está confirmado hoje */
app.get('/api/slots', (req, res) => {
  const today = getToday();
  const rows  = db.prepare('SELECT name, slot FROM bookings WHERE date = ? ORDER BY slot, created_at').all(today);

  const slots = {};
  FIXED_SLOTS.forEach(t => (slots[t] = []));
  rows.forEach(r => {
    if (slots[r.slot] !== undefined) slots[r.slot].push(r.name);
  });

  res.json({ slots, date: today, fixedSlots: FIXED_SLOTS, slotLabels: SLOT_LABELS });
});

/** POST /api/book — confirma um ou mais horários para uma cliente */
app.post('/api/book', (req, res) => {
  const { name, slots } = req.body;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Nome inválido.' });
  }
  if (!Array.isArray(slots) || slots.length === 0) {
    return res.status(400).json({ error: 'Selecione ao menos um horário.' });
  }
  const invalid = slots.find(s => !FIXED_SLOTS.includes(s));
  if (invalid) {
    return res.status(400).json({ error: 'Horário inválido.' });
  }

  const today       = getToday();
  const trimmedName = name.trim();

  try {
    const del    = db.prepare('DELETE FROM bookings WHERE name = ? AND date = ?');
    const insert = db.prepare('INSERT INTO bookings (name, slot, date) VALUES (?, ?, ?)');
    db.transaction(() => {
      del.run(trimmedName, today);
      slots.forEach(slot => insert.run(trimmedName, slot, today));
    })();

    res.json({ success: true, name: trimmedName, slots, date: today });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro interno ao salvar.' });
  }
});

/** DELETE /api/book — cancela um horário específico ou todos os horários de uma cliente */
app.delete('/api/book', (req, res) => {
  const { name, slot } = req.body;
  if (!name) return res.status(400).json({ error: 'Nome inválido.' });

  const today = getToday();
  if (slot) {
    db.prepare('DELETE FROM bookings WHERE name = ? AND date = ? AND slot = ?').run(name.trim(), today, slot);
  } else {
    db.prepare('DELETE FROM bookings WHERE name = ? AND date = ?').run(name.trim(), today);
  }
  res.json({ success: true });
});

/** GET /api/health */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/agendar', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/painel', (_req, res) => {
  res.sendFile(path.join(__dirname, 'motorista.html'));
});

// ────────────────────────────────────────────────
// START
// ────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚐 Van Agendamento rodando em http://localhost:${PORT}`);
  console.log(`   Clientes  → http://localhost:${PORT}/index.html`);
  console.log(`   Motorista → http://localhost:${PORT}/motorista.html\n`);
});
