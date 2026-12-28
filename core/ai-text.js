/* What students type to an AI, and what it answers, stays in their own browser. This is the one list of where
   that text sits in saved progress. The page uses it before every save (and keeps the text on the device), and
   the class server uses it again on everything it stores or sends (platform/backend/classroom/ai-text.js).
   A new AI tool that keeps its chat in ST must be listed here. Tool records use an allowlist: a field that is
   not named below counts as AI text and is never sent.
   Not on the list, because the student chose to save it as work: the Prompt library, briefs, reflections,
   practice answers and the explanations written in the App Builder. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.AITEXT = make(); })(this, function () {
  var DROP = {
    studio: ["plog", "coachDraft", "wfb", "chat", "chats", "turns", "msgs", "tutorLog"],
    companion: ["chat", "chats", "turns", "msgs", "tutorLog", "pendingTry"],
    lab: ["chat", "chats", "turns", "msgs"]
  };
  /* top: plain fields that may be saved beside the per-task records. item: fields of one task's record. */
  var TOOLS = {
    prompt: { top: ["cur"], item: ["self", "done", "mine", "pick"] },
    build: { top: ["cur", "lamp"], item: ["explain", "done"] },
    trainer: { top: ["cur"], item: ["order", "tries", "solved", "locked", "checked"] },
    verify: { top: ["cur"], item: ["lab", "done", "everDone", "score"] },
    role: { top: ["brief", "done", "found"], item: null }
  };
  var isObj = function (x) { return !!x && typeof x === "object" && !Array.isArray(x); };
  var bare = function (k) { return k === "__proto__" || k === "constructor" || k === "prototype"; };
  var some = function (o) { return Object.keys(o).length > 0; };
  /* An empty default ("", [], {}, null, -1) holds no text, so it is left out of both halves and of the counts. */
  var blank = function (v) { return v == null || v === "" || v === -1 || (typeof v === "object" && Object.keys(v).length === 0); };

  function pick(o, names) { var ok = {}, ai = {}; Object.keys(o).forEach(function (k) { if (bare(k)) return; if (names.indexOf(k) >= 0) ok[k] = o[k]; else if (!blank(o[k])) ai[k] = o[k]; }); return [ok, ai]; }
  function tool(o, rule) {
    if (!isObj(o)) return [undefined, blank(o) ? undefined : o];
    if (!rule.item) return pick(o, rule.top);
    var ok = {}, ai = {};
    Object.keys(o).forEach(function (k) {
      if (bare(k)) return;
      if (rule.top.indexOf(k) >= 0) { if (!isObj(o[k]) && !Array.isArray(o[k])) ok[k] = o[k]; else if (!blank(o[k])) ai[k] = o[k]; }
      else if (k === "draft" || !isObj(o[k])) { if (!blank(o[k])) ai[k] = o[k]; }
      else { var p = pick(o[k], rule.item); ok[k] = p[0]; if (some(p[1])) ai[k] = p[1]; }
    });
    return [ok, ai];
  }
  /* The Discount Desk: the AI's review of the memo, and the reasons it gave. Its decisions stay: the student is graded on overruling them. */
  function lab(data, ai) {
    if (isObj(data.memo) && "review" in data.memo) {
      if (!blank(data.memo.review)) ai.memo = { review: data.memo.review };
      data.memo = Object.assign({}, data.memo); delete data.memo.review;
    }
    var g = data.gd;
    if (isObj(g) && g.agent === "claude" && isObj(g.proposals)) {
      var out = {}, why = {};
      Object.keys(g.proposals).forEach(function (id) {
        if (bare(id)) return; var p = g.proposals[id];
        if (!isObj(p) || !p.why) { out[id] = p; return; }
        why[id] = { d: p.d, why: p.why }; out[id] = Object.assign({}, p); delete out[id].why;
      });
      if (some(why)) { ai.gd = { proposals: why }; data.gd = Object.assign({}, g, { proposals: out }); }
    }
  }

  /** Splits saved progress into what may be stored on the server and the AI text that may not. The input is not changed. */
  function split(app, input) {
    if (!isObj(input)) return { data: input, ai: {} };
    var data = Object.assign({}, input), ai = {};
    (DROP[app] || []).forEach(function (k) { if (k in data) { if (!blank(data[k])) ai[k] = data[k]; delete data[k]; } });
    if (app === "studio") Object.keys(TOOLS).forEach(function (k) {
      if (!(k in data)) return; var p = tool(data[k], TOOLS[k]);
      if (p[0] === undefined) delete data[k]; else data[k] = p[0];
      if (p[1] !== undefined && some(Object(p[1]))) ai[k] = p[1];
    });
    if (app === "lab") lab(data, ai);
    return { data: data, ai: ai };
  }
  /** Only what the server may hold. */
  function strip(app, input) { return split(app, input).data; }

  function merge(into, from) {
    var out = isObj(into) ? Object.assign({}, into) : {};
    Object.keys(from).forEach(function (k) { if (!bare(k)) out[k] = isObj(from[k]) && isObj(out[k]) ? merge(out[k], from[k]) : from[k]; });
    return out;
  }
  /** Puts the text this browser kept back beside the progress the server returned. */
  function join(app, data, ai) {
    var out = isObj(data) ? data : {}, keep = isObj(ai) ? ai : {};
    if (app === "lab" && keep.gd) {
      keep = Object.assign({}, keep); var why = (keep.gd || {}).proposals || {}, g = out.gd; delete keep.gd;
      if (isObj(g) && g.agent === "claude" && isObj(g.proposals)) {
        var P = Object.assign({}, g.proposals);
        /* a reason goes back only onto the decision it was given for */
        Object.keys(why).forEach(function (id) { if (!bare(id) && isObj(P[id]) && P[id].d === why[id].d) P[id] = Object.assign({}, P[id], { why: why[id].why }); });
        out = Object.assign({}, out, { gd: Object.assign({}, g, { proposals: P }) });
      }
    }
    out = merge(out, keep);
    return app === "studio" ? shape(out) : out;
  }
  /* On another device a tool's record arrives without its text. The pages expect the empty fields. */
  function shape(d) {
    var each = function (o, rule, fresh) { if (!isObj(o)) return; Object.keys(o).forEach(function (k) { if (rule.top.indexOf(k) < 0 && k !== "draft" && isObj(o[k])) o[k] = Object.assign(fresh(), o[k]); }); };
    each(d.prompt, TOOLS.prompt, function () { return { text: "", out: "", source: "", self: {} }; });
    each(d.build, TOOLS.build, function () { return { versions: [], sel: -1, explain: ["", ""], done: false }; });
    if (isObj(d.role)) d.role = Object.assign({ msgs: [], brief: "", done: false }, d.role);
    return d;
  }
  /** How many places hold AI text, by kind. For counting old records. */
  function count(app, input) { var ai = split(app, input).ai, out = {}; Object.keys(ai).forEach(function (k) { out[k] = Array.isArray(ai[k]) ? ai[k].length : 1; }); return out; }

  return { split: split, strip: strip, join: join, count: count };
});
