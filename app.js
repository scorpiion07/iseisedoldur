import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.2';

const SUPABASE_URL = 'https://tqvhjubflkwowrmkxtjf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Uw-5zcr7yW5y_Nh7eQ_pDg_4JQgjx49';
const TIME_ZONE = 'Europe/Istanbul';
const NAMES = ['Mert', 'Durdu', 'Ali', 'Cengiz'];
const COLORS = [
  { name: 'Mavi', hex: '#6f95ff' },
  { name: 'Kırmızı', hex: '#ef596f' },
  { name: 'Yeşil', hex: '#4fbd83' },
  { name: 'Sarı', hex: '#e5c83e' },
  { name: 'Mor', hex: '#a879ed' },
  { name: 'Turuncu', hex: '#ff9f56' },
  { name: 'Pembe', hex: '#ff7f9a' },
  { name: 'Turkuaz', hex: '#43c5bd' },
];

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
const pad = (value) => String(value).padStart(2, '0');
const escapeHtml = (value = '') => String(value).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

const state = {
  me: null,
  players: [],
  marks: [],
  activities: [],
  selectedColor: COLORS[0].hex,
  busy: false,
  realtimeTimer: null,
};

function zonedParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
}

function todayKey() {
  const parts = zonedParts();
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dayKey(offset = 0) {
  const base = new Date(`${todayKey()}T12:00:00+03:00`);
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

function currentMinute() {
  const parts = zonedParts();
  return Number(parts.hour) * 60 + Number(parts.minute);
}

function minuteLabel(minute) {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

function dateObject(key) {
  return new Date(`${key}T12:00:00+03:00`);
}

function formatDay(key, options = {}) {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: TIME_ZONE, ...options }).format(dateObject(key));
}

function playerByName(name) {
  return state.players.find((player) => player.name === name);
}

function relationValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

async function fetchAllMarks() {
  const pageSize = 1000;
  const maxRows = 10000;
  const rows = [];

  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await supabase
      .from('daily_marks')
      .select('marked_day,minute_of_day,player_id,players(name,color)')
      .order('marked_day', { ascending: false })
      .order('minute_of_day', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  return rows;
}

function normalizeError(error) {
  const raw = error?.message || String(error || 'Beklenmeyen bir hata oluştu.');
  const lower = raw.toLocaleLowerCase('tr-TR');
  if (lower.includes('duplicate') || lower.includes('unique') || lower.includes('already')) return 'Bu dakika zaten kayıtlı.';
  if (lower.includes('pin')) return 'İsim veya PIN doğru değil.';
  if (lower.includes('future')) return 'Gelecekteki bir saati kaydedemezsin.';
  return raw;
}

function setBusy(value) {
  state.busy = value;
  ['quickAddButton', 'manualAddButton', 'undoButton', 'loginButton', 'saveColorButton'].forEach((id) => {
    const element = $(id);
    if (element) element.disabled = value || (id === 'loginButton' && !loginFormValid());
  });
}

function toast(message, type = 'success') {
  const item = document.createElement('div');
  item.className = `toast ${type === 'error' ? 'error' : ''}`;
  item.textContent = message;
  $('toastRegion').append(item);
  window.setTimeout(() => item.remove(), 3500);
}

function loginFormValid() {
  return Boolean($('playerName').value && /^\d{4}$/.test($('pinInput').value));
}

function updateLoginButton() {
  $('loginButton').disabled = state.busy || !loginFormValid();
}

function updateClock() {
  const parts = zonedParts();
  $('liveClock').textContent = `${parts.hour}:${parts.minute}`;
}

function setDefaultInputs() {
  const now = zonedParts();
  $('manualDate').value = todayKey();
  $('manualDate').max = todayKey();
  $('manualTime').value = `${now.hour}:${now.minute}`;
  $('todayLabel').textContent = formatDay(todayKey(), { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr-TR');
}

function renderColors() {
  $('colorGrid').innerHTML = COLORS.map((color) => `
    <button class="color-choice ${state.selectedColor === color.hex ? 'selected' : ''}" type="button" data-color="${color.hex}" title="${color.name}" aria-label="${color.name}" style="background:${color.hex}"></button>
  `).join('');
  $('colorGrid').querySelectorAll('[data-color]').forEach((button) => {
    button.addEventListener('click', () => {
      state.selectedColor = button.dataset.color;
      renderColors();
    });
  });
}

function showAuth() {
  $('authScreen').hidden = false;
  $('appContent').hidden = true;
  document.querySelector('.mobile-nav').hidden = true;
  $('profileName').textContent = 'Misafir';
  $('profileAvatar').textContent = '?';
  $('profileAvatar').style.background = '#d8d8d2';
  $('connectionState').textContent = 'Giriş bekleniyor';
}

function showApp() {
  const color = state.me?.color || '#d8d8d2';
  $('authScreen').hidden = true;
  $('appContent').hidden = false;
  document.querySelector('.mobile-nav').hidden = false;
  $('profileName').textContent = state.me.name;
  $('profileAvatar').textContent = state.me.name.slice(0, 1);
  $('profileAvatar').style.background = color;
  $('dialogAvatar').textContent = state.me.name.slice(0, 1);
  $('dialogAvatar').style.background = color;
  $('dialogName').textContent = state.me.name;
  $('helloName').textContent = state.me.name;
  $('connectionState').textContent = 'Canlı bağlı';
}

function switchView(viewName) {
  const safeView = ['today', 'friends', 'history'].includes(viewName) ? viewName : 'today';
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('active', view.dataset.page === safeView));
  document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === safeView));
  history.replaceState(null, '', `#${safeView}`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function myMarksForDay(key) {
  return state.marks.filter((mark) => mark.marked_day === key && mark.name === state.me?.name).sort((a, b) => a.minute_of_day - b.minute_of_day);
}

function marksForDay(key) {
  return state.marks.filter((mark) => mark.marked_day === key);
}

function renderToday() {
  const today = todayKey();
  const mine = myMarksForDay(today);
  const group = marksForDay(today);
  const weekKeys = Array.from({ length: 7 }, (_, index) => dayKey(index - 6));
  const weekMine = state.marks.filter((mark) => weekKeys.includes(mark.marked_day) && mark.name === state.me.name);
  const last = mine.at(-1);

  $('myTodayCount').textContent = mine.length;
  $('groupTodayCount').textContent = group.length;
  $('myWeekCount').textContent = weekMine.length;
  $('weekAverage').textContent = `günde ort. ${(weekMine.length / 7).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
  $('lastEntry').textContent = last ? minuteLabel(last.minute_of_day) : '—';
  $('lastEntryAgo').textContent = last ? relativeMinute(last.minute_of_day) : 'Henüz yok';
  $('timelineCount').textContent = `${mine.length} kayıt`;
  renderRecords(group, weekKeys);

  $('dayTrack').innerHTML = mine.map((mark) => `<span class="track-mark" title="${minuteLabel(mark.minute_of_day)}" style="left:${(mark.minute_of_day / 1440) * 100}%;background:${state.me.color}"></span>`).join('');

  $('myTimeline').innerHTML = mine.length ? [...mine].reverse().map((mark, index, reversed) => {
    const chronologicalIndex = mine.length - 1 - index;
    const previous = mine[chronologicalIndex - 1];
    const gap = previous ? mark.minute_of_day - previous.minute_of_day : null;
    return `<div class="timeline-item">
      <time>${minuteLabel(mark.minute_of_day)}</time>
      <span>${gap ? `Önceki kayıttan ${gap} dakika sonra` : 'Günün ilk kaydı'}</span>
      <button class="icon-button" type="button" data-remove-day="${mark.marked_day}" data-remove-minute="${mark.minute_of_day}" aria-label="${minuteLabel(mark.minute_of_day)} kaydını sil">×</button>
    </div>`;
  }).join('') : '<div class="empty-state"><div><strong>Bugün henüz kayıt yok.</strong>İlk molanda büyük düğmeye dokun.</div></div>';

  $('myTimeline').querySelectorAll('[data-remove-minute]').forEach((button) => {
    button.addEventListener('click', () => removeMark(button.dataset.removeDay, Number(button.dataset.removeMinute)));
  });

  renderFeed(group);
}

function countByPlayer(marks) {
  return NAMES.map((name) => ({
    name,
    count: marks.filter((mark) => mark.name === name).length,
  })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr'));
}

function renderRecords(todayMarks, weekKeys) {
  const dailyLeader = countByPlayer(todayMarks)[0];
  const weekMarks = state.marks.filter((mark) => weekKeys.includes(mark.marked_day));
  const weeklyStar = countByPlayer(weekMarks)[0];
  const dailyTotals = new Map();

  state.marks.forEach((mark) => {
    const key = `${mark.marked_day}|${mark.name}`;
    const current = dailyTotals.get(key) || { day: mark.marked_day, name: mark.name, count: 0 };
    current.count += 1;
    dailyTotals.set(key, current);
  });

  const allTimeRecord = [...dailyTotals.values()].sort((a, b) =>
    b.count - a.count || b.day.localeCompare(a.day) || a.name.localeCompare(b.name, 'tr')
  )[0];

  $('dailyLeaderName').textContent = dailyLeader?.count ? dailyLeader.name : 'Henüz yok';
  $('dailyLeaderDetail').textContent = dailyLeader?.count ? `${dailyLeader.count} kayıtla bugün önde` : 'Bugün kayıt bekleniyor';
  $('weeklyStarName').textContent = weeklyStar?.count ? weeklyStar.name : 'Henüz yok';
  $('weeklyStarDetail').textContent = weeklyStar?.count ? `Son 7 günde ${weeklyStar.count} kayıt` : 'Son 7 günde kayıt yok';
  $('dailyRecordName').textContent = allTimeRecord?.count ? allTimeRecord.name : 'Henüz yok';
  $('dailyRecordDetail').textContent = allTimeRecord?.count
    ? `${allTimeRecord.count} kayıt · ${formatDay(allTimeRecord.day, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'Rekor oluşturacak kayıt yok';
}

function relativeMinute(minute) {
  const difference = Math.max(0, currentMinute() - minute);
  if (difference < 1) return 'Az önce';
  if (difference < 60) return `${difference} dk önce`;
  const hours = Math.floor(difference / 60);
  return `${hours} sa ${difference % 60} dk önce`;
}

function renderFeed(groupMarks) {
  const fallback = [...groupMarks].sort((a, b) => b.minute_of_day - a.minute_of_day).map((mark) => ({
    name: mark.name,
    minute_of_day: mark.minute_of_day,
    action: 'mark',
    created_at: null,
  }));
  const rows = state.activities.length ? state.activities : fallback;
  $('activityFeed').innerHTML = rows.length ? rows.slice(0, 14).map((event) => {
    const player = playerByName(event.name);
    return `<div class="feed-item">
      <span class="avatar feed-avatar" style="background:${player?.color || '#d8d8d2'}">${escapeHtml(event.name?.slice(0, 1) || '?')}</span>
      <div><strong>${escapeHtml(event.name || 'Bir arkadaş')}</strong><p>${event.action === 'mark' ? 'Bir kayıt ekledi' : 'Kaydını geri aldı'}</p></div>
      <time>${minuteLabel(event.minute_of_day)}</time>
    </div>`;
  }).join('') : '<div class="empty-state"><div><strong>Akış sessiz.</strong>Bugünün ilk kaydını sen ekleyebilirsin.</div></div>';
}

function renderFriends() {
  const today = todayKey();
  const weekKeys = Array.from({ length: 7 }, (_, index) => dayKey(index - 6));
  const stats = NAMES.map((name) => {
    const player = playerByName(name);
    const todayMarks = state.marks.filter((mark) => mark.name === name && mark.marked_day === today);
    const weekMarks = state.marks.filter((mark) => mark.name === name && weekKeys.includes(mark.marked_day));
    return { name, player, today: todayMarks.length, week: weekMarks.length, last: todayMarks.sort((a, b) => b.minute_of_day - a.minute_of_day)[0] };
  });

  $('friendGrid').innerHTML = stats.map((item) => `<article class="friend-card" style="--friend-color:${item.player?.color || '#d8d8d2'}">
    <span class="avatar" style="background:${item.player?.color || '#d8d8d2'}">${escapeHtml(item.name.slice(0, 1))}</span>
    <h2>${escapeHtml(item.name)}</h2>
    <p>${item.player?.color ? (item.last ? `Son kayıt ${minuteLabel(item.last.minute_of_day)}` : 'Bugün henüz kayıt yok') : 'Henüz gruba katılmadı'}</p>
    <div class="friend-numbers"><span><strong>${item.today}</strong><small>bugün</small></span><span><strong>${item.week}</strong><small>bu hafta</small></span></div>
  </article>`).join('');

  const ranked = [...stats].sort((a, b) => b.today - a.today || a.name.localeCompare(b.name, 'tr'));
  $('leaderboard').innerHTML = ranked.map((item, index) => `<div class="leader-row">
    <span class="leader-rank">${index + 1}</span>
    <span class="leader-name"><i class="mini-dot" style="background:${item.player?.color || '#d8d8d2'}"></i>${escapeHtml(item.name)}</span>
    <span class="leader-score">${item.today}</span>
  </div>`).join('');

  renderSharedMoments(marksForDay(today));
}

function renderSharedMoments(todayMarks) {
  const sorted = [...todayMarks].sort((a, b) => a.minute_of_day - b.minute_of_day);
  const moments = [];
  const seen = new Set();
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const first = sorted[i];
      const second = sorted[j];
      const difference = second.minute_of_day - first.minute_of_day;
      if (difference > 10) break;
      if (first.name === second.name) continue;
      const key = [first.name, second.name].sort().join('|') + `|${first.minute_of_day}|${second.minute_of_day}`;
      if (!seen.has(key)) {
        seen.add(key);
        moments.push({ first, second, difference });
      }
    }
  }
  $('sharedMoments').innerHTML = moments.length ? moments.slice(-6).reverse().map(({ first, second, difference }) => `<div class="moment">
    <span class="moment-people">
      <i class="avatar" style="background:${playerByName(first.name)?.color || '#ddd'}">${escapeHtml(first.name.slice(0, 1))}</i>
      <i class="avatar" style="background:${playerByName(second.name)?.color || '#ddd'}">${escapeHtml(second.name.slice(0, 1))}</i>
    </span>
    <span class="moment-copy"><strong>${escapeHtml(first.name)} + ${escapeHtml(second.name)}</strong><small>${difference === 0 ? 'Tam aynı dakika' : `${difference} dakika arayla`}</small></span>
    <span class="count-chip">${minuteLabel(first.minute_of_day)}</span>
  </div>`).join('') : '<div class="empty-state"><div><strong>Yakın kayıt yok.</strong>Bugün yollar henüz kesişmedi.</div></div>';
}

function renderHistory() {
  const weekKeys = Array.from({ length: 7 }, (_, index) => dayKey(index - 6));
  const counts = weekKeys.map((key) => myMarksForDay(key).length);
  const max = Math.max(...counts, 1);
  const total = counts.reduce((sum, count) => sum + count, 0);
  $('weekTotalChip').textContent = `${total} kayıt`;
  $('weekChart').innerHTML = weekKeys.map((key, index) => `<div class="chart-day">
    <div class="bar-wrap"><div class="bar" style="height:${Math.max(5, (counts[index] / max) * 100)}%"><span>${counts[index]}</span></div></div>
    <label>${formatDay(key, { weekday: 'short' }).replace('.', '')}</label>
  </div>`).join('');

  const keys = Array.from({ length: 14 }, (_, index) => dayKey(-index));
  const daysWithMarks = keys.map((key) => ({ key, marks: myMarksForDay(key) })).filter((day) => day.marks.length);
  $('historyList').innerHTML = daysWithMarks.length ? daysWithMarks.map(({ key, marks }) => `<article class="history-day">
    <div class="history-date"><strong>${key === todayKey() ? 'Bugün' : formatDay(key, { weekday: 'long' })}</strong><small>${formatDay(key, { day: 'numeric', month: 'long' })}</small></div>
    <div class="history-times">${marks.map((mark) => `<span class="time-chip">${minuteLabel(mark.minute_of_day)}</span>`).join('')}</div>
    <div class="history-total"><strong>${marks.length}</strong><small>kayıt</small></div>
  </article>`).join('') : '<div class="empty-state"><div><strong>Henüz geçmiş oluşmadı.</strong>Kayıtların gün gün burada birikecek.</div></div>';
}

function renderAll() {
  if (!state.me) return;
  renderToday();
  renderFriends();
  renderHistory();
}

async function loadAll({ silent = false } = {}) {
  if (!state.me) return;
  if (!silent) $('loadingLayer').hidden = false;
  const today = todayKey();
  try {
    const [playersResult, marksResult, activitiesResult] = await Promise.all([
      supabase.from('players').select('id,name,color'),
      fetchAllMarks(),
      supabase.from('activity_events').select('minute_of_day,action,created_at,players(name,color)').eq('marked_day', today).order('created_at', { ascending: false }).limit(60),
    ]);
    for (const result of [playersResult, activitiesResult]) if (result.error) throw result.error;
    state.players = playersResult.data || [];
    state.marks = marksResult.map((mark) => {
      const player = relationValue(mark.players);
      return { ...mark, name: player?.name || state.players.find((item) => item.id === mark.player_id)?.name };
    }).filter((mark) => mark.name);
    state.activities = (activitiesResult.data || []).map((event) => {
      const player = relationValue(event.players);
      return { ...event, name: player?.name || 'Bir arkadaş' };
    });
    const refreshedPlayer = playerByName(state.me.name);
    if (refreshedPlayer) state.me = refreshedPlayer;
    showApp();
    renderAll();
  } catch (error) {
    $('connectionState').textContent = 'Bağlantı sorunu';
    toast(normalizeError(error), 'error');
  } finally {
    $('loadingLayer').hidden = true;
  }
}

async function restoreSession() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const { data: account, error: accountError } = await supabase.from('player_accounts').select('player_id').eq('user_id', userData.user.id).maybeSingle();
  if (accountError) throw accountError;
  if (!account) return false;
  const { data: player, error: playerError } = await supabase.from('players').select('id,name,color').eq('id', account.player_id).single();
  if (playerError) throw playerError;
  state.me = player;
  return true;
}

async function login() {
  if (!loginFormValid() || state.busy) return;
  setBusy(true);
  $('authMessage').classList.remove('error');
  $('authMessage').textContent = 'Giriş yapılıyor…';
  try {
    const { data: playerId, error } = await supabase.rpc('login_player', { p_name: $('playerName').value, p_pin: $('pinInput').value });
    if (error) throw error;
    const { data: player, error: playerError } = await supabase.from('players').select('id,name,color').eq('id', playerId).single();
    if (playerError) throw playerError;
    state.me = player;
    if (!player.color) {
      $('colorStep').hidden = false;
      $('loginButton').hidden = true;
      $('playerName').disabled = true;
      $('pinInput').disabled = true;
      $('authMessage').textContent = 'Giriş tamam. Şimdi sana ait rengi seç.';
    } else {
      showApp();
      await loadAll();
      subscribeRealtime();
      toast(`Hoş geldin, ${player.name}.`);
    }
  } catch (error) {
    $('authMessage').classList.add('error');
    $('authMessage').textContent = normalizeError(error);
  } finally {
    setBusy(false);
  }
}

async function saveColor() {
  if (!state.me || state.busy) return;
  setBusy(true);
  try {
    const { error } = await supabase.rpc('choose_player_color', { p_color: state.selectedColor });
    if (error) throw error;
    state.me.color = state.selectedColor;
    showApp();
    await loadAll();
    subscribeRealtime();
    toast('Rengin kaydedildi. Günlük hazır.');
  } catch (error) {
    toast(normalizeError(error), 'error');
  } finally {
    setBusy(false);
  }
}

async function addMark(day, minute, source = 'manual') {
  if (!state.me || state.busy) return;
  if (!day || !Number.isInteger(minute) || minute < 0 || minute > 1439) {
    toast('Geçerli bir tarih ve saat seç.', 'error');
    return;
  }
  if (day > todayKey() || (day === todayKey() && minute > currentMinute())) {
    toast('Gelecekteki bir saati kaydedemezsin.', 'error');
    return;
  }
  setBusy(true);
  try {
    const { error } = await supabase.rpc('mark_minute', { p_day: day, p_minute: minute });
    if (error) throw error;
    if (source === 'quick') {
      $('quickAddButton').classList.remove('success');
      requestAnimationFrame(() => $('quickAddButton').classList.add('success'));
    }
    await loadAll({ silent: true });
    toast(`${day === todayKey() ? '' : `${formatDay(day, { day: 'numeric', month: 'short' })} · `}${minuteLabel(minute)} kaydedildi.`);
  } catch (error) {
    toast(normalizeError(error), 'error');
  } finally {
    setBusy(false);
  }
}

async function removeMark(day, minute) {
  if (!state.me || state.busy) return;
  setBusy(true);
  try {
    const { error } = await supabase.rpc('unmark_minute', { p_day: day, p_minute: minute });
    if (error) throw error;
    await loadAll({ silent: true });
    toast(`${minuteLabel(minute)} kaydı silindi.`);
  } catch (error) {
    toast(normalizeError(error), 'error');
  } finally {
    setBusy(false);
  }
}

async function undoLast() {
  if (!state.me || state.busy) return;
  setBusy(true);
  try {
    const { error } = await supabase.rpc('undo_last_mark');
    if (error) throw error;
    await loadAll({ silent: true });
    toast('Son kaydın geri alındı.');
  } catch (error) {
    toast(normalizeError(error), 'error');
  } finally {
    setBusy(false);
  }
}

function exportCsv() {
  const mine = state.marks.filter((mark) => mark.name === state.me?.name).sort((a, b) => a.marked_day.localeCompare(b.marked_day) || a.minute_of_day - b.minute_of_day);
  if (!mine.length) {
    toast('İndirilecek kayıt henüz yok.', 'error');
    return;
  }
  const rows = ['Tarih;Saat;Oyuncu', ...mine.map((mark) => `${mark.marked_day};${minuteLabel(mark.minute_of_day)};${state.me.name}`)];
  const blob = new Blob([`\ufeff${rows.join('\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ise-ise-doldur-${todayKey()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  toast('Kayıtların CSV olarak indirildi.');
}

async function switchAccount() {
  $('profileDialog').close();
  $('loadingLayer').hidden = false;
  try {
    await supabase.removeAllChannels();
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    const { error: anonymousError } = await supabase.auth.signInAnonymously();
    if (anonymousError) throw anonymousError;
    state.me = null;
    state.players = [];
    state.marks = [];
    state.activities = [];
    $('playerName').disabled = false;
    $('playerName').value = '';
    $('pinInput').disabled = false;
    $('pinInput').value = '';
    $('loginButton').hidden = false;
    $('colorStep').hidden = true;
    $('authMessage').textContent = 'PIN yalnızca hesabını bu cihazla eşleştirmek için kullanılır.';
    showAuth();
    updateLoginButton();
  } catch (error) {
    toast(normalizeError(error), 'error');
  } finally {
    $('loadingLayer').hidden = true;
  }
}

function subscribeRealtime() {
  supabase.removeAllChannels();
  const refresh = () => {
    window.clearTimeout(state.realtimeTimer);
    state.realtimeTimer = window.setTimeout(() => loadAll({ silent: true }), 250);
  };
  supabase.channel('pee-diary-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_marks' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_events' }, refresh)
    .subscribe((status) => {
      if (state.me) $('connectionState').textContent = status === 'SUBSCRIBED' ? 'Canlı bağlı' : 'Bağlanıyor';
    });
}

function bindEvents() {
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
  $('playerName').addEventListener('change', updateLoginButton);
  $('pinInput').addEventListener('input', updateLoginButton);
  $('pinInput').addEventListener('keydown', (event) => { if (event.key === 'Enter') login(); });
  $('loginButton').addEventListener('click', login);
  $('saveColorButton').addEventListener('click', saveColor);
  $('quickAddButton').addEventListener('click', () => addMark(todayKey(), currentMinute(), 'quick'));
  $('manualAddButton').addEventListener('click', () => {
    const [hour, minute] = $('manualTime').value.split(':').map(Number);
    addMark($('manualDate').value, hour * 60 + minute, 'manual');
  });
  $('undoButton').addEventListener('click', undoLast);
  $('exportButton').addEventListener('click', exportCsv);
  $('profileButton').addEventListener('click', () => {
    if (!state.me) return;
    if (typeof $('profileDialog').showModal === 'function') $('profileDialog').showModal();
  });
  $('closeProfile').addEventListener('click', () => $('profileDialog').close());
  $('profileDialog').addEventListener('click', (event) => { if (event.target === $('profileDialog')) $('profileDialog').close(); });
  $('switchAccountButton').addEventListener('click', switchAccount);
}

async function init() {
  bindEvents();
  renderColors();
  setDefaultInputs();
  updateClock();
  window.setInterval(updateClock, 1000);
  $('loadingLayer').hidden = false;
  try {
    const hasPlayer = await restoreSession();
    if (hasPlayer) {
      showApp();
      await loadAll();
      subscribeRealtime();
      switchView(location.hash.slice(1) || 'today');
    } else {
      showAuth();
    }
  } catch (error) {
    showAuth();
    $('authMessage').classList.add('error');
    $('authMessage').textContent = `Bağlantı kurulamadı: ${normalizeError(error)}`;
  } finally {
    $('loadingLayer').hidden = true;
  }
}

init();
