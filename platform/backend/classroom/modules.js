import * as roster from './roster.js';
import * as groups from './groups.js';
import * as answers from './answers.js';
import * as caseload from './caseload.js';
import * as canvasFiles from './canvas-files.js';
import * as moments from './moments.js';
import * as goals from './goals.js';
import * as packs from './packs.js';
import * as evidence from './evidence.js';
import * as ideas from './ideas.js';
import * as improve from './improve.js';
import * as bank from './bank.js';
import * as aiGateway from './ai-gateway.js';
import * as assessments from './assessments.js';

/** Adds every feature module's routes. Order matters only where one module uses another's ctx additions. */
export function registerModules(api, ctx) {
  for (const m of [bank, roster, groups, answers, caseload, canvasFiles, moments, goals, packs, ideas, improve, evidence, aiGateway, assessments]) m.register(api, ctx);
}
