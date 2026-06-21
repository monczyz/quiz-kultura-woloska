const $ = (selector) => document.querySelector(selector);

const els = {
  shareLink: $('#shareLink'),
  copyLink: $('#copyLink'),
  podium: $('#podium'),
  body: $('#leaderboardBody'),
  statCount: $('#statCount'),
  statAverage: $('#statAverage'),
  statTime: $('#statTime'),
  liveStatus: $('#liveStatus'),
  refresh: $('#refresh'),
  exportCsv: $('#exportCsv'),
  resetResults: $('#resetResults'),
  adminPin: $('#adminPin'),
  toast: $('#toast')
};

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  setTimeout(() => els.toast.classList.remove('show'), 2800);
}

function formatTime(seconds) {
  const s = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(s / 60).toString().padStart(2, '0');
  const secs = Math.floor(s % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderPodium(results) {
  if (!results.length) {
    els.podium.className = 'podium empty';
    els.podium.textContent = 'Podium pojawi się, gdy uczestnicy wyślą pierwsze wyniki.';
    return;
  }
  els.podium.className = 'podium large';
  const medals = ['🥇', '🥈', '🥉'];
  const classes = ['first', 'second', 'third'];
  els.podium.innerHTML = results.slice(0, 3).map((r, idx) => `
    <div class="podium-card ${classes[idx] || ''}">
      <div class="medal">${medals[idx] || '🏅'}</div>
      <strong>${escapeHtml(r.name)}</strong>
      <span>${r.score}/${r.total} pkt • ${formatTime(r.seconds)}</span>
    </div>
  `).join('');
}

function renderStats(results) {
  els.statCount.textContent = results.length;
  if (!results.length) {
    els.statAverage.textContent = '0%';
    els.statTime.textContent = '—';
    return;
  }
  const avg = Math.round(results.reduce((sum, r) => sum + (r.score / r.total), 0) / results.length * 100);
  const bestTime = Math.min(...results.map(r => Number(r.seconds || 0)).filter(Boolean));
  els.statAverage.textContent = `${avg}%`;
  els.statTime.textContent = bestTime ? formatTime(bestTime) : '—';
}

function renderTable(results) {
  if (!results.length) {
    els.body.innerHTML = '<tr><td colspan="7">Nie ma jeszcze wyników.</td></tr>';
    return;
  }
  els.body.innerHTML = results.map(r => {
    const date = new Date(r.submittedAt);
    const time = Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    const percent = Math.round((r.score / r.total) * 100);
    return `
      <tr>
        <td class="rank">${r.rank}</td>
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.group || '—')}</td>
        <td>${r.score}/${r.total}</td>
        <td>${percent}%</td>
        <td>${formatTime(r.seconds)}</td>
        <td>${time}</td>
      </tr>
    `;
  }).join('');
}

function render(results) {
  renderStats(results);
  renderPodium(results);
  renderTable(results);
}

async function loadResults() {
  const response = await fetch('/api/results', { cache: 'no-store' });
  if (!response.ok) throw new Error('Nie udało się pobrać wyników.');
  const data = await response.json();
  render(data.results || []);
}

function getPin() {
  return els.adminPin.value.trim() || sessionStorage.getItem('wolosiAdminPin') || '';
}

function rememberPin() {
  const pin = els.adminPin.value.trim();
  if (pin) sessionStorage.setItem('wolosiAdminPin', pin);
}

els.shareLink.textContent = `${window.location.origin}/`;

els.copyLink.addEventListener('click', async () => {
  const link = `${window.location.origin}/`;
  try {
    await navigator.clipboard.writeText(link);
    toast('Link skopiowany.');
  } catch {
    toast(link);
  }
});

els.refresh.addEventListener('click', async () => {
  try { await loadResults(); toast('Wyniki odświeżone.'); } catch (err) { toast(err.message); }
});

els.exportCsv.addEventListener('click', () => {
  const pin = getPin();
  if (!pin) return toast('Wpisz PIN administratora.');
  rememberPin();
  window.location.href = `/api/export.csv?pin=${encodeURIComponent(pin)}`;
});

els.resetResults.addEventListener('click', async () => {
  const pin = getPin();
  if (!pin) return toast('Wpisz PIN administratora.');
  const ok = confirm('Na pewno wyczyścić wszystkie wyniki quizu? Tej operacji nie da się cofnąć.');
  if (!ok) return;
  rememberPin();
  const response = await fetch('/api/reset', { method: 'POST', headers: { 'x-admin-pin': pin } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return toast(data.error || 'Nie udało się wyczyścić wyników.');
  toast('Wyniki wyczyszczone.');
  await loadResults();
});

function connectEvents() {
  if (!window.EventSource) return;
  const es = new EventSource('/api/events');
  es.addEventListener('open', () => {
    els.liveStatus.textContent = 'Połączono';
    els.liveStatus.classList.add('connected');
  });
  es.addEventListener('leaderboard', (event) => {
    try {
      const data = JSON.parse(event.data);
      render(data.results || []);
    } catch {}
  });
  es.addEventListener('error', () => {
    els.liveStatus.textContent = 'Ponowne łączenie…';
    els.liveStatus.classList.remove('connected');
  });
}

loadResults().catch(err => toast(err.message));
connectEvents();
