const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PIN = process.env.ADMIN_PIN || 'mops2026';
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');
const QUESTIONS_FILE = path.join(ROOT, 'questions.json');

const questions = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8'));
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(RESULTS_FILE)) fs.writeFileSync(RESULTS_FILE, '[]', 'utf8');

const clients = new Set();

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8'
};

function readResults() {
  try {
    const raw = fs.readFileSync(RESULTS_FILE, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('Nie udało się odczytać wyników:', err);
    return [];
  }
}

function writeResults(results) {
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2), 'utf8');
}

function normalizeName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function sanitizeGroup(group) {
  return String(group || '').trim().replace(/\s+/g, ' ').slice(0, 60);
}

function leaderboard(results = readResults()) {
  return [...results].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.seconds !== b.seconds) return a.seconds - b.seconds;
    return new Date(a.submittedAt) - new Date(b.submittedAt);
  }).map((item, index) => ({ ...item, rank: index + 1 }));
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Nie znaleziono strony.');
}

function badRequest(res, message) {
  sendJson(res, 400, { error: message });
}

function forbidden(res) {
  sendJson(res, 403, { error: 'Nieprawidłowy PIN administratora.' });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error('Zbyt duże dane.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error('Nieprawidłowy JSON.'));
      }
    });
    req.on('error', reject);
  });
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function publicQuestions() {
  return questions.map(q => ({
    id: q.id,
    category: q.category,
    question: q.question,
    options: shuffle(q.options).map(o => ({ id: o.id, text: o.text }))
  }));
}

function gradeAnswers(answerList) {
  const answerMap = new Map();
  for (const ans of Array.isArray(answerList) ? answerList : []) {
    answerMap.set(String(ans.id), String(ans.selectedOptionId || ''));
  }

  let score = 0;
  const review = questions.map(q => {
    const selectedOptionId = answerMap.get(q.id) || null;
    const selected = q.options.find(o => o.id === selectedOptionId);
    const correct = q.options.find(o => o.id === q.correctOptionId);
    const isCorrect = selectedOptionId === q.correctOptionId;
    if (isCorrect) score += 1;
    return {
      id: q.id,
      question: q.question,
      selectedOptionId,
      selectedText: selected ? selected.text : 'Brak odpowiedzi',
      correctOptionId: q.correctOptionId,
      correctText: correct ? correct.text : '',
      isCorrect,
      explanation: q.explanation
    };
  });

  return { score, total: questions.length, review };
}

function broadcastLeaderboard() {
  const data = JSON.stringify({ type: 'leaderboard', results: leaderboard() });
  for (const res of clients) {
    try {
      res.write(`event: leaderboard\ndata: ${data}\n\n`);
    } catch (err) {
      clients.delete(res);
    }
  }
}

function checkPin(req, url) {
  const headerPin = req.headers['x-admin-pin'];
  const queryPin = url.searchParams.get('pin');
  return (headerPin && headerPin === ADMIN_PIN) || (queryPin && queryPin === ADMIN_PIN);
}

function csvEscape(value) {
  const s = String(value ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function exportCsv(results) {
  const rows = [['Miejsce', 'Imię / podpis', 'Grupa', 'Punkty', 'Liczba pytań', 'Procent', 'Czas (s)', 'Data wysłania']];
  for (const r of leaderboard(results)) {
    rows.push([r.rank, r.name, r.group || '', r.score, r.total, Math.round((r.score / r.total) * 100), r.seconds, r.submittedAt]);
  }
  return rows.map(row => row.map(csvEscape).join(';')).join('\n');
}

function serveStatic(req, res, pathname) {
  let safePath = decodeURIComponent(pathname);
  if (safePath === '/') safePath = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) return notFound(res);

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return notFound(res);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': mimeTypes[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=3600'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/questions') {
      return sendJson(res, 200, { questions: publicQuestions(), total: questions.length });
    }

    if (req.method === 'GET' && pathname === '/api/results') {
      return sendJson(res, 200, { results: leaderboard(), totalQuestions: questions.length });
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write(`event: leaderboard\ndata: ${JSON.stringify({ type: 'leaderboard', results: leaderboard() })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }

    if (req.method === 'POST' && pathname === '/api/result') {
      const body = await readBody(req);
      const name = normalizeName(body.name);
      const group = sanitizeGroup(body.group);
      const clientId = String(body.clientId || '').slice(0, 100);
      const seconds = Math.max(1, Math.min(60 * 60, Number(body.seconds || 0)));
      if (!name) return badRequest(res, 'Podaj imię lub podpis uczestnika.');
      if (!clientId) return badRequest(res, 'Brakuje identyfikatora urządzenia. Odśwież stronę i spróbuj ponownie.');

      const graded = gradeAnswers(body.answers);
      const results = readResults();
      const existingIndex = results.findIndex(r => r.clientId === clientId);
      const result = {
        id: clientId,
        clientId,
        name,
        group,
        score: graded.score,
        total: graded.total,
        seconds,
        submittedAt: new Date().toISOString(),
        answers: graded.review.map(r => ({ id: r.id, selectedOptionId: r.selectedOptionId, isCorrect: r.isCorrect }))
      };

      if (existingIndex >= 0) {
        // Pozwala naprawić wysyłkę po odświeżeniu, ale nie dopisuje tej samej osoby dwa razy.
        results[existingIndex] = result;
      } else {
        results.push(result);
      }

      writeResults(results);
      broadcastLeaderboard();
      return sendJson(res, 200, { result: { ...result, rank: leaderboard(results).find(r => r.clientId === clientId)?.rank || null }, review: graded.review, leaderboard: leaderboard(results) });
    }

    if (req.method === 'POST' && pathname === '/api/reset') {
      if (!checkPin(req, url)) return forbidden(res);
      writeResults([]);
      broadcastLeaderboard();
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'GET' && pathname === '/api/export.csv') {
      if (!checkPin(req, url)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Nieprawidłowy PIN administratora.');
      }
      const csv = '\uFEFF' + exportCsv(readResults());
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="wyniki_quizu_woloskiego.csv"'
      });
      return res.end(csv);
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: err.message || 'Błąd serwera.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Quiz Wołoski działa.');
  console.log(`Adres lokalny: http://localhost:${PORT}`);
  console.log('Dla uczestników w tej samej sieci użyj adresu IP komputera, np. http://192.168.1.10:' + PORT);
  console.log('Panel prowadzącego: /admin.html');
  console.log('PIN administratora: ' + ADMIN_PIN);
});
