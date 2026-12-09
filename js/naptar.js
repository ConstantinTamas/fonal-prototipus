/* Havi naptár: ugyanaz a tételkör és késésszabály, mint a listákon.
   Az alkalmakat a prototípus sorozataiból és bejelentéseiből képezzük; a meetings gyűjtemény az egyedi időpontot és lezárást őrzi. */
(function () {
'use strict';
const BT = window.BT, T = BT.tar, D = BT.d, cfg = BT.cfg;
const HU = new Intl.Collator('hu'), MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const SHORT = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const sr = s => '<span class="sr-only">' + esc(s) + '</span>';
const icon = name => '<svg class="ico' + (name.startsWith('cat-') ? ' mk mk-' + name.slice(4) : '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '"/></svg>';
const dayOf = s => s ? s.slice(0, 10) : null;
function range(month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || +month.slice(0, 4) < 2000 || +month.slice(0, 4) > 2100) throw new RangeError('Hibás hónap.');
  const first = month + '-01', last = D.add(D.addMonths(first, 1), -1);
  const start = D.add(first, -((D.dow(first) + 6) % 7));
  let end = D.add(last, (7 - D.dow(last)) % 7);
  if (D.diff(end, start) < 34) end = D.add(start, 34);
  return {start, end};
}
function order(a, b) {
  return Number(b.overdue) - Number(a.overdue) || Number(!a.time) - Number(!b.time)
    || (a.time || '').localeCompare(b.time || '') || HU.compare(a.patient, b.patient)
    || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id);
}
function deadlineText(value) {
  const day = value.slice(0, 10), delta = D.diff(day, T.today());
  return (delta === 0 ? 'ma' : delta === 1 ? 'holnap' : delta === -1 ? 'tegnap' : D.fmt(day, T.today())) + ' ' + value.slice(11, 16);
}
function data(options) {
  const o = options || {}, uid = o.uid || T.me(), u = T.U(uid), state = T.state();
  const month = o.ho || T.today().slice(0, 7), scope = o.kor || 'sajat', bounds = range(month);
  if (!T.isActive(uid) || u.mainAdmin || T.mode() === 'leader') throw new RangeError('Ez az oldal ebben a szerepben nem érhető el.');
  const profiles = T.profilesOf(uid).slice().sort((a, b) => HU.compare(T.profileName(a), T.profileName(b)));
  if (!['sajat', 'osztaly'].includes(scope) || (o.profil && !profiles.includes(o.profil))) throw new RangeError('Hibás szűrő.');
  const profile = scope === 'osztaly' ? o.profil || profiles[0] || null : null;
  const selected = profile ? [profile] : profiles;
  const deps = T.deputiedBy(uid).filter(id => T.profilesOf(id).some(p => profiles.includes(p)));
  const own = (owners, p) => owners.includes(uid) || owners.some(id => deps.includes(id) && T.isMember(id, p));
  const areaOwn = c => !u.doctor && cfg.areas[c.areaId] && cfg.areas[c.areaId].members.includes(uid);
  const ownCase = c => own(c.owners, c.profileId) || c.watchers.includes(uid) || (areaOwn(c) && T.isOpen(c));
  const ownTask = (t, c) => own([t.owner], c.profileId) || areaOwn(c);
  const visible = c => selected.includes(c.profileId) && ['write', 'read'].includes(T.caseAccess(c, uid)) && !(c.closed && c.closed.reason === 'tévesen rögzítve');
  const patients = new Map(state.patients.map(p => [p.id, p])), cases = new Map(state.cases.map(c => [c.id, c]));
  const inpatient = new Set(state.appearances.filter(a => a.kind === 'adm' && !a.end).map(a => a.patientId));
  const days = [], byDay = new Map(), earlier = {cases:0, tasks:0};
  for (let d = bounds.start; d <= bounds.end; d = D.add(d, 1)) { const day = {day:d, items:[]}; days.push(day); byDay.set(d, day); }
  const add = row => { const d = byDay.get(row.day); if (d) d.items.push(row); };
  const flag = (c, owners, task) => {
    if (scope !== 'sajat') return '';
    if (!owners.includes(uid)) { const dep = owners.find(id => deps.includes(id) && T.isMember(id, c.profileId)); if (dep) return 'helyettesként, ' + T.uname(dep) + ' helyett'; }
    return !task && !own(owners, c.profileId) && !(areaOwn(c) && T.isOpen(c)) && c.watchers.includes(uid) ? 'figyelt' : '';
  };
  const caseRow = (c, task) => {
    const p = patients.get(c.patientId), date = task ? task.due : T.caseDate(c);
    const step = task ? 'Ny' : T.cat(c), raw = task ? 'Nyitott' : T.stepLabel(c), label = raw.charAt(0).toUpperCase() + raw.slice(1);
    return {kind:task ? 'task' : 'case', id:task ? task.id : c.id, day:dayOf(date),
      time:!task && c.type === 'vizsgalat' && !c.due && c.data.appointment ? (c.data.appointmentTime || c.data.appointment.slice(11, 16)) : '',
      patient:p ? p.name || 'Név nélkül' + (p.taj || p.temp ? ' · ' + (T.fmtTaj(p.taj) || p.temp) : '') : 'Beteg nélkül', muted:!p || !p.name, inpatient:inpatient.has(c.patientId),
      what:task ? task.text : T.caseTitle(c), step, meta:(task ? 'Határidő' : T.dateName(c)) + ' · ' + label,
      metaSr:label !== T.catWord[step].charAt(0).toUpperCase() + T.catWord[step].slice(1) ? ' (' + T.catWord[step] + ')' : '',
      overdue:task ? T.taskLate(task) : T.caseLate(c), late:task ? (T.taskLate(task) ? 'késik' : '') : T.caseLate(c) ? (T.permitExpired(c) ? 'lejárt' : 'késik') : '',
      href:'#/ugy/' + encodeURIComponent(c.id) + (task ? '?teendo=' + encodeURIComponent(task.id) : ''), flag:flag(c, task ? [task.owner] : c.owners, task)};
  };
  const meetingCases = new Map();
  state.cases.forEach(c => {
    if (!visible(c)) return;
    if (c.meeting && T.isMeet(c.type)) { const key = c.type + ':' + c.meeting; if (!meetingCases.has(key)) meetingCases.set(key, []); meetingCases.get(key).push(c); }
    if (scope === 'sajat' && !ownCase(c)) return;
    const date = dayOf(T.caseDate(c));
    if (date && date < bounds.start && T.caseLate(c)) earlier.cases++;
    const permit = c.type === 'engedely' && T.cat(c) === 'K' && !(c.data.expiresOn < T.today() && T.renewalOf(c.id));
    if (!(T.isOpen(c) || permit) || (T.isMeet(c.type) && !c.due)) return;
    add(caseRow(c));
  });
  state.tasks.forEach(t => {
    const c = cases.get(t.caseId);
    if (!c || !visible(c) || !T.taskOpen(t) || !t.due || (scope === 'sajat' && !ownTask(t, c))) return;
    if (t.due < (bounds.start < T.today() ? bounds.start : T.today())) earlier.tasks++;
    add(caseRow(c, t));
  });
  Object.values(cfg.series).filter(s => selected.includes(s.profile)).forEach(s => {
    const dates = new Set();
    for (let d = T.nextMeeting(s.id, bounds.start); d <= bounds.end; d = D.add(d, 7 * (s.every || 1))) dates.add(d);
    meetingCases.forEach((cs, key) => { if (key.startsWith(s.id + ':')) dates.add(cs[0].meeting); });
    const overrides = new Map((state.meetings || []).filter(m => m.series === s.id).map(m => [m.day, m]));
    overrides.forEach((m, d) => dates.add(d));
    dates.forEach(d => {
      const m = overrides.get(d) || {}, cs = (meetingCases.get(s.id + ':' + d) || []).filter(T.isOpen);
      if (m.closed_at || m.closed) return;
      if (d < T.today() && !cs.length) return;
      if (scope === 'sajat' && !s.participants.includes(uid) && !cs.some(c => own(c.owners, c.profileId) || c.watchers.includes(uid) || c.created.by === uid)) return;
      const late = cs.filter(c => !c.due && T.caseLate(c)).length, deadline = T.meetingDeadline(s.id, d);
      add({kind:'meeting', id:s.id + '-' + d, day:d, time:m.time || s.time || '14:00', patient:s.name, what:cs.length + ' eset', caseCount:cs.length, lateCount:late,
        overdue:late > 0, late:late ? late + ' késik' : '', meta:'Megbeszélés · bejelentési határidő: ' + deadlineText(deadline),
        href:'#/munkalistak/' + encodeURIComponent(s.area) + '/napirend?mb=' + encodeURIComponent(s.id) + '&alkalom=' + d + '&profil=' + s.profile, flag:''});
    });
  });
  days.forEach(d => { d.items.sort(order); d.more = d.items.length > 3 ? d.items.length - 2 : 0; d.items.forEach((r, i) => { r.extra = !!d.more && i >= 2; }); });
  return {month, scope, profile, profiles, days, earlier, substituting:scope === 'sajat' ? deps.map(T.uname) : [],
    empty:!profiles.length ? 'no_profile' : !days.some(d => d.items.length) ? scope === 'sajat' ? 'own' : 'department' : '', ...bounds};
}
function hrefFor(month, scope, profile, day) {
  return '#/naptar?ho=' + month + '&kor=' + scope + (profile ? '&profil=' + encodeURIComponent(profile) : '') + (day ? '&nap=' + day : '');
}
function rowHtml(r) {
  const key = r.kind + '-' + r.id, meta = r.meta + (r.flag ? ' · ' + r.flag : '');
  const title = [r.time, r.kind === 'task' ? 'Teendő:' : '', r.patient, r.inpatient ? 'Fekvő' : ''].filter(Boolean).join(' ') + ' · ' + r.what + '. ' + [r.late, meta].filter(Boolean).join(' · ');
  return `<li class="cal-it${r.late ? ' is-late' : ''}${r.extra ? ' is-extra' : ''}"><span class="cal-mk" aria-hidden="true">${r.late ? '⚠' : r.kind === 'meeting' ? '<svg class="ico" aria-hidden="true" focusable="false" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.25"/><path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M15.5 4.9a3.25 3.25 0 0 1 0 6.2"/><path d="M17.5 14.6c1.8.6 3 2.4 3.5 4.9"/></svg>' : icon('cat-' + r.step.toLowerCase())}</span><span class="cal-txt">${r.late ? `<span class="cal-late" id="t-${esc(key)}-k">${esc(r.late)}</span> ` : ''}<a class="cal-a" href="${esc(r.href)}" title="${esc(title)}" aria-describedby="${r.late ? 't-' + esc(key) + '-k ' : ''}t-${esc(key)}-d">${r.time ? `<span class="cal-time">${esc(r.time)}</span> ` : ''}${r.kind === 'task' ? '<span class="cal-kind">Teendő: </span>' : ''}<span class="cal-pt${r.muted ? ' muted' : ''}">${esc(r.patient)}${r.inpatient ? '<span class="mark">' + sr(', ') + 'Fekvő</span>' : ''}</span><span class="cal-sep" aria-hidden="true"> · </span>${sr(r.kind === 'meeting' ? ', ' : ': ')}<span class="cal-what">${esc(r.what)}</span></a></span><span class="cal-d" id="t-${esc(key)}-d">${esc(r.meta)}${r.metaSr ? sr(r.metaSr) : ''}${r.flag ? ' · ' + esc(r.flag) : ''}</span></li>`;
}
function render(options) {
  const c = data(options), q = options || {}, first = c.month + '-01', monthIndex = +c.month.slice(5) - 1;
  if (q.nap && !c.days.some(d => d.day === q.nap)) throw new RangeError('Hibás nap.');
  const link = (label, month, scope, profile, current, cls) => `<a${cls ? ' class="' + cls + '"' : ''} href="${esc(hrefFor(month, scope, profile))}"${current ? ' aria-current="page"' : ''}>${label}</a>`;
  let scopes = link('Saját és figyelt', c.month, 'sajat', null, c.scope === 'sajat');
  c.profiles.forEach(p => { scopes += link(esc(c.profiles.length > 1 ? T.profileName(p) : 'Az osztály'), c.month, 'osztaly', p, c.scope === 'osztaly' && c.profile === p); });
  const adjacent = n => { const m = D.addMonths(first, n).slice(0, 7); if (m < '2000-01' || m > '2100-12') return ''; return link((n < 0 ? '<span aria-hidden="true">‹ </span>' : '') + MONTHS[+m.slice(5) - 1] + sr(n < 0 ? ', előző hónap' : ', következő hónap') + (n > 0 ? '<span aria-hidden="true"> ›</span>' : ''), m, c.scope, c.profile, false, 'btn-sm'); };
  const count = c.earlier.cases + c.earlier.tasks, own = c.scope === 'sajat';
  const empty = {own:'Ebben a hónapban nincs nyitott tételed.', department:'Ebben a hónapban az osztálynak nincs nyitott tétele.', no_profile:'Nem tartozol profilhoz, ezért itt nincs tételed. Az ügyeleti tételeket az <a href="#/ugyelet">Ügyeleti listán</a> látod.'};
  return `<div class="cal-head"><h1 id="honap" tabindex="-1" data-k="h1">${c.month.slice(0, 4)}. ${MONTHS[monthIndex]}</h1><div class="cal-tools">${c.profiles.length ? '<nav class="seg cal-scope" aria-label="Kinek a tételei">' + scopes + '</nav>' : ''}<nav class="cal-nav" aria-label="Hónapváltás">${adjacent(-1)}${link('Ma', T.today().slice(0, 7), c.scope, c.profile, c.month === T.today().slice(0, 7), 'btn-sm')}${adjacent(1)}</nav></div></div>
<div class="cal-sub"><p class="lede">Csak a nyitott tételek, a határidejük napján. Ami határidő nélkül áll, azt a listákon látod.</p>${count ? `<p class="cal-prev"><span class="late"><span aria-hidden="true">⚠ </span>Korábbról késik: ${count} tétel</span> · <a href="${own ? '#/sajat' : '#/munkalistak/profil?profil=' + c.profile}">${own ? T.isDoctor(T.me()) ? 'Saját ügyeim' : 'Teendőim' : 'A profil összes áreája'}<span aria-hidden="true"> →</span></a></p>` : ''}${c.substituting.length ? '<p class="cal-subst">' + icon('inbox') + ' Helyettesítesz: ' + c.substituting.map(esc).join(', ') + ' nyitott tételei is itt állnak.</p>' : ''}${c.empty ? '<p class="cal-empty">' + empty[c.empty] + '</p>' : ''}</div>
<div class="cal-wd" aria-hidden="true">${['hétfő','kedd','szerda','csütörtök','péntek','szombat','vasárnap'].map(d => '<span>' + d + '</span>').join('')}</div><ol class="cal${c.empty ? ' is-empty' : ''}" id="naptar" aria-labelledby="honap">${c.days.map(d => {
    const dt = D.parse(d.day), label = MONTHS[dt.getMonth()] + ' ' + dt.getDate() + '., ' + D.dayName(d.day), out = d.day.slice(0, 7) !== c.month, today = d.day === T.today(), holiday = !D.isWorkday(d.day) && ![0,6].includes(D.dow(d.day));
    return `<li class="cal-day${out ? ' is-out' : ''}${!D.isWorkday(d.day) ? ' is-off' : ''}${today ? ' is-today' : ''}${!d.items.length ? ' is-none' : ''}${q.nap === d.day ? ' is-expanded' : ''}" id="nap-${d.day}"><div class="cal-in"><h2 class="cal-dh" id="nap-${d.day}-cim" tabindex="-1"${today ? ' aria-current="date"' : ''}><span class="cal-dn" aria-hidden="true">${out ? SHORT[dt.getMonth()] + ' ' : ''}${dt.getDate()}${out ? '.' : ''}</span><span class="cal-dl">${label}</span>${today ? '<span class="cal-today">' + sr(', ') + 'ma</span>' : ''}${holiday ? '<span class="cal-hol">' + sr(', ') + 'munkaszüneti nap</span>' : ''}</h2>${d.items.length ? '<ul class="cal-its">' + d.items.map(rowHtml).join('') + '</ul>' : '<p class="cal-none">Nincs tétel.</p>'}${d.more ? '<p class="cal-more"><a data-cal-day="' + d.day + '" href="' + esc(hrefFor(c.month, c.scope, c.profile, d.day)) + '">További ' + d.more + sr(': ' + label) + '</a></p>' : ''}<p class="cal-close"><a data-cal-day="${d.day}" href="${esc(hrefFor(c.month, c.scope, c.profile))}">Bezárás${sr(': ' + label)}</a></p></div></li>`;
  }).join('')}</ol>`;
}
BT.calendar = {range, order, data, render, hrefFor};
})();
