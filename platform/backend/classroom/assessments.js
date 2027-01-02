// Private, ungraded start and close assessments. Registered through the classroom feature-module contract.
import { ASSESSMENT_BANK_V1, scoreSeededErrorTask, revealSeededErrorExplanation } from '../assessment/bank-v1.js';

const ASSESSMENT_FORM_ID = 'cai3801-start-close';
const ASSESSMENT_COMFORT = new Set(['not-yet', 'somewhat', 'comfortable']);
const ASSESSMENT_OCCASIONS = Object.freeze({ week1: 1, week14: 14 });

export function assessmentCompletionSummary(eligibleEnrollmentIds, finals) {
  const eligible = new Set(eligibleEnrollmentIds);
  const completed = new Set((Array.isArray(finals) ? finals : [])
    .filter((final) => final?.occasion === 'week1' && eligible.has(final.enrollmentId))
    .map((final) => final.enrollmentId));
  const denominator = eligible.size;
  return { completed: completed.size, eligible: denominator, percent: denominator ? Math.round(completed.size / denominator * 100) : null, target: 90, reached: denominator > 0 && completed.size / denominator >= 0.9 };
}

export function register(api, ctx) {
  const { store, env, auth, HttpError, bad, withLock, clock, classOf, scopeFor, staffRoute, whileActive, weekOf } = ctx;
  const enabled = env.ASSESSMENT_DRAFTS_ENABLED === '1';
  const assessmentView = (a) => a ? ({
    id: a.id, enrollmentId: a.enrollmentId, studentId: a.studentId, occasion: a.occasion, formId: a.formId,
    formVersion: a.formVersion, cohortVersion: a.cohortVersion, itemIds: [...a.itemIds], responses: { ...a.responses },
    comfort: a.comfort, errorResponse: { ...(a.errorResponse || {}) }, rev: a.rev, createdAt: a.createdAt, updatedAt: a.updatedAt,
  }) : null;
  const occasionOf = (req) => {
    if (!enabled) throw new HttpError(404, 'not_found', 'Assessment drafts are unavailable.');
    if (!ASSESSMENT_OCCASIONS[req.params.occasion]) throw new HttpError(404, 'not_found', 'Assessment drafts are unavailable for this week.');
    return req.params.occasion;
  };
  /** The closing assessment shows the explanations of both, so it can't be taken early. */
  async function opened(req, occasion) {
    if (occasion === 'week14' && weekOf(await classOf(req.user)) < 14) throw new HttpError(403, 'not_open', 'The Week 14 assessment opens in week 14.');
  }
  const keyOf = (enrollmentId, occasion) => `${enrollmentId}:${occasion}`;
  async function frozenCohort(classId) {
    return withLock(`assessment-cohort:${classId}`, async () => {
      if (!await store.get('classes', classId)) throw new HttpError(404, 'not_found', 'Enrollment not found.');
      let cohort = await store.get('assessmentCohorts', classId);
      if (!cohort) {
        await store.create('assessmentCohorts', classId, { classId, cohortVersion: ASSESSMENT_BANK_V1.version, formId: ASSESSMENT_FORM_ID, frozenAt: new Date(clock()).toISOString() });
        cohort = await store.get('assessmentCohorts', classId);
      }
      return String(cohort.cohortVersion);
    });
  }
  function cleanResponses(raw, previous = {}) {
    if (raw === undefined) return { ...previous };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad('Responses must be an object.');
    const valid = new Set(ASSESSMENT_BANK_V1.items.map((item) => item.id)), out = {};
    for (const [id, optionIndex] of Object.entries(raw)) {
      if (!valid.has(id)) throw bad('This assessment item is unavailable.');
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) throw bad('Choose one available option for each response.');
      out[id] = optionIndex;
    }
    return out;
  }
  function cleanErrorResponse(raw, previous = {}) {
    if (raw === undefined) return { ...previous };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad('The error-task response must be an object.');
    const claims = new Set(ASSESSMENT_BANK_V1.errorTask.claims.map((claim) => claim.id));
    const incorrectClaimId = raw.incorrectClaimId === undefined ? previous.incorrectClaimId ?? null : raw.incorrectClaimId;
    const correctedPercentage = raw.correctedPercentage === undefined ? previous.correctedPercentage ?? '' : raw.correctedPercentage;
    if (incorrectClaimId !== null && !claims.has(incorrectClaimId)) throw bad('Choose one available memo claim.');
    if (correctedPercentage !== null && typeof correctedPercentage !== 'string' && typeof correctedPercentage !== 'number') throw bad('Enter a percentage answer.');
    if (String(correctedPercentage ?? '').length > 40) throw bad('The percentage answer is too long.');
    return { incorrectClaimId, correctedPercentage: String(correctedPercentage ?? '').trim() };
  }
  function finalView(final, explanationsReleased) {
    if (!final) return null;
    const byId = new Map(ASSESSMENT_BANK_V1.items.map((item) => [item.id, item]));
    return {
      id: final.id, occasion: final.occasion, formId: final.formId, formVersion: final.formVersion, cohortVersion: final.cohortVersion,
      correctCount: final.correctCount, itemCount: final.itemCount,
      itemResults: final.itemResults.map((result) => ({ itemId: result.itemId, correct: result.correct, ...(explanationsReleased ? { explanation: byId.get(result.itemId)?.rationale || '' } : {}) })),
      errorTask: { identification: { ...final.errorTask.identification }, correction: { ...final.errorTask.correction }, ...(explanationsReleased ? { explanation: revealSeededErrorExplanation({ matchedAssessmentClosed: true }) } : {}) },
      explanationsReleased, finalizedAt: final.finalizedAt,
    };
  }

  api.get('/me/assessments/:occasion', auth('student'), async (req, res) => {
    const occasion = occasionOf(req), enrollmentId = `${req.user.classId}:${req.user.id}`, id = keyOf(enrollmentId, occasion);
    const attempt = await store.get('assessmentAttempts', id);
    if (attempt && (attempt.enrollmentId !== enrollmentId || attempt.studentId !== req.user.id || attempt.occasion !== occasion)) throw new HttpError(404, 'not_found', 'Assessment draft not found.');
    const final = await store.get('assessmentFinals', id), close = occasion === 'week14' ? final : await store.get('assessmentFinals', keyOf(enrollmentId, 'week14'));
    res.json({ attempt: assessmentView(attempt), final: finalView(final, !!close), rev: attempt?.rev || 0,
      form: { version: ASSESSMENT_BANK_V1.version,
        items: ASSESSMENT_BANK_V1.items.map(({ id: itemId, primaryCompetency, stem, options }) => ({ id: itemId, primaryCompetency, stem, options: [...options] })),
        errorTask: { id: ASSESSMENT_BANK_V1.errorTask.id, stem: ASSESSMENT_BANK_V1.errorTask.stem, claims: ASSESSMENT_BANK_V1.errorTask.claims.map(({ id: claimId, text }) => ({ id: claimId, text })) } } });
  });
  api.put('/me/assessments/:occasion', auth('student'), async (req, res) => {
    const occasion = occasionOf(req), enrollmentId = `${req.user.classId}:${req.user.id}`, attemptId = keyOf(enrollmentId, occasion);
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw bad('Assessment draft is required.');
    if (JSON.stringify(req.body).length > 16_000) throw new HttpError(413, 'too_big', 'Assessment draft is too large.');
    if (!Number.isInteger(req.body.baseRev) || req.body.baseRev < 0) throw bad('Reload this assessment before saving.');
    if (req.body.comfort != null && !ASSESSMENT_COMFORT.has(req.body.comfort)) throw bad('Choose one of the three comfort levels.');
    await opened(req, occasion);
    const cohortVersion = await frozenCohort(req.user.classId);
    const out = await whileActive(req.user.id, () => withLock(`assessment:${attemptId}`, async () => {
      if (await store.get('assessmentFinals', attemptId)) return { closed: true };
      const prev = await store.get('assessmentAttempts', attemptId);
      if (prev && (prev.enrollmentId !== enrollmentId || prev.studentId !== req.user.id || prev.occasion !== occasion)) throw new HttpError(404, 'not_found', 'Assessment draft not found.');
      const rev = prev?.rev || 0;
      if (req.body.baseRev !== rev) return { stale: true, attempt: assessmentView(prev), rev };
      const now = new Date(clock()).toISOString(), attempt = {
        userId: req.user.id, classId: req.user.classId, studentId: req.user.id, enrollmentId, occasion,
        week: ASSESSMENT_OCCASIONS[occasion], formId: ASSESSMENT_FORM_ID, formVersion: prev?.formVersion || ASSESSMENT_BANK_V1.version,
        cohortVersion: prev?.cohortVersion || cohortVersion, itemIds: prev?.itemIds || ASSESSMENT_BANK_V1.items.map((item) => item.id),
        responses: cleanResponses(req.body.responses, prev?.responses), comfort: req.body.comfort === undefined ? prev?.comfort ?? null : req.body.comfort,
        errorResponse: cleanErrorResponse(req.body.errorResponse, prev?.errorResponse), rev: rev + 1, createdAt: prev?.createdAt || now, updatedAt: now,
      };
      await store.put('assessmentAttempts', attemptId, attempt);
      return { attempt: assessmentView({ ...attempt, id: attemptId }), rev: attempt.rev };
    }));
    if (out.closed) throw new HttpError(409, 'assessment_closed', 'You already finished this test.');
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This test changed in another tab. Reload the page.', ...out });
    res.json(out);
  });
  api.post('/me/assessments/:occasion/finalize', auth('student'), async (req, res) => {
    const occasion = occasionOf(req), enrollmentId = `${req.user.classId}:${req.user.id}`, attemptId = keyOf(enrollmentId, occasion);
    await opened(req, occasion);
    const out = await whileActive(req.user.id, () => withLock(`assessment:${attemptId}`, async () => {
      const existing = await store.get('assessmentFinals', attemptId);
      if (existing) return { final: existing, duplicate: true };
      const attempt = await store.get('assessmentAttempts', attemptId);
      if (!attempt || attempt.enrollmentId !== enrollmentId || attempt.studentId !== req.user.id || attempt.occasion !== occasion) throw new HttpError(404, 'not_found', 'Assessment draft not found.');
      if (attempt.formVersion !== ASSESSMENT_BANK_V1.version) throw new HttpError(409, 'assessment_version_unavailable', 'This version of the test is closed. Tell your instructor.');
      if (!Number.isInteger(req.body?.baseRev) || req.body.baseRev !== attempt.rev) return { stale: true, rev: attempt.rev, attempt: assessmentView(attempt) };
      const items = ASSESSMENT_BANK_V1.items;
      if (attempt.itemIds.length !== items.length || items.some((item) => !Number.isInteger(attempt.responses?.[item.id]))) throw bad('Answer all 20 questions before you finish.');
      if (!attempt.errorResponse?.incorrectClaimId || !attempt.errorResponse?.correctedPercentage) throw bad('Choose the wrong claim and type the correct return rate before you finish.');
      const final = { userId: req.user.id, classId: req.user.classId, enrollmentId, studentId: req.user.id, occasion,
        formId: attempt.formId, formVersion: attempt.formVersion, cohortVersion: attempt.cohortVersion, responseRevision: attempt.rev,
        correctCount: items.reduce((sum, item) => sum + (attempt.responses[item.id] === item.answerIndex ? 1 : 0), 0), itemCount: items.length,
        itemResults: items.map((item) => ({ itemId: item.id, correct: attempt.responses[item.id] === item.answerIndex })),
        errorTask: scoreSeededErrorTask(attempt.errorResponse), finalizedAt: new Date(clock()).toISOString() };
      const created = await store.create('assessmentFinals', attemptId, final);
      return { final: created ? { ...final, id: attemptId } : await store.get('assessmentFinals', attemptId), duplicate: !created };
    }));
    if (out.stale) return res.status(409).json({ error: 'stale', message: 'This test changed in another tab. Reload the page.', rev: out.rev, attempt: out.attempt });
    const close = occasion === 'week14' ? out.final : await store.get('assessmentFinals', keyOf(enrollmentId, 'week14'));
    res.json({ final: finalView(out.final, !!close), duplicate: !!out.duplicate });
  });

  staffRoute('get', '/class/assessment-completion', { action: 'view assessment completion', roles: ['faculty', 'ta'], kind: 'class' }, async (req, res) => {
    if (!enabled) throw new HttpError(404, 'not_found', 'Assessment monitoring is unavailable.');
    const cls = await classOf(req.user), scope = await scopeFor(req.user, cls);
    if (!cls || cls.id !== req.user.classId) return res.json({ available: false, reason: 'roster_unverified' });
    if (req.user.role === 'ta' && scope.basis === 'sections') {
      const validSections = Array.isArray(cls.sections) && cls.sections.length ? cls.sections : ['001'];
      if (!Array.isArray(scope.sections) || !scope.sections.length || scope.sections.some((section) => !validSections.includes(section))) {
        return res.json({ available: false, reason: 'permissions_unverified' });
      }
    }
    const roster = await store.find('users', { classId: req.user.classId });
    if (!Array.isArray(roster) || roster.some((u) => !u?.id || u.classId !== req.user.classId)) return res.json({ available: false, reason: 'roster_unverified' });
    const eligible = roster.filter((u) => u.role === 'student' && !u.disabled && scope.has(u.id));
    const finals = await store.find('assessmentFinals', { classId: req.user.classId, occasion: 'week1' });
    if (!Array.isArray(finals)) return res.json({ available: false, reason: 'roster_unverified' });
    res.json({ available: true, ...assessmentCompletionSummary(eligible.map((u) => `${req.user.classId}:${u.id}`), finals) });
  });

  ctx.bootParts.push(async (user) => ({
    assessmentEnabled: user.role === 'student' && enabled,
    assessmentMonitoringEnabled: user.role !== 'student' && enabled,
  }));
}
