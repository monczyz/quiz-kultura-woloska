const $ = (selector) => document.querySelector(selector);

const els = {
  goToStart: $('#goToStart'),
  startPanel: $('#startPanel'),
  form: $('#participantForm'),
  quizPanel: $('#quizPanel'),
  resultPanel: $('#resultPanel'),
  leaderboardPanel: $('#leaderboardPanel'),
  reviewPanel: $('#reviewPanel'),
  questionCounter: $('#questionCounter'),
  timer: $('#timer'),
  progressBar: $('#progressBar'),
  category: $('#questionCategory'),
  questionText: $('#questionText'),
  answersList: $('#answersList'),
  prev: $('#prevQuestion'),
  next: $('#nextQuestion'),
  scoreBig: $('#scoreBig'),
  resultMeta: $('#resultMeta'),
  showLeaderboard: $('#showLeaderboard'),
  refreshLeaderboard: $('#refreshLeaderboard'),
  leaderboardBody: $('#leaderboardBody'),
  podium: $('#podium'),
  showReview: $('#showReview'),
  reviewList: $('#reviewList'),
  toast: $('#toast')
};

const state = {
  participant: null,
  questions: [],
  current: 0,
  answers: {},
  startTime: null,
  timerId: null,
  lastReview: []
};

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  setTimeout(() => els.toast.classList.remove('show'), 2800);
}

function getClientId() {
  const key = 'wolosiQuizClientId';
  let id = localStorage.getItem(key);
  if (!id) {
    id = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
    localStorage.setItem(key, id);
  }
  return id;
}

function showPanel(panel) {
  for (const el of [els.startPanel, els.quizPanel, els.resultPanel, els.leaderboardPanel, els.reviewPanel]) {
    el.classList.add('hidden');
  }
  panel.classList.remove('hidden');
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function formatTime(seconds) {
  const s = Math.max(0, Number(seconds || 0));
  const mins = Math.floor(s / 60).toString().padStart(2, '0');
  const secs = Math.floor(s % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function elapsedSeconds() {
  return Math.max(1, Math.round((Date.now() - state.startTime) / 1000));
}

function startTimer() {
  clearInterval(state.timerId);
  state.timerId = setInterval(() => {
    els.timer.textContent = formatTime(elapsedSeconds());
  }, 500);
}

async function loadQuestions() {
  const response = await fetch('/api/questions', { cache: 'no-store' });
  if (!response.ok) throw new Error('Nie udało się pobrać pytań.');
  const data = await response.json();
  state.questions = data.questions;
}

function renderQuestion() {
  const q = state.questions[state.current];
  if (!q) return;
  const total = state.questions.length;
  els.questionCounter.textContent = `Pytanie ${state.current + 1}/${total}`;
  els.progressBar.style.width = `${((state.current + 1) / total) * 100}%`;
  els.category.textContent = q.category || 'Quiz';
  els.questionText.textContent = q.question;
  els.answersList.innerHTML = '';

  q.options.forEach((option, idx) => {
    const id = `answer-${q.id}-${option.id}`;
    const label = document.createElement('label');
    label.className = 'answer-option';
    if (state.answers[q.id] === option.id) label.classList.add('selected');
    label.innerHTML = `
      <input type="radio" name="answer" id="${id}" value="${option.id}" ${state.answers[q.id] === option.id ? 'checked' : ''}>
      <span><strong>${String.fromCharCode(65 + idx)}.</strong> ${option.text}</span>
    `;
    label.addEventListener('click', () => {
      state.answers[q.id] = option.id;
      renderQuestion();
    });
    els.answersList.appendChild(label);
  });

  els.prev.disabled = state.current === 0;
  els.next.textContent = state.current === total - 1 ? 'Zakończ i wyślij wynik' : 'Dalej';
}

async function submitQuiz() {
  const missing = state.questions.filter(q => !state.answers[q.id]);
  if (missing.length > 0) {
    toast(`Brakuje odpowiedzi: ${missing.length}. Uzupełnij przed wysłaniem.`);
    return;
  }

  els.next.disabled = true;
  els.next.textContent = 'Wysyłanie…';

  const answers = state.questions.map(q => ({ id: q.id, selectedOptionId: state.answers[q.id] }));
  const seconds = elapsedSeconds();
  clearInterval(state.timerId);

  try {
    const response = await fetch('/api/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: getClientId(),
        name: state.participant.name,
        group: state.participant.group,
        seconds,
        answers
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Nie udało się wysłać wyniku.');
    state.lastReview = data.review || [];
    localStorage.setItem('wolosiQuizLastResult', JSON.stringify(data.result));
    renderResult(data.result);
    renderLeaderboard(data.leaderboard || []);
    renderReview(state.lastReview);
    showPanel(els.resultPanel);
  } catch (err) {
    toast(err.message);
    els.next.disabled = false;
    renderQuestion();
    startTimer();
  }
}

function renderResult(result) {
  els.scoreBig.textContent = `${result.score}/${result.total}`;
  const percent = Math.round((result.score / result.total) * 100);
  const place = result.rank ? ` Aktualne miejsce: ${result.rank}.` : '';
  els.resultMeta.textContent = `${percent}% poprawnych odpowiedzi. Czas: ${formatTime(result.seconds)}.${place}`;
}

function renderPodium(results) {
  if (!results.length) {
    els.podium.className = 'podium empty';
    els.podium.textContent = 'Brak wyników. Podium pojawi się po pierwszych zgłoszeniach.';
    return;
  }
  els.podium.className = 'podium';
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

function renderLeaderboard(results) {
  renderPodium(results);
  if (!results.length) {
    els.leaderboardBody.innerHTML = '<tr><td colspan="4">Nie ma jeszcze wyników.</td></tr>';
    return;
  }
  els.leaderboardBody.innerHTML = results.map(r => `
    <tr>
      <td class="rank">${r.rank}</td>
      <td>${escapeHtml(r.name)}</td>
      <td>${r.score}/${r.total}</td>
      <td>${formatTime(r.seconds)}</td>
    </tr>
  `).join('');
}

function renderReview(review) {
  if (!review || !review.length) return;
  els.reviewList.innerHTML = review.map((item, index) => `
    <article class="review-item ${item.isCorrect ? 'correct' : 'incorrect'}">
      <h3>${index + 1}. ${escapeHtml(item.question)}</h3>
      <p><strong>Twoja odpowiedź:</strong> ${escapeHtml(item.selectedText)}</p>
      <p><strong>Poprawna odpowiedź:</strong> ${escapeHtml(item.correctText)}</p>
      <p>${escapeHtml(item.explanation || '')}</p>
    </article>
  `).join('');
}

async function loadLeaderboard() {
  const response = await fetch('/api/results', { cache: 'no-store' });
  if (!response.ok) throw new Error('Nie udało się pobrać rankingu.');
  const data = await response.json();
  renderLeaderboard(data.results || []);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

els.goToStart.addEventListener('click', () => els.startPanel.scrollIntoView({ behavior: 'smooth' }));

els.form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(els.form);
  state.participant = {
    name: String(formData.get('name') || '').trim(),
    group: String(formData.get('group') || '').trim()
  };
  if (!state.participant.name) {
    toast('Wpisz imię lub podpis uczestnika.');
    return;
  }
  try {
    await loadQuestions();
    state.current = 0;
    state.answers = {};
    state.startTime = Date.now();
    els.timer.textContent = '00:00';
    renderQuestion();
    startTimer();
    showPanel(els.quizPanel);
  } catch (err) {
    toast(err.message);
  }
});

els.prev.addEventListener('click', () => {
  if (state.current > 0) {
    state.current -= 1;
    renderQuestion();
  }
});

els.next.addEventListener('click', () => {
  const q = state.questions[state.current];
  if (!state.answers[q.id]) {
    toast('Zaznacz odpowiedź, żeby przejść dalej.');
    return;
  }
  if (state.current === state.questions.length - 1) {
    submitQuiz();
  } else {
    state.current += 1;
    renderQuestion();
  }
});

els.showLeaderboard.addEventListener('click', async () => {
  try { await loadLeaderboard(); } catch (err) { toast(err.message); }
  showPanel(els.leaderboardPanel);
});

els.refreshLeaderboard.addEventListener('click', async () => {
  try { await loadLeaderboard(); toast('Ranking odświeżony.'); } catch (err) { toast(err.message); }
});

els.showReview.addEventListener('click', () => {
  if (!state.lastReview.length) {
    toast('Nie ma jeszcze podsumowania odpowiedzi.');
    return;
  }
  renderReview(state.lastReview);
  showPanel(els.reviewPanel);
});

loadLeaderboard().catch(() => {});
