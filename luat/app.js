const EXAMPLES = [
  "Chatbot có phải cho khách biết họ đang nói chuyện với máy không?",
  "AI rui ro cao gay thiet hai thi ai boi thuong?",
  "Có cần mua bảo hiểm cho hệ thống AI không?",
  "Nghe lén điện thoại bằng AI bị phạt bao nhiêu?",
];
const index = buildIndex(LAW, TOPICS, EVERYDAY);
/* A second index over single lines picks the one to show. Lines ending in ":" only introduce a list. */
const LINES = LAW.flatMap((a) => {
  let intro = "";
  return a.body.split("\n").flatMap((body) => {
    if (body.endsWith(":")) { intro = body; return []; }
    if (!/^\p{L}\) /u.test(body)) intro = "";
    return /^\d+\. Chính phủ quy định chi tiết/.test(body) ? [] : [{ number: a.number, intro, body }];
  });
});
const lineIndex = bm25(LINES.map((l) => l.body));
const input = document.getElementById("question"), results = document.getElementById("results");
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function paragraph(text, terms) {
  const p = element("p");
  for (const part of text.split(/([\p{L}\p{N}_]+)/u)) p.append(terms.has(part.normalize("NFC").toLowerCase()) ? element("mark", part) : part);
  return p;
}

function refusal({ vietnamese, topic, aboutAI }) {
  if (!vietnamese) return "Trang này chỉ hiểu câu hỏi tiếng Việt. This page only understands Vietnamese.";
  if (topic?.where) return `Câu này có vẻ hỏi về ${topic.name}, không thuộc luật này. Thử tìm trong ${topic.where}.`;
  if (topic) return "Câu này có vẻ không phải câu hỏi về luật.";
  return "Có vẻ luật này không nói về việc bạn hỏi." + (aboutAI ? "" : " Nếu bạn hỏi về AI, hãy thêm chữ “AI” vào câu.");
}

function card(article, scores, terms) {
  const lines = article.body.split("\n");
  const best = LINES[bestFirst(scores).find((i) => LINES[i].number === article.number)];
  const node = element("article");
  node.append(element("h2", `Điều ${article.number}. ${article.title}`));
  if (best?.intro) node.append(paragraph(best.intro, terms));
  node.append(paragraph(best?.body ?? lines[0], terms));
  if (lines.length > 1) {
    const details = element("details");
    details.append(element("summary", "Xem cả Điều"), ...lines.map((line) => paragraph(line, terms)));
    node.append(details);
  }
  return node;
}

function show(question) {
  const reply = index.ask(question), terms = index.keyWords(reply.readAs), scores = lineIndex.scores(reply.readAs);
  results.replaceChildren();
  if (reply.readAs !== question.normalize("NFC")) results.append(element("p", `Trang đọc câu này là “${reply.readAs}”. Nếu chưa đúng ý, bạn gõ thêm dấu.`, "note"));
  results.append(reply.covered ? element("p", "Ba Điều gần nhất với câu hỏi. Hãy đọc trước khi tin.", "note") : element("p", refusal(reply), "refusal"));
  let list = results;
  if (!reply.covered && reply.results.length) {
    list = element("details");
    list.append(element("summary", "Vẫn xem ba Điều gần nhất"));
    results.append(list);
  }
  list.append(...reply.results.map((article) => card(article, scores, terms)));
}

document.getElementById("form").addEventListener("submit", (e) => { e.preventDefault(); if (input.value.trim()) show(input.value.trim()); });
for (const question of EXAMPLES) {
  const button = element("button", question);
  button.type = "button";
  button.onclick = () => { input.value = question; show(question); };
  document.getElementById("examples").append(button);
}
