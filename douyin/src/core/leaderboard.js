import { BEST_KEY } from './constants.js';

const MAX_ENTRIES = 100;
const EMPTY = () => ({
  version: 1,
  best: { classic: 0, rogue: 0 },
  scores: { classic: [], rogue: [] },
  nickname: '',
  sound: true,
  feedTaps: 0,
});

let data = EMPTY();
let loaded = false;
let canSave = false;
let saving = false;
let pending = false;
let saveTimer = null;
let archivePromise = null;

function normalize(raw) {
  const next = EMPTY();
  if (!raw || typeof raw !== 'object') return next;
  for (const mode of ['classic', 'rogue']) {
    const best = Number(raw.best?.[mode]);
    if (Number.isFinite(best) && best > 0) next.best[mode] = Math.floor(best);
    const rows = Array.isArray(raw.scores?.[mode]) ? raw.scores[mode] : [];
    next.scores[mode] = rows
      .filter((row) => row && Number.isFinite(Number(row.score)))
      .map((row) => ({
        id: String(row.id || ''),
        score: Math.max(0, Math.floor(Number(row.score))),
        level: Math.max(1, Math.floor(Number(row.level) || 1)),
        maxCombo: Math.max(0, Math.floor(Number(row.maxCombo) || 0)),
        mode,
        date: Number(row.date) || 0,
        name: typeof row.name === 'string' && row.name.trim() ? row.name.trim().slice(0, 12) : '未命名',
      }))
      .sort((a, b) => b.score - a.score || a.date - b.date)
      .slice(0, MAX_ENTRIES);
  }
  if (typeof raw.nickname === 'string') next.nickname = raw.nickname.trim().slice(0, 12);
  if (typeof raw.sound === 'boolean') next.sound = raw.sound;
  next.feedTaps = Math.max(0, Math.floor(Number(raw.feedTaps) || 0));
  return next;
}

function merge(saved) {
  const next = normalize(saved);
  for (const mode of ['classic', 'rogue']) {
    data.best[mode] = Math.max(data.best[mode] || 0, next.best[mode] || 0);
    const byId = new Map();
    for (const row of [...data.scores[mode], ...next.scores[mode]]) {
      const key = row.id || row.date + ':' + row.score + ':' + row.name;
      byId.set(key, row);
    }
    data.scores[mode] = [...byId.values()]
      .sort((a, b) => b.score - a.score || a.date - b.date)
      .slice(0, MAX_ENTRIES);
  }
  if (!data.nickname && next.nickname) data.nickname = next.nickname;
  if (data.feedTaps === 0 && next.feedTaps) data.feedTaps = next.feedTaps;
  if (!loaded) data.sound = next.sound;
  loaded = true;
}

export function initArchive() {
  if (archivePromise) return archivePromise;
  archivePromise = (async () => {
    try {
      if (typeof dy === 'undefined' || typeof dy.loadArchive !== 'function') return;
      const result = await dy.loadArchive();
      if (!result || !result.ok) return;
      canSave = true;
      if (result.exist && result.archive) {
        let parsed = null;
        try {
          parsed = JSON.parse(result.archive);
        } catch {}
        if (parsed) merge(parsed);
        else loaded = true;
      } else {
        loaded = true;
      }
    } catch {}
  })();
  return archivePromise;
}

export function archiveLoaded() {
  return loaded;
}

export function flushArchive() {
  if (!canSave || !pending || saving) return Promise.resolve();
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  saving = true;
  pending = false;
  return (async () => {
    try {
      const result = await dy.saveArchive(JSON.stringify(data));
      if (!result || !result.ok) {
        pending = true;
        if (result) console.warn('[archive] 保存失败', result.code, result.logid || '');
      }
    } catch {
      pending = true;
    } finally {
      saving = false;
      if (pending && saveTimer === null) {
        saveTimer = setTimeout(() => {
          saveTimer = null;
          flushArchive();
        }, 3000);
      }
    }
  })();
}

export function saveSoon() {
  if (!canSave) return;
  pending = true;
  if (saving || saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushArchive();
  }, 3000);
}

function modeOf(key) {
  return String(key).endsWith('_rogue') ? 'rogue' : 'classic';
}

export function bestScore(key) {
  return data.best[modeOf(key)] || 0;
}

export function setBest(mode, score) {
  const value = Math.max(0, Math.floor(Number(score) || 0));
  if (value <= (data.best[mode] || 0)) return;
  data.best[mode] = value;
  saveSoon();
}

export function bestOf(mode) {
  return data.best[mode === 'rogue' ? 'rogue' : 'classic'] || 0;
}

export function getFeedTaps() {
  return data.feedTaps || 0;
}

export function addFeedTap() {
  data.feedTaps = (data.feedTaps || 0) + 1;
  saveSoon();
  return data.feedTaps;
}

export function soundEnabled() {
  return data.sound !== false;
}

export function setSoundEnabled(value) {
  data.sound = !!value;
  saveSoon();
}

export function getLastNameSync() {
  if (data.nickname) return data.nickname;
  for (const mode of ['classic', 'rogue']) {
    const row = [...data.scores[mode]].reverse().find((r) => r.name && r.name !== '未命名');
    if (row) return row.name;
  }
  return '';
}

export function setLastName(name) {
  data.nickname = String(name || '').trim().slice(0, 12);
  saveSoon();
}

export async function lastNickname() {
  return getLastNameSync();
}

export function scoresFor(mode = 'classic') {
  return [...(data.scores[mode] || [])];
}

export async function getScores(mode = 'classic') {
  return scoresFor(mode);
}

export async function qualifies(score, mode = 'classic') {
  if (score <= 0) return false;
  const top = scoresFor(mode);
  return top.length < MAX_ENTRIES || score > top[top.length - 1].score;
}

let nextId = 1;

export async function addScore(entry) {
  const mode = entry.mode === 'rogue' ? 'rogue' : 'classic';
  const row = {
    id: entry.id || Date.now().toString(36) + '-' + nextId++,
    score: Math.max(0, Math.floor(entry.score || 0)),
    level: Math.max(1, Math.floor(entry.level || 1)),
    maxCombo: Math.max(0, Math.floor(entry.maxCombo || 0)),
    mode,
    date: entry.date || Date.now(),
    name: entry.name || '未命名',
  };
  entry.id = row.id;
  entry.name = row.name;
  const list = [...data.scores[mode], row]
    .sort((a, b) => b.score - a.score || a.date - b.date)
    .slice(0, MAX_ENTRIES);
  data.scores[mode] = list;
  data.best[mode] = Math.max(data.best[mode] || 0, row.score);
  saveSoon();
  return list.findIndex((item) => item.id === row.id) + 1;
}

export async function renameScore(id, name) {
  if (!id) return;
  const nickname = String(name || '').trim().slice(0, 12) || '未命名';
  for (const mode of ['classic', 'rogue']) {
    for (const row of data.scores[mode]) {
      if (row.id === id) row.name = nickname;
    }
  }
  data.nickname = nickname;
  saveSoon();
}

export { BEST_KEY };
