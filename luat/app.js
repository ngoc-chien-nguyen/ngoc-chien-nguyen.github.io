const DEMO = "Học sinh có được học AI không?";
const EXAMPLES = ["chatbot co phai bao cho khach biet no la may khong", "AI gây thiệt hại thì ai đền?", "Tranh AI vẽ thì ai giữ bản quyền?"];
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
const form = byId("form"), input = byId("question"), results = byId("results"), examples = byId("examples"), strip = byId("strip");
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, onclick) => Object.assign(element("button", text), { type: "button", onclick });
/* "a) ..." is a point under a numbered clause. */
function isPoint(line) { return /^\p{L}\) /u.test(line); }

/* One line of the law, with a highlighter over the words from the question. Neighbouring words share one stroke. */
function lawLine(text, terms) {
  const p = element("p", "", isPoint(text) ? "point" : "");
  const parts = text.split(/([\p{L}\p{N}_]+)/u), marked = (i) => i % 2 === 1 && i < parts.length && terms.has(parts[i].normalize("NFC").toLowerCase());
  for (let i = 0; i < parts.length; i++) {
    if (!marked(i)) { p.append(parts[i]); continue; }
    let stroke = parts[i];
    while (parts[i + 1] === " " && marked(i + 2)) { stroke += " " + parts[i + 2]; i += 2; }
    p.append(element("mark", stroke));
  }
  return p;
}

function sheet(article, terms, best) {
  const node = element("article", "", "sheet"), lines = article.body.split("\n");
  const fill = (shown) => node.replaceChildren(element("h3", `Điều ${article.number}. ${article.title}`), ...shown.map((line) => lawLine(line, terms)));
  const short = best ? excerpt(best) : lines;
  fill(short);
  if (short.length < lines.length) node.append(button(`Đọc cả Điều ${article.number}`, () => fill(lines)));
  return node;
}

function articleList(articles, open) {
  const list = element("ul", "", "articles");
  for (const article of articles) {
    const item = element("li"), row = button("", () => open(article, row));
    row.append(element("b", `Điều ${article.number}`), element("span", article.title));
    item.append(row);
    list.append(item);
  }
  return list;
}

function raise(articles) {
  [...strip.children].forEach((bar, i) => { bar.className = articles[0] === LAW[i] ? "best" : articles.includes(LAW[i]) ? "near" : ""; });
}

/* A whole article: each clause in plain words, then the law itself. */
function wholeArticle(article, terms) {
  const node = element("div", "", "whole"), list = element("ul");
  list.append(...[...new Map(LINES.filter((l) => l.number === article.number).map((l) => [l.place, l.clausePlain])).values()].map((text) => element("li", text)));
  node.append(element("h2", `Điều ${article.number} nói gì?`), list, element("p", "Do trợ lý AI tóm tắt, nguyên văn ở dưới.", "small"), sheet(article, terms));
  return node;
}

/* What the closest clause says in plain words, then the law itself. */
function answer(article, reply, terms, order) {
  if (Number(reply.readAs.match(/điều (\d+)/iu)?.[1]) === article.number) return wholeArticle(article, terms);
  const best = LINES[order.find((i) => LINES[i].number === article.number)], node = element("div");
  node.append(element("p", "Đoạn gần nhất trong luật nói rằng:", "small"), element("h2", best.plain));
  node.append(element("p", `${best.place}. Câu trên do trợ lý AI tóm tắt, nguyên văn ở dưới.`, "small"), sheet(article, terms, best));
  return node;
}

/* The three closest articles: one open, all three in a list to switch between. */
function columns(reply) {
  const terms = index.keyWords(reply.readAs), order = bestFirst(lineScores(reply.readAs));
  terms.delete("người"); // in nearly every clause, so marking it says nothing
  const node = element("div", "", "columns"), side = element("div");
  const list = articleList(reply.results, (article, row) => {
    list.querySelector("[aria-current]").removeAttribute("aria-current");
    row.setAttribute("aria-current", "true");
    node.firstChild.replaceWith(answer(article, reply, terms, order));
    if (node.firstChild.getBoundingClientRect().top < 0) node.firstChild.scrollIntoView();
  });
  list.querySelector("button").setAttribute("aria-current", "true");
  side.append(element("h3", "Chưa đúng ý? Xem Điều khác"), list);
  node.append(answer(reply.results[0], reply, terms, order), side);
  return node;
}

function refusal({ vietnamese, topic, aboutAI }) {
  if (!vietnamese) return ["Trang này chỉ hiểu tiếng Việt", "This page only understands questions in Vietnamese."];
  if (topic?.where) return ["Câu này có vẻ không thuộc luật AI", `Nó giống chuyện ${topic.name} hơn. Bạn thử tìm trong ${topic.where}.`];
  if (topic) return ["Câu này có vẻ không phải chuyện luật", "Bạn thử hỏi một việc có dính tới AI."];
  return ["Luật AI có vẻ không nói về việc này", aboutAI ? "Bạn thử hỏi lại bằng cách khác." : "Nếu bạn hỏi về AI, hãy thêm chữ “AI” vào câu."];
}

function show(question, demo = false) {
  const reply = index.ask(question), [first] = reply.results;
  examples.hidden = !demo;
  results.replaceChildren();
  if (demo) results.append(element("p", `Ví dụ, khi bạn hỏi “${question}”`, "asked"));
  else if (reply.readAs !== question.normalize("NFC")) results.append(element("p", `Trang hiểu câu hỏi là: “${reply.readAs}”`, "asked"));
  if (reply.covered) results.append(columns(reply));
  else {
    const [title, advice] = refusal(reply);
    results.append(element("h2", title), element("p", advice));
    if (first) {
      const more = button("Vẫn xem ba Điều gần nhất", () => { more.replaceWith(columns(reply)); raise(reply.results); });
      more.className = "more";
      results.append(more);
    }
  }
  raise(reply.covered ? reply.results : []);
  byId("note").textContent = reply.covered ? `Mỗi vạch là một Điều của luật. Vạch cao nhất là Điều ${first.number}.` : "Mỗi vạch là một Điều của luật. Không Điều nào khớp rõ với câu hỏi.";
  if (demo) return;
  input.blur();
  if (results.getBoundingClientRect().top > innerHeight * 0.5) form.scrollIntoView();
}

form.addEventListener("submit", (e) => { e.preventDefault(); if (input.value.trim()) show(input.value.trim()); });
for (const question of EXAMPLES) examples.append(button(question, () => { input.value = question; show(question); }));
strip.append(...LAW.map((a) => { const bar = element("i"); bar.dataset.number = a.number; return bar; }));
show(DEMO, true);
byId("all").replaceWith(articleList(LAW, (article, row) => {
  const next = row.nextElementSibling;
  if (next) next.remove();
  else row.after(wholeArticle(article, new Set()));
}));
