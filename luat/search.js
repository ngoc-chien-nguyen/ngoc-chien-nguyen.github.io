/* The same keyword search and coverage check as src/lawqa/text.py, bm25.py and coverage.py in the lawqa project. */
const STOP_WORDS = new Set("có không thì là gì nào ai bao nhiêu mấy phải được bị của và cho để ở đâu này đó những các một thế ra với do về khi mà vào từ trong".split(" "));
const tokenize = (text) => text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
const pairsOf = (tokens) => tokens.slice(1).map((t, i) => [tokens[i], t]);

/* "Điều khoản" becomes "Dieu khoan", the way people type without a Vietnamese keyboard. */
const stripAccents = (text) => text.replaceAll("đ", "d").replaceAll("Đ", "D").normalize("NFD").replace(/\p{Mn}/gu, "");
const hasAccents = (text) => stripAccents(text) !== text.normalize("NFD");
const tokenizePlain = (text) => tokenize(stripAccents(text));
/* Without accents many words look alike, so neighbouring pairs count as terms too. */
const tokenizePlainPairs = (text) => { const tokens = tokenizePlain(text); return [...tokens, ...pairsOf(tokens).map((p) => p.join(" "))]; };

const ACCENTED = { terms: tokenize, words: tokenize, stopWords: STOP_WORDS, threshold: 0.185 };
const PLAIN = { terms: tokenizePlainPairs, words: tokenizePlain, stopWords: new Set([...STOP_WORDS].map(stripAccents)), threshold: 0.282 };

function buildIndex(articles, { terms: termsOf, words: wordsOf, stopWords, threshold }, k1 = 1.5, b = 0.75) {
  const documents = articles.map((a) => {
    const text = `${a.title} ${a.body}`, counts = new Map(), terms = termsOf(text);
    for (const t of terms) counts.set(t, (counts.get(t) ?? 0) + 1);
    return { counts, length: terms.length, pairs: new Set(pairsOf(wordsOf(text)).map((p) => p.join(" "))) };
  });
  const average = documents.reduce((sum, d) => sum + d.length, 0) / documents.length;
  const frequency = new Map();
  for (const d of documents) for (const t of d.counts.keys()) frequency.set(t, (frequency.get(t) ?? 0) + 1);
  const idf = (term) => {
    const df = frequency.get(term);
    return df ? Math.log(1 + (documents.length - df + 0.5) / (df + 0.5)) : 0;
  };
  const search = (question, k = 3) => {
    const terms = termsOf(question);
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
  /* The words worth marking: rare enough in the law to say something. */
  const keyWords = (question) => new Set(wordsOf(question).filter((t) => idf(t) > 0.5 && !stopWords.has(t)));
  /* False when the three best articles share too little wording with the question. */
  const rarest = Math.max(...[...frequency.keys()].map(idf));
  const covers = (question) => {
    const tokens = wordsOf(question), found = search(question).map((r) => r.document);
    const words = [...new Set(tokens)].filter((t) => !stopWords.has(t));
    if (!words.length || !found.length) return false;
    const weight = (list) => list.reduce((sum, w) => sum + (idf(w) || rarest), 0);
    const byWord = Math.max(...found.map((d) => weight(words.filter((w) => d.counts.has(w))))) / weight(words);
    const pairs = pairsOf(tokens).filter((p) => !p.some((w) => stopWords.has(w))).map((p) => p.join(" "));
    const byPair = pairs.length ? Math.max(...found.map((d) => pairs.filter((p) => d.pairs.has(p)).length)) / pairs.length : byWord;
    return (byWord + byPair) / 2 >= threshold;
  };
  return { search, covers, keyWords };
}
if (typeof module !== "undefined") module.exports = { ACCENTED, PLAIN, buildIndex, hasAccents, stripAccents };
