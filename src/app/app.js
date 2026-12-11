'use strict';

const iconPaths = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  tasks: '<path d="m3 6 2 2 3-4m3 3h10M3 13h5m3 0h10M3 19h5m3 0h10"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  timeline: '<path d="M3 5h8m-5 7h12m-8 7h11"/>',
  tag: '<path d="M3 4h8l10 10-7 7L3 10z"/><circle cx="7.5" cy="8" r="1"/>',
  data: '<path d="M4 12v7h16v-7m-8-9v12m-4-4 4 4 4-4"/>',
  update: '<path d="M20 11a8 8 0 1 0-2 6M20 6v5h-5m-3-3v6m-2-2 2 2 2-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4 4"/>',
  grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13m-8 4v5m4-5v5"/>'
};
const key = 'chandan-digital.task-planer.v1';
const colors = ['#2a7449','#a47208','#b95428','#547446','#83604d','#773f59','#43695e'];
const initialData = { version: 1, categories: [
  { id: 'work', name: 'Work', color: colors[0] },
  { id: 'personal', name: 'Personal', color: colors[1] },
  { id: 'learning', name: 'Learning', color: colors[2] }
], tasks: [] };
const statuses = { pending: 'Pending', overdue: 'Overdue', completed: 'Completed' };
const labels = { dashboard: 'Dashboard', tasks: 'Task Manager', calendar: 'Calendar', timeline: 'Timeline' };
const DAY_MS = 86400000;
const PAGE_SIZE = 48;
const KOLKATA = 'Asia/Kolkata';
const KOLKATA_OFFSET = '+05:30';
const dayKeyFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: KOLKATA, year: 'numeric', month: '2-digit', day: '2-digit' });
const headerDateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: KOLKATA, weekday: 'long', day: 'numeric', month: 'short' });
const headerTimeFormat = new Intl.DateTimeFormat('en-IN', { timeZone: KOLKATA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const plainDateFormat = options => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options });
const shortDate = plainDateFormat({ day: 'numeric', month: 'short' });
const longDate = plainDateFormat({ day: 'numeric', month: 'long', year: 'numeric' });
const monthName = plainDateFormat({ month: 'long', year: 'numeric' });
const dayName = plainDateFormat({ weekday: 'short' });
const months = plainDateFormat({ month: 'long' });
const monthShort = plainDateFormat({ month: 'short' });
const workspace = document.querySelector('#workspace');
const dialog = document.querySelector('#dialog');
const dialogBody = document.querySelector('#dialog-body');
const notice = document.querySelector('#notice');
const headerDate = document.querySelector('#today-label');
const headerTime = document.querySelector('#ist-clock');
const taskSearch = document.querySelector('#task-search');
const plannerMain = document.querySelector('#planner-main');
const plannerSidebar = document.querySelector('#planner-sidebar');
const lockScreen = document.querySelector('#lock-screen');
const unlockForm = document.querySelector('#unlock-form');
const unlockInput = document.querySelector('#unlock-secret');
const lockNowButton = document.querySelector('#lock-now');
let noticeTimer;
let storageError;
let data = structuredClone(initialData);
let vault = null;
let activeVaultKey = null;
let storageBusy = false;
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    const record = JSON.parse(saved);
    if (record?.version === vaultVersion) {
      vault = record;
      data = null;
    } else data = validateBackup(record);
  }
} catch (error) {
  storageError = 'Task Planer could not open your saved data. Use Import & backup to restore a copy.';
}

let view = 'dashboard';
let range = 'all';
const defaultFilters = { search: '', category: '', status: '', date: '', month: '', sort: 'manual', page: 0 };
const filters = { ...defaultFilters };
const calendar = { date: todayKey(), mode: 'month', category: '', status: '', page: 0 };
const timeline = { date: todayKey(), mode: 'week', category: '', status: '', page: 0 };
const taskDetails = new WeakMap();
let sortedSource;
const sortedLists = new Map();
const dateLabels = new Map();
let nextDeadline = Infinity;
let lastClockCheck = Date.now();
let lastPlannerDay = todayKey();

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`;
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}
function dateKey(date) {
  return [String(date.getUTCFullYear()).padStart(4, '0'), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0')].join('-');
}
function todayKey() { return dayKeyFormat.format(Date.now()); }
function dateOnly(day) { return new Date(`${day}T12:00:00Z`); }
function addDays(day, count) {
  const date = dateOnly(day);
  date.setUTCDate(date.getUTCDate() + count);
  return dateKey(date);
}
function addMonths(day, count) {
  const date = dateOnly(day);
  const original = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + count);
  const monthEnd = new Date(date);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(original, monthEnd.getUTCDate()));
  return dateKey(date);
}
function weekStart(day) {
  return addDays(day, -(dateOnly(day).getUTCDay() + 6) % 7);
}
function dateText(day, formatter = shortDate) {
  let cache = dateLabels.get(formatter);
  if (!cache) { cache = new Map(); dateLabels.set(formatter, cache); }
  if (!cache.has(day)) {
    if (cache.size >= 256) cache.clear();
    cache.set(day, formatter.format(dateOnly(day)));
  }
  return cache.get(day);
}
function validDate(day) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && dateKey(dateOnly(day)) === day;
}
function validTime(time) {
  return typeof time === 'string' && (time === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time));
}
function stamp(day, time, end = false) {
  return Date.parse(`${day}T${time || (end ? '23:59:59.999' : '00:00')}${KOLKATA_OFFSET}`);
}
function detailsOf(task) {
  let detail = taskDetails.get(task);
  if (!detail) {
    detail = { starts: stamp(task.startDate, task.startTime), due: stamp(task.dueDate, task.dueTime, true), name: task.name.toLowerCase() };
    taskDetails.set(task, detail);
  }
  return detail;
}
function taskStatus(task, now = Date.now()) {
  if (task.completed) return 'completed';
  return detailsOf(task).due < now ? 'overdue' : 'pending';
}
function categoryOf(task) {
  return data.categories.find(category => category.id === task.category) || { name: 'Uncategorised', color: '#527080' };
}
function badge(task) {
  const status = taskStatus(task);
  return `<span class="badge tone-${status}">${statuses[status]}</span>`;
}
function notify(message, error = false) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.classList.toggle('error', error);
  notice.hidden = false;
  if (!error) noticeTimer = setTimeout(() => { notice.hidden = true; }, 3400);
}
function locked() { return vault !== null && activeVaultKey === null; }

async function save(next, restore = false, newTasks = false) {
  if (storageBusy || locked()) return false;
  if (storageError && !restore) {
    notify(storageError, true);
    return false;
  }
  storageBusy = true;
  try {
    const record = vault ? await sealVault(next, activeVaultKey, vault) : next;
    localStorage.setItem(key, JSON.stringify(record));
    if (vault) vault = record;
  } catch (error) {
    notify('Task Planer could not save these changes. Check the space available on this PC.', true);
    return false;
  } finally { storageBusy = false; }
  data = next;
  checkNextDeadline(Date.now());
  storageError = undefined;
  notice.hidden = true;
  if (newTasks && filters.sort === 'manual') filters.page = 0;
  render();
  return true;
}
function byDue(a, b) {
  return detailsOf(a).due - detailsOf(b).due || a.name.localeCompare(b.name);
}
function sortedTasks(order = 'due') {
  if (order === 'manual') return data.tasks;
  if (sortedSource !== data.tasks) {
    sortedSource = data.tasks;
    sortedLists.clear();
  }
  if (!sortedLists.has(order)) {
    const compare = order === 'name' ? (a, b) => a.name.localeCompare(b.name) :
      order === 'latest' ? (a, b) => byDue(b, a) :
      order === 'start' ? (a, b) => detailsOf(a).starts - detailsOf(b).starts : byDue;
    sortedLists.set(order, [...data.tasks].sort(compare));
  }
  return sortedLists.get(order);
}
function option(value, label, current) {
  return `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${escapeHtml(label)}</option>`;
}
function categoryOptions(current, empty = 'All categories') {
  return option('', empty, current) + data.categories.map(category => option(category.id, category.name, current)).join('');
}
function statusOptions(current) {
  return option('', 'All statuses', current) + Object.entries(statuses).map(([id, label]) => option(id, label, current)).join('');
}
function heading(title, detail, right = '') {
  return `<div class="section-head"><div><h1>${title}</h1><p>${detail}</p></div>${right}</div>`;
}
function countText(count) {
  return `${count} ${count === 1 ? 'task' : 'tasks'}`;
}
function categoryLabel(task) {
  const category = categoryOf(task);
  return `<span class="dot" style="--dot:${category.color}"></span> ${escapeHtml(category.name)}`;
}
function taskLink(task) {
  return `<button class="text-button" data-action="edit" data-id="${escapeHtml(task.id)}">${escapeHtml(task.name)}</button>`;
}

function statusCounts() {
  return { pending: 0, overdue: 0, completed: 0 };
}
function statusDescription(counts) {
  return Object.entries(statuses).map(([id, label]) => `${counts[id]} ${label.toLowerCase()}`).join(', ');
}
function duePeriods(tasks, from, to) {
  if (!tasks.length) return [];
  if (range === 'all') {
    from = tasks[0].dueDate;
    to = from;
    for (const { dueDate } of tasks) {
      if (dueDate < from) from = dueDate;
      if (dueDate > to) to = dueDate;
    }
  }
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  const monthIndex = day => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
  const monthsSpanned = monthIndex(to) - monthIndex(from) + 1;
  const monthly = range === 'three' || days > 49;
  const monthStep = Math.ceil(monthsSpanned / 7);
  const dayStep = days <= 7 ? 1 : 7;
  const advance = day => monthly ? addMonths(day, monthStep) : addDays(day, dayStep);
  const buckets = [];
  for (let start = monthly ? `${from.slice(0, 7)}-01` : from; start.length === 10 && start <= to; start = advance(start)) {
    const next = advance(start);
    const end = next.length === 10 ? addDays(next, -1) : to;
    const first = start < from ? from : start;
    const last = end > to ? to : end;
    const label = monthly ? dateText(first, monthShort) : dateText(first);
    const interval = first === last ? dateText(first, longDate) : `${dateText(first)} – ${dateText(last, longDate)}`;
    buckets.push({ first, last, label: monthly && monthsSpanned > 12 ? `${label} ${first.slice(2, 4)}` : label, interval, counts: statusCounts(), total: 0 });
  }
  for (const task of tasks) {
    const bucket = buckets.find(period => task.dueDate >= period.first && task.dueDate <= period.last);
    if (!bucket) continue;
    bucket.counts[taskStatus(task)]++;
    bucket.total++;
  }
  return buckets.some(bucket => bucket.total) ? buckets : [];
}
function dueDateChart(buckets) {
  const peak = Math.max(0, ...buckets.map(bucket => bucket.total));
  const step = Math.max(1, Math.ceil(peak / 4));
  const top = step * 4;
  const countKey = Object.entries(statuses).map(([id, label]) => `<span><i class="dot ${id}"></i>${label}</span>`).join('');
  const content = buckets.length ? `<div class="trend" style="--buckets:${buckets.length}">
    <div class="trend-axis" aria-hidden="true">${[4, 3, 2, 1, 0].map(tick => `<span>${tick * step}</span>`).join('')}</div>
    <div class="trend-plot" role="group" aria-label="Task counts by due date">${buckets.map(bucket => {
      const label = `${bucket.interval} · ${statusDescription(bucket.counts)}`;
      return `<button class="trend-column" data-action="chart-detail" data-breakdown="${escapeHtml(label)}" aria-pressed="false" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"><span class="trend-stack" aria-hidden="true">${Object.entries(bucket.counts).filter(([, count]) => count).map(([status, count]) => `<i class="chart-fill ${status}" style="height:${count / top * 100}%"></i>`).join('')}</span></button>`;
    }).join('')}</div><div class="trend-labels" aria-hidden="true">${buckets.map(bucket => `<span>${bucket.label}</span>`).join('')}</div></div>
    <p id="chart-detail" class="chart-detail" role="status">Select a column for its status counts.</p>` : '<p class="empty chart-empty">Tasks appear here when their due dates fall in this range.</p>';
  return `<section class="panel chart-panel"><div class="panel-title"><div><h2>Tasks by due date</h2><p class="detail">Number of tasks in each period</p></div></div>
    <div class="panel-body"><div class="chart-key">${countKey}</div>${content}</div></section>`;
}
function statusChart(counts, taskCount) {
  let end = 0;
  const slices = Object.entries(counts).filter(([, count]) => count).map(([id, count]) => {
    const start = end;
    end += count / taskCount * 100;
    return `var(--chart-${id}) ${start}% ${end}%`;
  });
  const ring = slices.length ? `--ring:conic-gradient(${slices.join(',')})` : '';
  const completion = taskCount ? `${Math.round(counts.completed / taskCount * 100)}%` : '0%';
  return `<section class="panel chart-panel status-panel"><div class="panel-title"><div><h2>Task progress</h2><p class="detail">Share of tasks in this range</p></div></div>
    <div class="panel-body status-chart"><div class="status-ring" style="${ring}" role="img" aria-label="${completion} completed"><div><strong>${completion}</strong><span>complete</span></div></div>
    <div class="legend status-legend">${Object.entries(statuses).map(([status, label]) => `<div class="legend-line"><span><i class="dot ${status}"></i>${label}</span><strong>${counts[status]}</strong></div>`).join('')}</div></div></section>`;
}

function dashboard() {
  const today = todayKey();
  const monthStart = `${today.slice(0, 7)}-01`;
  const first = range === 'week' ? weekStart(today) : range === 'three' ? addMonths(monthStart, -2) : monthStart;
  const last = range === 'week' ? addDays(first, 6) : addDays(addMonths(monthStart, 1), -1);
  const tasks = data.tasks.filter(task => range === 'all' || (task.startDate <= last && task.dueDate >= first));
  const counts = statusCounts();
  const next = [];
  const groups = new Map([...data.categories, { id: '', name: 'Uncategorised', color: '#527080' }].map(category => [category.id, {
    ...category, count: 0, hours: 0, statuses: statusCounts()
  }]));
  for (const task of tasks) {
    const group = groups.get(task.category);
    group.count++;
    const status = taskStatus(task);
    group.statuses[status]++;
    counts[status]++;
    const detail = detailsOf(task);
    group.hours += (detail.due - detail.starts) / 3600000;
    if (!task.completed && (next.length < 7 || byDue(task, next[6]) < 0)) {
      next.push(task);
      next.sort(byDue);
      if (next.length > 7) next.pop();
    }
  }
  const workload = [...groups.values()].filter(category => category.count).sort((a, b) => b.count - a.count);
  const high = workload[0]?.count || 1;
  const maxHours = Math.max(1, ...workload.map(category => category.hours));
  const durations = workload.map(category => `<div><div class="legend-line"><span><i class="dot" style="--dot:${category.color}"></i>${escapeHtml(category.name)}</span><strong>${Number(category.hours.toFixed(1))} h</strong></div><div class="progress category-progress" aria-hidden="true"><span style="width:${category.hours / maxHours * 100}%;background:${category.color}"></span></div></div>`).join('');
  const workloadChart = workload.map(category => {
    const description = statusDescription(category.statuses);
    return `<div><div class="legend-line"><span>${escapeHtml(category.name)}</span><strong>${category.count}</strong></div><div class="progress category-progress" role="img" aria-label="${escapeHtml(category.name)} · ${description}" title="${description}">${Object.entries(category.statuses).map(([status, count]) => `<span class="chart-fill ${status}" style="width:${count / high * 100}%"></span>`).join('')}</div></div>`;
  }).join('');
  const rangeSelect = `<select id="dashboard-range" aria-label="Dashboard date range">${option('all', 'All dates', range)}${option('week', 'This week', range)}${option('month', 'This month', range)}${option('three', 'Last 3 months', range)}</select>`;
  const tiles = [['all','Total tasks','tasks',tasks.length], ['pending','Pending','clock',counts.pending], ['overdue','Overdue','alert',counts.overdue], ['completed','Completed','check',counts.completed]];
  return heading('Dashboard', 'See what’s due, overdue, and done.', rangeSelect) +
    `<div class="metrics">${tiles.map(([tone, label, symbol, number]) => `<div class="metric metric-${tone}"><div class="metric-head">${label}<span class="metric-icon tone-${tone}">${icon(symbol)}</span></div><div class="metric-number">${number}</div></div>`).join('')}</div>
    <div class="dashboard-grid chart-grid">${dueDateChart(duePeriods(tasks, first, last))}${statusChart(counts, tasks.length)}</div>
    <div class="dashboard-grid"><section class="panel"><div class="panel-title"><h2>Due next</h2><button class="text-button" data-view="tasks">View tasks</button></div><div class="panel-body">
      ${next.map(task => `<div class="task-summary"><div>${taskLink(task)}<span class="detail">${escapeHtml(categoryOf(task).name)} · ${dateText(task.dueDate)} ${escapeHtml(task.dueTime)}</span></div>${badge(task)}</div>`).join('') || '<p class="empty">There are no open tasks in this date range.</p>'}
    </div></section><div class="dashboard-side">${workloadChart ? `<section class="panel"><div class="panel-title"><h2>Tasks by category</h2></div><div class="panel-body legend">${workloadChart}</div></section>` : ''}<section class="panel"><div class="panel-title"><h2>Time by category</h2></div><div class="panel-body legend">${durations || '<p class="detail">Add tasks with dates to see planned time here.</p>'}</div></section></div></div>`;
}

function matches(task, state, now) {
  return (!state.category || task.category === state.category) && (!state.status || taskStatus(task, now) === state.status);
}
function pageOf(tasks, state) {
  state.page = Math.min(state.page, Math.max(0, Math.ceil(tasks.length / PAGE_SIZE) - 1));
  const start = state.page * PAGE_SIZE;
  return tasks.slice(start, start + PAGE_SIZE);
}
function pages(total, state, reorderable = false) {
  if (total <= PAGE_SIZE) return '';
  const start = state.page * PAGE_SIZE;
  return `<div class="pager"><span>${start + 1}–${Math.min(start + PAGE_SIZE, total)} of ${total} tasks</span><div>
    <button class="icon-button" data-action="page-items" data-direction="-1" aria-label="Previous page"${start ? (reorderable ? ' data-drop-page="-1" title="Drop a task to move it to the previous page"' : '') : ' disabled'}>${icon('left')}</button>
    <button class="icon-button" data-action="page-items" data-direction="1" aria-label="Next page"${start + PAGE_SIZE < total ? (reorderable ? ' data-drop-page="1" title="Drop a task to move it to the next page"' : '') : ' disabled'}>${icon('right')}</button>
  </div></div>`;
}
function matchingTasks() {
  const search = filters.search.toLowerCase();
  const now = Date.now();
  return sortedTasks(filters.sort).filter(task => matches(task, filters, now) && (!search || detailsOf(task).name.includes(search)) &&
    (!filters.month || task.startDate.slice(5, 7) === filters.month) && (!filters.date || (task.startDate <= filters.date && task.dueDate >= filters.date)));
}
async function reorderTask(id, target, after = false) {
  if (locked() || storageBusy || view !== 'tasks' || filters.sort !== 'manual') return;
  const tasks = matchingTasks();
  const from = tasks.findIndex(task => task.id === id);
  if (from < 0) return;
  let to = target;
  if (typeof target === 'string') {
    const anchor = tasks.findIndex(task => task.id === target);
    if (anchor < 0 || anchor === from) return;
    to = anchor + Number(after) - Number(from < anchor);
  }
  to = Math.max(0, Math.min(tasks.length - 1, to));
  if (from === to) return;
  const [moved] = tasks.splice(from, 1);
  tasks.splice(to, 0, moved);
  const visible = new Set(tasks.map(task => task.id));
  let index = 0;
  const reordered = data.tasks.map(task => visible.has(task.id) ? tasks[index++] : task);
  const oldPage = filters.page;
  filters.page = Math.floor(to / PAGE_SIZE);
  if (await save({ ...data, tasks: reordered })) {
    workspace.querySelector(`[data-task-grip="${CSS.escape(id)}"]`)?.focus();
    notify(`Moved ${moved.name} to position ${to + 1} of ${tasks.length}.`);
  } else filters.page = oldPage;
}
function taskTable() {
  const tasks = matchingTasks();
  const manual = filters.sort === 'manual';
  const rows = pageOf(tasks, filters).map((task, pageIndex) => {
    const toggle = task.completed ? 'Reopen' : 'Done';
    const id = escapeHtml(task.id);
    const position = filters.page * PAGE_SIZE + pageIndex;
    const canMove = manual && tasks.length > 1;
    const order = canMove ? `<div class="order-controls"><button class="task-grip" draggable="true" data-task-grip="${id}" data-position="${position}" aria-label="Reorder ${escapeHtml(task.name)}" aria-keyshortcuts="ArrowUp ArrowDown" title="Drag or press Up and Down">${icon('grip')}</button><span class="order-step"><button data-action="order-step" data-id="${id}" data-position="${position - 1}" aria-label="Move ${escapeHtml(task.name)} up"${position === 0 ? ' disabled' : ''}>${icon('up')}</button><button data-action="order-step" data-id="${id}" data-position="${position + 1}" aria-label="Move ${escapeHtml(task.name)} down"${position === tasks.length - 1 ? ' disabled' : ''}>${icon('down')}</button></span></div>` : '';
    return `<tr${manual ? ` data-order-row="${id}"` : ''}>${manual ? `<td class="task-order">${order}</td>` : ''}<td class="task-name">${taskLink(task)}</td><td><span class="category-tag">${categoryLabel(task)}</span></td><td class="task-date"><span>${dateText(task.startDate)}</span>${task.startTime ? `<small>${task.startTime}</small>` : ''}</td><td class="task-date"><span>${dateText(task.dueDate)}</span>${task.dueTime ? `<small>${task.dueTime}</small>` : ''}</td><td>${badge(task)}</td>
      <td><div class="actions"><button class="secondary status-action" data-action="toggle" data-id="${escapeHtml(task.id)}" aria-label="${toggle}: ${escapeHtml(task.name)}">${toggle}</button><button class="icon-button" data-action="delete" data-id="${escapeHtml(task.id)}" title="Delete task" aria-label="Delete: ${escapeHtml(task.name)}">${icon('trash')}</button></div></td></tr>`;
  });
  const hint = manual ? 'Drag a handle to reorder, or use its Up and Down keys.' : 'Choose Manual order to move tasks.';
  return `<div class="panel-title list-title"><h2>${countText(tasks.length)}</h2>${rows.length ? `<p class="detail">${hint}</p>` : ''}</div>${rows.length ? `<div class="table-wrap"><table><thead><tr>${manual ? '<th scope="col" class="order-heading"><span class="sr-only">Manual order</span></th>' : ''}<th scope="col">Task</th><th scope="col">Category</th><th scope="col">Starts</th><th scope="col">Due</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>${pages(tasks.length, filters, manual)}` : '<p class="empty">No tasks match these filters.</p>'}`;
}
function taskManager() {
  return heading('Task Manager', 'Arrange your priorities and keep track of what’s done.') + `<div class="panel toolbar task-toolbar">
    <select data-filter="category" aria-label="Filter by category">${categoryOptions(filters.category)}</select>
    <select data-filter="status" aria-label="Filter by status">${statusOptions(filters.status)}</select>
    <select data-filter="month" aria-label="Filter by start month">${option('','All months',filters.month)}${Array.from({length: 12}, (_, index) => option(String(index + 1).padStart(2, '0'), months.format(Date.UTC(2024, index, 1)), filters.month)).join('')}</select>
    <input type="date" data-filter="date" aria-label="Filter by task date" value="${filters.date}">
    <select data-filter="sort" aria-label="Sort tasks">${option('manual','Manual order',filters.sort)}${option('due','Due soonest',filters.sort)}${option('latest','Due latest',filters.sort)}${option('name','Name A–Z',filters.sort)}</select>
    <button class="secondary" data-action="reset-filters">Clear</button>
  </div><section id="task-table" class="panel">${taskTable()}</section>`;
}

function dateTools(state, modes, title) {
  return `<div class="panel-title"><h2>${title}</h2><div class="date-control">
    <button class="icon-button" data-action="previous" aria-label="Previous ${state.mode}">${icon('left')}</button>
    <button class="secondary" data-action="today">Today</button>
    <button class="icon-button" data-action="next" aria-label="Next ${state.mode}">${icon('right')}</button>
    <input type="date" data-period="date" aria-label="Go to date" value="${state.date}">
    <select data-period="mode" aria-label="View period">${modes.map(mode => option(mode, mode[0].toUpperCase() + mode.slice(1), state.mode)).join('')}</select>
    <select data-period="category" aria-label="Filter by category">${categoryOptions(state.category)}</select>
    <select data-period="status" aria-label="Filter by status">${statusOptions(state.status)}</select></div></div>`;
}
function periodTitle(state) {
  if (state.mode === 'month') return dateText(state.date, monthName);
  if (state.mode === 'day') return dateText(state.date, longDate);
  const first = weekStart(state.date);
  return `${dateText(first)} – ${dateText(addDays(first, 6), longDate)}`;
}
function calendarView() {
  const today = todayKey();
  const isDay = calendar.mode === 'day';
  const month = calendar.date.slice(0, 7);
  const first = calendar.mode === 'month' ? weekStart(`${month}-01`) : calendar.mode === 'week' ? weekStart(calendar.date) : calendar.date;
  const count = calendar.mode === 'month' ? 42 : calendar.mode === 'week' ? 7 : 1;
  const days = Array.from({ length: count }, (_, index) => addDays(first, index));
  const last = days[count - 1];
  const firstDay = Date.parse(first);
  const previewLimit = calendar.mode === 'month' ? 4 : 8;
  const headers = days.slice(0, 7).map(day => `<div class="day-head">${dateText(day, dayName)}</div>`).join('');
  const buckets = days.map(() => ({ items: [], total: 0 }));
  const now = Date.now();
  for (const task of sortedTasks()) {
    if (task.dueDate < first || task.startDate > last || !matches(task, calendar, now)) continue;
    const from = task.startDate <= first ? 0 : Math.round((Date.parse(task.startDate) - firstDay) / DAY_MS);
    const until = task.dueDate >= last ? count - 1 : Math.round((Date.parse(task.dueDate) - firstDay) / DAY_MS);
    for (let index = from; index <= until; index++) {
      const bucket = buckets[index];
      bucket.total++;
      if (isDay || bucket.items.length < previewLimit) bucket.items.push(task);
    }
  }
  const cells = days.map((day, index) => {
    const { items, total } = buckets[index];
    const events = isDay ? pageOf(items, calendar) : items;
    const more = !isDay && total - items.length;
    return `<div class="day-cell${day === today ? ' today' : ''}${calendar.mode === 'month' && !day.startsWith(month) ? ' outside' : ''}${calendar.mode !== 'month' ? ' weekday' : ''}" data-drop-date="${day}"><button class="day-number" data-action="new" data-date="${day}" aria-label="New task on ${dateText(day, longDate)}">${Number(day.slice(-2))}</button>
      ${events.map(task => `<div class="event-row" style="--category:${categoryOf(task).color}"><button class="calendar-event" title="${escapeHtml(task.name)} · ${statuses[taskStatus(task, now)]}" draggable="true" data-action="edit" data-id="${escapeHtml(task.id)}" data-drag-date="${day}">${task.startDate === day && task.startTime ? `${task.startTime} ` : ''}${escapeHtml(task.name)}</button>${task.dueDate === day && count > 1 ? `<button class="event-resize" title="Drag to change due date" aria-label="Change due date for ${escapeHtml(task.name)}" draggable="true" data-action="edit" data-id="${escapeHtml(task.id)}" data-drag-date="${day}" data-resize="true">${icon('right')}</button>` : ''}</div>`).join('')}
      ${more ? `<button class="text-button calendar-more" data-action="calendar-day" data-date="${day}" aria-label="Show ${more} more on ${dateText(day, longDate)}">+${more} more</button>` : ''}</div>`;
  }).join('');
  const grid = isDay ? 'day-grid one' : 'day-grid';
  return heading('Calendar', 'Click a date to add a task. Drag a task to move it.') + `<section class="panel calendar">${dateTools(calendar, ['month','week','day'], periodTitle(calendar))}<div class="calendar-scroll calendar-body"><div class="${grid}">${headers}</div><div class="${grid}">${cells}</div></div>${isDay ? pages(buckets[0].total, calendar) : ''}</section>`;
}
function timelineView() {
  const today = todayKey();
  const single = timeline.mode === 'day';
  const first = single ? timeline.date : weekStart(timeline.date);
  const last = single ? first : addDays(first, 6);
  const slots = single ? Array.from({ length: 12 }, (_, index) => index * 2) : Array.from({ length: 7 }, (_, index) => addDays(first, index));
  const titles = slots.map(slot => single ? `${String(slot).padStart(2, '0')}:00` : `${dateText(slot, dayName)} ${Number(slot.slice(-2))}`);
  const now = Date.now();
  const tasks = sortedTasks('start').filter(task => task.startDate <= last && task.dueDate >= first && matches(task, timeline, now));
  const header = `<div class="time-header">Task</div>${titles.map((title, index) => `<div class="time-header${slots[index] === today ? ' today' : ''}">${title}</div>`).join('')}`;
  const rows = pageOf(tasks, timeline).map(task => `<button class="time-name" data-action="edit" data-id="${escapeHtml(task.id)}">${escapeHtml(task.name)}<br><span class="detail">${escapeHtml(categoryOf(task).name)} · ${statuses[taskStatus(task, now)]}</span></button>` + slots.map(slot => {
    if (!single) return `<span class="time-cell${slot === today ? ' today' : ''}${task.startDate <= slot && task.dueDate >= slot ? ' filled' : ''}" style="--category:${categoryOf(task).color}"></span>`;
    const endHour = `${String(slot + 2).padStart(2, '0')}:00`;
    const start = stamp(first, `${String(slot).padStart(2, '0')}:00`);
    const end = slot === 22 ? stamp(addDays(first, 1), '') : stamp(first, endHour);
    const detail = detailsOf(task);
    const from = Math.max(start, detail.starts);
    const to = Math.min(end, detail.due);
    return `<span class="time-cell${to >= from ? ' filled' : ''}" style="--category:${categoryOf(task).color};--bar:${Math.max(.07, (to - from) / (end - start))};--offset:${Math.min(.93, (from - start) / (end - start))}"></span>`;
  }).join('')).join('');
  return heading('Timeline', 'See how tasks overlap. Select a task to change its dates or times.') + `<section class="panel timeline">${dateTools(timeline, ['week','day'], periodTitle(timeline))}${rows ? `<div class="calendar-scroll"><div class="timeline-grid${single ? ' single-day' : ''}" style="grid-template-columns:minmax(130px,1.9fr) repeat(${single ? 12 : 7}, minmax(${single ? 39 : 45}px,1fr))">${header}${rows}</div></div>${pages(tasks.length, timeline)}` : '<p class="empty">No matching tasks in this period.</p>'}</section>`;
}

function checkNextDeadline(now) {
  nextDeadline = Infinity;
  if (!data) return;
  for (const task of data.tasks) {
    if (task.completed) continue;
    const due = detailsOf(task).due;
    if (due >= now && due < nextDeadline) nextDeadline = due;
  }
}
function refreshClock() {
  const now = Date.now();
  const today = todayKey();
  const caption = headerDateFormat.format(now);
  const time = headerTimeFormat.format(now);
  if (headerDate.textContent !== caption) headerDate.textContent = caption;
  if (headerTime.textContent !== time) headerTime.textContent = time;
  if (locked() || dialog.open || drag || taskDrag) return;
  if (now > nextDeadline || now < lastClockCheck || today !== lastPlannerDay) {
    checkNextDeadline(now);
    if (view === 'tasks') refreshTaskTable();
    else render();
  }
  lastClockCheck = now;
  lastPlannerDay = today;
}
function refreshTaskTable() {
  const table = document.querySelector('#task-table');
  if (table) table.innerHTML = taskTable();
}
function render() {
  const isLocked = locked();
  const showLock = isLocked && lockScreen.hidden;
  plannerSidebar.hidden = isLocked;
  plannerMain.hidden = isLocked;
  lockScreen.hidden = !isLocked;
  document.body.classList.toggle('planner-locked', isLocked);
  if (isLocked) {
    document.title = 'Task Planer is locked';
    if (showLock) {
      unlockForm.reset();
      document.querySelector('#unlock-label').textContent = vault.mode === 'pin' ? 'PIN' : 'Password';
      unlockInput.inputMode = vault.mode === 'pin' ? 'numeric' : 'text';
      refreshUnlockForm();
      if (!unlockInput.disabled) unlockInput.focus();
    }
    return;
  }
  lockNowButton.hidden = !vault;
  for (const button of document.querySelectorAll('nav [data-view]')) {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  workspace.innerHTML = ({ dashboard, tasks: taskManager, calendar: calendarView, timeline: timelineView })[view]();
  if (taskSearch.value !== filters.search) taskSearch.value = filters.search;
  document.title = `${labels[view]} | Task Planer`;
}

function openDialog(title, content) {
  if (locked()) return;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialogBody.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button></div>${content}`;
  if (!dialog.open) dialog.showModal();
  dialogBody.querySelector('[autofocus]')?.focus();
}
function field(title, control) {
  const label = escapeHtml(title);
  return `<label class="field">${label}${control.replace(/^(<input|<select)/, `$1 aria-label="${label}"`)}</label>`;
}
function taskDialog(task, chosenDate) {
  const day = chosenDate || todayKey();
  const input = task || { name: '', category: '', startDate: day, dueDate: day, startTime: '', dueTime: '', completed: false };
  openDialog(task ? 'Edit task' : 'New task', `<form id="task-form" data-id="${escapeHtml(task?.id || '')}"><div class="fields">
    ${field('Task name', `<input name="name" required maxlength="240" value="${escapeHtml(input.name)}" autofocus>`)}
    <div class="field-grid">${field('Category', `<select name="category">${categoryOptions(input.category, 'Uncategorised')}</select>`)}
    ${field('Status', `<select name="completed">${option('no', 'Open', input.completed ? 'yes' : 'no')}${option('yes', 'Completed', input.completed ? 'yes' : 'no')}</select>`)}</div>
    <div class="field-grid">${field('Start date', `<input name="startDate" type="date" required value="${input.startDate}">`)}${field('Start time', `<input name="startTime" type="time" value="${input.startTime}">`)}</div>
    <div class="field-grid">${field('Due date', `<input name="dueDate" type="date" required value="${input.dueDate}">`)}${field('Due time', `<input name="dueTime" type="time" value="${input.dueTime}">`)}</div>
    ${task ? '' : `<div class="field-grid">${field('Repeat', `<select name="repeat"><option value="none">Does not repeat</option><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select>`)}${field('Number of tasks', '<input name="count" type="number" value="1" min="2" max="365" disabled>')}</div>`}
  </div><p class="form-error" role="alert" hidden></p><div class="dialog-actions">${task ? `<button type="button" class="danger" data-action="delete" data-id="${escapeHtml(task.id)}">Delete</button>` : ''}<button type="button" class="secondary" data-action="close">Cancel</button><button class="primary" type="submit">${task ? 'Save changes' : 'Add task'}</button></div></form>`);
}
function intervalValid(task) {
  return validDate(task.startDate) && validDate(task.dueDate) && validTime(task.startTime) && validTime(task.dueTime) && stamp(task.startDate, task.startTime) <= stamp(task.dueDate, task.dueTime, true);
}
function formError(form, message) {
  const error = form.querySelector('.form-error');
  error.textContent = message;
  error.hidden = false;
}
async function submitTask(form) {
  const values = new FormData(form);
  const existing = form.dataset.id;
  const task = { id: existing || crypto.randomUUID(), name: values.get('name').trim(), category: values.get('category'),
    completed: values.get('completed') === 'yes', startDate: values.get('startDate'), dueDate: values.get('dueDate'),
    startTime: values.get('startTime'), dueTime: values.get('dueTime') };
  if (!task.name) return formError(form, 'Enter a task name.');
  if (!intervalValid(task)) return formError(form, 'Set the due date and time at or after the start.');
  const repeat = values.get('repeat');
  const count = repeat && repeat !== 'none' ? Number(values.get('count')) : 1;
  const additions = Array.from({ length: count }, (_, index) => {
    if (!index) return task;
    const shift = day => repeat === 'month' ? addMonths(day, index) : addDays(day, index * (repeat === 'week' ? 7 : 1));
    return { ...task, id: crypto.randomUUID(), startDate: shift(task.startDate), dueDate: shift(task.dueDate) };
  });
  if (!additions.every(intervalValid)) return formError(form, 'Some repeat dates go outside the supported date range.');
  const tasks = existing ? data.tasks.map(old => old.id === existing ? task : old) : [...additions, ...data.tasks];
  if (await save({ ...data, tasks }, false, !existing)) {
    dialog.close();
    notify(existing ? 'Task updated.' : `${countText(count)} added.`);
  }
}
function confirmDelete(task) {
  openDialog('Delete task?', `<p class="detail">“${escapeHtml(task.name)}” will be removed from your planner.</p><div class="dialog-actions"><button class="secondary" data-action="close" autofocus>Cancel</button><button class="danger" data-action="confirm-delete" data-id="${escapeHtml(task.id)}">Delete task</button></div>`);
}

let categoryDraft = [];
function categoryDialog() {
  categoryDraft = structuredClone(data.categories);
  openDialog('Categories', `<form id="category-form"><div id="category-rows"></div><button class="secondary" type="button" data-action="add-category">${icon('plus')} Add category</button>
    <p class="form-error" role="alert" hidden></p><div class="dialog-actions"><button class="secondary" type="button" data-action="close">Cancel</button><button class="primary" type="submit">Save categories</button></div></form>`);
  categoryRows();
}
function categoryRows() {
  document.querySelector('#category-rows').innerHTML = categoryDraft.map((item, index) => `<div class="category-row"><input required maxlength="64" aria-label="Category ${index + 1} name" data-cat-name="${index}" value="${escapeHtml(item.name)}"><input type="color" data-cat-color="${index}" aria-label="Category ${index + 1} colour" value="${item.color}"><button type="button" class="icon-button" data-action="remove-category" data-index="${index}" aria-label="Remove category ${index + 1}">${icon('trash')}</button></div>`).join('');
}
async function submitCategories(form) {
  const categories = categoryDraft.map(item => ({ ...item, name: item.name.trim() }));
  if (categories.some(item => !item.name) || new Set(categories.map(item => item.name.toLowerCase())).size !== categories.length) return formError(form, 'Give each category a different name.');
  const valid = new Set(categories.map(item => item.id));
  const tasks = data.tasks.map(task => valid.has(task.category) ? task : { ...task, category: '' });
  if (filters.category && !valid.has(filters.category)) filters.category = '';
  if (calendar.category && !valid.has(calendar.category)) calendar.category = '';
  if (timeline.category && !valid.has(timeline.category)) timeline.category = '';
  if (await save({ ...data, categories, tasks })) { dialog.close(); notify('Categories saved.'); }
}

function validateBackup(value) {
  if (value?.version !== 1 || !Array.isArray(value.categories) || !Array.isArray(value.tasks)) throw new Error('Choose a Task Planer backup file.');
  const isText = (text, length) => typeof text === 'string' && text.trim().length > 0 && text.length <= length;
  const categories = value.categories.map(category => {
    if (!isText(category?.id, 100) || !isText(category.name, 64) || !/^#[a-f\d]{6}$/i.test(category.color)) throw new Error('The backup has an invalid category.');
    return { id: category.id, name: category.name, color: category.color };
  });
  const categoryIds = new Set(categories.map(category => category.id));
  if (categoryIds.size !== categories.length || new Set(categories.map(category => category.name.trim().toLowerCase())).size !== categories.length) throw new Error('The backup has duplicate categories.');
  const tasks = value.tasks.map(task => {
    if (!isText(task?.id, 100) || !isText(task.name, 240) || !intervalValid(task) || (task.category !== '' && !categoryIds.has(task.category)) || typeof task.completed !== 'boolean') throw new Error('The backup has an invalid task.');
    const { id, name, category, startDate, startTime, dueDate, dueTime, completed } = task;
    return { id, name, category, startDate, startTime, dueDate, dueTime, completed };
  });
  if (new Set(tasks.map(task => task.id)).size !== tasks.length) throw new Error('The backup has duplicate tasks.');
  return { version: 1, categories, tasks };
}

function parseCSV(text) {
  const rows = [];
  let fields = [];
  let value = '';
  let quoted = false;
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { value += '"'; index++; }
      else if (quoted || !value) quoted = !quoted;
      else value += character;
    } else if (!quoted && (character === ',' || character === '\n')) {
      fields.push(value.trim());
      value = '';
      if (character === '\n') { rows.push(fields); fields = []; }
    } else value += character;
  }
  if (quoted) throw new Error('A quoted field in the CSV does not end.');
  return [...rows, [...fields, value.trim()]].filter(row => row.some(Boolean));
}
function csvDate(text) {
  if (validDate(text)) return text;
  const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}
function csvTime(text) {
  if (!text) return '';
  const match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return text;
  const [, hour, minute, meridiem] = match;
  const normalized = meridiem ? Number(hour) % 12 + (meridiem.toUpperCase() === 'PM' ? 12 : 0) : Number(hour);
  if (meridiem && (Number(hour) < 1 || Number(hour) > 12)) return text;
  return `${String(normalized).padStart(2, '0')}:${minute}`;
}
function importCSV(text) {
  const [header, ...rows] = parseCSV(text);
  const normal = header?.map(value => value.toLowerCase().replace(/[^a-z]/g, '')) || [];
  const column = (...names) => normal.findIndex(value => names.includes(value));
  const columns = { name: column('task', 'name', 'taskname'), category: column('category'), startDate: column('startdate'), startTime: column('starttime'),
    dueDate: column('duedate', 'enddate'), dueTime: column('duetime', 'endtime'), color: column('color', 'colour', 'taskcolor'), status: column('status') };
  if (!rows.length || [columns.name, columns.startDate, columns.dueDate].some(index => index < 0)) throw new Error('The CSV needs Task, Start Date and Due Date columns, plus at least one task.');
  const categories = structuredClone(data.categories);
  const incoming = rows.map((row, index) => {
    const value = name => row[columns[name]] || '';
    const name = value('name');
    const catName = value('category');
    const task = { id: crypto.randomUUID(), name, category: '', startDate: csvDate(value('startDate')), startTime: csvTime(value('startTime')),
      dueDate: csvDate(value('dueDate')), dueTime: csvTime(value('dueTime')), completed: /^(completed|done)$/i.test(value('status')) };
    if (!name || name.length > 240 || catName.length > 64 || !intervalValid(task)) throw new Error(`CSV task ${index + 1} has an invalid name, category, date or time. Use YYYY-MM-DD or DD/MM/YYYY dates.`);
    if (catName) {
      let category = categories.find(item => item.name.toLowerCase() === catName.toLowerCase());
      if (!category) {
        const color = value('color');
        category = { id: crypto.randomUUID(), name: catName, color: /^#[a-f\d]{6}$/i.test(color) ? color : colors[categories.length % colors.length] };
        categories.push(category);
      }
      task.category = category.id;
    }
    return task;
  });
  return { next: { ...data, categories, tasks: [...data.tasks, ...incoming] }, count: incoming.length };
}
function dataDialog() {
  openDialog('Import & backup', `<p class="detail">Tasks and categories stay on this PC. Save a backup before moving to another device.</p>
    <div class="data-block"><h3>Save a backup</h3><p class="detail">Export your tasks and categories as a readable JSON file. Keep the file private.</p><button class="secondary" data-action="export">Save backup</button></div>
    <div class="data-block"><h3>Restore a backup</h3><p class="detail">Replace your current planner with one from a Task Planer JSON backup.</p><input id="restore-file" type="file" accept=".json,application/json" hidden><button class="secondary" data-action="pick-restore">Choose backup</button></div>
    <div class="data-block"><h3>Import tasks from a CSV file</h3><p class="detail">In Google Sheets, download the Data tab as a CSV. Use year-month-day or day/month/year for dates. Import adds tasks to your planner.</p><input id="csv-file" type="file" accept=".csv,text/csv" hidden><button class="secondary" data-action="pick-csv">Choose CSV</button></div><p class="form-error" role="alert" hidden></p>`);
}
function exportBackup() {
  if (storageError) return notify(storageError, true);
  const backup = JSON.stringify(data);
  if (new TextEncoder().encode(backup).length > 10 * 1024 * 1024) return notify('This backup is too large to save.', true);
  window.chrome.webview.postMessage(backup);
}

const attemptStorageKey = `${key}.unlock-attempts`;
let memoryAttempts;
let unlockTimer;
let unlockError = '';

function lockAttempts() {
  if (memoryAttempts && memoryAttempts.salt === vault?.salt) return memoryAttempts;
  try {
    const prior = JSON.parse(localStorage.getItem(attemptStorageKey));
    if (prior && prior.salt === vault?.salt && Number.isInteger(prior.count) && prior.count >= 0 &&
        Number.isFinite(prior.until) && prior.until <= Date.now() + 300000) return prior;
  } catch (error) {
    // A missing or damaged attempt counter cannot decrypt protected data.
  }
  return { salt: vault?.salt, count: 0, until: 0 };
}

function recordUnlockFailure() {
  const count = Math.min(20, lockAttempts().count + 1);
  const delay = count >= 5 ? Math.min(300000, 30000 * 2 ** (count - 5)) : 0;
  memoryAttempts = { salt: vault.salt, count, until: Date.now() + delay };
  try { localStorage.setItem(attemptStorageKey, JSON.stringify(memoryAttempts)); }
  catch (error) { /* The in-session counter still limits attempts. */ }
}

function clearUnlockAttempts() {
  memoryAttempts = undefined;
  try { localStorage.removeItem(attemptStorageKey); }
  catch (error) { /* The credential change has already been saved. */ }
}

function refreshUnlockForm() {
  clearTimeout(unlockTimer);
  if (!locked()) return;
  const valid = validVault(vault);
  const wait = Math.ceil((lockAttempts().until - Date.now()) / 1000);
  const error = unlockForm.querySelector('.form-error');
  const submit = unlockForm.querySelector('button[type="submit"]');
  const message = !valid ? 'The saved protected data could not be read.' : wait > 0 ? `Too many attempts. Try again in ${wait} seconds.` : unlockError;
  error.hidden = !message;
  error.textContent = message;
  unlockInput.disabled = submit.disabled = storageBusy || !valid || wait > 0;
  submit.textContent = storageBusy ? 'Checking…' : 'Unlock';
  if (wait > 0 && valid) unlockTimer = setTimeout(refreshUnlockForm, 1000);
}

async function unlockPlanner() {
  if (!locked() || storageBusy || !validVault(vault) || lockAttempts().until > Date.now()) return;
  const credential = unlockInput.value;
  unlockInput.value = '';
  unlockError = '';
  storageBusy = true;
  refreshUnlockForm();
  try {
    const opened = await openVault(vault, credential);
    data = validateBackup(opened.planner);
    activeVaultKey = opened.key;
    clearUnlockAttempts();
    checkNextDeadline(Date.now());
    render();
    workspace.querySelector('h1')?.setAttribute('tabindex', '-1');
    workspace.querySelector('h1')?.focus();
  } catch (error) {
    recordUnlockFailure();
    unlockError = vault.mode === 'pin' ? 'Could not unlock. Check your PIN and try again.' : 'Could not unlock. Check your password and try again.';
  } finally {
    storageBusy = false;
    refreshUnlockForm();
    if (locked() && !unlockInput.disabled) unlockInput.focus();
  }
}

function lockPlanner() {
  if (!vault || locked() || storageBusy) return;
  cancelAnimationFrame(searchFrame);
  clearDrag();
  if (dialog.open) dialog.close();
  dialogBody.replaceChildren();
  workspace.replaceChildren();
  pendingImport = undefined;
  categoryDraft = [];
  activeVaultKey = null;
  data = null;
  sortedSource = undefined;
  sortedLists.clear();
  Object.assign(filters, defaultFilters);
  taskSearch.value = '';
  notice.textContent = '';
  notice.hidden = true;
  unlockError = '';
  view = 'dashboard';
  render();
  window.scrollTo(0, 0);
}

function appLockDialog(remove = false) {
  if (storageError) return notify(storageError, true);
  const currentType = vault?.mode === 'pin' ? 'PIN' : 'password';
  const current = vault ? field(`Current ${currentType}`, `<input name="current" type="password" autocomplete="off" inputmode="${vault.mode === 'pin' ? 'numeric' : 'text'}" maxlength="512" required autofocus>`) : '';
  const mode = vault?.mode || 'pin';
  const credentials = remove ? '' : `
    ${field('Lock type', `<select name="lock-mode">${option('pin', 'PIN', mode)}${option('password', 'Password', mode)}</select>`)}
    ${field('New credential', `<input name="credential" type="password" autocomplete="off" maxlength="512" required ${vault ? '' : 'autofocus'} aria-describedby="credential-help">`)}
    ${field('Confirm credential', '<input name="confirm" type="password" autocomplete="off" maxlength="512" required>')}
    <p class="detail" id="credential-help"></p>`;
  const caption = remove ? 'Enter your current credential to remove the lock.' : vault ?
    'Change your credential or lock the planner now.' :
    'Your planner will ask for your credential each time you open it. Keep your credential safe so you can unlock your tasks.';
  const action = remove ? 'Remove lock' : vault ? 'Save changes' : 'Enable lock';
  openDialog(remove ? 'Remove app lock' : 'App lock', `<p class="detail lock-intro">${caption}</p>
    <form id="credential-form"${remove ? ' data-remove="true"' : ''}><div class="fields">${current}${credentials}</div>
    <p class="form-error" role="alert" hidden></p>
    ${vault && !remove ? '<div class="lock-options"><button type="button" class="secondary" data-action="lock-now">Lock now</button><button type="button" class="text-button" data-action="lock-remove">Remove lock</button></div>' : ''}
    <div class="dialog-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button class="primary" type="submit">${action}</button></div></form>`);
  if (!remove) updateCredentialFields(document.querySelector('#credential-form'));
}

function updateCredentialFields(form) {
  const pin = form.elements['lock-mode'].value === 'pin';
  for (const name of ['credential', 'confirm']) form.elements[name].inputMode = pin ? 'numeric' : 'text';
  form.querySelector('#credential-help').textContent = pin ? 'Use 6 to 64 digits.' : 'Use at least 6 characters. A longer password gives better protection.';
}

async function saveCredential(form) {
  const values = new FormData(form);
  const remove = form.dataset.remove === 'true';
  const mode = values.get('lock-mode');
  const credential = values.get('credential');
  if (!remove) {
    if (!validCredential(mode, credential)) return formError(form, mode === 'pin' ? 'Enter a PIN with 6 to 64 digits.' : 'Enter a password with 6 to 256 characters.');
    if (credential !== values.get('confirm')) return formError(form, 'The two entries do not match.');
  }
  storageBusy = true;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    if (vault) {
      try { await openVault(vault, values.get('current')); }
      catch (error) {
        form.elements.current.value = '';
        form.elements.current.focus();
        return formError(form, 'The current credential could not unlock the planner.');
      }
    }
    const updated = remove ? null : await createVault(data, mode, credential);
    localStorage.setItem(key, JSON.stringify(updated ? updated.record : data));
    vault = updated?.record || null;
    activeVaultKey = updated?.key || null;
    clearUnlockAttempts();
    form.reset();
    dialog.close();
    dialogBody.replaceChildren();
    render();
    notify(remove ? 'App lock removed.' : 'App lock saved.');
  } catch (error) {
    formError(form, 'Task Planer could not save the lock settings.');
  } finally {
    storageBusy = false;
    button.disabled = false;
  }
}

function updateDialog() {
  openDialog('App updates', `<p class="detail" id="app-version">Checking installed version…</p>
    <div class="data-block"><h3>Install a local update</h3><p class="detail">Choose a signed Task Planer update file ending in .tpu. Your tasks stay on this PC.</p>
    <button class="primary" data-action="pick-update">Choose update file</button></div><p id="update-status" class="update-status" aria-live="polite" hidden></p>`);
  window.chrome.webview.postMessage('app-version');
}
window.chrome?.webview?.addEventListener('message', event => {
  if (event.data === 'backup-saved') notify('Backup saved.');
  if (event.data === 'backup-failed') notify('Task Planer could not save the backup to that folder.', true);
  if (event.data.startsWith('version:')) {
    const label = document.querySelector('#app-version');
    if (label) label.textContent = `Installed version ${event.data.slice(8)}`;
  }
  if (event.data.startsWith('update-')) {
    const label = document.querySelector('#update-status');
    if (!label) return;
    label.textContent = event.data.slice(event.data.indexOf(':') + 1);
    label.classList.toggle('form-error', event.data.startsWith('update-error:'));
    label.hidden = false;
  }
});
let pendingImport;
async function readFile(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file under 10 MB.');
    const contents = await file.text();
    if (!dialogBody.contains(input)) return;
    const restore = input.id === 'restore-file';
    const imported = restore ? { next: validateBackup(JSON.parse(contents)) } : importCSV(contents);
    pendingImport = { ...imported, restore };
    const count = restore ? imported.next.tasks.length : imported.count;
    openDialog(restore ? 'Restore this backup?' : 'Import these tasks?', `<p class="detail">${restore ? `Your current planner will be replaced with a backup containing ${countText(count)}.` : `${countText(count)} from the CSV will be added to your planner.`}</p><div class="dialog-actions"><button class="secondary" data-action="data" autofocus>Cancel</button><button class="primary" data-action="confirm-import">${restore ? 'Restore backup' : 'Import tasks'}</button></div>`);
  } catch (error) {
    const message = error instanceof SyntaxError ? 'This file does not contain a readable JSON backup.' : error.message;
    if (dialogBody.contains(input)) { input.value = ''; formError(dialogBody, message); }
  }
}

function movePeriod(action) {
  const state = view === 'timeline' ? timeline : calendar;
  const direction = action === 'previous' ? -1 : 1;
  if (action === 'today') state.date = todayKey();
  else if (state.mode === 'month') state.date = addMonths(state.date, direction);
  else state.date = addDays(state.date, state.mode === 'week' ? direction * 7 : direction);
  state.page = 0;
  render();
}
function changeView(next) {
  if (view !== next) notice.hidden = true;
  view = next;
  render();
  window.scrollTo(0, 0);
}
async function handleClick(event) {
  const button = event.target.closest('button');
  if (!button || locked() || storageBusy) return;
  if (button.dataset.view) { changeView(button.dataset.view); return; }
  const { action, id, date, index } = button.dataset;
  const task = id ? data.tasks.find(item => item.id === id) : undefined;
  switch (action) {
    case 'order-step': reorderTask(id, Number(button.dataset.position)); break;
    case 'calendar-day':
      Object.assign(calendar, { date, mode: 'day', page: 0 });
      render();
      break;
    case 'page-items': {
      const state = view === 'timeline' ? timeline : view === 'calendar' ? calendar : filters;
      const direction = Number(button.dataset.direction);
      state.page = Math.max(0, state.page + direction);
      if (view === 'tasks') refreshTaskTable();
      else render();
      const pager = workspace.querySelector('.pager');
      const nextButton = pager?.querySelector(`[data-direction="${direction}"]:not(:disabled)`);
      (nextButton || pager?.querySelector('button:not(:disabled)'))?.focus();
      break;
    }
    case 'chart-detail':
      workspace.querySelector('.trend-column[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      document.querySelector('#chart-detail').textContent = button.dataset.breakdown;
      break;
    case 'new': taskDialog(undefined, date); break;
    case 'edit': if (task) taskDialog(task); break;
    case 'delete': if (task) confirmDelete(task); break;
    case 'confirm-delete': if (task && await save({ ...data, tasks: data.tasks.filter(item => item.id !== id) })) { dialog.close(); notify('Task deleted.'); } break;
    case 'toggle': if (task && await save({ ...data, tasks: data.tasks.map(item => item.id === id ? { ...item, completed: !item.completed } : item) })) notify(task.completed ? 'Task reopened.' : 'Task completed.'); break;
    case 'categories': categoryDialog(); break;
    case 'add-category':
      categoryDraft.push({ id: crypto.randomUUID(), name: '', color: colors[categoryDraft.length % colors.length] });
      categoryRows();
      dialogBody.querySelector(`[data-cat-name="${categoryDraft.length - 1}"]`)?.focus();
      break;
    case 'remove-category': categoryDraft.splice(Number(index), 1); categoryRows(); break;
    case 'close': dialog.close(); break;
    case 'data': dataDialog(); break;
    case 'app-lock': appLockDialog(); break;
    case 'lock-now': lockPlanner(); break;
    case 'lock-remove': appLockDialog(true); break;
    case 'updates': updateDialog(); break;
    case 'pick-update': window.chrome.webview.postMessage('choose-update'); break;
    case 'export': exportBackup(); break;
    case 'pick-restore': document.querySelector('#restore-file').click(); break;
    case 'pick-csv': document.querySelector('#csv-file').click(); break;
    case 'confirm-import':
      if (pendingImport && await save(pendingImport.next, pendingImport.restore)) {
        dialog.close();
        notify(pendingImport.restore ? 'Backup restored.' : `${countText(pendingImport.count)} imported.`);
        pendingImport = undefined;
      }
      break;
    case 'previous': case 'next': case 'today': movePeriod(action); break;
    case 'reset-filters': Object.assign(filters, defaultFilters); render(); break;
  }
}
document.addEventListener('click', handleClick);
dialog.addEventListener('cancel', event => { if (storageBusy) event.preventDefault(); });
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || dialog.open || locked() || storageBusy) return;
  if (event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'f') {
    event.preventDefault();
    taskSearch.focus();
    taskSearch.select();
    return;
  }
  const grip = event.target.closest('[data-task-grip]');
  if (grip && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    event.preventDefault();
    const direction = event.key === 'ArrowUp' ? -1 : 1;
    reorderTask(grip.dataset.taskGrip, Number(grip.dataset.position) + direction);
  }
});
document.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target === unlockForm && locked()) { void unlockPlanner(); return; }
  if (locked() || storageBusy) return;
  if (event.target.id === 'credential-form') { void saveCredential(event.target); return; }
  if (event.target.id === 'task-form') submitTask(event.target);
  if (event.target.id === 'category-form') submitCategories(event.target);
});
let searchFrame;
document.addEventListener('input', event => {
  if (locked() || storageBusy) return;
  const input = event.target;
  if (input.dataset.filter === 'search') {
    if (view !== 'tasks') {
      Object.assign(filters, defaultFilters, { search: input.value, sort: filters.sort });
      changeView('tasks');
      return;
    }
    filters.search = input.value;
    filters.page = 0;
    cancelAnimationFrame(searchFrame);
    searchFrame = requestAnimationFrame(refreshTaskTable);
  }
  if (input.dataset.catName !== undefined) categoryDraft[input.dataset.catName].name = input.value;
  if (input.dataset.catColor !== undefined) categoryDraft[input.dataset.catColor].color = input.value;
});
document.addEventListener('change', event => {
  if (locked() || storageBusy) return;
  const input = event.target;
  if (input.name === 'lock-mode') updateCredentialFields(input.form);
  if (input.id === 'dashboard-range') { range = input.value; render(); document.querySelector('#dashboard-range').focus(); }
  if (input.dataset.filter && input.dataset.filter !== 'search') {
    filters[input.dataset.filter] = input.value;
    filters.page = 0;
    refreshTaskTable();
  }
  if (input.dataset.period) {
    if (input.dataset.period === 'date' && !validDate(input.value)) return;
    const state = view === 'timeline' ? timeline : calendar;
    state[input.dataset.period] = input.value;
    state.page = 0;
    render();
    workspace.querySelector(`[data-period="${input.dataset.period}"]`)?.focus();
  }
  if (input.name === 'repeat') {
    const count = input.form.elements.count;
    count.disabled = input.value === 'none';
    count.value = count.disabled ? 1 : Math.max(2, Number(count.value));
  }
  if (input.name === 'startDate' && input.form?.id === 'task-form' && input.form.elements.dueDate.value < input.value) input.form.elements.dueDate.value = input.value;
  if (input.id === 'restore-file' || input.id === 'csv-file') void readFile(input);
});
let drag;
let taskDrag;
let orderMark;
function setOrderMark(target, side) {
  if (orderMark?.target === target && orderMark?.side === side) return;
  if (orderMark) orderMark.target.classList.remove(orderMark.side);
  orderMark = target ? { target, side } : undefined;
  if (orderMark) target.classList.add(side);
}
workspace.addEventListener('dragstart', event => {
  if (locked() || storageBusy) { event.preventDefault(); return; }
  const grip = event.target.closest('[data-task-grip]');
  if (grip && view === 'tasks' && filters.sort === 'manual') {
    const row = grip.closest('[data-order-row]');
    taskDrag = { id: grip.dataset.taskGrip, row };
    row.classList.add('row-dragging');
    event.dataTransfer.setData('application/x-task-planer-row', taskDrag.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setDragImage(row, 25, Math.round(row.offsetHeight / 2));
    return;
  }
  const item = event.target.closest('[data-drag-date]');
  if (!item) return;
  drag = { id: item.dataset.id, day: item.dataset.dragDate, resize: item.dataset.resize === 'true' };
  event.dataTransfer.setData('text/plain', 'Task Planer');
  event.dataTransfer.effectAllowed = 'move';
});
workspace.addEventListener('dragover', event => {
  if (taskDrag) {
    const target = event.target.closest('[data-order-row], [data-drop-page]');
    if (!target || target === taskDrag.row) { setOrderMark(); return; }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (target.dataset.dropPage) setOrderMark(target, 'page-drop');
    else {
      const bounds = target.getBoundingClientRect();
      setOrderMark(target, event.clientY < bounds.top + bounds.height / 2 ? 'row-before' : 'row-after');
    }
    return;
  }
  const cell = event.target.closest('[data-drop-date]');
  if (!drag || !cell) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  cell.classList.add('drag-target');
});
workspace.addEventListener('dragleave', event => {
  if (taskDrag) {
    if (orderMark && !orderMark.target.contains(event.relatedTarget)) setOrderMark();
    return;
  }
  const cell = event.target.closest('[data-drop-date]');
  if (cell && !cell.contains(event.relatedTarget)) cell.classList.remove('drag-target');
});
function clearDrag() {
  drag = undefined;
  if (taskDrag) taskDrag.row.classList.remove('row-dragging');
  taskDrag = undefined;
  setOrderMark();
  for (const cell of workspace.querySelectorAll('.drag-target')) cell.classList.remove('drag-target');
}
workspace.addEventListener('dragend', clearDrag);
workspace.addEventListener('drop', async event => {
  if (locked() || storageBusy) { clearDrag(); return; }
  if (taskDrag) {
    const id = taskDrag.id;
    const target = event.target.closest('[data-order-row], [data-drop-page]');
    const after = orderMark?.target === target && orderMark.side === 'row-after';
    clearDrag();
    if (!target) return;
    event.preventDefault();
    if (target.dataset.dropPage) {
      const index = target.dataset.dropPage === '1' ? (filters.page + 1) * PAGE_SIZE : filters.page * PAGE_SIZE - 1;
      reorderTask(id, index);
    } else reorderTask(id, target.dataset.orderRow, after);
    return;
  }
  const day = event.target.closest('[data-drop-date]')?.dataset.dropDate;
  if (!drag || !day) return;
  event.preventDefault();
  const task = data.tasks.find(item => item.id === drag.id);
  const difference = Math.round((Date.parse(day) - Date.parse(drag.day)) / DAY_MS);
  const resize = drag.resize;
  clearDrag();
  if (task && difference) {
    const changed = resize ? { ...task, dueDate: day } : { ...task, startDate: addDays(task.startDate, difference), dueDate: addDays(task.dueDate, difference) };
    if (!intervalValid(changed)) notify('Set the due date at or after the start date.', true);
    else if (await save({ ...data, tasks: data.tasks.map(item => item.id === task.id ? changed : item) })) notify(resize ? 'Due date updated.' : 'Task moved.');
  }
});
for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
checkNextDeadline(lastClockCheck);
refreshClock();
setInterval(refreshClock, 15000);
window.addEventListener('focus', refreshClock);
render();
if (storageError) notify(storageError, true);
window.chrome?.webview?.postMessage('planner-ready');
