const express = require('express');
const path = require('path');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'expreso_andino.db');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Conexión a la base de datos física SQLite
const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error('Error abriendo SQLite:', err.message);
    process.exit(1);
  }
  console.log('Base de datos SQLite conectada en:', DB_PATH);
});

// Promisify helpers para SQLite
function dbRun(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function dbGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function dbAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function hashPassword(pwd) {
  return crypto.createHash('sha256').update(String(pwd)).digest('hex');
}

function generarFechaOffset(diasOffset, horaString) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + diasOffset);
  const año = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${año}-${mes}-${dia}T${horaString}`;
}

function mapTripRow(r) {
  return {
    id: r.id,
    origin: r.origin,
    destination: r.destination,
    terminalOrigin: r.terminal_origin,
    terminalDest: r.terminal_dest,
    departureTime: r.departure_time,
    arrivalTime: r.arrival_time,
    durationText: r.duration_text,
    bus: {
      plate: r.bus_plate,
      model: r.bus_model,
      serviceType: r.service_type,
      floors: r.floors,
      floor1Capacity: r.floor1_capacity,
      floor2Capacity: r.floor2_capacity,
      floor1Price: r.floor1_price,
      floor2Price: r.floor2_price
    },
    soldSeatsFloor1: JSON.parse(r.sold_seats_floor1 || '[]'),
    soldSeatsFloor2: JSON.parse(r.sold_seats_floor2 || '[]'),
    isEnRoute: Boolean(r.is_en_route),
    isOffer: Boolean(r.is_offer)
  };
}

function mapTicketRow(r) {
  return {
    code: r.code,
    tripId: r.trip_id,
    userId: r.user_id,
    passengers: JSON.parse(r.passengers_json || '[]'),
    route: r.route,
    docLabel: r.doc_label,
    methodText: r.method_text,
    totalText: r.total_text,
    totalPen: r.total_pen,
    fechaIda: r.fecha_ida,
    status: r.status,
    createdAt: r.created_at
  };
}

async function initDatabase() {
  await dbRun(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'client')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      terminal_origin TEXT NOT NULL,
      terminal_dest TEXT NOT NULL,
      departure_time TEXT NOT NULL,
      arrival_time TEXT NOT NULL,
      duration_text TEXT NOT NULL,
      bus_plate TEXT NOT NULL,
      bus_model TEXT NOT NULL,
      service_type TEXT NOT NULL,
      floors INTEGER NOT NULL,
      floor1_capacity INTEGER NOT NULL,
      floor2_capacity INTEGER NOT NULL,
      floor1_price REAL NOT NULL,
      floor2_price REAL NOT NULL,
      sold_seats_floor1 TEXT NOT NULL DEFAULT '[]',
      sold_seats_floor2 TEXT NOT NULL DEFAULT '[]',
      is_en_route INTEGER NOT NULL DEFAULT 0,
      is_offer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS tickets (
      code TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      user_id INTEGER,
      passengers_json TEXT NOT NULL,
      route TEXT NOT NULL,
      doc_label TEXT NOT NULL,
      method_text TEXT NOT NULL,
      total_text TEXT NOT NULL,
      total_pen REAL NOT NULL,
      fecha_ida TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmado',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await dbRun(`
    CREATE TABLE IF NOT EXISTS corporate_requests (
      id TEXT PRIMARY KEY,
      ruc TEXT NOT NULL,
      company TEXT NOT NULL,
      contact TEXT NOT NULL,
      email TEXT NOT NULL,
      details TEXT NOT NULL,
      date_str TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pendiente',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed usuarios iniciales si no existen
  const adminExists = await dbGet('SELECT id FROM users WHERE identifier = ?', ['admin']);
  if (!adminExists) {
    await dbRun(
      'INSERT INTO users (identifier, full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
      ['admin', 'Administrador Principal', 'admin@expresoandino.pe', '987654321', hashPassword('admin123'), 'admin']
    );
  }

  const clientExists = await dbGet('SELECT id FROM users WHERE identifier = ?', ['71234567']);
  if (!clientExists) {
    await dbRun(
      'INSERT INTO users (identifier, full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
      ['71234567', 'Carlos Mendoza Quispe', 'carlos.mendoza@correo.pe', '998877665', hashPassword('cliente123'), 'client']
    );
  }

  // Seed viajes iniciales si la tabla está vacía
  const tripsCount = await dbGet('SELECT COUNT(*) as total FROM trips');
  if (tripsCount.total === 0) {
    const seedTrips = [
      [
        'VIAJE-01', 'Lima', 'Huaraz',
        'Gran Terminal Terrestre Plaza Norte (Independencia)', 'Terminal Central Huaraz (Jr. Simón Bolívar 450)',
        generarFechaOffset(1, '08:00'), generarFechaOffset(1, '16:00'), '8 hrs de viaje',
        'AND-501', 'Scania Marcopolo G7', 'Crucero VIP', 2, 12, 36, 75.00, 60.00,
        JSON.stringify([1, 2, 5]), JSON.stringify([15, 16, 20, 22]), 0, 0
      ],
      [
        'VIAJE-02', 'Lima', 'Huancayo',
        'Gran Terminal Terrestre Plaza Norte (Independencia)', 'Terminal Terrestre Huancayo (El Tambo)',
        generarFechaOffset(2, '14:00'), generarFechaOffset(2, '21:00'), '7 hrs de viaje',
        'AND-702', 'Volvo B430R', 'Doble Piso Mixto', 2, 12, 36, 65.00, 50.00,
        JSON.stringify([2, 3]), JSON.stringify([14, 18]), 0, 1
      ],
      [
        'VIAJE-03', 'Huaraz', 'Lima',
        'Terminal Central Huaraz (Jr. Simón Bolívar 450)', 'Gran Terminal Terrestre Plaza Norte (Independencia)',
        generarFechaOffset(3, '09:00'), generarFechaOffset(3, '17:00'), '8 hrs de viaje',
        'AND-501', 'Scania Marcopolo G7', 'Crucero VIP', 2, 12, 36, 75.00, 60.00,
        '[]', '[]', 0, 0
      ],
      [
        'VIAJE-04', 'Cusco', 'Lima',
        'Terminal Terrestre Cusco (Vía Expresa)', 'Gran Terminal Terrestre Plaza Norte (Independencia)',
        generarFechaOffset(4, '18:00'), generarFechaOffset(5, '14:00'), '20 hrs de viaje',
        'AND-890', 'Mercedes-Benz O500', 'Crucero Suite', 1, 40, 0, 120.00, 0,
        '[]', '[]', 0, 1
      ]
    ];

    for (const row of seedTrips) {
      await dbRun(`
        INSERT INTO trips (
          id, origin, destination, terminal_origin, terminal_dest,
          departure_time, arrival_time, duration_text,
          bus_plate, bus_model, service_type, floors,
          floor1_capacity, floor2_capacity, floor1_price, floor2_price,
          sold_seats_floor1, sold_seats_floor2, is_en_route, is_offer
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, row);
    }
  }
}

// =========================================================
// API: AUTENTICACIÓN Y USUARIOS (ADMIN + CLIENTES)
// =========================================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Ingresa tu usuario/DNI y contraseña.' });
    }
    const user = await dbGet(
      'SELECT id, identifier, full_name, email, phone, role, password_hash FROM users WHERE identifier = ?',
      [identifier.trim()]
    );
    if (!user || user.password_hash !== hashPassword(password)) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }
    res.json({
      user: {
        id: user.id,
        identifier: user.identifier,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { dni, fullName, email, phone, password } = req.body;
    if (!dni || !/^\d{8}$/.test(dni.trim())) {
      return res.status(400).json({ error: 'El DNI debe tener exactamente 8 dígitos.' });
    }
    if (!fullName || !password || password.length < 4) {
      return res.status(400).json({ error: 'Completa tu nombre y una contraseña de al menos 4 caracteres.' });
    }
    const existing = await dbGet('SELECT id FROM users WHERE identifier = ?', [dni.trim()]);
    if (existing) {
      return res.status(409).json({ error: 'Ya existe una cuenta registrada con ese DNI.' });
    }
    const result = await dbRun(
      'INSERT INTO users (identifier, full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
      [dni.trim(), fullName.trim(), (email || '').trim(), (phone || '').trim(), hashPassword(password), 'client']
    );
    res.status(201).json({
      user: {
        id: result.lastID,
        identifier: dni.trim(),
        fullName: fullName.trim(),
        email: (email || '').trim(),
        phone: (phone || '').trim(),
        role: 'client'
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const rows = await dbAll('SELECT id, identifier, full_name, email, phone, role, created_at FROM users ORDER BY id DESC');
    res.json(rows.map(u => ({
      id: u.id,
      identifier: u.identifier,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      createdAt: u.created_at
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================
// API: VIAJES (TRIPS)
// =========================================================
app.get('/api/trips', async (req, res) => {
  try {
    const rows = await dbAll('SELECT * FROM trips ORDER BY departure_time ASC');
    res.json(rows.map(mapTripRow));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/trips', async (req, res) => {
  try {
    const t = req.body;
    const id = t.id || `VIAJE-${String(Date.now()).slice(-4)}`;
    await dbRun(`
      INSERT INTO trips (
        id, origin, destination, terminal_origin, terminal_dest,
        departure_time, arrival_time, duration_text,
        bus_plate, bus_model, service_type, floors,
        floor1_capacity, floor2_capacity, floor1_price, floor2_price,
        sold_seats_floor1, sold_seats_floor2, is_en_route, is_offer
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id, t.origin, t.destination, t.terminalOrigin, t.terminalDest,
      t.departureTime, t.arrivalTime, t.durationText,
      t.bus.plate, t.bus.model, t.bus.serviceType, t.bus.floors,
      t.bus.floor1Capacity, t.bus.floor2Capacity || 0, t.bus.floor1Price, t.bus.floor2Price || 0,
      JSON.stringify(t.soldSeatsFloor1 || []), JSON.stringify(t.soldSeatsFloor2 || []),
      0, t.isOffer ? 1 : 0
    ]);
    const created = await dbGet('SELECT * FROM trips WHERE id = ?', [id]);
    res.status(201).json(mapTripRow(created));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/trips/:id/offer', async (req, res) => {
  try {
    const trip = await dbGet('SELECT * FROM trips WHERE id = ?', [req.params.id]);
    if (!trip) return res.status(404).json({ error: 'Viaje no encontrado.' });
    const nextOffer = trip.is_offer ? 0 : 1;
    await dbRun('UPDATE trips SET is_offer = ? WHERE id = ?', [nextOffer, req.params.id]);
    res.json({ id: req.params.id, isOffer: Boolean(nextOffer) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/trips/:id', async (req, res) => {
  try {
    await dbRun('DELETE FROM trips WHERE id = ?', [req.params.id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================
// API: BOLETOS (COMPRA, CONSULTA, REPROGRAMACIÓN, ANULACIÓN)
// =========================================================
app.get('/api/tickets', async (req, res) => {
  try {
    const rows = await dbAll('SELECT * FROM tickets ORDER BY created_at DESC');
    const all = rows.map(mapTicketRow);
    const dni = (req.query.dni || '').trim();
    if (dni) {
      return res.json(all.filter(t => t.passengers.some(p => p.dni === dni)));
    }
    res.json(all);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tickets', async (req, res) => {
  try {
    const { tripId, userId, passengers, docLabel, methodText, totalText, totalPen, route } = req.body;
    const tripRow = await dbGet('SELECT * FROM trips WHERE id = ?', [tripId]);
    if (!tripRow) return res.status(404).json({ error: 'Viaje no encontrado.' });

    const trip = mapTripRow(tripRow);
    // Verificar disponibilidad real en BD
    for (const p of passengers) {
      const list = p.floor === 1 ? trip.soldSeatsFloor1 : trip.soldSeatsFloor2;
      if (list.includes(p.seat)) {
        return res.status(409).json({ error: `El asiento ${p.seat} (Piso ${p.floor}) ya fue vendido.` });
      }
    }

    for (const p of passengers) {
      if (p.floor === 1) trip.soldSeatsFloor1.push(p.seat);
      else trip.soldSeatsFloor2.push(p.seat);
    }

    await dbRun(
      'UPDATE trips SET sold_seats_floor1 = ?, sold_seats_floor2 = ? WHERE id = ?',
      [JSON.stringify(trip.soldSeatsFloor1), JSON.stringify(trip.soldSeatsFloor2), tripId]
    );

    const code = `TKT-${Math.floor(10000 + Math.random() * 90000)}`;
    await dbRun(`
      INSERT INTO tickets (code, trip_id, user_id, passengers_json, route, doc_label, method_text, total_text, total_pen, fecha_ida, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Confirmado')
    `, [code, tripId, userId || null, JSON.stringify(passengers), route, docLabel, methodText, totalText, totalPen, trip.departureTime]);

    const created = await dbGet('SELECT * FROM tickets WHERE code = ?', [code]);
    res.status(201).json(mapTicketRow(created));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tickets/:code/reschedule', async (req, res) => {
  try {
    const { newTripId } = req.body;
    const ticketRow = await dbGet('SELECT * FROM tickets WHERE code = ?', [req.params.code]);
    if (!ticketRow) return res.status(404).json({ error: 'Boleto no encontrado.' });
    if (ticketRow.status === 'Anulado') return res.status(400).json({ error: 'No se puede reprogramar un boleto anulado.' });

    const hoursLeft = (new Date(ticketRow.fecha_ida) - new Date()) / (1000 * 60 * 60);
    if (hoursLeft < 4) {
      return res.status(400).json({ error: 'Solo puedes reprogramar hasta 4 horas antes de la salida.' });
    }

    const newTripRow = await dbGet('SELECT * FROM trips WHERE id = ?', [newTripId]);
    if (!newTripRow) return res.status(404).json({ error: 'Nueva salida no encontrada.' });

    const passengers = JSON.parse(ticketRow.passengers_json);
    const oldTripRow = await dbGet('SELECT * FROM trips WHERE id = ?', [ticketRow.trip_id]);

    // 1. Liberar asientos en el viaje anterior
    if (oldTripRow) {
      let s1 = JSON.parse(oldTripRow.sold_seats_floor1 || '[]');
      let s2 = JSON.parse(oldTripRow.sold_seats_floor2 || '[]');
      for (const p of passengers) {
        if (p.floor === 1) s1 = s1.filter(s => s !== p.seat);
        else s2 = s2.filter(s => s !== p.seat);
      }
      await dbRun('UPDATE trips SET sold_seats_floor1 = ?, sold_seats_floor2 = ? WHERE id = ?',
        [JSON.stringify(s1), JSON.stringify(s2), oldTripRow.id]);
    }

    // 2. Asignar nuevos asientos en la nueva unidad
    const newTrip = mapTripRow(newTripRow);
    const assigned = [];
    for (let i = 0; i < passengers.length; i++) {
      let placed = false;
      if (newTrip.bus.floors === 2) {
        const start2 = newTrip.bus.floor1Capacity + 1;
        const end2 = start2 + newTrip.bus.floor2Capacity - 1;
        for (let s = start2; s <= end2; s++) {
          if (!newTrip.soldSeatsFloor2.includes(s)) {
            newTrip.soldSeatsFloor2.push(s);
            assigned.push({ seat: s, floor: 2 });
            placed = true;
            break;
          }
        }
      }
      if (!placed) {
        for (let s = 1; s <= newTrip.bus.floor1Capacity; s++) {
          if (!newTrip.soldSeatsFloor1.includes(s)) {
            newTrip.soldSeatsFloor1.push(s);
            assigned.push({ seat: s, floor: 1 });
            placed = true;
            break;
          }
        }
      }
    }

    if (assigned.length < passengers.length) {
      return res.status(409).json({ error: 'No hay suficientes asientos libres en la unidad elegida.' });
    }

    passengers.forEach((p, idx) => {
      p.seat = assigned[idx].seat;
      p.floor = assigned[idx].floor;
    });

    await dbRun('UPDATE trips SET sold_seats_floor1 = ?, sold_seats_floor2 = ? WHERE id = ?',
      [JSON.stringify(newTrip.soldSeatsFloor1), JSON.stringify(newTrip.soldSeatsFloor2), newTrip.id]);

    const newRoute = `${newTrip.origin} ➔ ${newTrip.destination}`;
    await dbRun(
      'UPDATE tickets SET trip_id = ?, passengers_json = ?, route = ?, fecha_ida = ?, status = ? WHERE code = ?',
      [newTrip.id, JSON.stringify(passengers), newRoute, newTrip.departureTime, 'Reprogramado', req.params.code]
    );

    const updated = await dbGet('SELECT * FROM tickets WHERE code = ?', [req.params.code]);
    res.json(mapTicketRow(updated));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/tickets/:code/cancel', async (req, res) => {
  try {
    const ticketRow = await dbGet('SELECT * FROM tickets WHERE code = ?', [req.params.code]);
    if (!ticketRow) return res.status(404).json({ error: 'Boleto no encontrado.' });
    if (ticketRow.status === 'Anulado') return res.status(400).json({ error: 'El boleto ya está anulado.' });

    const hoursLeft = (new Date(ticketRow.fecha_ida) - new Date()) / (1000 * 60 * 60);
    if (hoursLeft < 4) {
      return res.status(400).json({ error: 'Las anulaciones solo están permitidas hasta 4 horas antes de la salida.' });
    }

    const passengers = JSON.parse(ticketRow.passengers_json);
    const tripRow = await dbGet('SELECT * FROM trips WHERE id = ?', [ticketRow.trip_id]);
    if (tripRow) {
      let s1 = JSON.parse(tripRow.sold_seats_floor1 || '[]');
      let s2 = JSON.parse(tripRow.sold_seats_floor2 || '[]');
      for (const p of passengers) {
        if (p.floor === 1) s1 = s1.filter(s => s !== p.seat);
        else s2 = s2.filter(s => s !== p.seat);
      }
      await dbRun('UPDATE trips SET sold_seats_floor1 = ?, sold_seats_floor2 = ? WHERE id = ?',
        [JSON.stringify(s1), JSON.stringify(s2), tripRow.id]);
    }

    await dbRun('UPDATE tickets SET status = ? WHERE code = ?', ['Anulado', req.params.code]);
    const updated = await dbGet('SELECT * FROM tickets WHERE code = ?', [req.params.code]);
    res.json(mapTicketRow(updated));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================
// API: SOLICITUDES CORPORATIVAS
// =========================================================
app.get('/api/corporate', async (req, res) => {
  try {
    const rows = await dbAll('SELECT * FROM corporate_requests ORDER BY created_at DESC');
    res.json(rows.map(r => ({
      id: r.id, ruc: r.ruc, company: r.company, contact: r.contact,
      email: r.email, details: r.details, date: r.date_str, status: r.status
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/corporate', async (req, res) => {
  try {
    const { ruc, company, contact, email, details } = req.body;
    const id = `CORP-${Math.floor(1000 + Math.random() * 9000)}`;
    const dateStr = new Date().toLocaleDateString('es-PE');
    await dbRun(
      'INSERT INTO corporate_requests (id, ruc, company, contact, email, details, date_str, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, ruc, company, contact, email, details, dateStr, 'Pendiente']
    );
    res.status(201).json({ id, ruc, company, contact, email, details, date: dateStr, status: 'Pendiente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/corporate/:id', async (req, res) => {
  try {
    const row = await dbGet('SELECT * FROM corporate_requests WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Solicitud no encontrada.' });
    const nextStatus = row.status === 'Pendiente' ? 'Atendida' : 'Pendiente';
    await dbRun('UPDATE corporate_requests SET status = ? WHERE id = ?', [nextStatus, req.params.id]);
    res.json({ id: req.params.id, status: nextStatus });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Expreso Andino ejecutándose en http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Error inicializando la BD:', err);
    process.exit(1);
  });
