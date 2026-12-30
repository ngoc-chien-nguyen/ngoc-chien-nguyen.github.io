const EXAMPLES = ["AI gây thiệt hại thì ai đền", "Chatbot có phải nói nó là máy không", "Học sinh có được học AI không", "Đăng ảnh AI có phải ghi rõ không"];
const index = buildIndex(LAW, TOPICS, EVERYDAY);
/* A second index over single lines picks the clause to show. A clause is one numbered line and everything under it. */
const LINES = LAW.flatMap((a) => {
  const clauses = [];
  for (const line of a.body.split("\n")) {
    if (/^\d+\. /.test(line) || !clauses.length) clauses.push([line]);
    else clauses.at(-1).push(line);
  }
  return clauses.flatMap((clause) => {
    const number = clause[0].match(/^\d+(?=\. )/)?.[0], key = number ? `${a.number}.${number}` : `${a.number}`;
    const place = number ? `Khoản ${number} Điều ${a.number}` : `Điều ${a.number}`;
    return clause.filter(() => PLAIN[key]).map((body) => ({ number: a.number, clause, body, place, clausePlain: PLAIN[key], plain: PLAIN[key + body.match(/^(\p{L})\) /u)?.[1]] ?? PLAIN[key] }));
  });
});
/* The plain wording helps too: people say "đền" where the law says "bồi thường". */
const lineIndex = bm25(LINES.map((l) => `${l.body}. ${l.plain}`));
/* Clauses that only pass the matter on, or only encourage, rarely answer a question. */
const lineScores = (question) => lineIndex.scores(question).map((s, i) => (/^(Chính phủ (và các bộ )?quy định|Nhà nước khuyến khích)/.test(LINES[i].plain) ? s * 0.6 : s));
/* A long clause is cut to its opening and the one matching point. */
const excerpt = ({ clause, body }) => (clause.join("").length < 900 || clause[0] === body ? clause : [clause[0], body]);
const byId = (id) => document.getElementById(id);
const input = byId("question"), answer = byId("answer");
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, onclick) => Object.assign(element("button", text), { type: "button", onclick });

/* A line that opens to show more. */
function row(title, note, ...content) {
  const node = element("details"), summary = element("summary", title);
  if (note) summary.append(element("small", note));
  node.append(summary, ...content);
  return node;
}

/* The law's own words: the clause that was found, or the whole article. */
function law(article, shown) {
  const node = element("article", "", "law"), lines = article.body.split("\n");
  /* "a) ..." is a point under a numbered clause. */
  const fill = (text) => node.replaceChildren(element("h3", `Điều ${article.number}. ${article.title}`), ...text.map((line) => element("p", line, /^\p{L}\) /u.test(line) ? "point" : "")));
  fill(shown ?? lines);
  if (shown && shown.length < lines.length) node.append(button(`Đọc cả Điều ${article.number}`, () => fill(lines)));
  return node;
}

/* A whole article: each clause in plain words, then the law itself. */
function wholeArticle(article) {
  const list = element("ul"), clauses = new Map(LINES.filter((l) => l.number === article.number).map((l) => [l.place, l.clausePlain]));
  list.append(...[...clauses.values()].map((text) => element("li", text)));
  return [list, row("Đọc nguyên văn", "", law(article))];
}

const nearest = (articles, best) => {
  const node = element("div", "", "rows");
  node.append(...articles.map((a) => row(best(a).plain, `${best(a).place}. ${a.title}`, law(a, excerpt(best(a))))));
  return node;
};

function refusal({ vietnamese, topic, aboutAI }) {
  if (!vietnamese) return ["Trang này chỉ hiểu tiếng Việt", "This page only understands questions in Vietnamese."];
  if (topic?.where) return ["Câu này có vẻ không thuộc luật AI", `Nó giống chuyện ${topic.name} hơn. Bạn thử tìm trong ${topic.where}.`];
  if (topic) return ["Câu này có vẻ không phải chuyện luật", "Bạn thử hỏi một việc có dính tới AI."];
  return ["Luật AI có vẻ không nói về việc này", aboutAI ? "Bạn thử hỏi lại bằng cách khác." : "Nếu bạn hỏi về AI, hãy thêm chữ “AI” vào câu."];
}

function reply(question) {
  const found = index.ask(question), [first, ...others] = found.results;
  const order = bestFirst(lineScores(found.readAs)), best = (article) => LINES[order.find((i) => LINES[i].number === article.number)];
  const parts = found.readAs === question.normalize("NFC") ? [] : [element("p", `Trang hiểu câu hỏi là: “${found.readAs}”`, "quiet")];
  if (!found.covered) {
    const [title, advice] = refusal(found);
    parts.push(element("h2", title), element("p", advice));
    if (first) parts.push(row("Vẫn xem ba Điều gần nhất", "", nearest(found.results, best)));
    return parts;
  }
  if (Number(found.readAs.match(/điều (\d+)/iu)?.[1]) === first.number) return [...parts, element("h2", `Điều ${first.number}. ${first.title}`), ...wholeArticle(first), element("p", "Phần tóm tắt do trợ lý AI viết.", "quiet")];
  const clause = best(first);
  return [...parts, element("h2", clause.plain), element("p", `Theo ${clause.place}. Trợ lý AI tóm tắt từ nguyên văn dưới đây.`, "quiet"), law(first, excerpt(clause)), element("h3", "Chưa đúng ý bạn? Xem thêm"), nearest(others, best)];
}

/* The question lives after the # in the address, so Back works, a link can be shared and nothing is sent to a server. */
function render() {
  const question = (new URLSearchParams(location.hash.slice(1)).get("q") ?? "").trim().slice(0, 500);
  document.body.classList.toggle("asked", question !== "");
  input.value = question;
  answer.replaceChildren(...(question ? reply(question) : []));
  scrollTo(0, 0);
}
const ask = (question) => { if (question) location.hash = new URLSearchParams({ q: question }); };

byId("form").addEventListener("submit", (e) => { e.preventDefault(); input.blur(); ask(input.value.trim()); });
byId("examples").append(...EXAMPLES.map((question) => button(question, () => ask(question))));
byId("all").append(...LAW.map((a) => row(`Điều ${a.number}. ${a.title}`, "", ...wholeArticle(a))));
addEventListener("hashchange", () => (document.startViewTransition ? document.startViewTransition(render) : render()));
render();
