const GAME_MAP = {
  "Feeling Forest": {
    skills: ["Empathy", "Emotional Awareness"],
    keywords: ["feeling", "feelings", "emotion", "emotions", "forest", "sad", "mad", "happy", "scared"],
  },
  "Garden of Gratitude": {
    skills: ["Gratitude"],
    keywords: ["gratitude", "grateful", "thank", "thanks", "thankful", "garden", "appreciate"],
  },
  "Mirror Messages": {
    skills: ["Positive Communication"],
    keywords: ["mirror", "message", "messages", "compliment", "kind words", "positive words"],
  },
  "Listening Tower": {
    skills: ["Active Listening"],
    keywords: ["listen", "listening", "heard", "tower", "attention", "focus", "conversation"],
  },
  "Decision Dock": {
    skills: ["Responsibility", "Decision Making"],
    keywords: ["decision", "choices", "choose", "dock", "responsibility", "responsible", "problem"],
  },
};

const SCORE_KEYWORDS = {
  Empathy: ["help", "helped", "comfort", "included", "listen", "listened", "feel", "friend", "shared", "cared"],
  Respect: ["respect", "polite", "patient", "waited", "asked", "space", "turn", "kind words", "apologized"],
  Teamwork: ["team", "together", "class", "group", "partner", "shared", "cooperated", "joined", "helped"],
  Gratitude: ["thank", "thanks", "thankful", "grateful", "appreciate", "appreciated", "note", "compliment"],
};

const BAD_WORDS = ["stupid", "idiot", "hate", "kill", "shut up", "dumb"];
const STORAGE_KEY = "kindness-tracker-entries";
const DB_NAME = "kindnessTrackerDB";
const DB_STORE = "entries";

const form = document.querySelector("#kindness-form");
const gameInput = document.querySelector("#game-input");
const learningInput = document.querySelector("#learning-input");
const nextStepInput = document.querySelector("#next-step-input");
const actionInput = document.querySelector("#action-input");
const formMessage = document.querySelector("#form-message");
const detectedGame = document.querySelector("#detected-game");
const skillsList = document.querySelector("#skills-list");
const scoreBars = document.querySelector("#score-bars");
const badge = document.querySelector("#badge");
const entryCount = document.querySelector("#entry-count");
const growthChart = document.querySelector("#growth-chart");
const historyList = document.querySelector("#history-list");
const clearData = document.querySelector("#clear-data");
const suggestionBox = document.querySelector("#suggestion-box");
const suggestionText = document.querySelector("#suggestion-text");
const acceptSuggestion = document.querySelector("#accept-suggestion");
const learningSummary = document.querySelector("#learning-summary");
const tabButtons = document.querySelectorAll(".tab-button");
const tabPanels = document.querySelectorAll(".tab-panel");

let currentSuggestion = "";

function normalize(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DB_STORE)) {
        const store = database.createObjectStore(DB_STORE, { keyPath: "id" });
        store.createIndex("timestamp", "timestamp");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadEntries() {
  try {
    const database = await openDatabase();
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readonly");
      const store = transaction.objectStore(DB_STORE);
      const request = store.getAll();
      request.onsuccess = () => {
        resolve(request.result.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => database.close();
    });
  } catch {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }
}

async function addEntry(entry) {
  try {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).put(entry);
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    });
  } catch {
    const entries = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    localStorage.setItem(STORAGE_KEY, JSON.stringify([entry, ...entries]));
  }
}

async function removeEntry(entryId) {
  try {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).delete(entryId);
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    });
  } catch {
    const entries = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.filter((entry) => entry.id !== entryId)));
  }
}

async function clearEntries() {
  try {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(DB_STORE, "readwrite");
      transaction.objectStore(DB_STORE).clear();
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    });
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function detectGame(rawText) {
  const text = normalize(rawText);
  const ranked = Object.entries(GAME_MAP)
    .map(([game, config]) => {
      const score = config.keywords.reduce((total, keyword) => {
        return text.includes(keyword) ? total + keyword.split(" ").length : total;
      }, 0);
      return { game, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const confidence = best.score >= 2 ? "high" : best.score === 1 ? "medium" : "low";

  return {
    game: best.score > 0 ? best.game : "",
    confidence,
    suggestions: ranked.filter((item) => item.score > 0).map((item) => item.game),
  };
}

function looksInvalidAction(text) {
  const clean = normalize(text);
  const letters = clean.replace(/[^a-z]/g, "");
  const uniqueLetters = new Set(letters).size;
  const hasVowels = /[aeiou]/.test(letters);
  const repeatedPattern = /(.)\1{4,}/.test(letters);
  const inappropriate = BAD_WORDS.some((word) => clean.includes(word));

  return (
    clean.length < 10 ||
    letters.length < 6 ||
    uniqueLetters < 4 ||
    !hasVowels ||
    repeatedPattern ||
    inappropriate
  );
}

function looksInvalidGame(text) {
  const clean = normalize(text);
  const letters = clean.replace(/[^a-z]/g, "");
  const detection = detectGame(text);
  const inappropriate = BAD_WORDS.some((word) => clean.includes(word));

  if (detection.game && !inappropriate) return false;

  return clean.length < 3 || letters.length < 3 || new Set(letters).size < 3 || inappropriate;
}

function scoreAction(actionText, learningText = "", nextStepText = "") {
  const text = normalize(`${actionText} ${learningText} ${nextStepText}`);
  const wordCount = text.split(" ").filter(Boolean).length;
  const base = Math.min(4, Math.max(1, Math.floor(wordCount / 4)));

  return Object.fromEntries(
    Object.entries(SCORE_KEYWORDS).map(([skill, words]) => {
      const keywordScore = words.reduce((total, keyword) => {
        return text.includes(keyword) ? total + 2 : total;
      }, 0);
      const detailBonus = wordCount >= 12 ? 2 : wordCount >= 8 ? 1 : 0;
      return [skill, Math.min(10, base + keywordScore + detailBonus)];
    }),
  );
}

function inferSkills(gameName, actionText, learningText, nextStepText) {
  const detected = detectGame(gameName);
  if (detected.game) {
    return {
      game: detected.game,
      skills: GAME_MAP[detected.game].skills,
      matchStatus: detected.confidence,
    };
  }

  const scores = scoreAction(actionText, learningText, nextStepText);
  const topScores = Object.entries(scores)
    .filter(([, score]) => score >= 5)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([skill]) => skill);

  return {
    game: gameName.trim(),
    skills: topScores.length ? topScores : ["Kindness Reflection", "Positive Choices"],
    matchStatus: "typed",
  };
}

function averageScore(scores) {
  const values = Object.values(scores);
  return Math.round(values.reduce((sum, score) => sum + score, 0) / values.length);
}

function renderScores(scores = { Empathy: 0, Respect: 0, Teamwork: 0, Gratitude: 0 }) {
  scoreBars.innerHTML = "";

  Object.entries(scores).forEach(([label, value]) => {
    const row = document.createElement("div");
    row.className = "score-row";
    row.innerHTML = `
      <div class="score-meta">
        <span>${label}</span>
        <span>${value}/10</span>
      </div>
      <div class="score-track">
        <div class="score-fill"></div>
      </div>
    `;
    scoreBars.appendChild(row);
    requestAnimationFrame(() => {
      row.querySelector(".score-fill").style.width = `${value * 10}%`;
    });
  });
}

function renderSkills(skills = []) {
  skillsList.innerHTML = "";

  if (!skills.length) {
    skillsList.innerHTML = "<span>Submit an action to see skills.</span>";
    return;
  }

  skills.forEach((skill) => {
    const pill = document.createElement("span");
    pill.className = "skill-pill";
    pill.textContent = skill;
    skillsList.appendChild(pill);
  });
}

function getWeekDays() {
  const today = new Date();
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    date.setHours(0, 0, 0, 0);
    return date;
  });
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function renderGrowth(entries) {
  const days = getWeekDays();
  const dayScores = days.map((day) => {
    const scores = entries
      .filter((entry) => sameDay(new Date(entry.timestamp), day))
      .map((entry) => averageScore(entry.scores));
    return scores.length ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0;
  });
  const maxScore = Math.max(10, ...dayScores);

  growthChart.innerHTML = "";
  days.forEach((day, index) => {
    const column = document.createElement("div");
    column.className = "chart-column";
    column.innerHTML = `
      <div class="chart-bar" title="${dayScores[index]} average score"></div>
      <div class="chart-label">${day.toLocaleDateString(undefined, { weekday: "short" })}</div>
    `;
    growthChart.appendChild(column);
    requestAnimationFrame(() => {
      const height = Math.max(8, (dayScores[index] / maxScore) * 132);
      column.querySelector(".chart-bar").style.height = `${height}px`;
    });
  });
}

function renderHistory(entries) {
  historyList.innerHTML = "";

  if (!entries.length) {
    historyList.innerHTML = '<p class="intro-copy">No entries yet.</p>';
    return;
  }

  const table = document.createElement("div");
  table.className = "log-table";
  table.setAttribute("role", "table");

  const header = document.createElement("div");
  header.className = "log-row log-head";
  header.setAttribute("role", "row");
  ["Game", "Reflection", "Score", "Date", ""].forEach((label) => {
    const cell = document.createElement("div");
    cell.setAttribute("role", "columnheader");
    cell.textContent = label;
    header.appendChild(cell);
  });
  table.appendChild(header);

  entries.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "log-row";
    item.setAttribute("role", "row");

    const game = document.createElement("div");
    game.className = "log-game";
    game.setAttribute("role", "cell");
    game.textContent = entry.game;
    if (entry.matchStatus === "typed") {
      const custom = document.createElement("span");
      custom.className = "log-chip";
      custom.textContent = "typed match";
      game.append(custom);
    }

    const action = document.createElement("div");
    action.className = "log-reflection";
    action.setAttribute("role", "cell");
    action.append(document.createTextNode(entry.action));

    const learning = document.createElement("span");
    learning.className = "log-learning";
    learning.textContent = entry.learning || "No reflection saved.";
    action.append(learning);

    if (entry.nextStep) {
      const nextStep = document.createElement("span");
      nextStep.className = "log-learning";
      nextStep.textContent = `Next time: ${entry.nextStep}`;
      action.append(nextStep);
    }

    const score = document.createElement("div");
    score.className = "log-score";
    score.setAttribute("role", "cell");
    score.textContent = `${averageScore(entry.scores)}/10`;

    const date = document.createElement("div");
    date.className = "log-date";
    date.setAttribute("role", "cell");
    date.textContent = new Date(entry.timestamp).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });

    const actions = document.createElement("div");
    actions.className = "log-actions";
    actions.setAttribute("role", "cell");
    const remove = document.createElement("button");
    remove.className = "remove-button";
    remove.type = "button";
    remove.textContent = "Remove";
    remove.dataset.entryId = entry.id;
    actions.append(remove);

    item.append(game, action, score, date, actions);
    table.appendChild(item);
  });

  historyList.appendChild(table);
}

function renderDashboard(entries) {
  const latest = entries[0];
  entryCount.textContent = `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`;

  if (!latest) {
    detectedGame.textContent = "Waiting for entry";
    learningSummary.textContent = "Your reflection will appear here after you submit.";
    badge.hidden = true;
    renderSkills();
    renderScores();
  } else {
    detectedGame.textContent = latest.game;
    learningSummary.textContent = latest.nextStep
      ? `${latest.learning} Next time: ${latest.nextStep}`
      : latest.learning || "No reflection saved.";
    renderSkills(latest.skills);
    renderScores(latest.scores);
    const avg = averageScore(latest.scores);
    badge.hidden = avg < 7;
    badge.textContent = avg >= 9 ? "Kindness Leader" : "Kindness Star";
  }

  renderGrowth(entries);
  renderHistory(entries);
}

function updateSuggestion() {
  const detection = detectGame(gameInput.value);
  const suggestedGame = detection.game;
  currentSuggestion = suggestedGame;

  if (gameInput.value.trim() && suggestedGame && detection.confidence !== "high") {
    suggestionText.textContent = `Did you mean: ${suggestedGame}?`;
    suggestionBox.hidden = false;
    acceptSuggestion.hidden = false;
  } else if (gameInput.value.trim() && !suggestedGame) {
    suggestionText.textContent = "No exact match yet. You can still submit this typed game.";
    suggestionBox.hidden = false;
    acceptSuggestion.hidden = true;
  } else {
    suggestionBox.hidden = true;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  formMessage.textContent = "";
  formMessage.classList.remove("success");

  if (
    looksInvalidAction(actionInput.value) ||
    looksInvalidAction(learningInput.value) ||
    looksInvalidAction(nextStepInput.value) ||
    looksInvalidGame(gameInput.value)
  ) {
    formMessage.textContent = "Please enter a real action you completed.";
    return;
  }

  const detection = detectGame(gameInput.value);
  const matchedGame = inferSkills(gameInput.value, actionInput.value, learningInput.value, nextStepInput.value);

  const entry = {
    id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : String(Date.now()),
    game: matchedGame.game,
    originalGameText: gameInput.value.trim(),
    matchStatus: matchedGame.matchStatus || detection.confidence,
    action: actionInput.value.trim(),
    learning: learningInput.value.trim(),
    nextStep: nextStepInput.value.trim(),
    skills: matchedGame.skills,
    scores: scoreAction(actionInput.value, learningInput.value, nextStepInput.value),
    timestamp: new Date().toISOString(),
  };

  await addEntry(entry);
  const entries = await loadEntries();
  renderDashboard(entries);

  form.reset();
  suggestionBox.hidden = true;
  currentSuggestion = "";
  formMessage.textContent = "Saved. Your kindness dashboard has been updated.";
  formMessage.classList.add("success");
});

gameInput.addEventListener("input", updateSuggestion);

acceptSuggestion.addEventListener("click", () => {
  if (!currentSuggestion) return;
  gameInput.value = currentSuggestion;
  suggestionBox.hidden = true;
});

clearData.addEventListener("click", async () => {
  await clearEntries();
  renderDashboard([]);
});

historyList.addEventListener("click", async (event) => {
  const button = event.target.closest(".remove-button");
  if (!button) return;
  await removeEntry(button.dataset.entryId);
  renderDashboard(await loadEntries());
});

tabButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const target = button.dataset.tab;
    tabButtons.forEach((tab) => tab.classList.toggle("active", tab === button));
    tabPanels.forEach((panel) => panel.classList.toggle("active", panel.dataset.panel === target));
  });
});

loadEntries().then(renderDashboard);
