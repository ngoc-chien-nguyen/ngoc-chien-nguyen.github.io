const EXAMPLES = [
  "Chatbot có phải cho khách biết họ đang nói chuyện với máy không?",
  "AI rủi ro cao gây thiệt hại thì ai bồi thường?",
  "Có cần mua bảo hiểm cho hệ thống AI không?",
  "Nghe lén điện thoại bằng AI bị phạt bao nhiêu?",
];
/* A second index over single clauses picks the one to show. Lines ending in ":" only introduce a list. */
const CLAUSES = LAW.flatMap((a) => a.body.split("\n").filter((line) => !line.endsWith(":")).map((body) => ({ number: a.number, title: "", body })));
/* Questions typed without accents are matched against the law without accents. */
const withIndexes = (mode) => ({ index: buildIndex(LAW, mode), clauses: buildIndex(CLAUSES, mode) });
const accented = { ...withIndexes(ACCENTED), read: (word) => word, refusal: "Có vẻ luật này không nói về việc bạn hỏi." };
/* Without accents the check raises more false alarms, so it says less and leaves the articles open. */
const plain = { ...withIndexes(PLAIN), read: stripAccents, refusal: "Có thể luật này không nói về việc bạn hỏi. Thử gõ có dấu để kiểm tra lại." };
const input = document.getElementById("question"), results = document.getElementById("results");
const element = (tag, text) => { const node = document.createElement(tag); if (text) node.textContent = text; return node; };

function paragraph(text, terms, read) {
  const p = element("p");
  for (const part of text.split(/([\p{L}\p{N}_]+)/u)) {
    const word = read(part.normalize("NFC").toLowerCase());
    p.append(terms.has(word) ? element("mark", part) : part);
  }
  return p;
}

function show(question) {
  const { index, clauses, read, refusal } = hasAccents(question) ? accented : plain;
  const terms = index.keyWords(question);
  const found = index.search(question);
  const ranked = clauses.search([...terms].join(" "), Infinity);
  const covered = found.length > 0 && index.covers(question);
  const message = element("p", covered ? "Ba Điều gần nhất với câu hỏi. Hãy đọc trước khi tin." : refusal);
  message.className = covered ? "note" : "refusal";
  results.replaceChildren(message);
  let list = results;
  if (!covered && found.length) {
    list = element("details");
    list.open = !hasAccents(question);
    list.append(element("summary", "Xem ba Điều gần nhất"));
    results.append(list);
  }
  for (const { article } of found) {
    const lines = article.body.split("\n");
    const best = ranked.find((r) => r.article.number === article.number)?.article.body ?? lines[0];
    const card = element("article");
    card.append(element("h2", `Điều ${article.number}. ${article.title}`), paragraph(best, terms, read));
    if (lines.length > 1) {
      const details = element("details");
      details.append(element("summary", "Xem cả Điều"), ...lines.map((line) => paragraph(line, terms, read)));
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
