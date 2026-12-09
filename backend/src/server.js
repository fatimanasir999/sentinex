require('dotenv').config();
const express = require('express');
const cors = require('cors');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET. Copy .env.example to .env and set it.');
  process.exit(1);
}

const app = express();
app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((s) => s.trim()) }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/ingest', require('./routes/ingest'));
app.use('/api/users', require('./routes/users'));
app.use('/api/cameras', require('./routes/cameras'));
app.use('/api', require('./routes/data'));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`SENTINEX API listening on http://localhost:${port}`);
  require('./lib/demoClock').startDemoClock();   // keeps the seeded demo data current (DEMO_TIME_SHIFT=false turns it off)
});
