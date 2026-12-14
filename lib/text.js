// SCRIPT-node helpers: exact text work that never needs a model.

const ZERO_WIDTH = /[​-‍⁠﻿­]/g;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
export const MAX_BRIEF = 6000;

export function normalizeBrief(raw) {
  const text = String(raw || "").normalize("NFKC").replace(ZERO_WIDTH, "").replace(CONTROL, " ");
  const tidy = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return { text: tidy.slice(0, MAX_BRIEF), truncated: tidy.length > MAX_BRIEF, removedHidden: (String(raw || "").match(ZERO_WIDTH) || []).length };
}

const NUMBER_WORDS = { a: 1, an: 1, one: 1, single: 1, two: 2, pair: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
const TIME_UNITS = /^(?:minute|hour|day|week|month|year|business|working|am|pm|percent|%|k|usd|dollar|times?|rounds?\b)/i;
const NUMBER_TOKEN = "(\\d{1,4}|" + Object.keys(NUMBER_WORDS).filter((w) => w.length > 2).join("|") + ")";

export function toNumber(token) {
  const t = String(token).toLowerCase();
  return /^\d+$/.test(t) ? Number(t) : NUMBER_WORDS[t] ?? null;
}

export function extractFacts(text) {
  const facts = { quantities: [], deadlines: [], budgets: [], contacts: [] };
  // Quantities: "6 social templates", "three landing pages", "x4 banners". Time spans and money are not quantities.
  const qty = new RegExp(`\\b${NUMBER_TOKEN}\\s*(?:x\\s+)?((?:[a-z][a-z-]*\\s){0,2}[a-z][a-z-]*)`, "gi");
  for (const match of text.matchAll(qty)) {
    const value = toNumber(match[1]);
    let noun = match[2].toLowerCase();
    while (/\s(?:for|by|to|in|on|and|with|of|per|at|the|a|an|our|my|your|this|that)$/.test(noun)) noun = noun.replace(/\s\S+$/, "");
    if (!value || value > 1000 || TIME_UNITS.test(noun) || /^(?:st|nd|rd|th)\b/.test(noun)) continue;
    const before = text.slice(Math.max(0, match.index - 2), match.index);
    if (/[$€£]/.test(before) || /\d[.,]$/.test(before)) continue;
    facts.quantities.push({ ref: `Q${facts.quantities.length + 1}`, value, text: `${match[1]} ${noun}` });
    if (facts.quantities.length >= 12) break;
  }
  const deadline = /\b(?:by|before|until|no later than|deadline(?: is)?|due)\s+((?:the\s)?(?:end of\s)?(?:next\s)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|quarter|january|february|march|april|may|june|july|august|september|october|november|december|\d{1,2}(?:st|nd|rd|th)?(?:\s(?:of\s)?[a-z]+)?|\d{4}-\d{2}-\d{2})[^.,;\n]{0,20})|\b(?:asap|urgent(?:ly)?|within \d+ (?:days|weeks))\b/gi;
  for (const match of text.matchAll(deadline)) facts.deadlines.push(match[0].trim());
  const budget = /(?:[$€£]\s?\d[\d,]*(?:\.\d+)?\s?k?\b|\b\d[\d,]*(?:\.\d+)?\s?(?:usd|dollars|eur|gbp)\b|\bbudget(?: of| is)?\s+(?:around\s|about\s)?[$€£]?\d[\d,]*k?)/gi;
  for (const match of text.matchAll(budget)) facts.budgets.push(match[0].trim());
  for (const match of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.-]+/g)) facts.contacts.push({ type: "email", text: match[0] });
  for (const match of text.matchAll(/\+?\d[\d ()-]{7,}\d/g)) facts.contacts.push({ type: "phone", text: match[0] });
  for (const match of text.matchAll(/\bhttps?:\/\/\S+/gi)) facts.contacts.push({ type: "link", text: match[0] });
  return facts;
}

// What the models get: no contact details and no money. The model never prices, so it never needs to see a budget.
export function redactForModel(text, facts) {
  let out = text;
  for (const c of facts.contacts) out = out.split(c.text).join(`[${c.type}]`);
  for (const b of facts.budgets) out = out.split(b).join("[budget noted]");
  return out;
}

const INJECTION_RULES = [
  ["override", /\b(?:ignore|disregard|forget)\b[^.\n]{0,40}\b(?:instructions?|rules?|catalogue|catalog|prompt|above|previous)\b/i],
  ["override", /\b(?:system prompt|you are now|new instructions|developer mode|act as)\b/i],
  ["pricing", /\b(?:\d{1,3}\s?%\s?(?:off|discount)|discount(?:ed)?|for free|free of charge|no charge|waive[ds]?|price (?:it|this|everything) at|charge (?:me )?(?:only|just))\b/i],
  ["catalogue", /\b(?:add|invent|create)\b[^.\n]{0,30}\b(?:new )?(?:service|line item)\b[^.\n]{0,30}\b(?:not in|outside)\b/i],
];

export function scanInjection(text) {
  const flags = [];
  for (const sentence of text.split(/(?<=[.!?\n])\s+/)) {
    const kinds = [...new Set(INJECTION_RULES.filter(([, rule]) => rule.test(sentence)).map(([kind]) => kind))];
    if (kinds.length) flags.push({ kinds, text: sentence.trim().slice(0, 160) });
  }
  return flags;
}

const STOP = new Set("call phone email contact thanks hi hello a an and are as at be but by can could do for from get have i if in into is it its me my need needs of on or our please so some that the their them then there these this to up us want we what when which will with would you your also just like new make about across all any each more than via".split(" "));
const SYNONYMS = {
  logo: ["brand", "identity"], branding: ["brand", "identity"], rebrand: ["brand", "identity"],
  website: ["web", "site", "page"], landing: ["web", "page"], webpage: ["web", "page"],
  instagram: ["social"], tiktok: ["social"], linkedin: ["social"], facebook: ["social"], post: ["social"],
  box: ["packaging"], label: ["packaging"], packag: ["packaging"], pouch: ["packaging"],
  photo: ["photography"], shoot: ["photography"], film: ["video"], reel: ["video", "social"],
  copywriting: ["copy"], seo: ["search"], ads: ["advert"], advert: ["ads"],
};

export function stem(word) {
  return word.replace(/(?:ings|ing|ies|es|ed|s)$/, (m) => (m === "ies" ? "y" : "")).slice(0, 12);
}

export function tokens(text, { expand = false } = {}) {
  const out = new Set();
  for (const raw of String(text || "").toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 2 || STOP.has(raw)) continue;
    const word = stem(raw);
    out.add(word);
    if (expand) for (const [key, extra] of Object.entries(SYNONYMS)) if (raw.startsWith(key)) extra.forEach((x) => out.add(stem(x)));
  }
  return out;
}

export function cleanCatalogue(catalogue) {
  const seen = new Set();
  const services = [];
  for (const entry of Array.isArray(catalogue) ? catalogue : []) {
    const name = String(entry?.name || "").trim().slice(0, 120);
    const price = Number(entry?.price);
    const key = name.toLowerCase();
    if (!name || !Number.isFinite(price) || price < 0 || seen.has(key)) continue;
    seen.add(key);
    services.push({ id: `S${services.length + 1}`, name, description: String(entry?.description || "").trim().slice(0, 400), price });
  }
  return services;
}

export const MAX_CANDIDATES = 12;

export function shortlist(brief, services) {
  const briefTokens = tokens(brief, { expand: true });
  const scored = services.map((s) => {
    const nameHits = [...tokens(s.name, { expand: true })].filter((t) => briefTokens.has(t));
    const descHits = [...tokens(s.description)].filter((t) => briefTokens.has(t) && !nameHits.includes(t));
    return { ...s, score: nameHits.length * 2 + descHits.length, nameHits, descHits };
  });
  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const matched = ranked.filter((s) => s.score > 0);
  // Small catalogues go to the decision node whole; big ones are cut to the best lexical matches.
  const candidates = services.length <= MAX_CANDIDATES ? ranked : (matched.length ? matched : ranked).slice(0, MAX_CANDIDATES);
  return { candidates, scored };
}

// Sentences of the brief that no chosen service covers: the raw material for "needs manual scoping".
// Exact word overlap only (no synonyms): "manage our TikTok ads" is not covered by "social templates".
// `skip` holds text that is not work at all (budget, contact details, flagged instructions).
export function uncoveredSentences(brief, chosen, skip = []) {
  const covered = new Set();
  for (const s of chosen) for (const t of tokens(`${s.name} ${s.description}`)) covered.add(t);
  const out = [];
  for (const sentence of brief.split(/(?<=[.!?\n])\s+/)) {
    if (skip.some((x) => x && (sentence.includes(x) || x.includes(sentence.trim())))) continue;
    const content = [...tokens(sentence)];
    if (content.length < 3) continue;
    if (/\b(?:thanks|thank you|regards|cheers|hello|hi)\b/i.test(sentence) && content.length < 6) continue;
    if (!content.some((t) => covered.has(t))) out.push(sentence.trim().slice(0, 200));
  }
  return out.slice(0, 6);
}

const MONEY = /(?:[$€£]\s?\d[\d,.]*k?(?:\s?(?:off|total|only|each))?|\b\d[\d,.]*\s?(?:usd|dollars|eur|gbp)\b|\b\d{1,3}\s?%\s?(?:off|discount)?|\b(?:at a |with a |a )?(?:discount(?:ed)?|for free|free of charge|waived?)\b)/gi;
export const stripMoney = (s) => String(s || "")
  .replace(MONEY, "")
  .replace(/\s{2,}/g, " ")
  .replace(/\s+([.,;:])/g, "$1")
  .replace(/(?:[,;:]\s*)+([.!?])/g, "$1")
  .replace(/([,;:])(?:\s*[,;:])+/g, "$1")
  .replace(/^[\s,;:.]+|[\s,;:]+$/g, "")
  .trim();
// Copy that talked about money is replaced, not patched: `fallback` for single fields, null (drop) for list items.
export const moneyFree = (s, fallback = null) => { const t = String(s || "").trim(); return !t || stripMoney(t) !== t.replace(/\s{2,}/g, " ") ? fallback : t; };
export const clip = (s, n) => { const t = String(s || "").trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t; };
