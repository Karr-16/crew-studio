// Crew Studio conversation engine: pure helpers shared by the browser (studio.js) and the
// no-repeat test (tests/no-repeat.mjs). No DOM, no network, no LLM. The runtime only SELECTS a
// whole authored conversation from conversations.json; it never assembles lines from parts.

export const TIERS = ["calm", "twitchy", "frantic", "meltdown"];
export const BANTER = new Set(["optimizer", "steam", "arts", "tech", "command"]);
export const SERIOUS = new Set(["housing", "investment", "trading", "help"]);
export const BOT_IDS = new Set([...BANTER, ...SERIOUS, "vela"]);
export const SLOTS = new Set(["usage_pct", "tier", "time", "task"]);

export function tierIndex(tier) {
  const i = TIERS.indexOf(tier);
  return i < 0 ? 0 : i;
}
export function tierFor(percent) {
  if (typeof percent !== "number" || Number.isNaN(percent)) return "calm";
  if (percent >= 90) return "meltdown";
  if (percent >= 70) return "frantic";
  if (percent >= 40) return "twitchy";
  return "calm";
}

// Line key for the no-repeat store: lowercase, strip punctuation, collapse whitespace.
export function lineKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\{(\w+)\}/g, "$1")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

// Anything that reads like an instruction, handoff, task, status or assignment. These lines are
// Ops-only: never Crew chat, never a speech bubble.
const RX_INSTRUCTION = new RegExp([
  "\\bfollow(?:ing)?[\\s-]?up\\b",
  "\\bcheck(?:ing)?\\s+(?:on|in|with)\\b",
  "\\bhand(?:ing|ed)?\\s+(?:this|it|that)\\s+off\\b",
  "\\bhand-?offs?\\b",
  "\\bpicking up a\\b",
  "\\bmoving a card\\b",
  "\\btoken check\\b",
  "\\bassign(?:ed|ing|ment|s)?\\b",
  "\\bowner\\s*:",
  "\\bdue\\s*:",
  "\\bstatus\\s*:",
  "\\bopen[- ]asks?\\b",
  "\\bcheck-?in on the board\\b",
  "\\bplease\\s+(?:check|run|stop|trim|send|file|post)\\b",
  "\\btrim\\s+(?:the|this|that|your)\\s+(?:run|job|loop|helpers?)\\b",
  "\\bstop\\s+(?:the|that|this|your)\\s+(?:run|job|loop)\\b",
  "\\bcheck\\s+(?:the\\s+)?usage\\b",
  "\\breport(?:ing)?\\s+back\\b",
  "\\bnow\\.md\\b",
  "\\bcrew-notes\\b",
].join("|"), "i");
export function isInstructionLike(text) {
  return RX_INSTRUCTION.test(String(text || ""));
}

// Hard line rules: banned words/openers, em/en dashes, private-data shapes, the user.
const RX_BANNED = /\b(?:bet|slipped|hits|lands|clean|pops|fair|agreed|got it|noted|on it|copy|my bad|oof|yikes|welp|slay|vibes?|big mood|no cap|it'?s giving|heh)\b/i;
const RX_PRIVATE = /[\w.+-]+@[\w-]+\.[\w.-]+|\b\d{5,}\b|\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{1,5}\s+\w+\s+(?:st|street|ave|avenue|rd|road|blvd)\b/i;
const RX_USER = /\b(?:he|him|his|himself)\b/i;
export function lineProblems(text) {
  const s = String(text || "");
  const out = [];
  if (!s.trim()) out.push("empty");
  const banned = s.match(RX_BANNED);
  if (banned) out.push("banned:" + banned[0]);
  if (/[—–]/.test(s)) out.push("dash");
  if (RX_PRIVATE.test(s)) out.push("private");
  if (RX_USER.test(s)) out.push("user-ref");
  if (isInstructionLike(s)) out.push("instruction");
  if (s.length > 120) out.push("too-long");
  return out;
}
export function lineOk(text) {
  return lineProblems(text).length === 0;
}

const FACE_RX = /:3|:P|:\/(?!\/)|😭|\([^()]{1,8}[▽ω∀ᗜ][^()]{0,8}\)/g;
export function faceCount(text) {
  return (String(text || "").match(FACE_RX) || []).length;
}

// Fill the few allowed live slots. Returns null when a slot has no value: skip the conversation.
export function fillSlots(text, ctx) {
  let ok = true;
  const out = String(text).replace(/\{(\w+)\}/g, (m, k) => {
    if (!SLOTS.has(k)) { ok = false; return m; }
    const v = ctx && ctx.slots ? ctx.slots[k] : null;
    if (v === null || v === undefined || v === "") { ok = false; return m; }
    return String(v);
  });
  return ok ? out : null;
}
export function convoSlots(convo) {
  const set = new Set();
  for (const [, text] of convo.turns || []) String(text).replace(/\{(\w+)\}/g, (m, k) => { set.add(k); return m; });
  return [...set];
}

// Does a conversation fit the usage tier at all (ignores who is in the room / room state)?
export function tierFits(convo, tier) {
  if (!convo.tiers || !convo.tiers.length) return true;
  return convo.tiers.includes(tier);
}

// Full eligibility check for the live room.
// ctx: { tier, present:Set, quiet:{active,level}|null, shushed:Set, scarePeak:bool,
//        grumbled:Set, needCall:bool, slots:{...}, canGroup(ids)->bool }
export function eligible(convo, ctx) {
  if (!convo || !Array.isArray(convo.turns) || convo.turns.length < 4 || convo.turns.length > 8) return false;
  if (!tierFits(convo, ctx.tier || "calm")) return false;
  const tags = new Set(convo.tags || []);
  if (ctx.present) for (const id of convo.speakers) if (!ctx.present.has(id)) return false;
  // Teasing Optimizer's panic only once pressure is back to calm AND there was a scare.
  if (tags.has("after_scare") && (ctx.tier !== "calm" || !ctx.scarePeak)) return false;
  const quiet = ctx.quiet && ctx.quiet.active;
  if (quiet) {
    // Command called for quiet: no loud roasts, no shushed speakers (except a grumble).
    if (tags.has("roast") || tags.has("loud")) return false;
    if (tags.has("quiet_call")) return false; // already called
    if (tags.has("grumble")) {
      if (!ctx.grumbled || convo.speakers.some((id) => ctx.grumbled.has(id))) return false;
    } else if (ctx.shushed && convo.speakers.some((id) => ctx.shushed.has(id))) {
      return false;
    }
  } else if (tags.has("grumble")) {
    return false; // grumbles only make sense after Command's call
  }
  // Optimizer's report to Command / Command's call only play when the room actually needs the
  // call (usage at twitchy or worse and Command hasn't made the call for this tier yet).
  if ((tags.has("quiet_call") || tags.has("report")) && !ctx.needCall) return false;
  for (const [, text] of convo.turns) {
    const filled = fillSlots(text, ctx);
    if (filled === null || !lineOk(filled) || isInstructionLike(filled)) return false;
  }
  if (ctx.canGroup && !ctx.canGroup(convo.speakers)) return false;
  return true;
}

// ---------------------------------------------------------------- no-repeat tracker
// Seen ids + seen line keys. Never repeat a line or conversation until the pool that fits the
// current tier is exhausted; then wrap (epoch + 1) once and start again.
export class SeenTracker {
  constructor(data) {
    this.epoch = 0;
    this.ids = new Set();
    this.lines = new Set();
    this.session = new Set(); // ids played this session (never reset by a wrap)
    if (data) this.merge(data);
  }
  merge(data) {
    if (!data || typeof data !== "object") return;
    const ep = Number(data.epoch) || 0;
    if (ep > this.epoch) { this.epoch = ep; this.ids.clear(); this.lines.clear(); }
    if (ep < this.epoch) return;
    for (const id of data.ids || []) if (typeof id === "string") this.ids.add(id);
    for (const k of data.lines || []) if (typeof k === "string") this.lines.add(k);
  }
  toJSON() {
    return { epoch: this.epoch, ids: [...this.ids], lines: [...this.lines] };
  }
  isFresh(convo) {
    if (this.ids.has(convo.id)) return false;
    for (const [, text] of convo.turns) if (this.lines.has(lineKey(text))) return false;
    return true;
  }
  mark(convo) {
    this.ids.add(convo.id);
    this.session.add(convo.id);
    const keys = convo.turns.map(([, text]) => lineKey(text));
    for (const k of keys) this.lines.add(k);
    return keys;
  }
  wrap() {
    this.epoch += 1;
    this.ids.clear();
    this.lines.clear();
  }
}

// Pick one whole conversation. Returns { convo, wrapped } or null (nothing fits right now).
// lib: array of conversations. rng: () => [0,1).
export function pickConversation(lib, ctx, seen, rng = Math.random) {
  const tier = ctx.tier || "calm";
  // Exhaustion is judged against conversations that can actually play in this room state.
  // (A leftover ineligible line, e.g. a grumble while the room is not quiet, must not block a wrap.)
  const playable = lib.filter((c) => eligible(c, ctx));
  let wrapped = false;
  if (playable.length && !playable.some((c) => seen.isFresh(c))) {
    seen.wrap();
    wrapped = true;
  }
  const fits = playable.filter((c) => seen.isFresh(c));
  if (!fits.length) return wrapped ? { convo: null, wrapped } : null;
  // After a wrap, still prefer ones not yet played in this session.
  const fresh = fits.filter((c) => !seen.session.has(c.id));
  const pool = fresh.length ? fresh : fits;
  // Priority beats: Command's quiet-call / Optimizer's report when the room needs it.
  const pri = pool.filter((c) => (c.tags || []).some((t) => t === "quiet_call" || t === "report"));
  const from = ctx.needCall && pri.length ? pri : pool;
  let total = 0;
  const w = from.map((c) => { const x = (c.weight || 1) * (c.tone === "playful" ? 1.15 : 1); total += x; return x; });
  let r = rng() * total;
  for (let i = 0; i < from.length; i++) {
    r -= w[i];
    if (r <= 0) return { convo: from[i], wrapped };
  }
  return { convo: from[from.length - 1], wrapped };
}

// Ops dedupe key: normalized line plus an optional state signature.
export function opsKey(row) {
  const who = [row.from || "", Array.isArray(row.to) ? row.to.join(",") : (row.to || "")].join(">");
  return who + "|" + lineKey(row.text) + (row.sig ? "#" + row.sig : "");
}
