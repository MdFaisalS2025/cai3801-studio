// Private, ungraded Week 1 and Week 14 assessment view. Uses the shared addView/addSlot and classroom APIs.
if (window.CLS?.boot?.assessmentEnabled) {
  const ASSESS = { data: {}, drafts: {}, loading: {}, failed: {}, busy: null, current: 'week1' };
  const assessCall = (method, path, body) => window.CLS.call(method, path, body);
  const assessWeek = (occasion) => occasion === 'week1' ? 1 : 14;
  const assessSeed = (occasion, data) => {
    if (ASSESS.drafts[occasion]) return;
    ASSESS.drafts[occasion] = { responses: { ...(data.attempt?.responses || {}) }, comfort: data.attempt?.comfort || '', errorResponse: { ...(data.attempt?.errorResponse || {}) } };
  };
  async function assessLoad(occasion) {
    if (ASSESS.data[occasion]) return ASSESS.data[occasion];
    if (ASSESS.loading[occasion]) return ASSESS.loading[occasion];
    ASSESS.loading[occasion] = (async () => {
      const data = await assessCall('GET', `/me/assessments/${occasion}`);
      ASSESS.failed[occasion] = !data;
      if (data) { ASSESS.data[occasion] = data; assessSeed(occasion, data); }
      delete ASSESS.loading[occasion];
      if (['home', 'assessment'].includes(ST.view)) render();
      return data;
    })();
    return ASSESS.loading[occasion];
  }
  /* One save at a time. What is typed during a save goes out right after it, and Finish waits for that. */
  function assessSave(occasion) {
    if (ASSESS.busy) { ASSESS.again = true; return ASSESS.busy; }
    ASSESS.busy = (async () => {
      let ok; do { ASSESS.again = false; ok = await assessSend(occasion); } while (ok && ASSESS.again);
      return ok;
    })().finally(() => { ASSESS.busy = null; });
    return ASSESS.busy;
  }
  async function assessSend(occasion) {
    const data = ASSESS.data[occasion], draft = ASSESS.drafts[occasion];
    if (!data || data.final) return false;
    const status = document.querySelector('[data-assess-status]'); if (status) status.textContent = 'Saving…';
    const saved = await assessCall('PUT', `/me/assessments/${occasion}`, { baseRev: data.rev || 0, ...draft, comfort: draft.comfort || null, responses: { ...draft.responses }, errorResponse: { ...draft.errorResponse } });
    if (saved) { data.attempt = saved.attempt; data.rev = saved.rev; }
    else {
      // Another tab may have saved or finished this one. Take its copy, or this tab could never save again.
      const now = await assessCall('GET', `/me/assessments/${occasion}`);
      if (now && (now.final || now.rev !== data.rev)) {
        ASSESS.data[occasion] = now; delete ASSESS.drafts[occasion]; assessSeed(occasion, now); render();
        const moved = document.querySelector('[data-assess-status]'); if (moved) moved.textContent = 'This changed in another tab. Here is the newest version.';
        return false;
      }
    }
    const current = document.querySelector('[data-assess-status]'); if (current) current.textContent = saved ? 'Saved to your account.' : 'Your last answer is not saved yet. Check your connection, then choose an answer again.';
    return !!saved;
  }
  const assessAnswers = (o) => ASSESS.drafts[o]?.responses || {};
  const assessMissing = (o) => ASSESS.data[o]?.form?.items?.filter((item) => !Number.isInteger(assessAnswers(o)[item.id])) || [];
  const assessComplete = (o) => !assessMissing(o).length && !!ASSESS.drafts[o]?.errorResponse?.incorrectClaimId && String(ASSESS.drafts[o]?.errorResponse?.correctedPercentage || '').trim() !== '' && !!ASSESS.drafts[o]?.comfort;
  function assessResult(data) {
    const result = data.final; if (!result) return '';
    return `<section class="card"><h3 tabindex="-1" data-assess-result>Your result · ${result.correctCount} of ${result.itemCount}</h3><p class="small soft">Private and ungraded. This does not affect course grades.</p>${result.explanationsReleased ? `<details><summary>Review explanations</summary><ol>${result.itemResults.map((x) => `<li>${esc(data.form.items.find((i) => i.id === x.itemId)?.stem || '')} <b>${x.correct ? 'Correct' : 'Not yet'}</b>${x.explanation ? ` · ${esc(x.explanation)}` : ''}</li>`).join('')}</ol><p>${esc(result.errorTask.explanation || '')}</p></details>` : '<p class="small soft">Explanations open after the Week 14 assessment.</p>'}</section>`;
  }
  function assessComparison() {
    const before = ASSESS.data.week1?.final, after = ASSESS.data.week14?.final;
    if (!before || !after || !before.itemCount || !after.itemCount) return '';
    const points = Math.round((after.correctCount / after.itemCount - before.correctCount / before.itemCount) * 100);
    const change = points > 0 ? `+${points}` : String(points).replace('-', '−');
    return `<p class="small" role="status"><b>Week 1 to Week 14 change:</b> ${change} percentage points (${before.correctCount}/${before.itemCount} in Week 1; ${after.correctCount}/${after.itemCount} in Week 14). This is an ungraded comparison of these two check-ins.</p>`;
  }
  function assessHomeCard(occasion) {
    const week = assessWeek(occasion), data = ASSESS.data[occasion];
    if (occasion === 'week14' && NOW < 14) return `<article class="card"><h4>Week 14 assessment</h4><p class="small soft">Opens in week 14.</p></article>`;
    if (!data && ASSESS.failed[occasion]) return `<article class="card"><h4>Week ${week} assessment</h4><p class="small soft" role="status">This didn't load.</p><button class="btn sm alt" data-assess-open="${occasion}">Try again</button></article>`;
    if (!data) {
      assessLoad(occasion);
      return `<article class="card"><h4>Week ${week} assessment</h4><p class="small soft" role="status">Loading your private check-in…</p></article>`;
    }
    const final = data.final, answered = Object.keys(data.attempt?.responses || {}).length;
    const status = final ? `Completed · ${final.correctCount}/${final.itemCount}` : data.attempt ? `Draft · ${answered}/${data.form.items.length} answered` : 'Not started';
    return `<article class="card"><div class="hd"><h4>Week ${week} assessment</h4><span class="pill ${final ? 'g' : ''}">${esc(status)}</span></div><p class="small soft">Private and ungraded.</p><button class="btn sm ${final ? 'alt' : ''}" data-assess-open="${occasion}">${final ? 'Review results' : data.attempt ? 'Resume' : 'Start'}</button></article>`;
  }
  function assessHome() {
    return `<section class="card" aria-labelledby="assess-home-title"><h3 id="assess-home-title">Starting &amp; closing assessment</h3><p class="small soft">Private, ungraded check-ins at the start and end of the course.</p><div class="as-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">${assessHomeCard('week1')}${assessHomeCard('week14')}</div>${assessComparison()}</section>`;
  }
  function assessHTML() {
    const occasion = ASSESS.current, week = assessWeek(occasion), data = ASSESS.data[occasion], other = occasion === 'week1' ? 'week14' : 'week1';
    if (!data && !ASSESS.failed[occasion]) { assessLoad(occasion); return `<div class="page"><h2>Starting &amp; closing assessment</h2><p role="status">Loading…</p></div>`; }
    if (!data) return `<div class="page"><h2>Starting &amp; closing assessment</h2><section class="card"><p role="status">The assessment could not load. Try again.</p><button class="btn sm" data-assess-retry>Try again</button></section></div>`;
    if (data.final && !ASSESS.data[other] && !ASSESS.failed[other] && (other === 'week1' || NOW >= 14)) assessLoad(other);
    const form = data.form, draft = ASSESS.drafts[occasion], answers = assessAnswers(occasion), missing = assessMissing(occasion), closed = !!data.final;
    return `<div class="page"><p class="tiny soft">Week ${week} · private · ungraded</p><h2>Starting &amp; closing assessment</h2><p class="small soft">Answer at your own pace. Your draft saves to your account. Both assessments use the same questions.</p>
      <div class="row"><button class="btn sm alt" data-assess-week="week1" ${occasion === 'week1' ? 'disabled' : ''}>Week 1</button><button class="btn sm alt" data-assess-week="week14" ${occasion === 'week14' || NOW < 14 ? 'disabled' : ''}>Week 14</button></div>
      ${closed ? assessResult(data) + assessComparison() : `<section class="card"><div class="hd"><h3>Knowledge checks</h3><span class="small" data-assess-count>${form.items.length - missing.length} of ${form.items.length} answered</span></div><ol class="as-items">${form.items.map((item, i) => `<li class="as-item"><fieldset><legend>${i + 1}. ${esc(item.stem)}</legend>${item.options.map((option, j) => `<label class="as-option"><input type="radio" name="${esc(item.id)}" data-assess-answer="${esc(item.id)}" value="${j}" ${answers[item.id] === j ? 'checked' : ''}> ${esc(option)}</label>`).join('')}</fieldset></li>`).join('')}</ol></section>
      <section class="card"><h3>Check a business claim</h3><p>${esc(form.errorTask.stem)}</p><fieldset><legend>Which memo claim is wrong?</legend>${form.errorTask.claims.map((claim) => `<label class="as-option"><input type="radio" name="assessment-error" data-assess-error value="${esc(claim.id)}" ${draft.errorResponse.incorrectClaimId === claim.id ? 'checked' : ''}> ${esc(claim.text)}</label>`).join('')}</fieldset><label class="small" for="assess-percent">Correct return rate (%)</label><input id="assess-percent" data-assess-percent inputmode="decimal" value="${esc(draft.errorResponse.correctedPercentage || '')}"><fieldset><legend>How comfortable do you feel with this material?</legend>${[['not-yet','Not yet'],['somewhat','Somewhat'],['comfortable','Comfortable']].map(([value, label]) => `<label class="as-option"><input type="radio" name="assessment-comfort" data-assess-comfort value="${value}" ${draft.comfort === value ? 'checked' : ''}> ${label}</label>`).join('')}</fieldset></section><p class="small soft" role="status" data-assess-status>Your responses save as you go.</p><p class="small">Finish opens when all ${form.items.length} questions, both parts of the business claim and the comfort question are answered.</p><button class="btn" data-assess-finish ${assessComplete(occasion) ? '' : 'disabled'}>Finish Week ${week}</button>`}
      <p class="small soft">No course grade, participation points, or XP is attached to this assessment.</p></div>`;
  }
  function bindAssessment(view) {
    const root = view.querySelector('.page'); if (!root) return; // the page is new on every draw, the view is not
    root.addEventListener('click', async (event) => {
      const week = event.target.closest('[data-assess-week]');
      if (week) { ASSESS.current = week.dataset.assessWeek; render(); return; }
      if (event.target.closest('[data-assess-retry]')) { delete ASSESS.failed[ASSESS.current]; render(); return; }
      if (event.target.closest('[data-assess-finish]')) {
        const occasion = ASSESS.current; if (ASSESS.finishing || !assessComplete(occasion)) return;
        ASSESS.finishing = true; clearTimeout(ASSESS.timer);
        try {
          if (!await assessSave(occasion) || !window.confirm(`Finish the Week ${assessWeek(occasion)} assessment? You can't change your answers after this.`)) return;
          const result = await assessCall('POST', `/me/assessments/${occasion}/finalize`, { baseRev: ASSESS.data[occasion].rev || 0 });
          if (result?.final) { ASSESS.data[occasion].final = result.final; if (occasion === 'week14') delete ASSESS.data.week1; render(); document.querySelector('[data-assess-result]')?.focus(); }
          else { const s = document.querySelector('[data-assess-status]'); if (s) s.textContent = 'Your answers are saved, but this is not finished yet. Try Finish again.'; }
        } finally { ASSESS.finishing = false; }
      }
    });
    root.addEventListener('change', (event) => {
      const target = event.target, draft = ASSESS.drafts[ASSESS.current]; if (!draft) return;
      if (target.matches('[data-assess-answer]')) draft.responses[target.dataset.assessAnswer] = Number(target.value);
      else if (target.matches('[data-assess-error]')) draft.errorResponse.incorrectClaimId = target.value;
      else if (target.matches('[data-assess-comfort]')) draft.comfort = target.value;
      else return;
      const finish = root.querySelector('[data-assess-finish]'); if (finish) finish.disabled = !assessComplete(ASSESS.current);
      const n = ASSESS.data[ASSESS.current].form.items.length, count = root.querySelector('[data-assess-count]'); if (count) count.textContent = `${n - assessMissing(ASSESS.current).length} of ${n} answered`;
      assessSave(ASSESS.current);
    });
    root.addEventListener('input', (event) => {
      if (!event.target.matches('[data-assess-percent]')) return;
      ASSESS.drafts[ASSESS.current].errorResponse.correctedPercentage = event.target.value;
      const finish = root.querySelector('[data-assess-finish]'); if (finish) finish.disabled = !assessComplete(ASSESS.current);
      const occasion = ASSESS.current; clearTimeout(ASSESS.timer); ASSESS.timer = setTimeout(() => assessSave(occasion), 450);
    });
  }
  addView({ id: 'assessment', title: 'Starting & closing assessment', roles: ['student'], nav: false, icon: 'info', html: assessHTML, bind: bindAssessment });
  addSlot({ view: 'home', role: 'student', where: 'top', html: assessHome, bind: (root) => root.addEventListener('click', (event) => { const button = event.target.closest('[data-assess-open]'); if (!button) return; ASSESS.current = button.dataset.assessOpen; delete ASSESS.failed[ASSESS.current]; go('assessment'); }) });
}

if (window.CLS?.boot?.assessmentMonitoringEnabled) {
  const MONITOR = { data: null, loading: false, failed: false };
  async function loadAssessmentMonitor() {
    if (MONITOR.loading) return;
    MONITOR.loading = true; MONITOR.failed = false;
    MONITOR.data = await window.CLS.call('GET', '/class/assessment-completion');
    MONITOR.failed = !MONITOR.data; MONITOR.loading = false;
    if (['tahome', 'fhome'].includes(ST.view)) render();
  }
  function assessmentMonitorHTML() {
    if (!MONITOR.data && !MONITOR.loading && !MONITOR.failed) loadAssessmentMonitor();
    if (MONITOR.failed) return '<section class="card"><h3>Week 1 baseline completion</h3><p class="small soft" role="status">Completion data could not be loaded.</p><button class="btn sm alt" data-assessment-monitor-retry>Try again</button></section>';
    if (MONITOR.loading || !MONITOR.data) return '<section class="card"><h3>Week 1 baseline completion</h3><p class="small soft" role="status">Loading your authorized roster count…</p></section>';
    const data = MONITOR.data;
    if (!data.available) return '<section class="card"><h3>Week 1 baseline completion</h3><p class="small soft">Roster or staff permissions could not be verified. Completion counts are hidden.</p></section>';
    const pct = data.percent;
    return `<section class="card" aria-labelledby="assessment-monitor-title"><div class="hd"><h3 id="assessment-monitor-title">Week 1 baseline completion</h3><span class="pill ${data.reached ? 'g' : ''}">${data.target}% target</span></div>${data.eligible ? `<p><b>${data.completed} of ${data.eligible}</b> eligible students finalized a baseline${pct === null ? '' : ` · ${pct}%`}.</p><div role="progressbar" aria-label="Week 1 baseline completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct ?? 0}" style="height:8px;border-radius:8px;background:var(--line);overflow:hidden"><span style="display:block;width:${Math.min(100, Math.max(0, pct || 0))}%;height:100%;background:var(--gain)"></span></div>` : '<p class="small">No eligible enrollments in your verified scope yet (0 of 0). The target is 90%.</p>'}</section>`;
  }
  const bindMonitor = (root) => root.addEventListener('click', (event) => { if (!event.target.closest('[data-assessment-monitor-retry]')) return; MONITOR.data = null; loadAssessmentMonitor(); });
  addSlot({ view: 'tahome', role: 'ta', where: 'top', html: assessmentMonitorHTML, bind: bindMonitor });
  addSlot({ view: 'fhome', role: 'faculty', where: 'top', html: assessmentMonitorHTML, bind: bindMonitor });
}
