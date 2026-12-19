const STORAGE_KEY = "samyama_study_entries_v1";
const GOAL_KEY = "samyama_weekly_goal_v1";

const $ = (id) => document.getElementById(id);
const state = { entries: [], goal: 10, currentPage: "dashboard" };

function localISODate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function parseLocalDate(value) {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return null;
  date.setHours(0, 0, 0, 0);
  return date;
}
function formatDate(value) {
  const date = parseLocalDate(value);
  return date ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : value;
}
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function loadData() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    state.entries = Array.isArray(stored) ? stored.filter(isValidStoredEntry) : [];
  } catch { state.entries = []; }
  const savedGoal = Number(localStorage.getItem(GOAL_KEY));
  state.goal = Number.isFinite(savedGoal) && savedGoal >= 1 && savedGoal <= 168 ? savedGoal : 10;
}
function isValidStoredEntry(entry) {
  return entry && typeof entry.id === "string" && typeof entry.date === "string" &&
    typeof entry.subject === "string" && Number.isInteger(Number(entry.minutes)) &&
    Number(entry.minutes) > 0 && Number(entry.minutes) <= 1440 &&
    Number.isInteger(Number(entry.confidence)) && Number(entry.confidence) >= 1 && Number(entry.confidence) <= 5 &&
    Boolean(parseLocalDate(entry.date));
}
function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
}
function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}
function setPage(page) {
  const allowed = ["dashboard", "practice", "history", "wisdom"];
  if (!allowed.includes(page)) page = "dashboard";
  state.currentPage = page;
  document.querySelectorAll(".page").forEach(section => section.classList.toggle("active", section.id === `page-${page}`));
  document.querySelectorAll("[data-page-link]").forEach(button => button.classList.toggle("active", button.dataset.pageLink === page && button.classList.contains("nav-link")));
  const titles = { dashboard: "Dashboard", practice: "Add Practice", history: "Study History", wisdom: "Wisdom Nuggets" };
  $("pageTitle").textContent = titles[page];
  $("sidebar").classList.remove("open");
  if (page === "history") renderHistory();
  if (page === "dashboard") renderDashboard();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function getLastSevenDaysEntries() {
  const today = parseLocalDate(localISODate());
  const start = new Date(today);
  start.setDate(start.getDate() - 6);
  return state.entries.filter(entry => {
    const date = parseLocalDate(entry.date);
    return date && date >= start && date <= today;
  });
}
function sumMinutes(entries) {
  return entries.reduce((total, entry) => total + Number(entry.minutes), 0);
}
function getSubjectStats() {
  const groups = {};
  state.entries.forEach(entry => {
    if (!groups[entry.subject]) groups[entry.subject] = { minutes: 0, confidenceTotal: 0, count: 0 };
    groups[entry.subject].minutes += Number(entry.minutes);
    groups[entry.subject].confidenceTotal += Number(entry.confidence);
    groups[entry.subject].count += 1;
  });
  return Object.entries(groups).map(([subject, data]) => ({
    subject, minutes: data.minutes, averageConfidence: data.confidenceTotal / data.count, count: data.count
  }));
}
function getWeakestSubject() {
  const stats = getSubjectStats();
  if (!stats.length) return null;
  return [...stats].sort((a, b) => a.averageConfidence - b.averageConfidence || b.count - a.count)[0];
}
function renderDashboard() {
  const weekEntries = getLastSevenDaysEntries();
  const weekMinutes = sumMinutes(weekEntries);
  const hours = Math.floor(weekMinutes / 60);
  const mins = weekMinutes % 60;
  const percentage = Math.min(100, Math.round((weekMinutes / (state.goal * 60)) * 100));
  const weakest = getWeakestSubject();

  $("statHours").textContent = `${hours}h ${mins}m`;
  $("statSessions").textContent = String(state.entries.length);
  $("statGoal").textContent = `${percentage}%`;
  $("goalFoot").textContent = `${(weekMinutes / 60).toFixed(1)} of ${state.goal} hours completed`;
  $("statWeakest").textContent = weakest ? weakest.subject : "—";
  $("goalHoursDone").textContent = (weekMinutes / 60).toFixed(1);
  $("goalHoursTotal").textContent = `/ ${state.goal} hrs`;
  $("weeklyGoal").value = state.goal;
  $("goalProgressBar").style.width = `${percentage}%`;
  $("goalCaption").textContent = percentage >= 100
    ? "Your weekly target is complete. Keep a sustainable rhythm."
    : `${Math.max(0, state.goal - weekMinutes / 60).toFixed(1)} hours remaining to reach your goal.`;

  renderSubjectChart();
  renderAlerts(weekMinutes, weakest);
  renderRecent();
}
function renderSubjectChart() {
  const chart = $("subjectChart");
  const stats = getSubjectStats().sort((a, b) => b.minutes - a.minutes);
  if (!stats.length) {
    chart.innerHTML = '<div class="empty-chart">Your subject breakdown will appear here after you log a study session.</div>';
    return;
  }
  const max = Math.max(...stats.map(item => item.minutes), 1);
  chart.innerHTML = stats.slice(0, 6).map(item => {
    const width = Math.max(3, (item.minutes / max) * 100);
    return `<div class="chart-row">
      <span class="chart-subject" title="${escapeHTML(item.subject)}">${escapeHTML(item.subject)}</span>
      <div class="chart-track" role="img" aria-label="${escapeHTML(item.subject)}: ${(item.minutes / 60).toFixed(1)} hours">
        <div class="chart-fill" style="width:${width}%"></div>
      </div>
      <span class="chart-value">${(item.minutes / 60).toFixed(1)}h</span>
    </div>`;
  }).join("");
}
function renderAlerts(weekMinutes, weakest) {
  const alerts = [];
  const today = localISODate();
  const todayEntries = state.entries.filter(entry => entry.date === today);
  if (!todayEntries.length) {
    alerts.push({ good: false, title: "A gentle date-based reminder", text: "No study session is logged for today yet. If you have studied, remember to record it." });
  } else {
    alerts.push({ good: true, title: "Today's effort is recorded", text: `You have logged ${todayEntries.length} session${todayEntries.length === 1 ? "" : "s"} today. Take a moment to reflect on what you learned.` });
  }
  if (weakest && weakest.averageConfidence < 3) {
    alerts.push({ good: false, title: `Revisit ${weakest.subject}`, text: `Its average confidence rating is ${weakest.averageConfidence.toFixed(1)}/5. A short revision session may help.` });
  } else if (state.entries.length && weekMinutes < state.goal * 60) {
    const remaining = ((state.goal * 60 - weekMinutes) / 60).toFixed(1);
    alerts.push({ good: false, title: "Weekly goal in progress", text: `${remaining} study hours remain in your current seven-day goal window.` });
  } else if (state.entries.length) {
    alerts.push({ good: true, title: "Weekly goal reached", text: "You have met your current weekly study target. Maintain a balanced pace." });
  } else {
    alerts.push({ good: false, title: "Your first entry is waiting", text: "Log a session to start seeing subject patterns and personalised insights." });
  }
  $("alertsList").innerHTML = alerts.map(alert => `<div class="alert-item"><span class="alert-dot ${alert.good ? "good" : ""}"></span><div><strong>${escapeHTML(alert.title)}</strong><p>${escapeHTML(alert.text)}</p></div></div>`).join("");
}
function renderRecent() {
  const recent = [...state.entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 4);
  $("recentList").innerHTML = recent.length ? recent.map(entry => `
    <div class="recent-item"><div><strong>${escapeHTML(entry.subject)}</strong><small>${formatDate(entry.date)} · Confidence ${entry.confidence}/5</small></div><span class="recent-time">${entry.minutes} min</span></div>
  `).join("") : '<div class="empty-chart">Your recent sessions will appear here.</div>';
}
function resetForm() {
  $("studyForm").reset();
  $("entryId").value = "";
  $("studyDate").value = localISODate();
  $("practiceHeading").textContent = "Log a study session";
  $("saveEntryBtn").textContent = "Save study session";
  $("formMessage").textContent = "";
  document.querySelectorAll(".field-error").forEach(el => el.textContent = "");
}
function editEntry(id) {
  const entry = state.entries.find(item => item.id === id);
  if (!entry) return;
  setPage("practice");
  $("entryId").value = entry.id;
  $("studyDate").value = entry.date;
  $("studySubject").value = entry.subject;
  $("studyMinutes").value = entry.minutes;
  const radio = document.querySelector(`input[name="confidence"][value="${entry.confidence}"]`);
  if (radio) radio.checked = true;
  $("practiceHeading").textContent = "Edit study session";
  $("saveEntryBtn").textContent = "Update session";
}
function validateStudyForm() {
  let valid = true;
  const dateValue = $("studyDate").value;
  const subject = $("studySubject").value.trim();
  const minutesValue = $("studyMinutes").value;
  const confidence = document.querySelector('input[name="confidence"]:checked');
  const date = parseLocalDate(dateValue);
  const today = parseLocalDate(localISODate());

  $("dateError").textContent = "";
  $("subjectError").textContent = "";
  $("minutesError").textContent = "";
  $("confidenceError").textContent = "";

  if (!dateValue || !date) { $("dateError").textContent = "Enter a valid date."; valid = false; }
  else if (date > today) { $("dateError").textContent = "Future dates are not accepted."; valid = false; }

  if (!subject) { $("subjectError").textContent = "Enter a subject."; valid = false; }
  else if (subject.length > 50) { $("subjectError").textContent = "Subject must be 50 characters or fewer."; valid = false; }

  const minutes = Number(minutesValue);
  if (minutesValue === "" || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    $("minutesError").textContent = "Enter a whole number between 1 and 1,440.";
    valid = false;
  }
  if (!confidence) { $("confidenceError").textContent = "Choose a confidence rating from 1 to 5."; valid = false; }
  return valid ? { date: dateValue, subject, minutes, confidence: Number(confidence.value) } : null;
}
function renderHistory() {
  const search = $("historySearch").value.trim().toLowerCase();
  const from = $("filterFrom").value;
  const to = $("filterTo").value;
  let filtered = [...state.entries].filter(entry => {
    const matchesSubject = entry.subject.toLowerCase().includes(search);
    const matchesFrom = !from || entry.date >= from;
    const matchesTo = !to || entry.date <= to;
    return matchesSubject && matchesFrom && matchesTo;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

  $("historySummary").textContent = `${filtered.length} ${filtered.length === 1 ? "study session" : "study sessions"} shown`;
  $("historyBody").innerHTML = filtered.length ? filtered.map(entry => `
    <tr>
      <td data-label="Date">${formatDate(entry.date)}</td>
      <td data-label="Subject"><strong>${escapeHTML(entry.subject)}</strong></td>
      <td data-label="Duration">${entry.minutes} min</td>
      <td data-label="Confidence"><span class="confidence-pill">${entry.confidence} / 5</span></td>
      <td data-label="Actions" class="action-cell"><button class="table-action" data-edit="${entry.id}">Edit</button><button class="table-action delete" data-delete="${entry.id}">Delete</button></td>
    </tr>
  `).join("") : '<tr><td colspan="5" class="table-empty">No matching sessions found.</td></tr>';
}
function saveGoal(event) {
  event.preventDefault();
  const goal = Number($("weeklyGoal").value);
  if (!Number.isInteger(goal) || goal < 1 || goal > 168) {
    showToast("Enter a weekly goal between 1 and 168 hours.");
    return;
  }
  state.goal = goal;
  localStorage.setItem(GOAL_KEY, String(goal));
  renderDashboard();
  showToast("Weekly goal updated.");
}

document.addEventListener("click", (event) => {
  const pageButton = event.target.closest("[data-page-link]");
  if (pageButton) {
    event.preventDefault();
    setPage(pageButton.dataset.pageLink);
  }
  const editButton = event.target.closest("[data-edit]");
  if (editButton) editEntry(editButton.dataset.edit);
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) {
    const id = deleteButton.dataset.delete;
    const entry = state.entries.find(item => item.id === id);
    if (entry && window.confirm(`Delete the ${entry.subject} session from ${formatDate(entry.date)}? This cannot be undone.`)) {
      state.entries = state.entries.filter(item => item.id !== id);
      saveEntries();
      renderHistory();
      renderDashboard();
      showToast("Study session deleted.");
    }
  }
});

$("studyForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const values = validateStudyForm();
  if (!values) return;
  const existingId = $("entryId").value;
  if (existingId) {
    const index = state.entries.findIndex(entry => entry.id === existingId);
    if (index !== -1) state.entries[index] = { ...state.entries[index], ...values };
    showToast("Study session updated.");
  } else {
    state.entries.push({ id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())), ...values, createdAt: Date.now() });
    showToast("Study session saved.");
  }
  saveEntries();
  resetForm();
  renderDashboard();
  setPage("dashboard");
});
$("cancelEditBtn").addEventListener("click", resetForm);
$("goalForm").addEventListener("submit", saveGoal);
["historySearch", "filterFrom", "filterTo"].forEach(id => $(id).addEventListener("input", renderHistory));
$("clearFilters").addEventListener("click", () => {
  $("historySearch").value = "";
  $("filterFrom").value = "";
  $("filterTo").value = "";
  renderHistory();
});
$("mobileMenu").addEventListener("click", () => $("sidebar").classList.toggle("open"));

function initialise() {
  loadData();
  $("todayLabel").textContent = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  $("studyDate").value = localISODate();
  const hour = new Date().getHours();
  $("welcomeHeading").textContent = hour < 12 ? "A little progress, every day." : hour < 17 ? "Make this session count." : "Reflect, reset and keep growing.";
  renderDashboard();
  renderHistory();
}
initialise();

// ===== SAMYAMA WISDOM NUGGETS =====

const samayamaWisdomNuggets = [
  {
    title: "Abhyāsa · अभ्यास",
    text: "Did you know? The Yoga Sutras describe Abhyāsa as sustained effort towards steadiness. Modern application: build a small, repeatable study routine instead of relying on motivation. Source: Yoga Sutra 1.13–14."
  },
  {
    title: "Dhyāna · ध्यान",
    text: "Dhyāna refers to meditation or sustained attention. Try spending a few quiet minutes settling your attention before studying. Source: Yoga Sutra, Chapter 3."
  },
  {
    title: "Svādhyāya · स्वाध्याय",
    text: "Svādhyāya means self-study. After a study session, ask yourself what you understood, what remains unclear and what needs revision. Source: Yoga Sutra 2.44."
  },
  {
    title: "Santoṣa · संतोष",
    text: "Santoṣa means contentment and is one of the Niyamas in Yoga philosophy. Practise acknowledging what you completed while identifying your next step. Source: Yoga Sutra 2.42."
  },
  {
    title: "Ekāgratā · एकाग्रता",
    text: "Ekāgratā means one-pointed attention. Try studying one subject or task at a time, with unnecessary distractions put aside."
  },
  {
    title: "Abhyāsa in Action",
    text: "Consistency does not require identical study sessions every day. Choose a realistic routine that you can return to, even after a disrupted day."
  }
];

let samayamaWisdomIndex = 0;

function showSamayamaWisdom() {
  const titleElement = document.getElementById("dailyWisdomTitle");
  const textElement = document.getElementById("dailyWisdomText");

  if (!titleElement || !textElement) return;

  const nugget = samayamaWisdomNuggets[samayamaWisdomIndex];

  titleElement.textContent = nugget.title;
  textElement.textContent = nugget.text;
}

const samayamaNextWisdomButton =
  document.getElementById("nextWisdomButton");

if (samayamaNextWisdomButton) {
  samayamaNextWisdomButton.addEventListener("click", () => {
    samayamaWisdomIndex =
      (samayamaWisdomIndex + 1) % samayamaWisdomNuggets.length;

    showSamayamaWisdom();
  });
}

showSamayamaWisdom();
