const EXAMPLES = [
  "Chatbot có phải cho khách biết họ đang nói chuyện với máy không?",
  "AI rủi ro cao gây thiệt hại thì ai bồi thường?",
  "Có cần mua bảo hiểm cho hệ thống AI không?",
  "Nghe lén điện thoại bằng AI bị phạt bao nhiêu?",
];
const index = buildIndex(LAW);
/* A second index over single clauses picks the one to show. Lines ending in ":" only introduce a list. */
const clauses = buildIndex(LAW.flatMap((a) => a.body.split("\n").filter((line) => !line.endsWith(":")).map((body) => ({ number: a.number, title: "", body }))));
const input = document.getElementById("question"), results = document.getElementById("results");
const element = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };

/* Only mark words that are rare enough in the law to say something. */
function paragraph(text, terms) {
  const p = element("p");
  for (const part of text.split(/([\p{L}\p{N}_]+)/u)) {
    const word = part.normalize("NFC").toLowerCase();
    p.append(terms.has(word) ? element("mark", part) : part);
  }
  return p;
}

function show(question) {
  const terms = new Set(tokenize(question).filter((t) => index.idf(t) > 0.5 && !STOP_WORDS.has(t)));
  const found = index.search(question);
  const ranked = clauses.search([...terms].join(" "), Infinity);
  const covered = found.length > 0 && index.covers(question);
  const message = element("p", covered ? "Ba Điều gần nhất với câu hỏi. Hãy đọc trước khi tin." : "Có vẻ luật này không nói về việc bạn hỏi.");
  message.className = covered ? "note" : "refusal";
  results.replaceChildren(message);
  let list = results;
  if (!covered && found.length) {
    list = element("details");
    list.append(element("summary", "Xem ba Điều gần nhất"));
    results.append(list);
  }
  for (const { article } of found) {
    const lines = article.body.split("\n");
    const best = ranked.find((r) => r.article.number === article.number)?.article.body ?? lines[0];
    const card = element("article");
    card.append(element("h2", `Điều ${article.number}. ${article.title}`), paragraph(best, terms));
    if (lines.length > 1) {
      const details = element("details");
      details.append(element("summary", "Xem cả Điều"), ...lines.map((line) => paragraph(line, terms)));
      card.append(details);
    }
    list.append(card);
  }
}

document.getElementById("form").addEventListener("submit", (e) => { e.preventDefault(); if (input.value.trim()) show(input.value); });
for (const question of EXAMPLES) {
  const button = element("button", question);
  button.type = "button";
  button.onclick = () => { input.value = question; show(question); };
  document.getElementById("examples").append(button);
}
