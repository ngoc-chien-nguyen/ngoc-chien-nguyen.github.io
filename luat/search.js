/* The same keyword search and coverage check as src/lawqa/bm25.py and coverage.py in the lawqa project. */
const STOP_WORDS = new Set("có không thì là gì nào ai bao nhiêu mấy phải được bị của và cho để ở đâu này đó những các một thế ra với do về khi mà vào từ trong".split(" "));
const THRESHOLD = 0.185;
const tokenize = (text) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];

const pairsOf = (tokens) => tokens.slice(1).map((t, i) => [tokens[i], t]);

function buildIndex(articles, k1 = 1.5, b = 0.75) {
  const documents = articles.map((a) => {
    const counts = new Map(), tokens = tokenize(`${a.title} ${a.body}`);
    for (const t of tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { counts, length: tokens.length, pairs: new Set(pairsOf(tokens).map((p) => p.join(" "))) };
  });
  const average = documents.reduce((sum, d) => sum + d.length, 0) / documents.length;
  const frequency = new Map();
  for (const d of documents) for (const t of d.counts.keys()) frequency.set(t, (frequency.get(t) ?? 0) + 1);
  const idf = (term) => {
    const df = frequency.get(term);
    return df ? Math.log(1 + (documents.length - df + 0.5) / (df + 0.5)) : 0;
  };
  const search = (question, k = 3) => {
    const terms = tokenize(question);
    return documents
      .map((d, i) => {
        const saturation = k1 * (1 - b + (b * d.length) / average);
        const score = terms.reduce((sum, t) => { const tf = d.counts.get(t) ?? 0; return sum + (idf(t) * tf * (k1 + 1)) / (tf + saturation); }, 0);
        return { article: articles[i], document: d, score };
      })
      .filter((r) => r.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, k);
  };
  /* False when the three best articles share too little wording with the question. */
  const rarest = Math.max(...[...frequency.keys()].map(idf));
  const covers = (question) => {
    const tokens = tokenize(question), found = search(question).map((r) => r.document);
    const words = [...new Set(tokens)].filter((t) => !STOP_WORDS.has(t));
    if (!words.length || !found.length) return false;
    const weight = (list) => list.reduce((sum, w) => sum + (idf(w) || rarest), 0);
    const byWord = Math.max(...found.map((d) => weight(words.filter((w) => d.counts.has(w))))) / weight(words);
    const pairs = pairsOf(tokens).filter((p) => !p.some((w) => STOP_WORDS.has(w))).map((p) => p.join(" "));
    const byPair = pairs.length ? Math.max(...found.map((d) => pairs.filter((p) => d.pairs.has(p)).length)) / pairs.length : byWord;
    return (byWord + byPair) / 2 >= THRESHOLD;
  };
  return { idf, search, covers };
}
if (typeof module !== "undefined") module.exports = { tokenize, buildIndex };
