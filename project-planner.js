import { button, element, statusLine } from './ui.js';
import { downloadFile, field, numberInput } from './tool-ui.js';

const day = 86400000;

export function scheduleProject(tasks) {
  const nodes = new Map();
  for (const task of tasks) {
    if (!/^T[1-9]\d*$/.test(task.id) || nodes.has(task.id)) throw new Error('Each task needs a unique ID such as T1.');
    if (!task.name.trim()) throw new Error(`Enter a name for ${task.id}.`);
    if (!Number.isInteger(task.duration) || task.duration < 0 || task.duration > 10000) {
      throw new Error(`${task.id} needs a whole duration from 0 to 10,000 working days.`);
    }
    nodes.set(task.id, { ...task, after: [], count: 0, start: 0, end: 0 });
  }
  for (const task of nodes.values()) {
    const seen = new Set();
    for (const raw of task.predecessors.toUpperCase().split(/[\s,]+/).filter(Boolean)) {
      const match = /^(T[1-9]\d*)(?:\+(\d{1,4}))?$/.exec(raw);
      if (!match || !nodes.has(match[1]) || match[1] === task.id || seen.has(match[1])) {
        throw new Error(`${task.id} has an invalid or repeated dependency: ${raw}.`);
      }
      const predecessor = match[1];
      seen.add(predecessor);
      task.count++;
      nodes.get(predecessor).after.push({ id: task.id, lag: Number(match[2] || 0) });
    }
  }
  const queue = [...nodes.values()].filter(task => !task.count);
  let horizon = 0;
  for (const task of queue) {
    task.end = task.start + task.duration;
    horizon = Math.max(horizon, task.end);
    for (const { id, lag } of task.after) {
      const successor = nodes.get(id);
      successor.start = Math.max(successor.start, task.end + lag);
      if (--successor.count === 0) queue.push(successor);
    }
  }
  if (queue.length !== tasks.length) throw new Error('Dependencies contain a cycle. Remove a circular dependency to schedule the project.');
  if (horizon > 200000) throw new Error('The schedule exceeds the supported calendar range of 200,000 working days.');
  for (let index = queue.length - 1; index >= 0; index--) {
    const task = queue[index];
    task.lateEnd = task.after.reduce((limit, { id, lag }) => Math.min(limit, nodes.get(id).lateStart - lag), horizon);
    task.lateStart = task.lateEnd - task.duration;
    task.slack = task.lateStart - task.start;
  }
  return { horizon, tasks: [...nodes.values()] };
}

export function workingDates(start, horizon, weekdaysOnly, holidayText) {
  const base = Date.parse(start + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(base) || new Date(base).toISOString().slice(0, 10) !== start) {
    throw new Error('Choose a valid project start date.');
  }
  const holidays = new Set(holidayText.split(/[\s,]+/).filter(Boolean));
  for (const date of holidays) {
    const time = Date.parse(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new Error('Enter holidays as YYYY-MM-DD dates.');
    }
  }
  const dates = [];
  const current = new Date(base);
  while (dates.length <= horizon) {
    if (current.getUTCFullYear() > 9999) throw new Error('The project runs beyond the supported calendar year 9999.');
    const iso = current.toISOString().slice(0, 10);
    const weekday = current.getUTCDay();
    if ((!weekdaysOnly || (weekday !== 0 && weekday !== 6)) && !holidays.has(iso)) dates.push(iso);
    current.setTime(current.getTime() + day);
  }
  return dates;
}

function projectStart() {
  const local = new Date();
  return [local.getFullYear(), String(local.getMonth() + 1).padStart(2, '0'), String(local.getDate()).padStart(2, '0')].join('-');
}

const defaultTasks = [
  { id: 'T1', name: 'Define scope', duration: 2, predecessors: '' },
  { id: 'T2', name: 'Build', duration: 5, predecessors: 'T1' },
  { id: 'T3', name: 'Prepare documentation', duration: 3, predecessors: 'T1' },
  { id: 'T4', name: 'Review and launch', duration: 1, predecessors: 'T2, T3' },
];

function validateDraft(draft) {
  const tasks = draft?.tasks;
  if (typeof draft?.title !== 'string' || typeof draft.start !== 'string' || typeof draft.weekdays !== 'boolean'
      || typeof draft.holidays !== 'string' || !Array.isArray(tasks)
      || tasks.some(task => !task || typeof task.id !== 'string' || typeof task.name !== 'string'
        || typeof task.duration !== 'number' || typeof task.predecessors !== 'string')
      || new Set(tasks.map(task => task.id)).size !== tasks.length || tasks.some(task => !/^T[1-9]\d*$/.test(task.id) || !Number.isSafeInteger(Number(task.id.slice(1))) || Number(task.id.slice(1)) >= Number.MAX_SAFE_INTEGER - 1)) {
    throw new Error('This file is not a valid Project Scheduler project.');
  }
  return draft;
}

export function projectPlanner(content) {
  const storageKey = 'gifts-project-schedule';
  const title = element('input');
  const start = element('input');
  start.type = 'date';
  const weekdays = element('input');
  weekdays.type = 'checkbox';
  const holidays = element('input');
  holidays.placeholder = '2027-01-01, 2027-01-18';
  const settings = element('div', '', 'tool-fields');
  settings.append(field('Project name', title), field('Start date', start), field('Monday to Friday only', weekdays), field('Holidays (YYYY-MM-DD)', holidays));
  const tasksTable = element('table', '', 'work-table task-editor');
  const head = tasksTable.createTHead().insertRow();
  for (const label of ['ID', 'Task', 'Days', 'After', '']) {
    const th = element('th', label);
    th.scope = 'col';
    head.append(th);
  }
  const body = tasksTable.createTBody();
  const scroll = element('div', '', 'work-scroll');
  scroll.append(tasksTable);
  const status = statusLine();
  const chart = element('div', '', 'schedule-results');
  let tasks = [];
  let pending, current, nextId = 1, readJob = 0;
  const exporter = button('Export schedule CSV', exportSchedule);
  exporter.disabled = true;
  const file = element('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  const fileAccess = element('details');
  fileAccess.append(element('summary', 'Project files'), field('Import project JSON', file),
    button('Export project JSON', () => downloadFile(new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' }), 'project.json')),
    button('Start blank project', () => {
      if (tasks.length && !window.confirm('Replace this project with a blank one? Export the project JSON first if you want to keep a copy.')) return;
      readJob++;
      setDraft({ title: '', start: projectStart(), weekdays: true, holidays: '', tasks: [] });
      title.focus();
    }));

  function snapshot() {
    return { title: title.value, start: start.value, weekdays: weekdays.checked, holidays: holidays.value, tasks };
  }
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(snapshot())); } catch { /* Storage unavailable. */ }
  }
  function changed() {
    current = undefined;
    exporter.disabled = true;
    persist();
    clearTimeout(pending);
    pending = setTimeout(calculate, 170);
  }
  function setDraft(draft) {
    title.value = draft.title;
    start.value = draft.start;
    weekdays.checked = draft.weekdays;
    holidays.value = draft.holidays;
    tasks = draft.tasks.map(task => ({ ...task }));
    nextId = Math.max(0, ...tasks.map(task => Number(task.id.slice(1))).filter(Number.isSafeInteger)) + 1;
    renderTasks();
    changed();
  }
  function renderTasks() {
    body.replaceChildren();
    for (const task of tasks) {
      const row = body.insertRow();
      row.insertCell().textContent = task.id;
      const name = element('input');
      name.value = task.name;
      const duration = numberInput(task.duration, { min: 0, max: 10000, step: 1 });
      const after = element('input');
      after.value = task.predecessors;
      for (const [input, property, label] of [[name, 'name', 'Task name'], [duration, 'duration', 'Working days'], [after, 'predecessors', 'Predecessors']]) {
        input.setAttribute('aria-label', task.id + ' ' + label);
        input.addEventListener('input', () => {
          task[property] = property === 'duration' ? Number(input.value || -1) : input.value;
          changed();
        });
        row.insertCell().append(input);
      }
      const remove = button('×', () => {
        tasks = tasks.filter(item => item !== task);
        renderTasks();
        changed();
      }, 'small-action');
      remove.setAttribute('aria-label', 'Remove ' + task.id);
      row.insertCell().append(remove);
    }
  }
  function scheduleRows({ tasks: results, dates }) {
    return results.map(task => {
      const finish = Math.max(task.start, task.end - 1);
      return [task.id, task.name, String(task.duration), dates[task.start], dates[finish], String(task.slack), task.slack === 0 ? 'Yes' : ''];
    });
  }
  const headings = ['ID', 'Task', 'Days', 'Start', 'Finish', 'Float', 'Critical'];
  function renderResults(results, dates, horizon) {
    const gantt = element('div', '', 'gantt');
    gantt.append(element('h3', 'Timeline'));
    const datesBar = element('div', '', 'gantt-dates');
    datesBar.append(element('span', dates[0]), element('span', dates[Math.max(0, horizon - 1)]));
    gantt.append(datesBar);
    for (const task of results) {
      const row = element('div', '', 'gantt-row');
      const label = element('strong', task.id + ' ' + task.name);
      const lane = element('div', '', 'gantt-lane');
      const bar = element('span', '', 'gantt-bar');
      const scale = Math.max(1, horizon);
      bar.style.left = Math.min(99, 100 * task.start / scale) + '%';
      bar.style.width = (task.duration ? 100 * task.duration / scale : 0) + '%';
      bar.classList.toggle('critical', !task.slack);
      bar.classList.toggle('milestone', task.duration === 0);
      lane.title = `${dates[task.start]} → ${dates[Math.max(task.start, task.end - 1)]}${task.slack ? ` · ${task.slack} days float` : ' · Critical'}`;
      lane.append(bar);
      row.append(label, lane);
      gantt.append(row);
    }
    const table = element('table', '', 'work-table');
    const tr = table.createTHead().insertRow();
    for (const heading of headings) {
      const th = element('th', heading);
      th.scope = 'col';
      tr.append(th);
    }
    const tbody = table.createTBody();
    for (const entry of scheduleRows({ tasks: results, dates })) {
      const row = tbody.insertRow();
      for (const cell of entry) row.insertCell().textContent = cell;
    }
    const wrapper = element('div', '', 'work-scroll');
    wrapper.append(table);
    chart.replaceChildren(gantt, wrapper);
  }
  function calculate() {
    clearTimeout(pending);
    try {
      if (!tasks.length) throw new Error('Add a task to generate the schedule.');
      const result = scheduleProject(tasks);
      const dates = workingDates(start.value, result.horizon, weekdays.checked, holidays.value);
      current = { ...result, dates };
      const finish = Math.max(...result.tasks.map(task => Math.max(task.start, task.end - 1)));
      const critical = result.tasks.filter(task => !task.slack).length;
      status.textContent = `${title.value.trim() || 'Project'} · Finishes ${dates[finish]} · ${result.horizon} working days · ${critical} critical tasks`;
      renderResults(result.tasks, dates, result.horizon);
      exporter.disabled = false;
    } catch (error) {
      current = undefined;
      chart.replaceChildren();
      exporter.disabled = true;
      status.textContent = error.message;
    }
  }
  function exportSchedule() {
    if (!current) return;
    const quote = cell => '"' + String(cell).replaceAll('"', '""') + '"';
    const safeText = cell => /^[\s]*[=+@-]/.test(cell) ? "'" + cell : cell;
    const rows = scheduleRows(current).map(([id, name, ...rest]) => [id, safeText(name), ...rest]);
    const csv = [headings, ...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
    downloadFile(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'project-schedule.csv');
  }
  file.addEventListener('change', async () => {
    const job = ++readJob;
    const imported = file.files[0];
    if (!imported) return;
    try {
      const draft = validateDraft(JSON.parse(await imported.text()));
      if (job === readJob) setDraft(draft);
    } catch (error) {
      if (job === readJob) status.textContent = error.message;
    } finally {
      if (job === readJob) file.value = '';
    }
  });
  for (const control of [title, start, weekdays, holidays]) control.addEventListener('input', changed);
  const add = button('Add task', () => {
    tasks.push({ id: 'T' + nextId++, name: 'New task', duration: 1, predecessors: '' });
    renderTasks();
    body.lastElementChild.querySelector('input').select();
    changed();
  });
  content.append(settings, element('p', 'List prerequisite task IDs in After, such as T1, T2. Use T1+2 for a two-day lag and 0 days for a milestone. Purple bars mark critical tasks.', 'description'), scroll, add, exporter, fileAccess, status, chart);
  let draft = { title: 'Example project', start: projectStart(), weekdays: true, holidays: '', tasks: defaultTasks };
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) draft = validateDraft(JSON.parse(saved));
  } catch { /* Start with the example if the saved project cannot be restored. */ }
  setDraft(draft);
  return () => { clearTimeout(pending); readJob++; };
}
