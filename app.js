// 词航 Cihang — IELTS vocabulary trainer (no build step, progress in localStorage)
const KEY = "cihang-progress-v1";
let progress = JSON.parse(localStorage.getItem(KEY) || "{}");
// progress[word] = "learning" | "mastered"; progress.__quiz = {right, total}
const save = () => localStorage.setItem(KEY, JSON.stringify(progress));
const $ = (s) => document.querySelector(s);
const shuffle = (a) => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

function stats() {
  const vals = WORDS.map(w => progress[w.word]);
  $("#stat-mastered").textContent = vals.filter(v => v === "mastered").length;
  $("#stat-learning").textContent = vals.filter(v => v === "learning").length;
  $("#stat-total").textContent = WORDS.length;
  const q = progress.__quiz;
  $("#stat-accuracy").textContent = q && q.total ? Math.round(q.right / q.total * 100) + "%" : "—";
}

// ---- tabs ----
document.querySelectorAll(".tab").forEach(btn => btn.onclick = () => {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b === btn));
  ["browse", "flashcard", "quiz"].forEach(v => $("#view-" + v).hidden = v !== btn.dataset.view);
  if (btn.dataset.view === "flashcard") nextCard();
  if (btn.dataset.view === "quiz" && !quiz.current) startQuiz();
});

// ---- browse ----
const topics = [...new Set(WORDS.map(w => w.topic))];
topics.forEach(t => { const o = document.createElement("option"); o.value = o.textContent = t; $("#filter-topic").append(o); });

function renderList() {
  const q = $("#search").value.trim().toLowerCase();
  const topic = $("#filter-topic").value, status = $("#filter-status").value;
  const list = WORDS.filter(w =>
    (!q || w.word.includes(q) || w.meaning.includes(q)) &&
    (!topic || w.topic === topic) &&
    (!status || (progress[w.word] || "new") === status));
  $("#word-list").innerHTML = list.map(w => {
    const st = progress[w.word] || "new";
    const label = { new: "未学", learning: "学习中", mastered: "已掌握 ✓" }[st];
    return `<div class="word"><div>
      <h3>${w.word}<span class="phonetic">${w.phonetic}</span> <span class="topic">${w.topic}</span></h3>
      <p class="meaning">${w.meaning}</p><p class="example">${w.example}</p></div>
      <button class="status-btn status-${st}" data-word="${w.word}">${label}</button></div>`;
  }).join("") || "<p class='hint'>没有符合条件的单词</p>";
  document.querySelectorAll(".status-btn").forEach(b => b.onclick = () => {
    const cur = progress[b.dataset.word] || "new";
    const next = { new: "learning", learning: "mastered", mastered: "new" }[cur];
    if (next === "new") delete progress[b.dataset.word]; else progress[b.dataset.word] = next;
    save(); renderList(); stats();
  });
}
["search", "filter-topic", "filter-status"].forEach(id => $("#" + id).addEventListener("input", renderList));

// ---- flashcards ----
let deck = [], cardIdx = 0;
function nextCard() {
  if (!deck.length || cardIdx >= deck.length) {
    deck = shuffle(WORDS.filter(w => progress[w.word] !== "mastered"));
    if (!deck.length) deck = shuffle(WORDS);
    cardIdx = 0;
  }
  const w = deck[cardIdx];
  $("#fc-word").textContent = w.word;
  $("#fc-phonetic").textContent = w.phonetic;
  $("#fc-meaning").textContent = w.meaning;
  $("#fc-example").textContent = w.example;
  $("#fc-back").hidden = true;
  $("#fc-progress").textContent = `第 ${cardIdx + 1} / ${deck.length} 张`;
}
$("#fc-flip").onclick = () => $("#fc-back").hidden = false;
$("#fc-known").onclick = () => { progress[deck[cardIdx].word] = "mastered"; save(); cardIdx++; nextCard(); stats(); renderList(); };
$("#fc-unknown").onclick = () => { progress[deck[cardIdx].word] = "learning"; save(); cardIdx++; nextCard(); stats(); renderList(); };
$("#fc-speak").onclick = () => {
  const u = new SpeechSynthesisUtterance(deck[cardIdx].word);
  u.lang = "en-GB"; speechSynthesis.speak(u);
};

// ---- quiz ----
const quiz = { queue: [], idx: 0, score: 0, current: null };
function startQuiz() {
  quiz.queue = shuffle(WORDS).slice(0, 10); quiz.idx = 0; quiz.score = 0;
  $("#quiz-restart").hidden = true; showQuestion();
}
function showQuestion() {
  const w = quiz.queue[quiz.idx]; quiz.current = w;
  $("#quiz-progress").textContent = `第 ${quiz.idx + 1} / ${quiz.queue.length} 题 · 得分 ${quiz.score}`;
  $("#quiz-word").textContent = w.word;
  $("#quiz-phonetic").textContent = w.phonetic;
  $("#quiz-feedback").textContent = "";
  $("#quiz-next").hidden = true;
  const options = shuffle([w, ...shuffle(WORDS.filter(x => x !== w)).slice(0, 3)]);
  $("#quiz-options").innerHTML = "";
  options.forEach(o => {
    const b = document.createElement("button");
    b.textContent = o.meaning;
    b.onclick = () => {
      const right = o === w;
      b.classList.add(right ? "correct" : "wrong");
      [...$("#quiz-options").children].forEach(x => { x.disabled = true; if (x.textContent === w.meaning) x.classList.add("correct"); });
      if (right) { quiz.score++; progress[w.word] = "mastered"; }
      else progress[w.word] = "learning";
      progress.__quiz = progress.__quiz || { right: 0, total: 0 };
      progress.__quiz.total++; if (right) progress.__quiz.right++;
      save(); stats(); renderList();
      $("#quiz-feedback").textContent = right ? "✓ 答对了" : `✗ 正确答案：${w.meaning} — ${w.example}`;
      $("#quiz-next").hidden = false;
    };
    $("#quiz-options").append(b);
  });
}
$("#quiz-next").onclick = () => {
  quiz.idx++;
  if (quiz.idx >= quiz.queue.length) {
    $("#quiz-word").textContent = `完成！得分 ${quiz.score} / ${quiz.queue.length}`;
    $("#quiz-phonetic").textContent = ""; $("#quiz-options").innerHTML = "";
    $("#quiz-feedback").textContent = ""; $("#quiz-next").hidden = true;
    $("#quiz-restart").hidden = false; quiz.current = null;
  } else showQuestion();
};
$("#quiz-restart").onclick = startQuiz;

$("#reset-progress").onclick = () => {
  if (confirm("确定要清除全部学习进度吗？")) { progress = {}; save(); stats(); renderList(); }
};

renderList(); stats();
