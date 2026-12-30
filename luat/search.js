/* The same search as src/lawqa (text.py, accents.py, bm25.py, index.py) in the lawqa project. */
const stops = new Set(STOP_WORDS);
const tokenize = (text) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
const pairsOf = (tokens) => tokens.slice(1).map((t, i) => `${tokens[i]} ${t}`);
/* "Điều khoản" becomes "Dieu khoan", the way people type without a Vietnamese keyboard. */
const stripAccents = (text) => text.replaceAll("đ", "d").replaceAll("Đ", "D").normalize("NFD").replace(/\p{Mn}/gu, "");
/* Syllables without fillers, plus pairs of neighbours, because most Vietnamese words have two syllables. */
const searchTerms = (text) => {
  const tokens = tokenize(text.normalize("NFC").replace(/trí tuệ nhân tạo/giu, "AI"));
  return [...tokens.filter((t) => !stops.has(t)), ...pairsOf(tokens)];
};
const isFiller = (term) => term.split(" ").some((t) => stops.has(t));

/* JavaScript's \b only knows English letters, so word edges are spelled out. */
const START = "(?<![\\p{L}\\p{N}_])", END = "(?![\\p{L}\\p{N}_])";
const THIS_LAW = new RegExp(
  `${START}(?:pháp )?luật(?: về)? (?:trí tuệ nhân tạo|AI)(?: \\(AI\\))?(?: của)?(?: Việt Nam)?(?: năm)?(?: 202\\d)?(?: số)?(?: 134/2025(?:/QH15)?)?` +
  `|${START}luật(?: số)? 134/2025(?:/QH15)?|${START}pháp luật (?:của )?Việt Nam`, "giu");
const NAMED_ARTICLE = new RegExp(`${START}điều (\\d+)${END}(?! (?:của )?(?:bộ )?luật (?!này))`, "giu");
const NAMED_BONUS = 1000;
const MENTIONS_AI = new RegExp(`${START}(?:chat ?bot|chat ?gpt|gemini${END}|claude${END}|deepfake|robot|hệ thống${END}|luật này${END})`, "iu");
const MIN_SHARE = 0.2, MIN_SHARE_WITHOUT_AI = 0.5, MIN_TOPIC_SHARE = 0.3;

const bestFirst = (scores) => scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
const mentionsAI = (question) => {
  const text = question.replace(THIS_LAW, "luật này"), words = text.replace(/trí tuệ nhân tạo/giu, "AI").match(/[\p{L}\p{N}_]+/gu) ?? [];
  return words.includes("AI") || (text === text.toLowerCase() && words.includes("ai")) || MENTIONS_AI.test(text);
};

function bm25(documents, k1 = 1.5, b = 0.75) {
  const counts = documents.map((d) => { const c = new Map(); for (const t of searchTerms(d)) c.set(t, (c.get(t) ?? 0) + 1); return c; });
  const lengths = counts.map((c) => [...c.values()].reduce((x, y) => x + y, 0));
  const average = lengths.reduce((x, y) => x + y, 0) / documents.length;
  const frequency = new Map(), idf = new Map();
  for (const c of counts) for (const t of c.keys()) frequency.set(t, (frequency.get(t) ?? 0) + 1);
  for (const [t, df] of frequency) idf.set(t, Math.log(1 + (documents.length - df + 0.5) / (df + 0.5)));
  const scores = (question) => {
    const terms = searchTerms(question).filter((t) => idf.has(t));
    return counts.map((c, i) => {
      const saturation = k1 * (1 - b + (b * lengths[i]) / average);
      return terms.reduce((sum, t) => { const n = c.get(t) ?? 0; return sum + (idf.get(t) * n * (k1 + 1)) / (n + saturation); }, 0);
    });
  };
  return { counts, idf, scores };
}

/* Puts missing accents back: picks the syllables that most often stand next to each other (bigrams, Viterbi). */
function accentGuesser(texts, pairShare = 0.9, keep = Math.log(0.005)) {
  const single = new Map(), pair = new Map(), followers = new Map(), spellings = new Map();
  const add = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
  for (const [text, weight] of texts) {
    for (const line of text.split(/[\n,.;:()]/)) {
      const tokens = ["<s>", ...tokenize(line)];
      tokens.forEach((t) => add(single, t, weight));
      tokens.slice(0, -1).forEach((t) => add(followers, t, weight));
      pairsOf(tokens).forEach((p) => add(pair, p, weight));
    }
  }
  const total = [...single.values()].reduce((x, y) => x + y, 0);
  for (const s of single.keys()) { const plain = stripAccents(s); spellings.set(plain, [...(spellings.get(plain) ?? []), s]); }
  const chance = (previous, s) => {
    const after = followers.get(previous) ? (pair.get(`${previous} ${s}`) ?? 0) / followers.get(previous) : 0;
    return Math.log(pairShare * after + (1 - pairShare) * (((single.get(s) ?? 0) + 0.1) / total));
  };
  const isVietnamese = (question) => {
    const words = tokenize(question).filter((w) => !/^\p{N}+$/u.test(w));
    return words.filter((w) => Object.hasOwn(SHORTHAND, w) || spellings.has(stripAccents(w))).length > words.length / 2;
  };
  const restore = (question) => {
    const text = question.normalize("NFC").replace(/[\p{L}\p{N}_]+/gu, (w) => (Object.hasOwn(SHORTHAND, w.toLowerCase()) ? SHORTHAND[w.toLowerCase()] : w));
    const parts = text.split(/([\p{L}\p{N}_]+)/u);
    const typedWithAccents = tokenize(question).some((w) => stripAccents(w) !== w);
    let paths = new Map([["<s>", { score: 0, path: [] }]]);
    for (let i = 1; i < parts.length; i += 2) {
      const word = parts[i].toLowerCase(), next = new Map();
      for (const option of new Set([word, ...(stripAccents(word) === word ? spellings.get(word) ?? [] : [])])) {
        const penalty = typedWithAccents && option !== word ? keep : 0;
        let best = null;
        for (const [previous, { score, path }] of paths) {
          const total = score + chance(previous, option) + penalty;
          if (!best || total > best.score) best = { score: total, path: [...path, option] };
        }
        next.set(option, best);
      }
      paths = next;
    }
    const guess = [...paths.values()].reduce((x, y) => (y.score > x.score ? y : x)).path;
    guess.forEach((g, i) => {
      const original = parts[2 * i + 1];
      if (g !== original.toLowerCase()) parts[2 * i + 1] = original[0] !== original[0].toLowerCase() ? g[0].toUpperCase() + g.slice(1) : g;
    });
    return parts.join("");
  };
  return { isVietnamese, restore };
}

function buildIndex(law, topics, everyday) {
  const texts = law.map((a) => `${a.title}. ${a.body}`);
  const asked = [...law, ...topics].map((x) => x.asked.join(". "));
  const byLaw = bm25(texts), byPhrase = bm25(asked), everything = bm25(asked.map((a, i) => `${a}. ${texts[i] ?? ""}`));
  const guesser = accentGuesser([[texts.join("\n"), 1], [asked.join("\n"), 5], [everyday, 10]]);
  const rarest = Math.max(...everything.idf.values());
  const named = (question) => [...question.matchAll(NAMED_ARTICLE)].map((m) => Number(m[1]));
  const scoresOf = (question) => {
    const text = question.replace(THIS_LAW, "luật này"), wanted = named(text), first = byLaw.scores(text);
    return byPhrase.scores(text).map((s, i) => s + (first[i] ?? 0) + (law[i] && wanted.includes(law[i].number) ? NAMED_BONUS : 0));
  };
  /* 0 to 1: how much of the question's wording appears in the law or its phrases, weighted by rarity. */
  const shareOf = (question, i) => {
    const text = question.replace(THIS_LAW, "luật này");
    if (law[i] && named(text).includes(law[i].number)) return 1;
    const terms = [...new Set(searchTerms(text))], strong = terms.filter((t) => !isFiller(t));
    const weigh = (list) => list.reduce((sum, t) => sum + (everything.idf.get(t) ?? rarest), 0);
    const used = strong.length ? strong : terms;
    return used.length ? weigh(used.filter((t) => everything.counts[i].has(t))) / weigh(used) : 0;
  };
  const ask = (question, k = 3) => {
    if (!guesser.isVietnamese(question)) return { readAs: question, vietnamese: false, covered: false, topic: null, results: [] };
    const readAs = guesser.restore(question), scores = scoresOf(readAs), order = bestFirst(scores), best = order[0];
    const results = order.filter((i) => law[i] && scores[i] > 0).slice(0, k).map((i) => law[i]);
    const share = Math.max(...order.slice(0, 3).map((i) => shareOf(readAs, i))), aboutAI = mentionsAI(readAs);
    const other = law[best] ? null : topics[best - law.length];
    return {
      readAs, vietnamese: true, aboutAI, results,
      covered: results.length > 0 && !other && share >= (aboutAI ? MIN_SHARE : MIN_SHARE_WITHOUT_AI),
      topic: other && shareOf(readAs, best) >= MIN_TOPIC_SHARE ? other : null,
    };
  };
  /* The words worth marking: rare enough in the law to say something. */
  const keyWords = (question) => new Set(tokenize(question).filter((t) => (byLaw.idf.get(t) ?? 0) > 0.5 && !stops.has(t)));
  return { ask, keyWords };
}
