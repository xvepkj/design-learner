// ============ State ============
const STATE_KEY = 'designKata';
let state = loadState();
let selectedDomain = null;
let currentChallenge = null;
let timerInterval = null;
let timerSeconds = 0;
let timerRunning = false;

function loadState() {
  try {
    const saved = localStorage.getItem(STATE_KEY);
    return saved ? JSON.parse(saved) : { completed: [] };
  } catch {
    return { completed: [] };
  }
}

function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

// ============ DOM References ============
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const homeScreen = $('#home-screen');
const challengeScreen = $('#challenge-screen');
const difficultyPicker = $('#difficulty-picker');
const historySection = $('#history-section');
const historyList = $('#history-list');
const statsRow = $('#stats-row');

// ============ Navigation ============
function showScreen(screen) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  screen.classList.add('active');
  window.scrollTo(0, 0);
}

// ============ Domain Selection ============
$$('.domain-card').forEach(card => {
  card.addEventListener('click', () => {
    $$('.domain-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedDomain = card.dataset.domain;
    difficultyPicker.classList.remove('hidden');
    difficultyPicker.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
});

// ============ Difficulty Selection → Start Challenge ============
$$('.diff-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!selectedDomain) return;
    const difficulty = btn.dataset.difficulty;
    const challenge = pickChallenge(selectedDomain, difficulty);
    if (challenge) {
      startChallenge(challenge);
    } else {
      alert('No challenges found for that combination. Try another difficulty!');
    }
  });
});

function pickChallenge(domain, difficulty) {
  let pool = CHALLENGES.filter(c => c.domain === domain);

  if (difficulty !== 'random') {
    pool = pool.filter(c => c.difficulty === difficulty);
  }

  // Prefer challenges not yet completed
  const completedIds = new Set(state.completed.map(c => c.id));
  const uncompleted = pool.filter(c => !completedIds.has(c.id));

  const source = uncompleted.length > 0 ? uncompleted : pool;
  if (source.length === 0) return null;

  return source[Math.floor(Math.random() * source.length)];
}

// ============ Challenge Screen ============
function startChallenge(challenge) {
  currentChallenge = challenge;
  resetTimer();

  // Fill in challenge details
  const domainLabels = { software: 'Software', electronics: 'Electronics', engineering: 'Engineering' };
  $('#ch-domain').textContent = domainLabels[challenge.domain];
  $('#ch-difficulty').textContent = challenge.difficulty;
  $('#ch-difficulty').className = `badge diff-badge ${challenge.difficulty}`;
  $('#ch-title').textContent = challenge.title;
  $('#ch-description').textContent = challenge.description;

  // Constraints
  const constraintsList = $('#ch-constraints');
  constraintsList.innerHTML = '';
  challenge.constraints.forEach(c => {
    const li = document.createElement('li');
    li.textContent = c;
    constraintsList.appendChild(li);
  });

  // Hints
  const hintsList = $('#ch-hints');
  hintsList.innerHTML = '';
  challenge.hints.forEach(h => {
    const li = document.createElement('li');
    li.textContent = h;
    hintsList.appendChild(li);
  });

  // Solution
  const sol = challenge.referenceSolution;
  $('#sol-summary').textContent = sol.summary;

  // Diagram
  const diagramSection = $('#sol-diagram-section');
  if (sol.diagram) {
    $('#sol-diagram').textContent = sol.diagram;
    diagramSection.classList.remove('hidden');
  } else {
    diagramSection.classList.add('hidden');
  }

  fillSolutionDetails('#sol-components', sol.components);
  fillSolutionDetails('#sol-decisions', sol.keyDecisions);
  fillSolutionDetails('#sol-tradeoffs', sol.tradeoffs);

  // Reset UI state
  $('#user-solution').value = '';
  $('#hints-content').classList.add('hidden');
  $('#solution-content').classList.add('hidden');
  $('#hints-toggle').textContent = 'Show Hints';
  $('#solution-toggle').textContent = 'Reveal Reference Solution';
  $('#complete-btn').disabled = false;

  showScreen(challengeScreen);
}

function fillSolutionDetails(selector, items) {
  const container = $(selector);
  container.innerHTML = '';
  items.forEach(item => {
    if (typeof item === 'string') {
      // Backward compatible: plain string
      const div = document.createElement('div');
      div.className = 'solution-detail-item';
      div.innerHTML = `<div class="solution-detail-title">${escapeHtml(item)}</div>`;
      container.appendChild(div);
    } else {
      // Rich format: { title, detail }
      const div = document.createElement('div');
      div.className = 'solution-detail-item';
      div.innerHTML = `
        <div class="solution-detail-title">${escapeHtml(item.title)}</div>
        <div class="solution-detail-text">${escapeHtml(item.detail)}</div>
      `;
      container.appendChild(div);
    }
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ============ Back Button ============
$('#back-btn').addEventListener('click', () => {
  resetTimer();
  showScreen(homeScreen);
  renderHistory();
});

// ============ Timer ============
$('#timer-start').addEventListener('click', () => {
  if (!timerRunning) {
    timerRunning = true;
    $('#timer-start').classList.add('hidden');
    $('#timer-pause').classList.remove('hidden');
    $('#timer-reset').classList.remove('hidden');
    timerInterval = setInterval(() => {
      timerSeconds++;
      updateTimerDisplay();
    }, 1000);
  }
});

$('#timer-pause').addEventListener('click', () => {
  timerRunning = false;
  clearInterval(timerInterval);
  $('#timer-pause').classList.add('hidden');
  $('#timer-start').classList.remove('hidden');
  $('#timer-start').textContent = 'Resume';
});

$('#timer-reset').addEventListener('click', () => {
  resetTimer();
});

function resetTimer() {
  timerRunning = false;
  clearInterval(timerInterval);
  timerSeconds = 0;
  updateTimerDisplay();
  $('#timer-start').textContent = 'Start Timer';
  $('#timer-start').classList.remove('hidden');
  $('#timer-pause').classList.add('hidden');
  $('#timer-reset').classList.add('hidden');
}

function updateTimerDisplay() {
  const mins = Math.floor(timerSeconds / 60).toString().padStart(2, '0');
  const secs = (timerSeconds % 60).toString().padStart(2, '0');
  $('#timer-display').textContent = `${mins}:${secs}`;
}

// ============ Hints Toggle ============
$('#hints-toggle').addEventListener('click', () => {
  const content = $('#hints-content');
  const btn = $('#hints-toggle');
  if (content.classList.contains('hidden')) {
    content.classList.remove('hidden');
    btn.textContent = 'Hide Hints';
  } else {
    content.classList.add('hidden');
    btn.textContent = 'Show Hints';
  }
});

// ============ Solution Toggle ============
$('#solution-toggle').addEventListener('click', () => {
  const content = $('#solution-content');
  const btn = $('#solution-toggle');
  if (content.classList.contains('hidden')) {
    content.classList.remove('hidden');
    btn.textContent = 'Hide Reference Solution';
  } else {
    content.classList.add('hidden');
    btn.textContent = 'Reveal Reference Solution';
  }
});

// ============ Complete Challenge ============
$('#complete-btn').addEventListener('click', () => {
  if (!currentChallenge) return;

  const entry = {
    id: currentChallenge.id,
    title: currentChallenge.title,
    domain: currentChallenge.domain,
    difficulty: currentChallenge.difficulty,
    timeSpent: timerSeconds,
    completedAt: new Date().toISOString()
  };

  // Avoid duplicate entries for the same challenge
  const existingIndex = state.completed.findIndex(c => c.id === entry.id);
  if (existingIndex >= 0) {
    state.completed[existingIndex] = entry;
  } else {
    state.completed.push(entry);
  }

  saveState();
  $('#complete-btn').textContent = 'Completed!';
  $('#complete-btn').disabled = true;

  setTimeout(() => {
    showScreen(homeScreen);
    renderHistory();
  }, 800);
});

// ============ History / Stats ============
function renderHistory() {
  // Stats
  const total = state.completed.length;
  const byDomain = { software: 0, electronics: 0, engineering: 0 };
  state.completed.forEach(c => { byDomain[c.domain] = (byDomain[c.domain] || 0) + 1; });

  statsRow.innerHTML = `
    <div class="stat-card">
      <span class="stat-number">${total}</span>
      <span class="stat-label">Completed</span>
    </div>
    <div class="stat-card">
      <span class="stat-number">${byDomain.software}</span>
      <span class="stat-label">Software</span>
    </div>
    <div class="stat-card">
      <span class="stat-number">${byDomain.electronics}</span>
      <span class="stat-label">Electronics</span>
    </div>
    <div class="stat-card">
      <span class="stat-number">${byDomain.engineering}</span>
      <span class="stat-label">Engineering</span>
    </div>
  `;

  // List
  if (total === 0) {
    historyList.innerHTML = '<p class="empty-state">No challenges completed yet. Pick a domain above to start!</p>';
    return;
  }

  const domainLabels = { software: 'Software', electronics: 'Electronics', engineering: 'Engineering' };
  const sorted = [...state.completed].reverse();

  historyList.innerHTML = sorted.map(entry => {
    const time = entry.timeSpent > 0
      ? `${Math.floor(entry.timeSpent / 60)}m ${entry.timeSpent % 60}s`
      : '--';
    return `
      <div class="history-item">
        <span class="history-item-title">${entry.title}</span>
        <div class="history-item-meta">
          <span class="badge domain-badge">${domainLabels[entry.domain]}</span>
          <span class="badge diff-badge ${entry.difficulty}">${entry.difficulty}</span>
          <span style="color: var(--text-muted); font-size: 0.85rem;">${time}</span>
        </div>
      </div>
    `;
  }).join('');
}

// ============ Init ============
renderHistory();
