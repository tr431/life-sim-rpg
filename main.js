// =============================================================
// main.js — 画面の切りかえ・ボタン・表示をするファイル
// -------------------------------------------------------------
// 計算は engine.js、数字は data.js にある。
// ここでは「画面に出す」「ボタンが押されたら呼ぶ」だけをする。
// =============================================================


// ---------- 設定 ----------

// ブラウザに保存するときの名前（キー）
const SAVE_KEY = "narigari-character";

// 項目の名前（画面に出す日本語）
const FIELD_LABELS = {
  currentAge: "現在の年齢",
  sex: "性別",
  region: "住んでいる地域",
  highSchool: "高校",
  university: "大学",
  largeCompanyShare: "大学の就職先（1,000人以上）",
  housing: "住まい",
  scholarshipTotal: "奨学金（合計）",
  savings: "今の貯金",
  partTimeMonthly: "バイト収入",
  monthlySaving: "毎月の貯金",
  allowance: "仕送り・小遣い",
  livingCost: "生活費",
  time: "大学生の時間の使い方",
};

// 1か月の金額の項目（「月 〇〇円」と表示する）
const MONTHLY_FIELDS = ["partTimeMonthly", "monthlySaving", "allowance", "livingCost"];

// 空欄のときの説明に足す、ひとこと
// （平均が「どんな人の平均か」を伝えるため）
const HINT_NOTES = {
  savings: "（貯金をしている大学生の平均）",
};

// 今作っているキャラクター（確認画面で使う）
let currentCharacter = null;


// ---------- 画面の切りかえ ----------

// 指定した画面だけを表示して、ほかの画面はかくす関数
function showScreen(screenId) {
  document.querySelectorAll(".screen").forEach(function (screen) {
    screen.hidden = screen.id !== screenId;
  });
  updateScreenGuide(screenId);
  renderProgressBar(screenId);
  // 画面が変わったら、いちばん上までスクロールする
  window.scrollTo(0, 0);
}

// ---------- 進み具合のバー（Part 2 の画面の上） ----------

// バーの段の一覧：[{ key, label }]。大学の年は game.timeline から決める
// 22歳より上で始めた人（大学の年を遊ばない人）は、大学を「振り返り」1つにまとめる
function progressSteps() {
  const t = game.timeline;
  const steps = [];
  if (t.hasUniversity) {
    if (t.playYears.length === 0) {
      steps.push({ key: "uni-past", label: "大学（振り返り）" });
    } else {
      for (let i = 0; i < UNIVERSITY_YEARS; i++) {
        steps.push({ key: "uni" + (i + 1), label: (i + 1) + "年" });
      }
    }
    steps.push({ key: "job", label: "就活" });
  }
  steps.push({ key: "work", label: "社会人" });
  steps.push({ key: "end", label: "60歳" });
  return steps;
}

// 今いる段の key（Part 2 の画面でなければ null）
function progressNowKey(screenId) {
  if (screenId === "screen-university") {
    return "uni" + (currentUniversityAge() - UNIVERSITY_START_AGE + 1);
  }
  if (screenId === "screen-past") {
    return "uni" + (game.character.currentAge - UNIVERSITY_START_AGE);   // 終わった最後の年
  }
  return { "screen-job": "job", "screen-work": "work", "screen-end": "end" }[screenId] || null;
}

// バーをかく関数。終わった段は ✓、今の段は濃い色、まだの段はうすい
function renderProgressBar(screenId) {
  const box = document.getElementById("progress-bar");
  const nowKey = game ? progressNowKey(screenId) : null;
  box.hidden = nowKey === null;
  if (nowKey === null) {
    return;
  }
  const steps = progressSteps();
  const nowIndex = steps.findIndex(function (s) { return s.key === nowKey; });
  box.innerHTML = "";
  steps.forEach(function (s, i) {
    // 大学の振り返り（もう終わった大学）は、いつも「終わった」
    const state = i < nowIndex || s.key === "uni-past" ? "done" : (i === nowIndex ? "now" : "todo");
    const li = document.createElement("li");
    li.className = "step " + state;
    li.textContent = (state === "done" ? "✓ " : "") + s.label;
    if (state === "now") {
      li.setAttribute("aria-current", "step");
    }
    box.appendChild(li);
  });
}


// 画面ごとの「今は何をする画面か。これで何が変わるか」（ひとこと）
// 大学の画面は、学年とイベントで文が変わるので関数にする
const SCREEN_GUIDES = {
  "screen-title":   "はじめの画面。ここから、あなたの人生のシミュレーションが始まる。",
  "screen-mode":    "遊び方を選ぶ画面。自分のデータで遊ぶか、別の人の人生で遊ぶかが変わる。",
  "screen-form":    "",   // 下の「すべて任意です…」の注と同じことなので、出さない
  "screen-confirm": "入れた内容をたしかめる画面。保存すると、0歳からの振り返りが始まる。",
  "screen-review":  "0歳から今までをふりかえる画面（見るだけ）。あなたにかかったお金がわかる。",
  "screen-past":    "正直に入れるほど正確に。点はあとで見せます。",
  // 大学の画面：段（イベント／カード／のこり／まとめ）ごとに、最初の1回だけ長い説明。2回目からは1行（2026-12-06 ユーザー：案A）
  "screen-university": function () {
    const grade = currentUniversityAge() - UNIVERSITY_START_AGE + 1;
    const step = game.uniStep;
    const long = game.guideLong !== false;   // setUniStep で決める
    const texts = {
      event: ["どうするか1つ選ぶ", "大学のイベント。どうするかを1つ選ぶ。選んだあとで、カードに進む。"],
      cards: ["やり方を1つ選ぶ", "カードを1枚ずつ見て、やり方を1つ選ぶ。選ぶと、上の「上から◯番目」（同じ大学の100人の中の、年収の順位の見込み）がその場で動く。"],
      time: ["のこりの時間をわける（＋／−）", "のこりの時間を ＋／− で、バイト・遊び・休みなどにわける。下の100人のますで、あなたの点が動く。"],
      result: ["", grade + "年生のおわり。この1年で何が効いたか・順位・貯金を見る。"],
    };
    const t = texts[step] || texts.cards;
    return long ? t[1] : t[0];
  },
  "screen-job": function () {
    if (!document.getElementById("job-day30").hidden) {
      return "8年目のある給料日。お金の流れを見る。";
    }
    return document.getElementById("job-result").hidden ? "4年間の行動の点で、ES と面接の通りやすさが決まる。" :
      "就職先と、同じ大学の100人の中の位置。";
  },
  "screen-work":    "",   // 下の1行（5年ごとに進みます…）と同じことなので、出さない
  "screen-end":     "60歳のまとめの画面。あなたの人生の年収と貯金を、日本の平均や「もしも」の人生とくらべる。",
};

// 画面の上（見出しのすぐ下）に、ひとことの説明を出す関数。なければ作る
function updateScreenGuide(screenId) {
  const screen = document.getElementById(screenId);
  const guide = SCREEN_GUIDES[screenId];
  if (!screen || !guide) {
    return;
  }
  let el = screen.querySelector(".screen-guide");
  if (!el) {
    el = document.createElement("p");
    el.className = "screen-guide";
    const h = screen.querySelector("h1, h2");
    if (h) {
      // 大学の画面の見出しは、上に残る帯の中。🧭 は帯の外（すぐ下）に置く
      (h.closest(".uni-status") || h).insertAdjacentElement("afterend", el);
    } else {
      screen.insertBefore(el, screen.firstChild);
    }
  }
  const text = typeof guide === "function" ? guide() : guide;
  el.hidden = !text;
  el.textContent = "🧭 " + text;
}


// ---------- ブラウザへの保存（localStorage） ----------
// ※ プライベートモードなどでは保存できないことがあるので、
//    try ... catch でエラーになってもゲームが止まらないようにする

// キャラクターを保存する関数（成功したら true）
function saveCharacter(character) {
  try {
    // オブジェクトはそのまま保存できないので、文字（JSON）に変える
    localStorage.setItem(SAVE_KEY, JSON.stringify(character));
    return true;
  } catch (e) {
    return false;
  }
}

// 保存したキャラクターを読みこむ関数（なければ null）
function loadCharacter() {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    if (text === null) {
      return null;
    }
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

// 保存したキャラクターを消す関数
function deleteCharacter() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {
    // 消せなくても、ゲームは続ける
  }
}


// ---------- 表示用の文字を作る ----------

// 金額を「1,234,567円」の形にする関数
// 金額を「3,104,000円」の形にする関数（入力欄の単位が円なので、入力のヒント・確認画面は円のまま）
// 100万円以上は「（約310.4万円）」をそえて、億・万の形でも読めるようにする
function formatYen(yen) {
  const exact = Math.round(yen).toLocaleString("ja-JP") + "円";
  return Math.abs(yen) >= BIG_YEN ? exact + "（約" + manText(yen) + "）" : exact;
}

// 時間配分を「勉強2・バイト2・…」の形にする関数
function formatTime(time) {
  if (time === null) {
    return "なし（大学に行かない）";
  }
  const parts = TIME_ITEMS.map(function (item) {
    return item.label + time[item.key];
  });
  return parts.join("・");
}

// 選択肢の value から、画面に出す label をさがす関数
function findLabel(field, value) {
  const option = OPTIONS[field].find(function (o) {
    return o.value === value;
  });
  return option ? option.label : value;
}

// 項目の値を、画面に出す文字にする関数
function formatValue(field, value) {
  // 前のバージョンで保存したキャラには、新しい項目がない
  if (value === undefined) {
    return "—（未入力）";
  }
  // 前のバージョンで保存した実家のキャラは null（自宅生の平均を使う）
  if (HOUSING_MONEY_FIELDS.includes(field) && value === null) {
    return "自宅生の平均";
  }
  if (field === "currentAge") {
    return value + "歳";
  }
  if (field === "largeCompanyShare") {
    return value === null ? "なし（大学に行かない）" : value + "%";
  }
  if (MONTHLY_FIELDS.includes(field)) {
    return "月 " + formatYen(value);
  }
  if (field === "scholarshipTotal" || field === "savings") {
    return formatYen(value);
  }
  if (field === "time") {
    return formatTime(value);
  }
  // それ以外は選択肢
  return findLabel(field, value);
}

// 「平均」か「仮」のバッジ（HTML）を作る関数
function makeBadge(field) {
  const info = getDefaultInfo(field);
  const span = document.createElement("span");
  if (info.kari) {
    span.className = "badge kari";
    span.textContent = "仮";
  } else {
    span.className = "badge average";
    span.textContent = "平均";
  }
  // マウスをのせると出典が出るようにする
  // （出典の文字にはたいてい年が入っているので、年は足さない）
  let title = "出典：" + info.source;
  if (info.yearUnknown) {
    title += "（調査年は未確認）";
  }
  span.title = title;
  return span;
}


// ---------- タイトル画面 ----------

// タイトル画面を表示する関数
function openTitle() {
  // 保存データがあるときだけ「続ける」「消す」ボタンを出す
  const hasSave = loadCharacter() !== null;
  document.getElementById("btn-continue").hidden = !hasSave;
  document.getElementById("btn-delete").hidden = !hasSave;
  showScreen("screen-title");
}


// ---------- キャラクター作成画面 ----------

// セレクトボックスに選択肢を入れる関数
// 最初に「空欄（初期値を使う）」の選択肢を入れておく
function fillSelect(field) {
  const select = document.getElementById(field);
  select.innerHTML = "";

  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "（空欄）";
  select.appendChild(blank);

  for (const option of OPTIONS[field]) {
    const el = document.createElement("option");
    el.value = option.value;
    el.textContent = option.label;
    select.appendChild(el);
  }
}

// フォームで選ばれている住まいを返す関数（空欄なら初期値）
function getFormHousing() {
  const housing = document.getElementById("housing").value;
  return housing || getDefaultHousing();
}

// 各項目の下に「空欄なら：〇〇」の説明を出す関数
// 住まいで初期値が変わる項目があるので、住まいを変えたら呼びなおす
function fillHints() {
  const housing = getFormHousing();

  for (const field of CHARACTER_FIELDS) {
    const hint = document.getElementById("hint-" + field);
    if (!hint) {
      continue;   // 入力欄のない項目（時間の使い方は「ここまでの大学生活」で聞く）
    }
    hint.innerHTML = "";

    let text = "空欄なら：" + formatValue(field, getDefaultValue(field, housing));
    // 奨学金は空欄なら 0円。平均は「借りている人だけ」の参考として見せる
    if (field === "scholarshipTotal") {
      text = "空欄なら：0円（借りていない）。参考：借りている人の平均は " + formatValue(field, getDefaultValue(field, housing));
    }

    // 住まいで変わる項目は「自宅生の平均」などと書く
    if (getDefaultInfo(field).byHousing) {
      text += housing === "alone" ? "（一人暮らし大学生の平均）" : "（自宅生の平均）";
    }
    // 大学は「学部生の約〇%が私立」と書く
    if (field === "university") {
      const share = DATA.playerDefaults.university.share;
      text += "（学部生の約" + Math.round(share.private * 100) + "%が私立）";
    }
    if (HINT_NOTES[field]) {
      text += HINT_NOTES[field];
    }
    // 大学の就職先は、参考の数字をそえる（大学の就職データのページで調べられることを伝える）
    if (field === "largeCompanyShare") {
      const k = DATA.jobHunting.largeShareReference.kwanseiGakuin;
      const kLarge = Math.round((k.value.over5000 + k.value.from1000to4999) * 1000) / 10;
      const n = DATA.jobHunting.companySizeShare;
      text += "（全国平均・" + n.year + "年の古いデータ）。参考：" + k.label + " " + kLarge + "%（" + k.year + "年度）。大学の「就職状況」「従業員規模別」の資料で調べられます";
    }

    hint.appendChild(document.createTextNode(text + " "));
    hint.appendChild(makeBadge(field));
  }
}

// 住まいに合わせて、仕送り・生活費の欄の名前を変える関数
//   一人暮らし：仕送り（親から）・生活費（家賃をふくむ）
//   実家　　　：小遣い（親から）・生活費（自分で払う分）
function updateHousingSection() {
  const isAlone = getFormHousing() === "alone";
  document.querySelector('label[for="allowance"]').textContent =
    isAlone ? "仕送り（1か月・円）" : "小遣い（親からもらう分・1か月・円）";
  document.querySelector('label[for="livingCost"]').textContent =
    isAlone ? "生活費（家賃をふくむ・1か月・円）" : "生活費（自分で払う分・1か月・円）";
  document.getElementById("livingCost").placeholder = isAlone ? "例：130000" : "例：60000";
  // 初期値の説明も、住まいに合わせて書きなおす
  fillHints();
}

// 大学に行かないときは、大学の就職先の欄をかくす関数
function updateTimeSection() {
  let university = document.getElementById("university").value;
  // 空欄なら初期値（平均・仮）で考える
  if (university === "") {
    university = getDefaultValue("university");
  }
  document.getElementById("field-largeCompanyShare").hidden = university === "none";
}

// フォームを空にして、キャラクター作成画面を開く関数
function openForm() {
  // 入力欄を空にする
  document.querySelectorAll("#screen-form input").forEach(function (input) {
    input.value = "";
  });
  document.querySelectorAll("#screen-form select").forEach(function (select) {
    select.value = "";
  });
  document.getElementById("form-errors").hidden = true;
  updateTimeSection();
  updateHousingSection();
  showScreen("screen-form");
}

// 数字の入力欄を読む関数（空欄なら null）
function readNumber(id) {
  const text = document.getElementById(id).value.trim();
  if (text === "") {
    return null;
  }
  return Number(text);
}

// 割合（%）の入力欄を読む関数（空欄なら null）
// 0〜100 の外の数は、0 か 100 にそろえる。かくれているとき（大学に行かない）は null
function readPercent(id) {
  if (document.getElementById("field-" + id).hidden) {
    return null;
  }
  const value = readNumber(id);
  if (value === null || Number.isNaN(value)) {
    return null;
  }
  return Math.min(100, Math.max(0, value));
}

// フォームの入力をまとめて読む関数（空欄は null）
function readForm() {
  const input = {
    currentAge: readNumber("currentAge"),
    sex: document.getElementById("sex").value || null,
    region: document.getElementById("region").value || null,
    highSchool: document.getElementById("highSchool").value || null,
    university: document.getElementById("university").value || null,
    largeCompanyShare: readPercent("largeCompanyShare"),
    housing: document.getElementById("housing").value || null,
    scholarshipTotal: readNumber("scholarshipTotal"),
    savings: readNumber("savings"),
    partTimeMonthly: readNumber("partTimeMonthly"),
    monthlySaving: readNumber("monthlySaving"),
    // 仕送り（実家なら小遣い）・生活費：実家の人も一人暮らしの人も読む
    allowance: readNumber("allowance"),
    livingCost: readNumber("livingCost"),
    time: null,   // 時間の使い方は、あとの「ここまでの大学生活」で聞く
  };

  return input;
}

// 「確認へ」ボタンが押されたときの関数
function submitForm() {
  const input = readForm();
  const errors = validateInput(input);

  // まちがいがあれば表示して、先に進まない
  const errorList = document.getElementById("form-errors");
  if (errors.length > 0) {
    errorList.innerHTML = "";
    for (const message of errors) {
      const li = document.createElement("li");
      li.textContent = message;
      errorList.appendChild(li);
    }
    errorList.hidden = false;
    window.scrollTo(0, 0);
    return;
  }

  errorList.hidden = true;
  openConfirm(createCharacter(input));
}


// ---------- 確認画面 ----------

// キャラクターの内容を表にして、確認画面を開く関数
function openConfirm(character) {
  currentCharacter = character;

  const title = document.getElementById("confirm-title");
  if (character.mode === "random") {
    title.textContent = "ランダムキャラ";
  } else {
    title.textContent = "あなたのキャラクター";
  }

  const rows = document.getElementById("confirm-rows");
  rows.innerHTML = "";
  for (const field of CHARACTER_FIELDS) {
    const tr = document.createElement("tr");

    const th = document.createElement("th");
    th.textContent = FIELD_LABELS[field];

    const td = document.createElement("td");
    td.appendChild(document.createTextNode(formatValue(field, character[field]) + " "));
    // 初期値を使った項目には「平均」か「仮」のバッジをつける
    if (character.usedDefault.includes(field)) {
      td.appendChild(makeBadge(field));
    }
    // ランダムキャラには「ランダム」のバッジをつける
    if (character.mode === "random") {
      const badge = document.createElement("span");
      badge.className = "badge random";
      badge.textContent = "ランダム";
      td.appendChild(badge);
    }

    tr.appendChild(th);
    tr.appendChild(td);
    rows.appendChild(tr);
  }

  // ランダムキャラの「作りなおす」は、もう一度ランダムで作る
  const backButton = document.getElementById("btn-confirm-back");
  if (character.mode === "random") {
    backButton.textContent = "別のキャラにする";
  } else {
    backButton.textContent = "作りなおす";
  }

  showScreen("screen-confirm");
}

// 「保存してスタート」ボタンが押されたときの関数
function confirmCharacter() {
  const ok = saveCharacter(currentCharacter);
  if (!ok) {
    // 保存できなくても遊べる。始まった画面の上に、ひとこと出す
    startGame(currentCharacter, null);
    const note = document.createElement("p");
    note.className = "save-failed";
    note.textContent = "このブラウザでは保存できませんでした。ゲームは続けられます。";
    document.querySelector("section.screen:not([hidden])").prepend(note);
    return;
  }
  startGame(currentCharacter, null);
}

// 「作りなおす」ボタンが押されたときの関数
function backFromConfirm() {
  if (currentCharacter.mode === "random") {
    openConfirm(createRandomCharacter());
  } else {
    showScreen("screen-form");
  }
}


// =============================================================
// ゲームの画面（ステップ6）
// 振り返り → 大学（1年ごと）→ 就活の結果 → 社会人（自動）→ 60歳
// ※ 計算はすべて engine.js の関数を使う。ここは「表示」と「ボタン」だけ
// =============================================================


// ---------- ゲームの状態 ----------

// 今遊んでいるゲームの情報をまとめておく箱
// baseCharacter：作ったときのキャラクター（もう一度遊ぶときに使う）
// character：遊んでいるキャラクター（就職先などが書きこまれる）
// timeline：どの年を遊ぶか（engine.js の gameTimeline）
// savings：今の貯金
// uniRows：遊んだ大学の年の家計簿
// playIndex：今、何番目の大学の年を遊んでいるか
// points：今の時間配分（＋／−ボタンで変わる）
// workRows：社会人の家計簿
// workAge：次に計算する社会人の年齢、workSavings：今の貯金（社会人）
// answeredEvents：今の年齢で、もう答えたイベントの id
let game = null;

// 社会人のグラフを少しずつ伸ばすタイマー
let workTimer = null;

// グラフが1年ぶん伸びる時間（ミリ秒）。38年 × 100ミリ秒 ＝ 約4秒
const WORK_STEP_MS = 100;


// ---------- 表示の道具 ----------

// 金額を「123.4万円」「2億2,291万円」にする（マイナスは赤）
function yenHtml(yen) {
  const text = manText(yen);   // 表の中は全部「万円」（1億円以上は「2億2,291万円」）にそろえる
  return yen < 0 ? '<span class="minus">' + text + "</span>" : text;
}

// 金額を「1,234.5万円」にする（大きい金額を読みやすくする）
// 1億円以上は「2億2,291万円」の形にする（engine.js の okuYenText）
function manText(yen) {
  if (Math.abs(yen) >= 100000000) {
    return okuYenText(yen);
  }
  // 1,000万円以上は小数を出さない（「5,681.2万円」→「5,681万円」）
  return (yen / 10000).toLocaleString("ja-JP", { maximumFractionDigits: Math.abs(yen) >= 10000000 ? 0 : 1 }) + "万円";
}

function manHtml(yen) {
  return yen < 0 ? '<span class="minus">' + manText(yen) + "</span>" : manText(yen);
}

// HTML で特別な意味を持つ文字（< や & など）を、ふつうの文字にする関数
// （データの文をそのまま HTML に入れても、こわれないようにするため）
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// 「仮」のバッジの HTML
const KARI_BADGE = ' <span class="badge kari">仮</span>';

// 因果の1行（どの画面でも同じ形・CLAUDE.md 1-2章）：[何をした] → [箱] → [箱] → …
// parts：[{ text, cls }]（cls：plus＝緑／minus＝赤（お金が出る）／risk＝オレンジ／usual＝灰色／""）。最初の箱が「何をした」
function causeLineHtml(parts, kari) {
  return '<p class="cause-line">' + parts.map(function (p, i) {
    return '<span class="cl-box' + (i === 0 ? " cl-what" : "") + (p.cls ? " " + p.cls : "") + '">' + escapeHtml(p.text) + "</span>";
  }).join('<span class="cl-arrow" aria-hidden="true">→</span>').replace('</span><span class="cl-arrow"', '</span><span class="cl-break"></span><span class="cl-arrow"') +
    (kari ? KARI_BADGE : "") + "</p>";   // 1行目は「何をした」だけ、2行目に → 箱 → 箱（cl-break で折り返す）
}

// 100万円以上は1万円の単位にまるめる（「+777.2万円」→「+777万円」。因果の1行・印・帯で形をそろえる）
function roundMan(yen) {
  return Math.abs(yen) >= 1000000 ? Math.round(yen / 10000) * 10000 : yen;
}

// 金額の箱（+◯万 ／ −◯万）
function signedManText(yen) {
  return (yen > 0 ? "+" : yen < 0 ? "−" : "±") + manText(roundMan(Math.abs(yen)));
}

// 大学の選択の因果の1行：[🔬 ゼミ「ゼミに入る」] → [点 +3] → [上から 50→47番目] → [60歳までの年収 +914万]
// e：engine.js の yearChoiceEffects の1つ（もどしたとき → 今）
// fromWord：順位の箱の前の部分（1年のまとめは「しないなら」。上の「年のはじめ→今」の順位と区別する）
// years：点が何年分か（1年のまとめは「このペースで続けたら」なので、のこりの年数）
function choiceCauseHtml(e, fromWord, years) {
  const parts = [{ text: e.icon + " " + e.label + "「" + e.what + "」" }];
  parts.push({ text: "点 " + (e.scoreDiff >= 0 ? "+" : "−") + Math.abs(Math.round(e.scoreDiff * 10) / 10) + (years ? "（" + years + "年分）" : ""), cls: e.scoreDiff >= 0 ? "plus" : "risk" });
  if (e.fromCenter !== null && e.toCenter !== null) {
    parts.push({ text: (fromWord ? fromWord + " " + rankOf(e.fromCenter) + "番目 → " + rankOf(e.toCenter) + "番目" : "上から " + rankOf(e.fromCenter) + "→" + rankOf(e.toCenter) + "番目"),
      cls: e.lifetimeDiff >= 0 ? "plus" : "risk" });
  }
  parts.push({ text: "60歳までの年収 " + signedManText(e.lifetimeDiff), cls: e.lifetimeDiff >= 0 ? "plus" : "risk" });
  return causeLineHtml(parts, true);
}

// メッセージの種類（engine.js の kind）と、画面に出すラベル
const MESSAGE_KINDS = {
  fact: "現実",
  you: "あなたの場合",
  action: "できること",
};

// メッセージ（engine.js が作る { text, source, kari, icon, short, tone }）を、カードにして入れる関数
// カードには短い見出し（short）だけを大きく出す。
// くわしい文（text）と出典は「詳しく」を押したときだけ出す（文字が多すぎないように）
function renderMessages(listId, messages) {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  for (const m of messages) {
    // short がない古いメッセージは、text を見出しにする
    const headline = m.short || m.text;
    const hasMore = (m.short && m.short !== m.text) || m.source;

    // 見出しの HTML：絵文字 ＋（種類のラベル）＋ 短い文 ＋（仮のバッジ）
    // 種類のラベル：現実／あなたの場合／できること（CLAUDE.md 1-1 のルール）
    const kindLabel = MESSAGE_KINDS[m.kind]
      ? '<small class="msg-kind kind-' + m.kind + '">' + MESSAGE_KINDS[m.kind] + "</small>"
      : "";
    const headHtml = '<span class="msg-icon" aria-hidden="true">' + escapeHtml(m.icon || "💬") + "</span>" +
      '<span class="msg-short">' + kindLabel + escapeHtml(headline) + (m.kari ? KARI_BADGE : "") + "</span>";

    // くわしく見せるものがあれば <details>（開いたりとじたりできる箱）、なければふつうの箱
    const card = document.createElement(hasMore ? "details" : "div");
    card.className = "msg tone-" + (m.tone || "info");
    if (hasMore) {
      let bodyHtml = "";
      if (m.short && m.short !== m.text) {
        bodyHtml += "<p>" + escapeHtml(m.text) + "</p>";
      }
      if (m.source) {
        bodyHtml += '<span class="src">出典：' + escapeHtml(m.source) + "</span>";
      }
      card.innerHTML = "<summary>" + headHtml + "</summary>" + '<div class="msg-body">' + bodyHtml + "</div>";
    } else {
      card.innerHTML = '<div class="msg-head">' + headHtml + "</div>";
    }
    list.appendChild(card);
  }
}

// お金のリストを、棒つきで表示する関数
// items の形：[{ label, amount, kind: "plus"（入る）/ "minus"（出る）/ "loan"（借りたお金）, kari }]
// 棒の長さは、いちばん大きい金額を 100% にする（どこにお金が消えているかが、ひと目で分かるように）
// maxAmount：棒の右はしの金額（2つの箱で同じ長さの目もりにしたいときに使う。なければ項目の最大）
function renderMoney(boxId, items, totals, maxAmount) {
  const box = document.getElementById(boxId);
  box.innerHTML = "";

  let max = maxAmount || 0;
  for (const item of items) {
    max = Math.max(max, item.amount);
  }

  for (const item of items) {
    const sign = item.kind === "plus" || item.kind === "loan" ? "+" : "−";
    const width = max > 0 ? Math.max(2, item.amount / max * 100) : 0;
    const row = document.createElement("div");
    row.className = "money-row " + item.kind;
    let label = escapeHtml(item.label) + (item.kari ? KARI_BADGE : "");
    if (item.kind === "loan") {
      label += '<span class="loan-note">⚠️借りたお金（あとで返す）</span>';
    }
    if (item.mark) {
      label += ' <span class="badge biggest">' + escapeHtml(item.mark) + "</span>";
    }
    row.innerHTML =
      '<div class="money-top"><span class="money-label">' + label + "</span>" +
      '<span class="money-amount">' + sign + manText(item.amount) + "</span></div>" +
      '<div class="money-bar"><span style="width:' + width.toFixed(1) + '%"></span></div>';
    box.appendChild(row);
  }

  // 合計の行（増減・貯金）
  for (const t of totals) {
    const row = document.createElement("div");
    row.className = "money-total";
    row.innerHTML = "<span>" + escapeHtml(t[0]) + "</span><b>" + t[1] + "</b>";
    box.appendChild(row);
  }
}

// 就活スコアのメーターをかく関数
// 棒の右はし ＝ cap（これより上は確率が変わらない点）。「ふつう」の位置に線を引く
// fillClass：メーターの色のクラス（なければ、ふつうの青）
function renderMeter(meterId, textId, score, baseline, cap, fillClass) {
  const fill = Math.min(score, cap) / cap * 100;
  const mark = baseline / cap * 100;
  document.getElementById(meterId).innerHTML =
    '<span class="meter-fill' + (fillClass ? " " + fillClass : "") + '" style="width:' + fill.toFixed(1) + '%"></span>' +
    '<span class="meter-mark" style="left:' + mark.toFixed(1) + '%"><em>ふつう</em></span>';

  let comment;
  if (score > baseline) {
    comment = "ふつうより " + (score - baseline) + " 高い 👍";
  } else if (score < baseline) {
    comment = "ふつうより " + (baseline - score) + " 低い ⚠️";
  } else {
    comment = "ちょうど、ふつう";
  }
  document.getElementById(textId).innerHTML =
    "<b>" + score + "</b> / ふつう " + baseline + "　" + comment + KARI_BADGE;
}

// 行動の点（就活スコア）のメーターをかく関数
// b：engine.js の actionBreakdown の結果。メーターは ACTION_TOTAL_MIN〜ACTION_TOTAL_MAX、0 が「ふつう」
function renderActionMeter(meterId, textId, b) {
  const span = ACTION_TOTAL_MAX - ACTION_TOTAL_MIN;
  const fill = (b.total - ACTION_TOTAL_MIN) / span * 100;
  const mark = (0 - ACTION_TOTAL_MIN) / span * 100;
  document.getElementById(meterId).innerHTML =
    '<span class="meter-fill" style="width:' + fill.toFixed(1) + '%"></span>' +
    '<span class="meter-mark" style="left:' + mark.toFixed(1) + '%"><em>ふつう</em></span>';
  const sign = function (x) {
    const r = Math.round(x * 10) / 10;
    return (r > 0 ? "+" : "") + r;
  };
  const weapons = b.top.length === 0 ? "なし" : b.top.map(function (w) { return w.label + " " + sign(w.strength); }).join("・");
  let text = "<b>" + sign(b.total) + "点</b>（ふつう 0点。はば " + ACTION_TOTAL_MIN + "〜+" + ACTION_TOTAL_MAX + "）" + KARI_BADGE +
    "<br><small>内わけ：授業 " + sign(b.basic) + "・就活の準備 " + sign(b.prep) + "・武器（上から" + WEAPON_TOP_COUNT + "つ）" + weapons + "</small>";
  if (b.raw !== b.total) {
    text += "<br><small>合計 " + sign(b.raw) + "点は、はばの外なので " + sign(b.total) + "点にした</small>";
  }
  document.getElementById(textId).innerHTML = text;
}

// 就職先の確率を、1本の積み上げ棒（＋下に説明）でかく関数
// 色：大・中・小企業は青のこさで、フリーターはグレー（緑・赤はお金の＋／−だけに使う）
function renderChanceBar(boxId, chances) {
  let barHtml = '<div class="stack" role="img" aria-label="就職先の確率">';
  let legendHtml = '<ul class="stack-legend">';
  for (const j of JOB_RESULTS) {
    const p = chances[j.key] * 100;
    // 細すぎる部分には数字を書かない（はみ出すため）
    const inside = p >= 12 ? Math.round(p) + "%" : "";
    barHtml += '<span class="seg seg-' + j.key + '" style="width:' + p.toFixed(2) + '%">' + inside + "</span>";
    legendHtml += '<li><span class="dot seg-' + j.key + '"></span>' + escapeHtml(j.label) +
      "<b>" + percentText(chances[j.key]) + "</b></li>";
  }
  barHtml += "</div>";
  legendHtml += "</ul>";
  document.getElementById(boxId).innerHTML = barHtml + legendHtml;
}

// 年収の位置の見込みをかく関数（大卒）
// outlook：engine.js の positionOutlook の結果、isFreeter：就職がフリーターに決まったら true
// moreId：あれば、100人のます（小さい形）だけを boxId に、のこり（説明・年齢ごとの年収・出典）を moreId（「くわしく」の中）に入れる
// 1. 100人の中のあなた
// 2. 大卒全体で下から◯%・運のはば・フリーターの確率
// 3. 年齢ごとの年収：あなた と 真ん中の人（年をとると差が広がる）
// 4. 会社の規模の中での位置（見せるだけ）と、現実の生涯賃金（データ）
// fromRank：あれば、100人のますに見込みの場所（点線の人形）をのこし、あなたがそこから結果の場所へすべる（就活の結果）
function renderPositionOutlook(boxId, outlook, isFreeter, moreId, fromRank) {
  const c = game.character;
  const pct = function (x) { return Math.round(x * 100); };
  const split = !!moreId;
  let top = "";
  let html = "";

  if (isFreeter) {
    top += '<p class="outlook-head freeter">フリーター（非正規）で働きはじめる</p>';
    top += hundredHtml(boxId, null, true, split, fromRank);   // フリーターの人は、灰色の列の中に入る
  } else {
    // 100人の中のあなた（③）：大きく出すのは「100人中 上から◯番目」だけ。大卒全体の%は小さく
    top += hundredHtml(boxId, outlook.center, outlook.decided, split, fromRank);
    html += '<p class="outlook-sub">' + (outlook.decided ? "年収の位置はゲームの目安。" :
      "大卒全体で 下から " + pct(outlook.center) + "%くらい（運で " + pct(outlook.low) + "〜" + pct(outlook.high) + "%）。") +
      (outlook.freeter > 0 ? "フリーター（非正規）になる確率 <b>" + percentText(outlook.freeter) + "</b>。" : "") + KARI_BADGE + "</p>";

    // 年齢ごとの年収（今のお金の価値）。あなたの額面の下に、使えるお金（手取り）を小さく
    html += '<p class="outlook-sub">年収（今の物価のままで計算）。手取り ＝ 税金・保険をひいたあとの、使えるお金</p>';
    html += '<table class="outlook-table"><thead><tr><th>年齢</th><th>あなた<br><small>給料（税金前）／手取り</small></th><th>真ん中の人</th><th>差</th></tr></thead><tbody>';
    for (const r of outlook.incomes) {
      const d = r.mine - r.median;
      const takeHome = Math.round(r.mine * getTakeHomeRate(r.mine));
      html += "<tr><td>" + r.age + "歳</td><td>" + manText(r.mine) + '<br><small class="take-home">手取り ' + manText(takeHome) + "</small></td><td>" +
        manText(r.median) + "</td><td>" + (d >= 0 ? "+" : "−") + manText(Math.abs(d)) + "</td></tr>";
    }
    html += "</tbody></table>";
    // 「くわしく」の中に入れるときは、二重にたたまない
    if (!split) {
      html += '<details class="more"><summary>詳しく（なぜ仮か・年齢で差が広がるわけ・会社の規模・出典）</summary>';
    }
    html += '<p class="outlook-sub">ゲームの目安（仮）：大学での行動と就職の結びつきは、研究で「関係がある」と分かっているだけで、大きさは仮</p>';
    html += '<p class="outlook-sub">同じ位置のままでも、年をとると差が広がる（大卒の年収のはばが、年齢とともに広がるため）。年収は今のお金の価値。</p>';

    // 会社の規模（見せるだけ）
    html += '<p class="outlook-sub">40歳のこの年収は、1,000人以上の会社の中だと 下から ' + pct(outlook.sizes.large) +
      "%、100〜999人だと " + pct(outlook.sizes.medium) + "%、10〜99人だと " + pct(outlook.sizes.small) + "%。</p>";
  }

  // 現実（強いデータ）
  html += '<p class="outlook-fact"><span class="badge fact">現実</span> 60歳までの生涯賃金（退職金なし）：' +
    escapeHtml(lifetimeWageFactText(c.sex)) + '。<small>出典：' + escapeHtml(DATA.lifetimeWage.useful2025.source) + "</small></p>";
  html += '<p class="outlook-fact"><small>位置の出典：' + escapeHtml(DATA.wageDistribution.source) + "</small></p>";
  if (!isFreeter && !split) {
    html += "</details>";
  }

  if (split) {
    document.getElementById(boxId).innerHTML = top;
    document.getElementById(moreId).innerHTML = hundredLegendHtml() + html;
  } else {
    document.getElementById(boxId).innerHTML = top + html;
  }
}

// 何もしなかったら（−10点）／あなた／よく選んだら（+14点）の表（rows は engine.js の jobHuntAtScores）
function compareTableHtml(rows) {
  const names = { nothing: "何もしなかったら", you: "あなた", well: "よく選んだら" };
  const sign = function (x) { const r = Math.round(x * 10) / 10; return (r > 0 ? "+" : "") + r; };
  const mine = rows.find(function (r) { return r.key === "you"; }).outlook.lifetime;
  return '<table class="job-compare"><tr><th>行動の点</th><th>上の段に受かる確率</th><th>60歳までの年収（同じ4年間を何回もやったときの平均）</th><th>あなたとの差</th></tr>' +
    rows.map(function (r) {
      const d = r.outlook.lifetime - mine;
      const diff = r.key === "you" ? "—" : '<span class="' + (d >= 0 ? "plus" : "minus") + '">' + (d >= 0 ? "+" : "−") + manText(Math.abs(d)) + "</span>";
      return "<tr" + (r.key === "you" ? ' class="you"' : "") + "><td>" + names[r.key] + "（" + sign(r.score) + "点）</td><td>" +
        Math.round(r.outlook.offers[0].chance * 100) + "%</td><td>" + manText(r.outlook.lifetime) + "</td><td>" + diff + "</td></tr>";
    }).join("") + "</table>" + '<p class="outlook-sub">運はふつう・受け方は同じ' + KARI_BADGE + "</p>";
}

// ---------- 100人の中のあなた（③） ----------
// 同じ大学で就職を希望した100人（engine.js の hundredPeople）。大学が同じなら同じ100人なので、1回だけ計算してしまっておく
function hundredFor(c) {
  const key = [c.sex, c.university, c.largeCompanyShare].join("|");
  if (!game.hundred || game.hundred.key !== key) {
    game.hundred = { key: key, people: hundredPeople(c) };
  }
  return game.hundred.people;
}

// 下から◯%（0〜1。null ならフリーター）→ 100人中 上から何番目か
function rankOf(position) {
  return hundredRank(hundredFor(game.character), position);
}

// 100人のますの人形（index.html の <symbol id="i-person">）。色は CSS の color で変える
const PERSON_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true"><use href="#i-person"></use></svg>';

// 100人のます（10 × 10。左下がいちばん低く、右上がいちばん高い）と「上から◯番目」
// boxId ごとに前の順位をおぼえておき、動いたら「◯番目 → ◯番目」を出す（H3）
// compact：見出し・矢印・説明をのぞいた小さい形（学生時代の画面は1画面に収めるため。説明は hundredLegendHtml を「くわしく」に）
// fromRank：見込みの順位（就活の結果）。結果とちがえば、見込みの場所に点線の人形をのこし、あなたはそこからすべって来る
function hundredHtml(boxId, myPosition, decided, compact, fromRank) {
  const people = hundredFor(game.character);
  const rank = rankOf(myPosition);
  const meIndex = HUNDRED - rank;   // 下から数えた、あなたのます（0〜99）
  game.lastRanks = game.lastRanks || {};
  const prev = game.lastRanks[boxId];
  game.lastRanks[boxId] = rank;
  const range = hundredRange(people);

  let html = "";
  if (compact) {
    // 小さい形：動いたときだけ「◯番目 → ◯番目」。動かないときは今の順位
    // （まだ動いていないときも行を出して、＋／−を押したときに画面がずれないようにする）
  } else if (!decided) {
    html += '<p class="outlook-head">このままだと、同じ大学の100人の中で <b>上から ' + rank + "番目</b>くらい</p>";
  } else if (myPosition !== null) {
    html += '<p class="outlook-head">あなたの年収は 大卒の中で <b>下から ' + Math.round(myPosition * 100) + "%</b></p>" +
      '<p class="outlook-sub">同じ大学の100人なら 上から ' + rank + "番目</p>";
  }
  if (!compact) {
    html += '<p class="hundred-arrow">↑ 年収が高い（右上が1番）</p>';
  }
  html += '<div class="hundred-wrap' + (compact ? " compact" : "") + '"><div class="hundred" role="img" aria-label="同じ大学の100人の中で 上から' + rank + '番目">';
  // 順位が動いたとき：あなたの人形が前の場所からすべって来る。ぬいたときだけ、ぬいた人が緑で1回光る（ぬかれたときは光らせない）
  const moved = !decided && prev !== undefined && prev !== rank;
  const prevIndex = HUNDRED - (prev || rank);
  const expectIndex = fromRank && fromRank !== rank ? HUNDRED - fromRank : -1;
  for (let row = 9; row >= 0; row--) {
    for (let col = 0; col < 10; col++) {
      const i = row * 10 + col;
      const p = people[i];
      let cls = "h-cell";
      let style = "";
      if (i === meIndex && expectIndex >= 0) {
        // 見込みの場所 → 結果の場所（動きを減らす設定では、CSS で動かさない）
        cls += " me from-expect";
        style = ' style="--dx:' + (expectIndex % 10 - col) + ";--dy:" + (row - Math.floor(expectIndex / 10)) + '"';
      } else if (i === meIndex) {
        cls += " me" + (prev === undefined ? " first" : "");
        if (moved) {
          // 前の場所との差（ますの数）。上の行ほど row が大きいので、画面のたての差は row の差
          cls += " slide";
          style = ' style="--dx:' + (prevIndex % 10 - col) + ";--dy:" + (row - Math.floor(prevIndex / 10)) + '"';
        }
      } else if (i === expectIndex) {
        cls += " expect";
      } else if (p.freeter) {
        cls += " freeter";
      } else if (p.outsideData) {
        cls += " outside";
      }
      if (moved && rank < prev && i >= prevIndex && i < meIndex) {
        cls += " passed";
      }
      html += '<span class="' + cls + '"' + style + ">" + PERSON_SVG + "</span>";
    }
  }
  html += "</div>";
  // たての線：下が大卒全体の下から0%、上が100%
  html += '<div class="all-line" role="img" aria-label="大卒全体の中で、この大学のまん中の約8割は下から' + range.low + "〜" + range.high + '%">' +
    '<span class="all-top">大卒全体<br>上</span>' +
    '<span class="all-range" style="bottom:' + range.low + "%;height:" + (range.high - range.low) + '%"></span>' +
    (myPosition === null ? "" : '<span class="all-me" style="bottom:' + Math.round(myPosition * 100) + '%">あなた</span>') +
    '<span class="all-bottom">下</span></div></div>';
  if (!decided && prev !== undefined && prev !== rank) {
    const up = rank < prev;
    html += '<p class="hundred-move ' + (up ? "plus" : "minus") + '">上から ' + prev + "番目 → " + rank + "番目（" +
      Math.abs(prev - rank) + "人" + (up ? "ぬいた" : "にぬかれた") + "）</p>";
  } else if (compact && !decided) {
    html += '<p class="hundred-move">上から ' + rank + "番目" + KARI_BADGE + "</p>";
  }
  if (compact) {
    html += '<p class="hundred-key"><span class="h-cell outside">' + PERSON_SVG + '</span>うすい人＝データの外（仮）・<span class="h-cell freeter">' + PERSON_SVG + '</span>灰色＝フリーター</p>';
  }
  if (!compact) {
    html += hundredLegendHtml();
  }
  return html;
}

// 100人の中の、正社員のまん中の約8割が、大卒全体の下から何%〜何%にいるか（たての線）
// 第3表は下から10%・90% までなので、正社員の下と上の約1割はのぞく。はしが第3表の 10〜90% の外なら、のばした仮の値
function hundredRange(people) {
  const workers = people.filter(function (p) { return !p.freeter; });
  const edge = Math.round(workers.length * 0.1);
  const ps = DATA.wageDistribution.percentiles;
  return {
    low: Math.round(workers[edge].position * 100),
    high: Math.round(workers[workers.length - 1 - edge].position * 100),
    kari: workers[edge].position < ps[0] || workers[workers.length - 1 - edge].position > ps[ps.length - 1],
  };
}

// 100人のますの説明（たての線・色）
function hundredLegendHtml() {
  const range = hundredRange(hundredFor(game.character));
  return '<p class="hundred-legend">↑ 年収が高い（右上が1番）。たての線：大卒全体の中で、この大学のまん中の約8割がいる範囲（下から ' + range.low + "〜" + range.high + "%" +
    (range.kari ? "。はしはデータの外の推定" + KARI_BADGE : "") + "）<br>" +
    '<span class="h-cell">' + PERSON_SVG + '</span>ほかの人 <span class="h-cell freeter">' + PERSON_SVG + '</span>フリーター <span class="h-cell me">' + PERSON_SVG + "</span>あなた" +
    "　うすい人：いちばん上といちばん下の数人は、データの外の推定" + KARI_BADGE + "</p>";
}

// 「項目：値」の表に行を入れる関数
// rows の形：[ [項目, 値のHTML, "total"（合計の行なら）], ... ]
function renderKv(tbodyId, rows) {
  const tbody = document.getElementById(tbodyId);
  tbody.innerHTML = "";
  for (const r of rows) {
    const tr = document.createElement("tr");
    if (r[2] === "total") {
      tr.className = "total";
    }
    tr.innerHTML = "<th>" + escapeHtml(r[0]) + "</th><td>" + r[1] + "</td>";
    tbody.appendChild(tr);
  }
}


// ---------- 経済シナリオの選択 ----------

// モード画面に、シナリオの選択肢（ラジオボタン）を作る関数
function renderScenarioOptions() {
  const box = document.getElementById("scenario-options");
  const items = [
    { value: "random", title: "ランダム", desc: "楽観か悲観のどちらかに、ランダムで決まる" },
    { value: "optimistic", title: "楽観", desc: scenarioDescription("optimistic") },
    { value: "pessimistic", title: "悲観", desc: scenarioDescription("pessimistic") },
  ];
  box.innerHTML = "";
  for (const item of items) {
    const label = document.createElement("label");
    label.className = "scenario-option";
    label.innerHTML = '<input type="radio" name="scenario" value="' + item.value + '"' +
      (item.value === "random" ? " checked" : "") + "> <b>" + item.title + "</b><small>" + escapeHtml(item.desc) + "</small>";
    box.appendChild(label);
  }
}

// シナリオの説明（データの名前と、実質賃金の上昇率）
function scenarioDescription(key) {
  const s = DATA.pension.scenario[key];
  return "財政検証「" + s.label + "」：給料（実質）が毎年 +" + (s.realWageGrowth * 100).toFixed(1) + "%";
}

// 選ばれているシナリオ（"random"／"optimistic"／"pessimistic"）
function selectedScenarioChoice() {
  const checked = document.querySelector('input[name="scenario"]:checked');
  return checked ? checked.value : "random";
}


// ---------- ゲームを始める ----------

// ゲームを始める関数
// seed：シード（null なら新しく作る）
function startGame(character, seed) {
  // 元のキャラクターをコピーして使う（就職先などを書きこんでも、元は変わらないように）
  const base = JSON.parse(JSON.stringify(character));
  const playing = JSON.parse(JSON.stringify(character));

  // シード：なければ新しく作る（1〜2,000,000,000 のどれか）
  playing.seed = seed || (1 + Math.floor(Math.random() * 2000000000));
  // 経済シナリオ：モード画面で選んだもの（「ランダム」ならシードで決める）
  playing.scenarioChoice = selectedScenarioChoice();
  playing.scenario = resolveScenario(playing.scenarioChoice, playing.seed);
  // 大学の1年ごとの配分は、遊びながら入れていく
  playing.timeByYear = [];

  game = {
    baseCharacter: base,
    character: playing,
    timeline: gameTimeline(playing),
    savings: playing.savings,
    uniRows: [],
    playIndex: 0,
    points: null,
    workRows: [],
  };

  stopWorkAnimation();
  openReview();
}


// ---------- Part 1：振り返り ----------

function openReview() {
  const c = game.character;
  const t = game.timeline;
  const cost = costOfRaising(c);

  document.getElementById("review-title").textContent = "0歳 → " + c.currentAge + "歳";

  // かかったお金のリスト
  const list = document.getElementById("review-costs");
  list.innerHTML = "";
  if (cost.items.length === 0) {
    list.innerHTML = "<li>まだ生まれたばかり。</li>";
  }
  for (const item of cost.items) {
    const li = document.createElement("li");
    let html = escapeHtml(item.label) + (item.kari ? KARI_BADGE : "") +
      '<span class="amount">' + manText(item.amount) + "</span>" +
      '<span class="src">出典：' + escapeHtml(item.source) +
      (item.note ? "／" + escapeHtml(item.note) : "") + "</span>";
    li.innerHTML = html;
    list.appendChild(li);
  }
  document.getElementById("review-total").textContent = "合計 約" + manText(cost.total);

  // いまのあなた
  const nowRows = [
    ["年齢", c.currentAge + "歳"],
    ["大学", escapeHtml(findLabel("university", c.university))],
    ["住まい", escapeHtml(findLabel("housing", c.housing))],
    ["今の貯金", escapeHtml(formatYen(c.savings))],
    ["奨学金（借りる合計）", escapeHtml(formatYen(c.scholarshipTotal || 0))],
  ];
  renderKv("review-now", nowRows);

  // このあと何が起きるかの説明
  let note = "";
  if (t.hasUniversity && c.currentAge < UNIVERSITY_START_AGE) {
    note = "高校はまだ遊べないので、18歳（大学1年生）まで進みます。";
  } else if (t.autoYears.length > 0 && t.playYears.length > 0) {
    note = "大学" + t.autoYears.length + "年生まではもう終わったので、次の画面で、ここまでの大学生活を教えてください。";
  } else if (t.jobHuntIsPast) {
    note = "大学と就活はもう終わっています。キャラクター作成の時間配分で、就活の結果を決めます。";
  } else if (!t.hasUniversity) {
    note = "大学に行かないので、" + t.workFrom + "歳から働きます（会社の規模は平均）。";
  }
  document.getElementById("review-next-note").textContent = note;

  showScreen("screen-review");
}

// ---------- 2〜4年生の「ここまでの大学生活」（spec/SPEC-past-input.md） ----------
// 入力中は点・順位・効果を出さない。選択肢は「特になし」「これから」など、責めない言葉

// 1つの問い（ラジオボタン）。options：[[value, label], ...]。選択肢は1行にならべる
function pastRadio(name, title, options, checkedValue) {
  return '<fieldset class="past-q"><legend>' + title + "</legend>" + options.map(function (o) {
    return '<label><input type="radio" name="past-' + name + '" value="' + o[0] + '"' +
      (String(o[0]) === String(checkedValue) ? " checked" : "") + "> " + o[1] + "</label>";
  }).join("") + "</fieldset>";
}

// 「もっている／している」を選んだときだけ出す欄（when：「past-boki=have」の形）
function pastWhen(when, html) {
  return html ? '<div class="past-when" data-when="' + when + '" hidden>' + html + "</div>" : "";
}

// data-when の欄を、今の選択に合わせて出す／かくす
function updatePastWhen() {
  document.querySelectorAll("#past-form .past-when").forEach(function (el) {
    const parts = el.dataset.when.split("=");
    const checked = document.querySelector('input[name="' + parts[0] + '"]:checked');
    el.hidden = !checked || checked.value !== parts[1];
  });
}

function openPastInput() {
  const grade = game.character.currentAge - UNIVERSITY_START_AGE + 1;
  const past = [];
  for (let g = 1; g < grade; g++) {
    past.push([g, g + "年生"]);
  }
  const first = grade <= 1;
  document.getElementById("past-title").textContent = first ? "入学してから今までの過ごし方（今は1年生）" :
    (grade === 2 ? "1年生" : "1〜" + (grade - 1) + "年生") + "をふりかえる（今は" + grade + "年生）";
  // 1年生：終わった学年がないので「とった学年」「始めた学年」は聞かない（1年生とする）
  const gradeSelect = function (id, label) {
    return first ? "" : '<label class="past-sub">' + label + ' <select id="' + id + '">' + past.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + "</option>"; }).join("") + "</select></label>";
  };
  let html = (first ? '<p class="note">いつもの過ごし方を選んでください。60歳で「このままの人生」と比べます。</p>' : "") +
    pastRadio("study", "📚 授業の予習・復習", [[1, "しない"], [2, "テスト前"], [3, "毎週"]], 2) +
    pastRadio("boki", "🧾 簿記2級", first ? [["none", "なし"], ["studying", "勉強中"]] : [["none", "なし"], ["studying", "勉強中"], ["have", "もっている"]], "none") +
    pastWhen("past-boki=have", gradeSelect("past-bokiGrade", "とった学年")) +
    pastRadio("club", "🎾 サークル・部活", [["no", "なし"], ["yes", "入っている"]], "no");
  if (grade >= 3) {
    html += pastWhen("past-club=yes", '<label class="past-sub"><input type="checkbox" id="past-clubLead"> 幹部・行事の係など、まとめ役をしたことがある</label>');
  }
  html += pastRadio("work", "💼 バイト", [["no", "なし"], ["yes", "している"]], "no") +
    pastWhen("past-work=yes", gradeSelect("past-workFrom", "始めた学年") +
      (first ? "" : '<label class="past-sub"><input type="checkbox" id="past-workLead"> 新人に仕事を教えたり、仕事の工夫をしたことがある</label>'));
  if (grade === 4) {
    html += pastRadio("seminar", "🔬 ゼミ・研究室（3年生のとき）", [["no", "なし"], ["yes", "入っていた"]], "no") +
      pastRadio("internship", "🏢 インターン（3年生のとき）", [["no", "なし"], ["yes", "行った"]], "no") +
      pastRadio("prep", "📝 就活の準備（3年生のとき）", [[0, "これから"], [1, "少し"], [2, "しっかり"]], 0);
  }
  document.getElementById("past-form").innerHTML = html;
  updatePastWhen();
  // 1年生は「今の位置を見る」を出さず、すぐ大学へ（点・順位は出さない）
  document.getElementById("btn-past-see").hidden = first;
  document.getElementById("btn-past-first").hidden = !first;
  document.getElementById("past-form-card").hidden = false;
  document.getElementById("past-result").hidden = true;
  document.getElementById("past-changed").hidden = true;
  showScreen("screen-past");
}

// 画面の入力を読む（applyPastInput の input の形）
// かくれている欄（「もっている」を選んでいないときの「とった学年」など）は、読まない
function readPastInput() {
  const val = function (name) {
    const el = document.querySelector('input[name="past-' + name + '"]:checked');
    return el ? el.value : null;
  };
  const shown = function (id) {
    const el = document.getElementById(id);
    return el && !el.closest(".past-when[hidden]") ? el : null;
  };
  const checked = function (id) {
    const el = shown(id);
    return !!el && el.checked;
  };
  // 学年のえらぶ欄（1年生は欄がないので 1年生）
  const gradeValue = function (id) {
    const el = document.getElementById(id);
    return el ? Number(el.value) : 1;
  };
  return {
    study: Number(val("study")),
    boki: val("boki"),
    bokiGrade: gradeValue("past-bokiGrade"),
    club: val("club") === "yes",
    clubLead: checked("past-clubLead"),
    work: val("work") === "yes",
    workFrom: gradeValue("past-workFrom"),
    workLead: checked("past-workLead"),
    seminar: val("seminar") === "yes",
    internship: val("internship") === "yes",
    prep: Number(val("prep") || 0),
  };
}

// 「今の位置を見る」：伸びしろ（このまま → 伸ばしたら）で見せる。過去の内訳（どの入力が何点）は出さない
// 入力のカードは閉じて、結果だけを1画面に出す
function seePastResult() {
  const c = applyPastInput(copyCharacter(game.character), readPastInput());
  const grade = c.currentAge - UNIVERSITY_START_AGE + 1;
  const years = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - c.currentAge;
  const o = pastInputOutlook(c);
  const keep = rankOf(o.keep);
  const grow = rankOf(o.grow);
  document.getElementById("past-headline").innerHTML = "今：同じ大学の100人の中で <span class=\"nowrap\">上から " + keep + "番目</span>" + KARI_BADGE;
  document.getElementById("past-sub").innerHTML = grow < keep ?
    '<span class="plus">' + years + "年で 上から " + grow + "番目まで行ける（" + (keep - grow) + "人ぬける）</span>" :
    "今のすごし方が、よく選んだ配分と同じくらい";
  document.getElementById("past-hundred").innerHTML = hundredHtml("past-hundred", o.keep, false, true);
  // できること：いちばん効く1つだけ。ほかは「くわしく」に
  const tipHtml = function (a) {
    return "✅ " + escapeHtml(a.text) + '<small class="factor-note">' + a.from.grade + "年：" + escapeHtml(a.from.what) +
      "「" + escapeHtml(a.from.to) + "」で 60歳までの給料 +" + manText(Math.round(a.from.diff / 10000) * 10000) + "（平均）" + KARI_BADGE + "</small>";
  };
  document.getElementById("past-tip").innerHTML = o.actions.length ? '<p class="year-tip">💡 できること：' + tipHtml(o.actions[0]) + "</p>" : "";
  let detail = "<p><b>💪 今のあなたの武器：</b>" + (o.weapons.length ?
    o.weapons.map(function (w) { return escapeHtml(w.label); }).join("・") :
    "これから作れます（ゼミ・卒論、サークルの幹部、バイトの工夫など。続けた年数が武器になる）") + "</p>";
  if (o.actions.length > 1) {
    detail += "<p><b>💡 ほかの伸ばし方（今年から選べます）</b></p><ul class=\"today-list\">" + o.actions.slice(1).map(function (a) {
      return "<li>" + tipHtml(a) + "</li>";
    }).join("") + "</ul>";
  }
  if (grade === 4) {
    detail += '<p class="note">社会人になってからも、資格や転職で立て直すことはできます。</p>';
  }
  detail += hundredLegendHtml() + '<p class="outlook-fact"><small>位置の出典：' + escapeHtml(DATA.wageDistribution.source) + "</small></p>";
  document.getElementById("past-detail").innerHTML = detail;
  document.getElementById("btn-past-start").textContent = grade + "年生をはじめる";
  document.getElementById("past-changed").hidden = true;
  document.getElementById("past-form-card").hidden = true;
  document.getElementById("past-result").hidden = false;
  window.scrollTo(0, 0);
}

// 「◯年生をはじめる」：入力を本当のキャラクターに書いて、大学の年へ（このあとは入力にもどれない）
function startFromPast() {
  applyPastInput(game.character, readPastInput());
  startUniversityYears();
}

// 「Part 2 未来へ」：大学・就活・社会人のどれから始めるかを決める
// 2〜4年生で始めた人は、先に「ここまでの大学生活」を入れる
function goToPart2() {
  const t = game.timeline;
  // 18歳（1年生）で始めた人にも「入学してから今までの過ごし方」を聞く（60歳で「このままの人生」とくらべる）
  if (t.playYears.length > 0 && (t.autoYears.length > 0 || t.playYears[0] === UNIVERSITY_START_AGE) && !game.character.pastInput) {
    openPastInput();
  } else {
    startUniversityYears();
  }
}

function startUniversityYears() {
  const t = game.timeline;
  if (t.playYears.length > 0) {
    game.playIndex = 0;
    game.points = Object.assign({}, timeForYear(game.character, t.playYears[0]));
    openUniversityYear();
  } else if (t.hasUniversity) {
    // 大学はもう終わっている（22歳以上）→ 就活の結果（過去）を見る
    openJob();
  } else {
    // 大学に行かない → 社会人へ
    openWork();
  }
}


// ---------- 大学（1年ごと） ----------

// 今遊んでいる大学の年齢
function currentUniversityAge() {
  return game.timeline.playYears[game.playIndex];
}

// 行動のカードが使う時間のキー（時間配分の5つの行とは別に、合計10ポイントに入る）
// data.js のカードから作る（engine.js の cardTimeKeys）。時間を使わないキーは engine.js の CARD_FLAG_KEYS（手札にないときは 0 にもどす）
const CARD_TIME_KEYS = cardTimeKeys();
// カードの種類（共通ルールの型）の名前
const CARD_TYPE_LABELS = { basic: "基礎", license: "資格", depth: "深さ", prep: "就活準備", work: "働く", life: "生活" };

// 時間配分の合計
function pointsTotal() {
  let total = 0;
  for (const item of TIME_ITEMS) {
    total += game.points[item.key];
  }
  // 行動のカード（簿記2級・ゼミ・サークルの幹部・バイトの工夫）の時間
  for (const key of CARD_TIME_KEYS) {
    total += game.points[key] || 0;
  }
  return total;
}

// カード・使い道ごとの SVG アイコン（index.html の <symbol id="i-◯◯">）。ないものは絵文字のまま
const ICON_IDS = {
  class: "i-class", study: "i-class", seminar: "i-seminar", boki2: "i-boki", fe: "i-fe", toeic: "i-toeic",
  longIntern: "i-intern", club: "i-club", work: "i-work", prep: "i-prep", jobHunt: "i-prep",
  rest: "i-rest", money: "i-money", play: "i-play",
};
// アイコンの HTML（飾りなので読み上げない）。key がなければ fallback（絵文字）
function iconHtml(key, fallback) {
  return ICON_IDS[key] ? '<svg class="ic" aria-hidden="true"><use href="#' + ICON_IDS[key] + '"></use></svg>' :
    '<span aria-hidden="true">' + (fallback || "") + "</span>";
}

// 使い道ごとの絵文字（画面の飾り。統計ではない）
const TIME_EMOJI = {
  study: "📚",
  work: "💼",
  play: "🎉",
  jobHunt: "📝",
  rest: "😴",
};

// 使い道ごとの「今どうなっているか／1ポイントで何が起きるか」の短いチップ（ラフ F）
// 返す値：{ text: "文字", kind: "money"（お金・緑）/ "score"（順位）/ "connection" / "none" / "risk"（オレンジ） }
function timeItemChip(key) {
  const c = game.character;
  const age = currentUniversityAge();
  if (key === "work") {
    // バイトは上限があるので、上限に来たら「これ以上は増えない」と出す
    if (game.points.work >= PART_TIME_MAX_POINTS) {
      return { text: "上限（" + PART_TIME_MAX_POINTS + "）月+" + manText(partTimeMonthly(c, game.points.work, game.points.workJob)), kind: "money" };
    }
    if (!game.points.work) {
      return { text: "1で 月+" + manText(partTimeMonthly(c, 1, game.points.workJob)), kind: "none" };
    }
    return { text: "月+" + manText(partTimeMonthly(c, game.points.work, game.points.workJob)), kind: "money" };
  }
  if (key === "jobHunt") {
    // 就活の準備は3年生から効く（共通ルール：しない −3／ふつう 0／しっかり +2・仮）
    if (age < PREP_FROM_AGE) {
      return { text: "3年生から効く", kind: "none" };
    }
    // ＋1 したら、100人の中で何人ぬくか（時間が足りなくても、効き目だけ見せる）
    const now = previewJobHunting(c, age, game.points).outlook;
    const more = previewJobHunting(c, age, Object.assign({}, game.points, { jobHunt: game.points.jobHunt + 1 })).outlook;
    const gain = now && more ? rankOf(now.center) - rankOf(more.center) : 0;
    return gain > 0 ? { text: "＋で↑" + gain + "人", kind: "score" } : { text: "＋しても位置は同じ", kind: "none" };
  }
  if (key === "play") {
    // 遊びは「つながり（友だち・満足度）」にたまる（ゲームの目安・仮）。スコア・お金には効かない
    return { text: "1で つながり+1", kind: "connection" };
  }
  // 休み：疲れ（休みが少ないとたまる。ラインをこえると病気の確率が出る）を、この行に1行で
  const f = fatiguePreview(c, age, game.points);
  if (f.chance > 0) {
    return { text: "疲れ" + f.after + "/" + f.line + " 病気" + percentText(f.chance), kind: "risk" };
  }
  return { text: "疲れ" + f.after + "/" + f.line + " OK", kind: f.after > f.before ? "risk" : "none" };
}

// 就活の見込みを、今の配分で計算しなおして表示する関数
// 上の帯の「上から◯番目」・くわしく（行動の点）・のこりの時間の段の100人のますと「くわしく」
function renderPreview() {
  const p = previewJobHunting(game.character, currentUniversityAge(), game.points);
  renderActionMeter("score-meter", "score-text", p.breakdown);
  // 画面の上のひとこと（イベントを選んだあとで文が変わる）
  updateScreenGuide("screen-university");
  // 大卒は「年収の位置」の見込み、高卒は今までの就職先の確率
  if (p.outlook) {
    renderPositionOutlook("uni-chances", p.outlook, false, "uni-outlook-more");
    const rows = jobHuntAtScores(previewCharacter(game.character, currentUniversityAge(), game.points));
    document.getElementById("uni-outlook-more").insertAdjacentHTML("beforeend",
      '<p class="preview-label">何もしなかったら／よく選んだら（4年間の平均）</p>' + compareTableHtml(rows));
  } else {
    renderChanceBar("uni-chances", p.chances);
  }

  // できること：今の学年で効く行動（1〜2年生は授業の勉強、3年生からは就活の準備）をふやしたら？（うつせないときは出さない）
  const tip = jobHuntTipLive(game.character, currentUniversityAge(), game.points);
  renderMessages("uni-tip", tip ? [tip] : []);

  // 上の帯：同じ大学の100人の中の順位（選ぶたびに動く）。くわしく：行動の点の理由・大卒全体の位置
  const rankEl = document.getElementById("uni-rank");
  const mini = document.getElementById("uni-outlook-mini");
  rankEl.hidden = !p.outlook;
  mini.hidden = !p.outlook;
  if (p.outlook) {
    rankEl.innerHTML = "100人中 上から" + rankOf(p.outlook.center) + "番目" + KARI_BADGE;
    const sign = function (x) { const r = Math.round(x * 10) / 10; return (r > 0 ? "+" : "") + r; };
    mini.innerHTML = "🎯 上から◯番目 ＝ 同じ大学の100人の中の、年収の順位の見込み（4年間この配分を続けたら）。" +
      "大卒全体で下から " + Math.round(p.outlook.center * 100) + "%（運で " + Math.round(p.outlook.low * 100) + "〜" +
      Math.round(p.outlook.high * 100) + "%）・フリーター " + percentText(p.outlook.freeter) + KARI_BADGE +
      '<br><small class="mini-why">🃏 行動の点 ' + sign(p.breakdown.total) + "（ふつう 0）</small>";
  }

  // つながり（友だち・満足度）：ゲームの目安（仮）。お金・就職には効かない
  const conn = previewConnection(game.character, currentUniversityAge(), game.points);
  renderMeter("connection-meter", "connection-text", conn.score, conn.baseline, conn.cap, "connection");
}

// 「就職の仕組み」のポップアップを開く関数
// 数字は engine.js（＋ data.js）から読むので、データが変わっても文はそのまま使える
function openHowDialog() {
  const c = game.character;
  const gap = lifetimeGrossFor(c, "large") - lifetimeGrossFor(c, "freeter");
  const b = CARD_RULES.basic.byOption;
  const pr = CARD_RULES.prep.byOption;
  const d = CARD_RULES.depth.byYears;

  const steps = [
    "🃏 行動のカードを選ぶと <b>行動の点</b> がたまる。点の決まり方は、カードの種類ごとに同じ（共通ルール）" + KARI_BADGE,
    "📚 授業（基礎）：1年ごとに 最低限 " + b[0] + "／ふつう " + b[1] + "／しっかり +" + b[2] + "。📝 就活の準備（3〜4年生）：1年ごとに しない " +
      pr[0] + "／ふつう " + pr[1] + "／しっかり +" + pr[2],
    "🗡️ 武器（深さ）：続けた年数で 1年 +" + d[1] + "・2年 +" + d[2] + "・3年以上 +" + d[3] + "、成果が出たら +" + CARD_RULES.depth.result +
      "。資格は合格で +" + CARD_RULES.license.pass + " だけ。効くのは強い方から " + WEAPON_TOP_COUNT + "つ（数より深さ）",
    "1枚のカードで上がるのは +" + CARD_MAX + " まで。合計は " + ACTION_TOTAL_MIN + "〜+" + ACTION_TOTAL_MAX + " 点。ふつう（平均的な大学生）は 0点",
    "🎲 点が高いほど、年収の位置が上がり、フリーターになりにくい。それでも運（サイコロ）で少し動く",
    "🏢 就職先で、60歳までの年収が大きく変わる。大企業とフリーターでは 約" + manText(gap) + " の差",
    "💼 バイト・🎉 遊び・😴 休み・🐷 お金の管理 は、年収の位置には効かない（バイトの「工夫」を2年以上続けたときだけ武器になる）",
    "😴 休みが " + REST_NEEDED_PER_YEAR + "ポイントより少ないと「疲れ」がたまる。疲れがライン（" + SICK_LINE +
      "）をこえると、病気になる確率が出る（疲れが多いほど高い）。病気の年は、勉強・バイト・就活の効果が " + Math.round(SICK_EFFECT_RATE * 100) + "% になる" + KARI_BADGE,
  ];
  const list = document.getElementById("how-steps");
  list.innerHTML = "";
  for (const s of steps) {
    const li = document.createElement("li");
    li.innerHTML = s;
    list.appendChild(li);
  }

  const dialog = document.getElementById("dlg-how");
  // 古いブラウザで showModal がないときも、とりあえず表示する
  if (dialog.showModal) {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

// 大学の1年の画面を開く関数
function openUniversityYear() {
  const age = currentUniversityAge();
  const grade = age - UNIVERSITY_START_AGE + 1;
  document.getElementById("uni-title").textContent = grade + "年生";

  // 結果をかくして、配分を変えられるようにする
  document.getElementById("btn-uni-decide").hidden = false;
  Object.assign(game.points, carryTimeTo(game.points, age - 1, age));
  game.cardIndex = 0;
  game.uniHadEvent = false;   // この年にイベントがあったか（段の表示に使う）
  // 年のはじめの配分（「のこり0 ✓」を出すかどうかに使う）と、年のはじめの順位（1年のまとめで「50→47番目」）
  game.yearStartPoints = JSON.stringify(game.points);
  const startOutlook = previewJobHunting(game.character, age, game.points).outlook;
  game.yearStartRank = startOutlook ? rankOf(startOutlook.center) : null;
  game.uniStep = "cards";
  renderTimeControls(false);
  showScreen("screen-university");
  // この年のイベント（インターンなど）。あれば、まずイベントの段
  setUniStep(showUniversityEvent() ? "event" : "cards");
}

// ---------- 大学の1年の段（イベント → カード1枚ずつ → のこりの時間 → まとめ） ----------
// 1つの段では、決めることを1つだけ見せる（ほかのブロックはかくす）

// 今の年の、1枚ずつ見せるカード（バイトの職種・働き方もカードの段で選ぶ。のこりの時間の段は ＋／− だけ）
function stepCards() {
  return actionCardOptions(game.character, currentUniversityAge(), game.points);
}

// 段を切りかえる関数。step："event"／"cards"／"time"／"result"
function setUniStep(step) {
  // カードがない年は、カードの段をとばす
  if (step === "cards" && stepCards().length === 0) {
    step = "time";
  }
  // 🧭 の長い説明は、その段の最初の1回だけ（ゲーム全体で。次のカードも2回目にかぞえる）
  game.guideSeen = game.guideSeen || {};
  game.guideLong = !game.guideSeen[step];
  game.guideSeen[step] = true;
  game.uniStep = step;
  document.getElementById("uni-event").hidden = step !== "event";
  document.getElementById("uni-cards-step").hidden = step !== "cards";
  document.getElementById("uni-time-step").hidden = step !== "time";
  document.getElementById("uni-result").hidden = step !== "result";
  // カードの段の「もどる」は、2枚目から（イベントにはもどらない）
  document.getElementById("btn-card-back").disabled = game.cardIndex === 0;
  // のこりの時間の段の「カードにもどる」は、カードがある年だけ
  document.getElementById("btn-time-back").hidden = stepCards().length === 0;
  if (step !== "event") {
    renderTimeControls(step === "result");
  }
  // 上の帯の「⏱のこり」は、カードとのこりの時間の段だけ
  document.getElementById("points-left").hidden = step === "event" || step === "result";
  renderUniSteps();
  updateScreenGuide("screen-university");
  window.scrollTo(0, 0);
}

// 上の帯の、1年の中の今の段：「イベント」「カード 2/6」「のこりの時間」「まとめ」
function renderUniSteps() {
  const cards = stepCards().length;
  const labels = {
    event: "イベント",
    cards: "カード" + (game.cardIndex + 1) + "/" + cards,
    time: "時間わけ",
    result: "まとめ",
  };
  document.getElementById("uni-steps").textContent = labels[game.uniStep] || "";
}

// カードの段の「次へ」：次のカード、最後のカードなら「のこりの時間」の段へ
function nextCard() {
  if (game.cardIndex < stepCards().length - 1) {
    game.cardIndex += 1;
    setUniStep("cards");
  } else {
    setUniStep("time");
  }
}

// カードの段の「もどる」：前のカードへ（イベントにはもどらない）
function backCard() {
  if (game.cardIndex > 0) {
    game.cardIndex -= 1;
  }
  setUniStep("cards");
}

// のこりの時間の段の「カードにもどる」：最後のカードへ
function backToCards() {
  game.cardIndex = Math.max(0, stepCards().length - 1);
  setUniStep("cards");
}

// イベント（サークル・インターン）で、その項目の時間が変わるときの注記をつくる関数
// 例：「🎾 サークル +1（イベントの分）。今年の合計 3」
// ＋／−で動かす数字（合計10）はそのままにして、横に注記を出す
function eventAdjustNote(key) {
  const age = currentUniversityAge();
  const adjs = eventTimeAdjustments(game.character, age).filter(function (a) { return a.key === key; });
  if (adjs.length === 0) {
    return "";
  }
  const parts = adjs.map(function (a) {
    return a.icon + " " + a.label + " " + (a.delta > 0 ? "+" : "−") + Math.abs(a.delta);
  });
  // 効果のある数字（engine.js と同じ計算）
  const effective = timeWithEvents(game.character, age, game.points)[key];
  return '<span class="event-adjust">' + escapeHtml(parts.join("、")) + "（実際は " + effective + "）" + KARI_BADGE + "</span>";
}

// ＋／−ボタンを作る関数
// locked が true なら、ボタンを押せなくする（決定したあと）
function renderTimeControls(locked) {
  const box = document.getElementById("time-controls");
  box.innerHTML = "";
  const total = pointsTotal();

  for (const item of TIME_ITEMS) {
    // 勉強は「授業のカード」で決める（＋／−は出さない）
    if (item.key === "study") {
      continue;
    }
    const row = document.createElement("div");
    row.className = "time-row";

    // 名前（絵文字つき）と、1ポイントの効果のチップ
    const chip = timeItemChip(item.key);
    const name = document.createElement("div");
    name.className = "name";
    name.innerHTML = iconHtml(item.key, TIME_EMOJI[item.key]) + " " + escapeHtml(item.label) +
      '<span class="chip chip-' + chip.kind + '">' + escapeHtml(chip.text) + "</span>" +
      eventAdjustNote(item.key);

    const minus = document.createElement("button");
    minus.textContent = "−";
    minus.setAttribute("aria-label", item.label + "を1へらす");
    minus.disabled = locked || game.points[item.key] <= 0;
    minus.addEventListener("click", function () {
      game.points[item.key] -= 1;
      renderTimeControls(false);
    });

    const count = document.createElement("div");
    count.className = "count";
    count.textContent = game.points[item.key];

    const plus = document.createElement("button");
    plus.textContent = "＋";
    plus.setAttribute("aria-label", item.label + "を1ふやす");
    plus.disabled = locked || total >= TIME_TOTAL;
    plus.addEventListener("click", function () {
      game.points[item.key] += 1;
      renderTimeControls(false);
    });

    row.appendChild(name);
    row.appendChild(minus);
    row.appendChild(count);
    row.appendChild(plus);
    box.appendChild(row);
  }

  // 残りのポイント
  const left = TIME_TOTAL - total;
  const leftEl = document.getElementById("points-left");
  // 「配分できた！」は、のこりの時間の段だけ。年のはじめの配分のままなら、変えてみるようにすすめる
  const atTime = game.uniStep === "time";
  const untouched = JSON.stringify(game.points) === game.yearStartPoints;
  const step = game.uniStep;
  leftEl.hidden = step === "event" || step === "result";
  // 上の帯に入るので短く。くわしい意味は 🧭 とカードの「あと◯ポイント必要」で見せる
  if (!atTime) {
    // カードの段：のこりの時間（バイト・遊び・休み）から、カードに回せるポイント
    const movable = left + ["play", "work", "rest"].reduce(function (s, k) { return s + (game.points[k] || 0); }, 0);
    leftEl.textContent = "のこり ⏱" + movable;
  } else {
    leftEl.textContent = "のこり ⏱" + left + (left === 0 && !untouched ? " ✓" : "");
  }
  leftEl.classList.toggle("done", atTime && left === 0 && !untouched);
  // 決めたあと（ロック中）は、スクロールしても上に残さない（下のメーターに重なるため）
  leftEl.classList.toggle("locked", !!locked);

  // 合計がちょうど10のときだけ決定できる
  document.getElementById("btn-uni-decide").disabled = locked || left !== 0;

  // 行動のカードと、就活の見込みも、今の配分で書きなおす
  renderActionCards(locked);
  renderPreview();
}

// 行動のカードをかく関数
// ・カードの段：手札を1枚ずつ（game.cardIndex の1枚だけ）。バイトの職種・働き方もここ
// どのカードも同じ形：⏱ 使う時間・🎯 効くこと（年収の位置の見込み）・📊 現実の数字（欠けていたら「仮」のわく）
function renderActionCards(locked) {
  const box = document.getElementById("action-cards");
  if (!box) {
    return;
  }
  const c = game.character;
  const age = currentUniversityAge();
  // 手札にないカードの時間・選択は 0 にもどす（決めたあと＝ロック中は変えない）
  if (!locked) {
    const hand = universityHand(c, age);
    for (const card of DATA.studentCards) {
      const key = card.timeKey;
      const isCardKey = CARD_TIME_KEYS.indexOf(key) >= 0 || CARD_FLAG_KEYS.indexOf(key) >= 0;
      if (isCardKey && hand.indexOf(card.id) < 0 && game.points[key]) {
        game.points[key] = 0;
      }
    }
  }
  // バイトが 0 なら「工夫する」も 0 にする（1ポイントが使われたままにならないように）
  if (!locked && !game.points.work && game.points.workLead) {
    game.points.workLead = 0;
  }
  const cards = actionCardOptions(c, age, game.points);
  const nowCenter = previewJobHunting(c, age, game.points).outlook;
  const pct = function (x) { return Math.round(x * 100) + "%"; };
  const left = TIME_TOTAL - pointsTotal();
  // カードに時間を回すとき、のこりの時間から取れるポイント（遊び → バイト → 休み の順に取る）
  const FREE_KEYS = ["play", "work", "rest"];
  const free = FREE_KEYS.reduce(function (s, k) { return s + (game.points[k] || 0); }, 0);

  // のこりの時間から need ポイント回すと、何を失うか（押したときと同じ順：遊び → バイト → 休み）
  // 例：「遊びなら つながり−1」「バイトなら 月−3万円ぶん」「休み−1」
  function lostText(need) {
    const parts = [];
    let rest = need;
    for (const k of FREE_KEYS) {
      const take = Math.min(game.points[k] || 0, rest);
      rest -= take;
      if (take === 0) {
        continue;
      }
      if (k === "play") {
        parts.push("つながり−" + take);
      } else if (k === "work") {
        const lost = partTimeMonthly(c, game.points.work, game.points.workJob) - partTimeMonthly(c, game.points.work - take, game.points.workJob);
        parts.push('バイト <span class="minus">月−' + manText(lost) + "</span>ぶん");
      } else {
        parts.push("休み−" + take + "（疲れやすくなる）");
      }
    }
    return parts.join("・");
  }

  // 選択肢のボタン。lines：[{ cls, html }]（⏱・🎯・そのほかの行）
  function optionButton(label, lines, selected, disabled, onClick) {
    const b = document.createElement("button");
    b.className = "action-option" + (selected ? " selected" : "");
    // 名前の「（…）」は、太字の名前が折りかえさないように下の小さい行へ
    const cut = label.indexOf("（");
    const name = cut > 0 ? label.slice(0, cut) + label.slice(label.lastIndexOf("）") + 1) : label;
    b.innerHTML = "<b>" + escapeHtml(name) + "</b>" + (cut > 0 ? "<small>" + escapeHtml(label.slice(cut, label.lastIndexOf("）") + 1)) + "</small>" : "") + lines.map(function (l) {
      return '<span class="' + l.cls + '">' + l.html + "</span>";
    }).join("");
    b.disabled = locked || disabled;
    b.setAttribute("aria-pressed", selected ? "true" : "false");
    b.addEventListener("click", onClick);
    return b;
  }

  // 🎯 効くこと（短く）：今の見込みとくらべて、選ぶと100人の中で何人ぬくか
  function effectLine(card, o, selected) {
    if (card.type === "life") {
      return { cls: "opt-effect none", html: "位置には効かない" };
    }
    if (!nowCenter || o.center === null || o.center === undefined) {
      return { cls: "opt-effect none kari-box", html: "見込みはまだ出せない" + KARI_BADGE };
    }
    if (selected) {
      return { cls: "opt-effect now", html: "今の選択" };
    }
    const d = (o.center - nowCenter.center) * 100;
    if (Math.abs(d) < 0.05) {
      return { cls: "opt-effect none", html: "位置は同じ" };
    }
    const moved = rankOf(nowCenter.center) - rankOf(o.center);
    // 順位が動かない小さい差は、ことばで出す（デザイン係の指摘）
    if (moved === 0) {
      return { cls: "opt-effect " + (d > 0 ? "plus" : "minus"), html: "ほんの少し" + (d > 0 ? "↑" : "↓") };
    }
    return { cls: "opt-effect " + (d > 0 ? "plus" : "minus"), html: d > 0 ? "↑" + moved + "人ぬく" : "↓" + (-moved) + "人にぬかれる" };
  }

  // 1枚のカードをかく：見出し・現実の数字1つ・選択肢。くわしい説明・出典・バイトの職種は「くわしく」の中
  function drawCard(item) {
    const card = item.card;
    const key = card.timeKey;
    const el = document.createElement("div");
    el.className = "action-card";
    let head = '<p class="action-title">' + iconHtml(card.id, card.icon) + " " + escapeHtml(card.label) +
      " <small>（" + escapeHtml(card.group === CARD_TYPE_LABELS[card.type] ? card.group : card.group + "・" + CARD_TYPE_LABELS[card.type]) + "）</small></p>";
    // 📊 現実：本当のデータ。見える所は1つだけ（出典は「くわしく」に）
    head += card.facts.length === 0 ? '<p class="action-fact kari-box">📊 現実の数字：まだ見つかっていない' + KARI_BADGE + "</p>" :
      '<p class="action-fact">📊 ' + escapeHtml(card.facts[0].text) + "</p>";
    el.innerHTML = head;

    // くわしく：資格の受験料・結果のルール、現実の数字と出典、バイトの職種
    const more = document.createElement("details");
    more.className = "more";
    let moreHtml = "<summary>くわしく（" + (item.jobs ? "職種で月収が変わる・" : "") + "出典" + (card.facts.length > 1 ? "・現実をもっと見る" : "") + "）</summary>";
    if (card.type === "license") {
      moreHtml += '<p class="action-sub">' + (card.id === "toeic" ? escapeHtml(card.result) + "。" : "") + "受験料 <span class=\"minus\">" + manText(licenseFee(card.id)) + "</span>（1回）。" + (item.tries > 0 ? "受けなおし " + (item.tries + 1) + "回目。" : "") +
        "合格で +" + CARD_RULES.license.pass + " だけ（使える仕事：" + escapeHtml(card.jobs.join("・")) + "。業界のしくみができたら効く）" + KARI_BADGE + "</p>";
    } else if (card.result) {
      moreHtml += '<p class="action-sub">' + escapeHtml(card.result) + KARI_BADGE + "</p>";
    }
    moreHtml += card.facts.map(function (f) {
      return '<p class="action-fact">📊 ' + escapeHtml(f.text) + " <small>（" + escapeHtml(f.source) + "）</small></p>";
    }).join("");
    moreHtml += '<p class="action-sub">手札は毎年かわる（授業と、続けているカードはかならず出る）' + KARI_BADGE + "</p>";
    more.innerHTML = moreHtml;

    // バイト：職種は「くわしく」の中で選ぶ。ふだんは平均の職種（2026-12-06 ユーザー：案A）
    if (item.jobs) {
      const noWork = !game.points.work;
      const help = document.createElement("p");
      help.className = "control-help";
      help.textContent = "職種で月収が変わる（選ばなければ平均の職種）。" +
        (noWork ? "月収は1ポイントのとき。" : "月収は今のバイト " + game.points.work + "ポイントのとき。");
      more.appendChild(help);
      const jobRow = document.createElement("div");
      jobRow.className = "action-options";
      // 1ポイントあたりの月収で見せる（時間が 0 でも、職種のちがいがわかるように）
      const pointsForNote = noWork ? 1 : game.points.work;
      for (const j of item.jobs) {
        const selected = (game.points.workJob || null) === j.id;
        const monthly = partTimeMonthly(c, pointsForNote, j.id);
        const note = '<span class="plus-money">月 +' + manText(monthly) + "</span>" + (j.kari ? "（仮）" : "");
        jobRow.appendChild(optionButton(j.label, [{ cls: "opt-note", html: "💰 " + note }], selected, false, function () {
          game.points.workJob = selected ? null : j.id;   // もう一度おすと「平均の職種」にもどる
          renderTimeControls(false);
          // 選んだあとも「くわしく」を開いたままにする
          const d = document.querySelector("#action-cards details.more");
          if (d) { d.open = true; }
        }));
      }
      more.appendChild(jobRow);
    }

    // 選択肢（かける量・やり方）：⏱ 使う時間と 🎯 効くことを1行に
    const row = document.createElement("div");
    row.className = "action-options";
    // バイトをしない年は、働き方（ふつう／工夫する）を出さない（選べないボタンが残らないように）
    const hideOptions = card.id === "work" && !game.points.work;
    for (const o of (hideOptions ? [] : item.options)) {
      const current = game.points[key] || 0;
      const selected = current === o.value;
      const extra = card.id === "money" ? 0 : o.value - current;
      const eff = effectLine(card, o, selected);
      const lines = [{ cls: "opt-line", html: '<span class="opt-time">⏱' + o.points + '</span> <span class="' + eff.cls + '">' + eff.html + "</span>" }];
      if (o.chance !== undefined && o.points > 0) {
        lines.push({ cls: "opt-note pass-rate", html: "合格率 " + percentText(o.chance) + (o.points === 2 && item.tries === 0 ? "（データ）" : "（仮）") });
      }
      // バイト：今の月収（働き方を変えても、バイト代はそのまま）
      if (card.id === "work" && o.points === 0) {
        lines.push({ cls: "opt-note", html: '💰 <span class="plus-money">月+' + manText(partTimeMonthly(c, game.points.work, game.points.workJob)) + "</span>" });
      }
      // お金の管理：選ぶと何が起きるかを金額で
      if (item.moneyEffect && o.id === "save") {
        const m = item.moneyEffect;
        lines.push({ cls: "opt-note", html: "💰 今年の貯金 " + (m.gain > 0 ? '<span class="plus-money">+' + manText(m.gain) + "</span>" : "は変わらない") + KARI_BADGE });
      }
      // 時間が足りないとき：灰色にしないで「のこりから◯ポイント」。押すと、のこりの時間から回す
      const need = selected ? 0 : extra - left;
      if (need > 0) {
        lines.push({ cls: "opt-need", html: need > free ? "⚠️ 時間が足りない（ほかのカードをへらす）" : "⚠️ のこりから" + need + "ポイント（" + lostText(need) + "）" });
      }
      // バイトの「工夫する」は、バイトをしている年だけ。のこりの時間から回しても足りないときは押せない
      const needsWork = card.id === "work" && !game.points.work && o.points > 0;
      row.appendChild(optionButton(o.label + (selected ? " ✓" : ""), lines, selected, needsWork || need > free, function () {
        // 足りない分を、遊び → バイト → 休み の順に、のこりの時間から回す
        let rest = need;
        for (const k of FREE_KEYS) {
          const take = Math.min(game.points[k] || 0, Math.max(0, rest));
          game.points[k] -= take;
          rest -= take;
        }
        game.points[key] = o.value;
        renderTimeControls(false);
      }));
    }
    // ラフの順：現実の数字 → くわしく → 選択肢
    el.appendChild(more);
    el.appendChild(row);
    return el;
  }

  // カードの段：1枚だけ
  const steps = stepCards();
  game.cardIndex = Math.min(game.cardIndex || 0, Math.max(0, steps.length - 1));
  box.innerHTML = "";
  if (steps.length > 0) {
    box.appendChild(drawCard(steps[game.cardIndex]));
  }
  document.getElementById("btn-card-next").textContent = game.cardIndex < steps.length - 1 ? "次のカードへ →" : "のこりの時間へ →";

}

// 「この配分で1年すごす」：1年の家計簿を計算して表示する
function decideUniversityYear() {
  const c = game.character;
  const age = currentUniversityAge();
  const yearIndex = age - UNIVERSITY_START_AGE;

  // この年の配分を記録して、家計簿を計算する（engine.js）
  c.timeByYear[yearIndex] = Object.assign({}, game.points);
  const row = simulateStudentYear(c, age, game.savings, game.uniRows.length);
  game.uniRows.push(row);
  game.savings = row.savings;

  // ボタンをかくして、結果を出す（ロックは「まとめ」の段に切りかえるときにする）
  document.getElementById("btn-uni-decide").hidden = true;

  // この1年のお金（緑＝入る、赤＝出る、黄色＝借りたお金）。0円の項目は出さない
  const moneyItems = [
    { label: c.housing === "alone" ? "仕送り" : "小遣い", amount: row.allowance, kind: "plus" },
    { label: "バイト代", amount: row.partTime, kind: "plus", kari: true },
    { label: "奨学金", amount: row.scholarshipIncome, kind: "loan" },
    { label: "生活費", amount: row.living, kind: "minus" },
    { label: "治療費（病気）", amount: row.medicalCost, kind: "minus", kari: true },
    { label: "サークルの費用", amount: row.clubCost, kind: "minus", kari: true },
    { label: "資格の受験料", amount: row.examCost, kind: "minus" },
  ].filter(function (item) { return item.amount > 0; });
  renderMoney("uni-budget", moneyItems, [
  ].concat(row.moneyCut > 0 ? [["🐷 お金の管理でへらした生活費（上の生活費にふくむ・仮）", manHtml(row.moneyCut)]] : []).concat([
    ["この1年の増減", (row.change >= 0 ? "+" : "") + manHtml(row.change)],
  ]).concat(row.scholarshipIncome > 0 ? [["　借りたお金（奨学金）をのぞくと", (row.change - row.scholarshipIncome >= 0 ? "+" : "") + manHtml(row.change - row.scholarshipIncome)]] : []).concat([
    ["貯金", manHtml(row.savings)],
  ]));

  // メッセージ：現実 → あなたの場合 → できること（engine.js が学年ごとに作る）
  // 簿記2級の合否（受けた年だけ）と、武器の一覧を先に出す
  renderMessages("uni-messages", licenseYearMessages(c, age).concat([weaponMessage(c)], universityYearMessages(c, row, yearIndex)));

  const isLast = game.playIndex === game.timeline.playYears.length - 1;
  renderYearTiles(c, age, row, isLast);

  // 次へボタンの文字
  document.getElementById("btn-uni-next").textContent = isLast ? "就活の結果へ" : "次の年へ";

  setUniStep("result");
}

// 1年のまとめの3つのタイル（順位・貯金・疲れ）と、借りたお金の行・できること1つ（ラフ G）
// 貯金の大きな数字は奨学金をふくむ。その下に「⚠️うち借りたお金」の1行（2026-12-06 ユーザー：案A）
function renderYearTiles(c, age, row, isLast) {
  const outlook = previewJobHunting(c, age, game.points).outlook;
  const rank = outlook ? rankOf(outlook.center) : null;
  const moved = rank !== null && game.yearStartRank !== null ? game.yearStartRank - rank : 0;
  const f = fatiguePreview(c, age, game.points);
  const tile = function (label, big, sub, cls) {
    return '<div class="tile"><small>' + label + '</small><b>' + big + '</b><span class="' + (cls || "") + '">' + sub + "</span></div>";
  };
  let html = "";
  if (rank !== null) {
    html += tile("順位（年のはじめ→今）" + KARI_BADGE, game.yearStartRank + "→" + rank + "番目",
      moved > 0 ? "↑" + moved + "人ぬいた" : (moved < 0 ? "↓" + (-moved) + "人にぬかれた" : "同じ"), moved > 0 ? "plus" : (moved < 0 ? "risk" : ""));
  }
  // 奨学金（借りたお金）をのぞくとマイナスの年は、ふえた分を緑にしない（借りたお金で「良いこと」に見えないように）
  const loanOnly = row.scholarshipIncome > 0 && row.change - row.scholarshipIncome < 0;
  html += tile("貯金", '<span id="tile-savings"></span>', (row.change >= 0 ? "+" : "") + manHtml(row.change), row.change >= 0 && !loanOnly ? "plus" : "");
  // 疲れは、病気・病気のリスク・ふえたときだけ出す（OK のときは出さない。1画面1〜2メッセージ）
  if (row.sick) {
    html += tile("疲れ", "🤒 病気", "休みをふやそう", "risk");
  } else if (f.chance > 0 || f.after > f.before) {
    html += tile("疲れ", f.after + "/" + f.line, f.chance > 0 ? "⚠️ 病気 " + percentText(f.chance) : "ふえた", "risk");
  }
  document.getElementById("uni-tiles").innerHTML = html;

  // この1年で効いたこと：因果の1行を大きい順に2本まで（engine.js の yearChoiceEffects）。高卒など見込みのない人は出さない
  const effects = rank !== null ? yearChoiceEffects(c, age, game.points).slice(0, 2) : [];
  document.getElementById("uni-causes").innerHTML = rank === null ? "" :
    '<p class="cause-title">この1年で効いたこと<small>（「しない・最低限」とくらべて。このペースで続けたら）</small></p>' +
    (effects.length ? effects.map(function (e) { return choiceCauseHtml(e, "しないなら", UNIVERSITY_START_AGE + UNIVERSITY_YEARS - age); }).join("") :
      '<p class="note">年収の見込みを動かす選択は、ありませんでした</p>');
  countUp(document.getElementById("tile-savings"), row.savings);

  // 奨学金（借りたお金）：しまもようの1行と、のぞいたときの増減
  const loan = row.scholarshipIncome;
  document.getElementById("uni-loan-line").innerHTML = loan > 0 ?
    '<p class="loan-line">⚠️ うち借りたお金 +' + manText(loan) + "（あとで返す）</p>" +
    '<p class="loan-sub">奨学金をのぞくと ' + (row.change - loan >= 0 ? "+" : "") + manHtml(row.change - loan) + "</p>" : "";

  // 💡 できること：来年の授業・就活の準備をふやしたら（最後の年は就活なので出さない）
  const tip = isLast ? null : jobHuntTipLive(c, age, game.points);
  document.getElementById("uni-year-tip").innerHTML = tip ?
    '<p class="year-tip">💡 できること：' + escapeHtml(tip.short || tip.text) + (tip.kari ? KARI_BADGE : "") + "</p>" : "";
}

// 「次の年へ」／「就活の結果へ」
function nextAfterUniversityYear() {
  if (game.playIndex < game.timeline.playYears.length - 1) {
    game.playIndex += 1;
    // 次の年は、今年の配分から始める
    openUniversityYear();
  } else {
    openJob();
  }
}


// ---------- 就活の結果 ----------

function openJob() {
  const c = game.character;
  const t = game.timeline;
  const university = educationKey(c.university) === "university";

  // 受け方は自動（engine.js の AUTO_JOB_STRATEGY：上の段に挑戦、だめなら秋・冬に下の段）。結果はシードで決まる
  // ボタンを押すまでは見せない（過去の就活なら、すぐに見せる）
  c.jobStrategy = university ? AUTO_JOB_STRATEGY : null;
  // 比較（行動の点が +◯点だったら）は、結果を決める前の人で計算する（決めたあとは位置が書きこまれるため）
  game.jobBetter = university ? jobHuntAtScores(c) : null;
  game.jobFlow = university ? jobStrategyOutlook(c, c.jobStrategy) : null;
  const before = university ? positionOutlook(c) : null;
  game.jobRankBefore = before ? rankOf(before.center) : null;
  game.job = finishJobHunting(c, game.uniRows, c.seed);

  document.getElementById("job-title").textContent = t.jobHuntIsPast ? "あなたの就活（過去）" : "就活（22歳）";

  // くわしく：行動の点のメーターと、年収の位置の見込み（大卒）／就職先の確率（高卒）
  renderActionMeter("job-meter", "job-score", jobHuntingScore(c).breakdown);
  if (before) {
    renderPositionOutlook("job-chances", before);
  } else {
    renderChanceBar("job-chances", game.job.chances);
  }

  // 4年間の行動が効く流れ：行動の点 → ES → 面接 → 内定（大卒だけ）
  renderJobFlow(false);

  document.getElementById("job-before").hidden = false;
  document.getElementById("job-result").hidden = true;
  document.getElementById("job-day30").hidden = true;
  showScreen("screen-job");
  if (t.jobHuntIsPast) {
    revealJobResult();
  }
}

// 就活の流れをかく関数（大卒だけ）
// 結果の前（revealed が false）：行動の点と、受ける順番（段ごとに ES・面接・両方通る確率）を短く
// 結果のあと：「くわしく」の中に、段ごとに通ったか・落ちたか。見える所には、運の1行と「60歳までの年収」の3行
function renderJobFlow(revealed) {
  const box = document.getElementById("job-strategies");
  const flow = game.jobFlow;
  box.hidden = !flow;
  if (!flow) {
    return;
  }
  const c = game.character;
  const score = jobHuntingScore(c);
  const esScore = jobHuntingScore(c, true);
  const sign = function (x) { return (x > 0 ? "+" : "") + x; };
  const log = revealed && game.job.result && game.job.result.log ? game.job.result.log : [];
  const mark = function (passed) { return passed ? '<b class="pass">✓ 通った</b>' : '<b class="fail">✗ 落ちた</b>'; };
  const howText = "ES：授業と就活の準備の点（" + sign(esScore.score) + "点）で決まる。面接：それに、ゼミ・サークルなどの武器がたされる。上の段から順に受けます" + KARI_BADGE;

  if (!revealed) {
    let html = '<p class="job-score-line">🎯 行動の点 <b>' + sign(score.score) + "</b>（ふつう 0）" + KARI_BADGE +
      (game.jobRankBefore ? "<br>今の見込み：同じ大学の100人の中で <span class=\"nowrap\">上から <b>" + game.jobRankBefore + "番目</b></span>" : "") + "</p>" +
      '<p class="preview-label">受ける順番（上の段から。線が太いほど受かりやすい）</p>' + jobStairsSvg(flow.offers);
    box.innerHTML = html;
    document.getElementById("job-score").insertAdjacentHTML("beforeend", '<br><small>' + howText + "</small>");
    return;
  }

  // 結果のあと：くわしく の中（通った・落ちた）
  const decided = game.job.result;
  let done = '<p class="action-sub">' + howText + '</p><ol class="job-flow">';
  flow.offers.forEach(function (o, i) {
    const name = jobTier(o.tier).label + (o.season === "autumn" ? "（秋・冬にもう一度）" : "（春〜夏）");
    const l = log[i];
    done += '<li><span class="job-flow-name">' + name + "</span>" +
      "ES " + Math.round(o.es * 100) + "%" + (l ? " " + mark(l.es) : "") +
      " → 面接 " + Math.round(o.interview * 100) + "%" + (l && l.es ? " " + mark(l.interview) : "") +
      (l && l.interview ? ' → <b class="pass">内定</b>' : "") + "</li>";
  });
  done += '</ol><p class="job-flow-result">結果：' + escapeHtml(jobResultLabel(decided)) + "</p>";
  document.getElementById("job-flow-done").innerHTML = done;

  // 見える所：運の1行と、60歳までの年収（何もしなかったら／あなた／よく選んだら）
  // 22歳より後に始めた人には、変えられない過去の「もしも」（行動の点の比較）は出さない（2026-12-05 ユーザー）
  const compareBox = document.getElementById("job-compare");
  if (game.timeline.jobHuntIsPast) {
    compareBox.innerHTML = "";
    return;
  }
  const resultRank = rankOf(decided.result === "freeter" ? null : decided.position);
  const down = resultRank > game.jobRankBefore;
  const luck = down ? "今回は運で下へ。" : (resultRank < game.jobRankBefore ? "今回は運で上へ。" : "");
  compareBox.innerHTML = '<p class="job-better">🎲 ' + luck + "平均では行動が効く" + KARI_BADGE +
    (down ? "<br>社会人になってからも、選択で上げられます" : "") + "</p>" +
    '<details class="more"><summary>くわしく：60歳までの年収（何もしなかったら／あなた／よく選んだら）</summary>' + compareListHtml(game.jobBetter) + "</details>";
}

// 就活の3つの段の図（SVG）：段ごとに ES → 面接 → 内定 の門。線の太さ＝その段で受かる%
// 上の段ほど高く・右にある階段。「結果を見る」のあと、jobStairsPlay が門を1つずつ通る
const STAIRS_LEVEL = { top: 2, mid: 1, low: 0 };
function jobStairsSvg(offers) {
  const W = 360;
  const ROW = 62;
  const pct = function (x) { return Math.round(x * 100); };
  let body = "";
  let label = "";
  offers.forEach(function (o, i) {
    const tier = jobTier(o.tier);
    const x0 = 4 + STAIRS_LEVEL[o.tier] * 60;   // 上の段ほど右へ
    const y = i * ROW;
    const span = W - 30 - x0;
    const xEs = x0 + span * 0.3;
    const xIv = x0 + span * 0.62;
    const total = o.es * o.interview;
    const name = (i + 1) + ". " + tier.label + (o.season === "autumn" ? "（秋・冬）" : "");
    label += name + "：ES " + pct(o.es) + "%・面接 " + pct(o.interview) + "%・受かる " + pct(total) + "%。";
    body += '<g class="stair" data-i="' + i + '">' +
      // 段（うすい青のブロック）と、段の上の線
      '<rect x="' + x0 + '" y="' + (y + 44) + '" width="' + (W - x0) + '" height="16" rx="3" fill="#e8eff8"/>' +
      // 次の段へ（上の段の左の、あいている所）
      (i < offers.length - 1 ? '<text x="' + (4 + STAIRS_LEVEL[offers[i + 1].tier] * 60) + '" y="' + (y + 58) + '" class="st-down">落ちたら ↓</text>' : "") +
      // 段の名前と、大卒の中のはば（図に入るように「大卒の中で」「の年収」は省く）
      '<text x="' + x0 + '" y="' + (y + 13) + '" class="st-name">' + escapeHtml(name) + ' <tspan class="st-note">' + escapeHtml(tier.note.replace("大卒の中で ", "").replace("の年収", "")) + "</tspan></text>" +
      '<text x="' + W + '" y="' + (y + 13) + '" text-anchor="end" class="st-total">受かる ' + pct(total) + "%</text>" +
      // 通る道：太いほど受かりやすい
      '<line class="st-road" x1="' + (x0 + 6) + '" y1="' + (y + 38) + '" x2="' + (W - 22) + '" y2="' + (y + 38) + '" stroke-width="' + (2 + total * 10).toFixed(1) + '"/>' +
      // 門（ES・面接）と 内定の旗
      '<g class="st-gate st-es"><path d="M' + (xEs - 8) + " " + (y + 44) + "v-20h16v20" + '"/><text x="' + xEs + '" y="' + (y + 56) + '" text-anchor="middle">ES ' + pct(o.es) + "%</text></g>" +
      '<g class="st-gate st-iv"><path d="M' + (xIv - 8) + " " + (y + 44) + "v-20h16v20" + '"/><text x="' + xIv + '" y="' + (y + 56) + '" text-anchor="middle">面接 ' + pct(o.interview) + "%</text></g>" +
      '<g class="st-flag"><path d="M' + (W - 14) + " " + (y + 44) + "v-24l10 5-10 5" + '"/><text x="' + (W - 12) + '" y="' + (y + 56) + '" text-anchor="middle">内定</text></g>' +
      // あなた（門を通るときに動く人形）
      '<use class="st-me" href="#i-person" x="' + (x0 + 2) + '" y="' + (y + 22) + '" width="16" height="16" data-es="' + (xEs - x0 - 10).toFixed(0) +
        '" data-iv="' + (xIv - x0 - 10).toFixed(0) + '" data-flag="' + (W - 34 - x0) + '"/>' +
      "</g>";
  });
  return '<svg class="job-stairs" viewBox="0 0 ' + W + " " + (offers.length * ROW) + '" role="img" aria-label="' + escapeHtml(label) + '">' + body + "</svg>";
}

// 「結果を見る」：段の図で、上の段から ES → 面接 を1つずつ通る（通った＝緑・落ちた＝オレンジ）。終わったら done を呼ぶ
// 動きを減らす設定では、すぐ done
function jobStairsPlay(log, done) {
  const svg = document.querySelector("#job-strategies .job-stairs");
  if (!svg || prefersReducedMotion()) {
    done();
    return;
  }
  const steps = [];
  log.forEach(function (l, i) {
    const g = svg.querySelector('.stair[data-i="' + i + '"]');
    const me = g.querySelector(".st-me");
    // 人形を門の前まで動かす（SVG の中なので px ＝ 図の中の長さ）
    const walk = function (key) { me.style.transform = "translateX(" + me.dataset[key] + "px)"; };
    // 門の色だけでなく、文字でも通った（✓）・落ちた（✗）を出す
    const judge = function (sel, ok) { const el = g.querySelector(sel); el.classList.add(ok ? "ok" : "ng"); el.querySelector("text").textContent = (ok ? "✓ " : "✗ ") + el.querySelector("text").textContent; };
    steps.push(function () { g.classList.add("now"); });
    steps.push(function () { walk("es"); judge(".st-es", l.es); });
    if (l.es) {
      steps.push(function () { walk("iv"); judge(".st-iv", l.interview); });
    }
    if (l.interview) {
      steps.push(function () { walk("flag"); judge(".st-flag", true); });
    } else {
      steps.push(function () {});   // 落ちたら、次の段へ行く前にひと呼吸
    }
  });
  let k = 0;
  (function next() {
    if (k < steps.length) {
      steps[k++]();
      setTimeout(next, 450);
    } else {
      setTimeout(done, 500);
    }
  })();
}

// 60歳までの年収（同じ4年間を何回もやったときの平均）の3行：何もしなかったら／あなた／よく選んだら（ラフ I）
function compareListHtml(rows) {
  const names = { nothing: "何もしなかったら", you: "あなた", well: "よく選んだら" };
  const mine = rows.find(function (r) { return r.key === "you"; }).outlook.lifetime;
  return '<p class="preview-label">60歳までの年収（平均）' + KARI_BADGE + '</p><table class="job-compare compact">' +
    rows.map(function (r) {
      const d = r.outlook.lifetime - mine;
      const diff = r.key === "you" ? "" : '<span class="' + (d >= 0 ? "plus" : "risk") + '">' + (d >= 0 ? "+" : "−") + manText(Math.abs(d)) + "</span>";
      return "<tr" + (r.key === "you" ? ' class="you"' : "") + "><td>" + names[r.key] + "</td><td>" + manText(r.outlook.lifetime) + "</td><td>" + diff + "</td></tr>";
    }).join("") + "</table>";
}

// ⑤ 30歳のある1日：入る（緑）→ 出る（赤。奨学金は「借りたお金」の色）→ のこる、の順
function renderDayAt30(c) {
  const d = dayAt30(c);
  const region = OPTIONS.region.find(function (o) { return o.value === c.region; });
  const regionName = region && region.value !== "national" ? region.label : "全国平均";
  const rentData = DATA.rent.byPrefecture[c.region] || DATA.rent.byPrefecture.national;
  const real = DATA.livingCost.singleUnder34;
  document.getElementById("day30-cond").textContent = "ひとりぐらし・賃貸・" + regionName +
    "・今のお金の価値（結婚・家で変わる）";
  function row(cls, icon, label, amount, sub) {
    return '<div class="money-row ' + cls + '"><div class="money-top"><span class="money-label">' + icon + " " + label +
      '</span><span class="money-amount">' + amount + "</span></div>" + (sub ? '<small class="factor-note">' + sub + "</small>" : "") + "</div>";
  }
  // 行動で変わるのは手取り（2026-12-05 ユーザー：案A）。のこりは k（SAVING_SHARE_SCALE）で差が小さくなるので、手取りの差を別の行で見せる
  // 22歳より後に始めた人には出さない（行動の点の、変えられない過去のもしもになるため）
  const gap = game.timeline.jobHuntIsPast ? null : dayAt30Gap(c);
  let gapRow = "";
  if (gap !== null && gap >= 1000) {
    gapRow = row("plus", "📈", "何もしなかった人より", "月+" + manText(gap) + KARI_BADGE,
      "生活費を上げなければ、この差がのこる（運をのぞいた見込みどうし）");
  } else if (gap !== null && gap <= -1000) {
    gapRow = row("", "📈", "何もしなかった人より", "月−" + manText(-gap) + KARI_BADGE,
      "大学での行動の点を上げると、手取りが上がる。生活費を上げなければ、その差がのこる");
  } else if (gap !== null) {
    gapRow = row("", "📈", "何もしなかった人と、手取りは同じくらい", "",
      "大学での行動の点を上げると、手取りが上がる。生活費を上げなければ、その差がのこる");
  }
  let html = row("plus", "💴", "給料が入る（手取り）", "+" + manText(d.takeHome),
      "額面 月" + manText(d.gross) + "から、税金・社会保険 −" + manText(d.gross - d.takeHome) + "（手取り率：" + escapeHtml(DATA.takeHomeRate.source) + "）") +
    row("minus", "🏠", "家賃", "−" + manText(d.rent), regionName + "のワンルームの平均（" + escapeHtml(rentData.source) + "）") +
    row("minus", "🛒", "生活費（家賃のほか）", "−" + manText(d.living),
      "現実：ひとりぐらし・34歳以下の平均 月" + manText(real.value) + "（家賃をふくむ）" +
      '<details class="more"><summary>くわしく</summary>収入が多いほど多く使う、として計算。家賃や返済が多い人は、ほかをおさえる（使わなかった分の' +
      percentText(SAVING_SHARE_SCALE) + "だけが貯金にのこる・仮）。出典：" + escapeHtml(real.source) + "</details>");
  if (d.repayment > 0) {
    html += row("loan striped", "⚠️", "奨学金の返済（借りたお金）", "−" + manText(d.repayment));
  }
  // 1,000円より小さいのこりは 0 とみなす（「−0万円」と出さない）
  const left = Math.abs(d.left) < 1000 ? 0 : d.left;
  html += '<div class="money-total"><span>🐷 のこり（貯金）</span><b' + (left > 0 ? ' class="plus"' : "") + ">" + manHtml(left) + "</b></div>";
  if (left > 0) {
    html += '<small class="factor-note">1年で 約' + manText(Math.round(left * 12 / 10000) * 10000) +
      "。💡 できること：給料日に、まず決まった額を別の口座へ（先取り貯金）。のこりで暮らすと、貯金がたまりやすい</small>";
  } else {
    html += '<small class="factor-note">毎月の のこりが' + (left < 0 ? " " + manText(-left) + " たりない" : "ほとんどない") +
      "。💡 できること：家賃の安い部屋をえらぶ、奨学金の返し方（減額・猶予の制度）を調べる、資格や転職で手取りを上げる道を考える</small>";
  }
  html += gapRow;   // のこりの説明のあと（入る → 出る → のこる の流れを切らない）
  document.getElementById("day30-list").innerHTML = day30BandSvg(d.takeHome, [
    { cls: "rent", label: "家賃", yen: d.rent },
    { cls: "living", label: "生活費", yen: d.living },
    { cls: "loan", label: "返済", yen: d.repayment },
  ], left) + html;
}

// 30歳の1日の帯の図（SVG）：手取りの帯を、家賃・生活費・返済（赤）と のこり（緑）に分ける。左から順にのびる
// のこりがマイナスなら、帯の右にはみ出した分を「たりない」で見せる
function day30BandSvg(takeHome, outs, left) {
  const W = 360;
  const spent = outs.reduce(function (a, o) { return a + o.yen; }, 0);
  const scale = (W - 4) / Math.max(takeHome, spent);
  let x = 2;
  let body = '<rect class="b-pay" x="2" y="4" width="' + (takeHome * scale).toFixed(1) + '" height="8" rx="2"/>' +
    '<text x="2" y="24" class="b-txt">手取り ' + manText(takeHome) + "</text>";
  let i = 0;
  outs.concat(left > 0 ? [{ cls: "left", label: "のこり", yen: left }] : []).forEach(function (o) {
    if (o.yen <= 0) {
      return;
    }
    const w = o.yen * scale;
    body += '<g class="b-seg ' + o.cls + '" style="animation-delay:' + (i++ * 0.35) + 's">' +
      '<rect x="' + x.toFixed(1) + '" y="30" width="' + Math.max(w - 1, 1).toFixed(1) + '" height="18" rx="2"/>' +
      (w > 38 ? '<text x="' + (x + w / 2).toFixed(1) + '" y="43" text-anchor="middle">' + o.label + "</text>" : "") + "</g>";
    x += w;
  });
  if (left < 0) {
    body += '<text x="' + W + '" y="24" text-anchor="end" class="b-short">' + manText(-left) + " たりない</text>";
  }
  const label = "手取り " + manText(takeHome) + " のうち、" + outs.filter(function (o) { return o.yen > 0; }).map(function (o) { return o.label + " " + manText(o.yen); }).join("・") +
    (left > 0 ? "、のこり " + manText(left) : left < 0 ? "、" + manText(-left) + " たりない" : "");
  return '<svg class="day30-band" viewBox="0 0 ' + W + ' 52" role="img" aria-label="' + escapeHtml(label) + '">' + body + "</svg>";
}

// 大学の最初の年の初めの貯金（「このまま」の人生も、ここから計算する）
function uniStartSavings() {
  const first = game.uniRows[0];
  return first ? first.savings - first.change : game.character.savings;
}

// 就活の結果に「入力した過ごし方のままなら 上から◯番目 → あなたは◯番目」の1行（同じ運で計算）
function renderKeepLine(c) {
  const line = document.getElementById("job-keep-line");
  const keep = game.timeline.jobHuntIsPast ? null : keepLife(c, uniStartSavings(), true);
  line.hidden = !keep;
  if (!keep) {
    return;
  }
  const rankText = function (ch) {
    return ch.employment === "freeter" ? "フリーター" : "上から " + rankOf(ch.wagePosition) + "番目";
  };
  line.innerHTML = "入力した過ごし方のままなら <b>" + rankText(keep.character) + "</b> → あなたは <b>" + rankText(c) + "</b>" +
    '<small>（同じ大学の100人の中で・同じ運。くわしくは60歳で）</small>';
}

// 「結果を見る」
function revealJobResult() {
  const job = game.job;
  // 結果の前の部分（行動の点・受ける順番）はしまって、結果を1画面に
  document.getElementById("job-before").hidden = true;
  if (!game.timeline.jobHuntIsPast) {
    document.getElementById("job-title").textContent = "就活の結果";
  }
  renderJobFlow(true);
  document.getElementById("job-result-name").textContent = jobResultLabel(job.result);
  document.getElementById("job-result-name").classList.toggle("freeter", !!job.result && job.result.result === "freeter");
  // 就職からは大卒全体の位置が大きな字。同じ大学の100人の順位は小さく添える（2026-12-04 にユーザーが決めた）
  const placed = job.result && job.result.result === "regular";
  // 見込み → 結果 を100人のますで見せる（22歳より後に始めた人は、見込みの画面を通っていないので出さない）
  const showExpect = !!game.jobRankBefore && !game.timeline.jobHuntIsPast;
  document.getElementById("job-result-rank").textContent = placed ? "同じ大学の100人で 上から" + rankOf(job.result.position) + "番目" +
    (showExpect ? "（点線＝見込み" + game.jobRankBefore + "番目）" : "") : (showExpect ? "点線＝見込み 上から " + game.jobRankBefore + "番目" : "");
  // 22歳より後に始めた人（就活は振り返り）：決まった位置と、行動の点からの見込みのちがいを説明する
  if (placed && game.timeline.jobHuntIsPast) {
    const before = positionOutlook(game.character);
    if (before) {
      const pct = function (x) { return Math.round(x * 100); };
      document.getElementById("job-result-rank").textContent += "。行動の点からの見込みは 下から " + pct(before.center) + "%（運で " +
        pct(before.low) + "〜" + pct(before.high) + "%）。実際の位置は、内定が出た段と運で決まった（仮）";
    }
  }
  // 大卒：決まった位置で、年収の見込みをかきなおす
  const c = game.character;
  const decided = positionOutlook(c, c.employment === "freeter" ? undefined : c.wagePosition);
  if (decided) {
    // 100人のます（小さい形）は見える所に、年収の表・出典は「くわしく」に
    renderPositionOutlook("job-hundred", decided, c.employment === "freeter", "job-outlook-more", showExpect ? game.jobRankBefore : null);
  } else {
    document.getElementById("job-hundred").innerHTML = "";
    document.getElementById("job-outlook-more").innerHTML = "";
  }

  // 因果の1行（武器の名前から・2026-12-07 ユーザー）：[🔬 ゼミ・卒論 ＋ 🎾 サークル] → [行動の点 +8] → [上の段 ES ✓ 面接 ✓] → [上から◯番目]
  // 60歳までの年収は「くわしく」の表（平均）で見せる。ここに運の入った年収を出すと、表の平均と2つの数字になってまぎらわしいため
  if (showExpect && job.result) {
    const score = jobHuntingScore(c).score;
    const top = actionBreakdown(c).top.map(function (w) {
      const card = DATA.studentCards.find(function (k) { return k.id === w.id; });
      return (card ? card.icon + " " : "") + w.label;
    });
    const log = job.result.log || [];
    const won = log.findIndex(function (l) { return l.interview; });
    const offers = game.jobFlow ? game.jobFlow.offers : [];
    const rankNow = placed ? rankOf(job.result.position) : null;
    document.getElementById("job-cause").innerHTML = causeLineHtml([
      { text: top.length ? top.join(" ＋ ") : "📚 授業 ＋ 📝 就活の準備" },
      { text: "行動の点 " + (score >= 0 ? "+" : "−") + Math.abs(score), cls: score > 0 ? "plus" : (score < 0 ? "risk" : "") },
      won >= 0 && offers[won] ? { text: jobTier(offers[won].tier).label + " ES ✓ 面接 ✓", cls: "plus" } : { text: "どの段も ✗ → 非正規", cls: "risk" },
      placed ? { text: "上から " + rankNow + "番目（見込み " + game.jobRankBefore + "番目・🎲運）", cls: rankNow <= game.jobRankBefore ? "plus" : "risk" } : { text: "非正規の年収", cls: "risk" },
    ], true);
  } else {
    document.getElementById("job-cause").innerHTML = "";
  }

  renderKeepLine(c);
  renderDayAt30(c);
  renderMessages("job-impact", jobStageMessages(game.character, job.result).concat(job.impact));

  // 大学生活のまとめ ＋ 就活の現実（「結果：〇〇」の文は上に大きく出しているので、のぞく）
  const jobFacts = job.jobMessages.filter(function (m) {
    return m.text.indexOf("結果：") !== 0;
  });
  // 順番を「現実 → あなたの場合 → できること」にならべかえる（CLAUDE.md 1-1）
  const kindOrder = { fact: 0, you: 1, action: 2 };
  let all = job.summary.concat(jobFacts, job.graduation);
  // 22歳より後に始めた人：「〜していたら」（できること）は変えられない過去なので出さない（2026-12-05 ユーザー）
  if (game.timeline.jobHuntIsPast) {
    all = all.filter(function (m) { return m.kind !== "action"; });
  }
  // つながり（友だち・満足度）のまとめ（大学に行った人だけ）
  if (isUniversityYear(game.character, UNIVERSITY_START_AGE)) {
    all.push(connectionMessage(game.character));
  }
  all.sort(function (a, b) {
    return (kindOrder[a.kind] ?? 1) - (kindOrder[b.kind] ?? 1);
  });
  renderMessages("job-summary", all);

  document.getElementById("job-result").hidden = false;
  updateScreenGuide("screen-job");
  window.scrollTo(0, 0);
}


// ---------- 社会人（1年ずつ進む。イベントの年齢で止まる） ----------

function openWork() {
  const c = game.character;
  const t = game.timeline;

  // ライフイベントの選択は、ここから毎回あたらしく始める
  c.life = emptyLife();
  game.workRows = [];
  game.workAge = t.workFrom;          // 次に計算する年齢
  game.workSavings = game.savings;    // 今の貯金
  game.answeredEvents = [];           // この年齢で、もう答えたイベント
  game.chapterNo = 1;                 // 今の章（5年ごと）
  game.chapterEnd = chapterEndFor(t.workFrom);
  game.chapterFrom = 0;               // この章の最初の行（workRows の番号）
  document.getElementById("chapter-card").hidden = true;
  document.getElementById("work-progress").hidden = false;
  // 章でしまった絵と説明を出しなおす（もう一度遊ぶとき）
  document.querySelector("#screen-work .hero").hidden = false;
  document.getElementById("work-subtitle").hidden = false;

  let job;
  if (c.employment === "freeter") {
    job = "フリーター";
  } else if (c.company) {
    job = jobResultLabel(c.company);
  } else {
    job = "会社員（会社の規模は平均）";
  }
  document.getElementById("work-title").textContent = "社会人（" + t.workFrom + "〜" + LAST_WORK_AGE + "歳）";
  document.getElementById("work-subtitle").textContent = "5年ごとに進みます。結婚・家では止まって選びます（" + job + "・経済 " + SCENARIO_LABELS[c.scenario] + "）";

  document.getElementById("work-done").hidden = true;
  document.getElementById("life-event").hidden = true;
  document.getElementById("btn-work-skip").hidden = false;
  showScreen("screen-work");

  drawWorkChart();
  runWork(prefersReducedMotion());
}

// 動きを減らす設定になっているか
function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

// ---------- アニメの部品（ライブラリなし。動きを減らす設定の人には、すぐ最後の形） ----------
// 棒・線・段の動きは style.css（@keyframes）。動きを減らす設定では、style.css の media で止める

// 金額をカウントアップする（0 → yen を 0.8秒で）。format：金額 → HTML（なければ manHtml）
const COUNT_UP_MS = 800;
function countUp(el, yen, format) {
  const fmt = format || manHtml;
  if (prefersReducedMotion()) {
    el.innerHTML = fmt(yen);
    return;
  }
  const start = performance.now();
  function tick(now) {
    const p = Math.min(1, (now - start) / COUNT_UP_MS);
    const eased = 1 - Math.pow(1 - p, 3);   // さいごはゆっくり止まる
    el.innerHTML = fmt(p < 1 ? Math.round(yen * eased / 10000) * 10000 : yen);
    if (p < 1) {
      requestAnimationFrame(tick);
    }
  }
  requestAnimationFrame(tick);
}

// 貯金の棒（1年1本）。プラスは緑で上へ、マイナスは赤で下へのびる
// marks：出来事のある年の印（savingsMarkers）。その年の棒の下に アイコン と その年の貯金の増減 を出す（2026-12-07 ユーザー）
function savingsBarsHtml(rows, marks) {
  const max = Math.max(1, ...rows.map(function (r) { return Math.abs(r.savings); }));
  const hasMinus = rows.some(function (r) { return r.savings < 0; });
  const markAt = function (age) {
    const ms = (marks || []).filter(function (m) { return m.age === age; });
    return ms.length ? '<small class="sb-mark ' + (rows.find(function (r) { return r.age === age; }).change < 0 ? "minus" : "plus") + '">' +
      ms.map(function (m) { return m.icon; }).join("") + "<br>この年 " + signedManText(rows.find(function (r) { return r.age === age; }).change) + "</small>" : "";
  };
  return '<div class="sb-wrap' + (hasMinus ? " has-minus" : "") + '">' + rows.map(function (r, i) {
    const h = Math.max(2, Math.round(Math.abs(r.savings) / max * 100));
    const minus = r.savings < 0;
    return '<div class="sb-col" title="' + r.age + "歳：" + manText(r.savings) + '">' +
      '<div class="sb-up">' + (minus ? "" : '<div class="sb-fill" style="height:' + h + "%;animation-delay:" + (i * 60) + 'ms"></div>') + "</div>" +
      '<div class="sb-down">' + (minus ? '<div class="sb-fill minus" style="height:' + h + "%;animation-delay:" + (i * 60) + 'ms"></div>' : "") + "</div>" +
      '<small class="sb-age">' + r.age + "</small>" + markAt(r.age) + "</div>";
  }).join("") + "</div>";
}

// お金の流れ（ウォーターフォール）。engine.js の cashFlowSteps。上から順に段が出る。いちばん大きい出費に印
function waterfallHtml(steps) {
  // 横の目もり：0 と手取り、と、とちゅうの いちばん低いところ
  let run = 0;
  let low = 0;
  let high = 0;
  for (const st of steps) {
    if (st.kind === "left") {
      continue;
    }
    run += st.amount;
    low = Math.min(low, run);
    high = Math.max(high, run);
  }
  const span = Math.max(1, high - low);
  const pos = function (yen) { return (yen - low) / span * 100; };
  run = 0;
  return '<div class="waterfall">' + steps.map(function (st, i) {
    let from;
    let to;
    if (st.kind === "left") {
      from = Math.min(0, st.amount);
      to = Math.max(0, st.amount);
    } else {
      from = Math.min(run, run + st.amount);
      to = Math.max(run, run + st.amount);
      run += st.amount;
    }
    const cls = st.kind === "left" ? (st.amount < 0 ? "left minus" : "left") : st.kind;
    const sign = st.amount > 0 ? "+" : "";
    return '<div class="wf-row ' + cls + (st.largest ? " largest" : "") + '" style="animation-delay:' + (i * 150) + 'ms">' +
      '<div class="wf-top"><span class="wf-label">' + (st.largest ? "▶ " : "") + escapeHtml(st.label) +
      (st.largest ? ' <b class="wf-badge">いちばん大きい</b>' : "") + '</span><span class="wf-amount">' + sign + manHtml(st.amount) + "</span></div>" +
      '<div class="wf-track"><div class="wf-bar" style="left:' + pos(from).toFixed(1) + "%;width:" + Math.max(0.5, pos(to) - pos(from)).toFixed(1) + '%"></div></div></div>';
  }).join("") + "</div>";
}

// 2本の線（このまま・あなた）＋ うすい点線（よく選んだら）：年齢ごとの年収（額面・今の水準）。大学（18歳）の1点から分かれて開いていく
function twoLinesSvg(keepRows, myRows, growRows) {
  const W = 320;
  const H = 170;
  const pad = { l: 34, r: 72, t: 10, b: 22 };
  const fromAge = UNIVERSITY_START_AGE;
  const toAge = LAST_WORK_AGE;
  const yen = function (r) { return r.grossToday || 0; };
  const max = Math.max(1, ...keepRows.concat(myRows, growRows).map(yen));
  const x = function (age) { return pad.l + (age - fromAge) / (toAge - fromAge) * (W - pad.l - pad.r); };
  const y = function (v) { return H - pad.b - v / max * (H - pad.t - pad.b); };
  const line = function (rows) {
    return [[fromAge, 0]].concat(rows.map(function (r) { return [r.age, yen(r)]; }))
      .map(function (p) { return x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1); }).join(" ");
  };
  const lastY = function (rows) { return y(yen(rows[rows.length - 1])); };
  // 名前が重ならないように、上から順に 12px 以上はなす
  const names = [["keep", "このまま", keepRows], ["mine", "あなた", myRows], ["grow", "よく選んだら", growRows]]
    .map(function (n) { return { cls: n[0], text: n[1], y: lastY(n[2]) }; })
    .sort(function (a, b) { return a.y - b.y; });
  for (let i = 1; i < names.length; i++) {
    names[i].y = Math.max(names[i].y, names[i - 1].y + 12);
  }
  const ticks = [fromAge, 22, 40, 60].map(function (a) {
    return '<text class="tl-tick" x="' + x(Math.min(a, toAge)).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + a + (a === 60 ? "歳" : "") + "</text>";
  }).join("");
  return '<svg class="two-lines" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="年齢ごとの年収：このまま と あなた">' +
    '<text class="tl-tick" x="2" y="' + (pad.t + 8) + '">' + manText(Math.round(max / 100000) * 100000) + "</text>" +
    '<line class="tl-axis" x1="' + pad.l + '" y1="' + (H - pad.b) + '" x2="' + (W - pad.r) + '" y2="' + (H - pad.b) + '"></line>' +
    '<polyline class="tl-grow" points="' + line(growRows) + '"></polyline>' +
    '<polyline class="tl-line keep" pathLength="1" points="' + line(keepRows) + '"></polyline>' +
    '<polyline class="tl-line mine" pathLength="1" points="' + line(myRows) + '"></polyline>' +
    names.map(function (n) {
      return '<text class="tl-name ' + n.cls + '" x="' + (W - pad.r + 4) + '" y="' + (n.y + 4).toFixed(1) + '">' + n.text + "</text>";
    }).join("") + ticks + "</svg>";
}

// 大学の年と社会人の年を、いっしょにグラフにする（横の軸は60歳まで）
function drawWorkChart() {
  game.chartRows = game.uniRows.concat(game.workRows);
  drawSavingsChart(game.chartRows, game.chartRows.length, LAST_WORK_AGE);
}

// まだ答えていない、この年齢のイベントのリスト
// （1つ答えるたびに作りなおす。結婚したあとの家のメッセージなどが、新しい状態になるように）
function pendingLifeEvents() {
  // 結婚・子ども・家 ＋ 確率で起きるイベント（失業など）
  const events = lifeEventsAt(game.character, game.workAge, game.workSavings)
    .concat(pendingGameEvents(game.character, game.workAge, "work"));
  return events.filter(function (e) {
    return game.answeredEvents.indexOf(e.id) === -1;
  });
}

// 1年すすめる関数
// 返す値："year"（1年すすんだ）／"event"（イベントで止まった）／"end"（60歳になった）
function stepWorkYear() {
  const c = game.character;
  const age = game.workAge;
  // 章のおわり（5年ごと。60歳の手前の章のおわりもここ）
  if (age > game.chapterEnd) {
    return "chapter";
  }
  if (age > LAST_WORK_AGE) {
    return "end";
  }
  // その年のイベントを先に聞く（選んだ結果を、その年の家計簿に入れるため）
  const events = pendingLifeEvents();
  if (events.length > 0) {
    showLifeEvent(events[0]);
    return "event";
  }
  const row = simulateYear(c, age, game.workSavings, age - game.timeline.workFrom);
  game.workRows.push(row);
  game.workSavings = row.savings;
  game.workAge = age + 1;
  game.answeredEvents = [];
  return "year";
}

// 年を進める関数
// fast が true なら、アニメーションなしで、次のイベント（か60歳）まで一気に進む
function runWork(fast) {
  stopWorkAnimation();
  if (fast) {
    let result = "year";
    while (result === "year") {
      result = stepWorkYear();
    }
    drawWorkChart();
    afterWorkSteps(result);
    return;
  }
  workTimer = setInterval(function () {
    const result = stepWorkYear();
    drawWorkChart();
    if (result !== "year") {
      stopWorkAnimation();
      afterWorkSteps(result);
    }
  }, WORK_STEP_MS);
}

// 年を進めて止まったあと：章のおわりなら章のカード、60歳なら表
function afterWorkSteps(result) {
  if (result === "chapter") {
    showChapter();
  } else if (result === "end") {
    finishWork();
  }
}

// 章のおわりの年齢（はたらきはじめ〜24・25〜29・…・55〜59）
function chapterEndFor(age) {
  return Math.min(LAST_WORK_AGE, age < 25 ? 24 : Math.floor(age / 5) * 5 + 4);
}

// 章のおわり：その5年の貯金の棒と、いちばん大きい出来事1枚＋因果の1行。のこりの出来事は「くわしく」（2026-12-07 ユーザー）
function showChapter() {
  const c = game.character;
  const rows = game.workRows.slice(game.chapterFrom);
  const cards = [];
  for (let i = game.chapterFrom; i < game.workRows.length; i++) {
    cards.push.apply(cards, yearHappenings(game.workRows, i, c).map(function (h) { return Object.assign({ row: game.workRows[i] }, h); }));
  }
  // お金の動きがいちばん大きい出来事を1枚目に（同じなら年の順のまま）
  game.chapterCards = cards.slice().sort(function (a, b) { return Math.abs(b.amount) - Math.abs(a.amount); });
  // 2章目からは、上の説明と絵をしまう（伝えたいことを上に）
  document.querySelector("#screen-work .hero").hidden = game.chapterNo > 1;
  document.getElementById("work-subtitle").hidden = game.chapterNo > 1;
  document.getElementById("chapter-title").textContent = "第" + game.chapterNo + "章 " + rows[0].age + "〜" + rows[rows.length - 1].age + "歳";
  document.getElementById("chapter-bars").innerHTML = savingsBarsHtml(rows, savingsMarkers(rows, c, rows.length));
  const before = rows[0].savings - rows[0].change;
  const change = rows[rows.length - 1].savings - before;
  document.getElementById("chapter-change").innerHTML = "この章で 貯金 " + (change >= 0 ? '<span class="plus">+' + manText(change) + "</span>" : manHtml(change)) +
    "（" + rows[rows.length - 1].age + "歳の終わりに " + manHtml(rows[rows.length - 1].savings) + "）";
  document.getElementById("work-progress").hidden = true;
  document.getElementById("chapter-card").hidden = false;
  renderChapterCard();
  window.scrollTo(0, 0);
}

// 出来事カードの大きな数字が、何のお金か（engine.js の yearHappenings の amount）
const HAPPENING_AMOUNT_LABELS = {
  job: "1年の手取り（自分）", marriage: "結婚費用", birth: "出産の費用", house: "家の頭金",
  layoff: "失業手当", care: "介護の費用（1年）", negative: "この1年の貯金の増減", recovered: "この1年の貯金の増減",
};

// 出来事の因果の1行：[💍 29歳 結婚した] → [結婚費用 −454万] → [貯金 174万→−258万]
// 貯金がマイナスになった年は、最初の箱を原因（ふだんの年とちがう出費のいちばん大きいもの。engine.js の savingsGroups）にする
// main：カードの大きな数字で同じお金を出しているときは、お金の箱をはぶく（同じ数字を2回出さない）
function happeningCauseHtml(h, main) {
  const r = h.row;
  const yen = function (x) { return (x < 0 ? "−" : "") + manText(Math.abs(x)); };
  const savings = { text: "貯金 " + yen(r.savings - r.change) + "→" + yen(r.savings), cls: r.change >= 0 ? "plus" : "minus" };
  if (h.kind === "negative") {
    const cause = savingsGroups([r]).causes[0];
    return causeLineHtml([
      { text: cause ? cause.icon + " " + r.age + "歳 " + cause.label + " −" + manText(cause.amount) : "🛒 " + r.age + "歳 生活費が手取りより多い" },
      { text: "この1年 " + signedManText(r.change), cls: "minus" }, savings]);
  }
  const income = h.kind === "job" || h.kind === "layoff";
  const money = { text: HAPPENING_AMOUNT_LABELS[h.kind] + " " + (income ? manText(roundMan(h.amount)) : signedManText(h.amount)), cls: income || h.amount > 0 ? "plus" : "minus" };
  return causeLineHtml([{ text: h.icon + " " + h.title }, money, savings]);
}

// いちばん大きい出来事カードを1枚だけ大きく出す（なければ「大きな出来事なし」）。のこりは因果の1行にして「くわしく」へ
function renderChapterCard() {
  const box = document.getElementById("chapter-happening");
  const cards = game.chapterCards;
  const h = cards[0];
  document.getElementById("btn-chapter-next").textContent = game.workAge > LAST_WORK_AGE ? "60歳のまとめへ →" : "次の章へ →";
  if (!h) {
    box.innerHTML = '<p class="note">この5年は、大きな出来事はありませんでした。</p>';
    return;
  }
  const steps = cashFlowSteps(h.row);
  const flow = waterfallHtml(steps);
  let html = '<div class="happening ' + h.kind + '">' +
    '<div class="hp-icon" aria-hidden="true">' + h.icon + "</div>" +
    '<p class="hp-title">' + escapeHtml(h.title) + "</p>" +
    '<p class="hp-amount-label">' + HAPPENING_AMOUNT_LABELS[h.kind] + "</p>" +
    '<p class="hp-amount' + (h.kind === "job" || h.kind === "layoff" ? " income" : "") + '" id="hp-amount"></p>' +
    "</div>" + happeningCauseHtml(h, true);
  if (h.kind === "negative") {
    // はじめてマイナスになった年：立て直す道を1つだけ（立て直しの選択は v2）
    html += '<p class="tip">💡 立て直す道：給料日に先取り貯金（ほかの道は ④ 今日からできること）</p>';
  }
  // くわしく：その年のお金の流れ と、のこりの出来事（因果の1行）
  const others = cards.slice(1);
  html += '<details class="hp-more"><summary>くわしく：' + h.row.age + "歳のお金の流れ" + (others.length ? "・ほかの出来事（" + others.length + "）" : "") + "</summary>" +
    '<p class="hp-detail">' + escapeHtml(h.detail) + "</p>" + flow + others.map(function (x) { return happeningCauseHtml(x, false); }).join("") + "</details>";
  box.innerHTML = html;
  // 手取り・失業手当は「入るお金」なので + をつけない（貯金がふえた額ではない）
  const incomeKind = h.kind === "job" || h.kind === "layoff";
  countUp(document.getElementById("hp-amount"), h.amount, function (yen) {
    return incomeKind ? manText(yen) : (yen > 0 ? "+" : "") + manHtml(yen);
  });
}

// 「次の章へ」：次の章 → 60歳
function nextChapterStep() {
  document.getElementById("chapter-card").hidden = true;
  document.getElementById("work-progress").hidden = false;
  game.chapterNo++;
  game.chapterFrom = game.workRows.length;
  game.chapterEnd = game.workAge > LAST_WORK_AGE ? LAST_WORK_AGE + 1 : chapterEndFor(game.workAge);
  document.getElementById("btn-work-skip").hidden = false;
  runWork(prefersReducedMotion());
}

// タイマーを止める関数
function stopWorkAnimation() {
  if (workTimer !== null) {
    clearInterval(workTimer);
    workTimer = null;
  }
}

// イベントのカードに中身を入れて出す関数（社会人・大学の両方で使う）
// prefix：カードの中の部品の id の頭（"event" か "uni-event"）、cardId：カードの id
// onChoose(value)：選択肢のボタンが押されたときに呼ぶ関数
// choiceExtra(choice)：あれば、選択肢のボタンに足す HTML（大学のイベントの「↑◯人ぬく」）
// 「◯◯-fact」の場所があるカード（大学）は、現実の数字を1行だけ出して、メッセージは「くわしく」にしまう
function fillEventCard(prefix, cardId, event, onChoose, choiceExtra) {
  document.getElementById(prefix + "-icon").textContent = event.icon;
  document.getElementById(prefix + "-title").textContent = event.title;
  document.getElementById(prefix + "-question").textContent = event.question;
  renderMessages(prefix + "-messages", event.messages);
  document.getElementById(prefix + "-messages").hidden = event.messages.length === 0;
  const factEl = document.getElementById(prefix + "-fact");
  if (factEl) {
    const fact = event.messages.find(function (m) { return m.kind === "fact"; });
    factEl.hidden = !fact;
    factEl.textContent = fact ? "📊 " + (fact.short || fact.text) : "";
  }

  const box = document.getElementById(prefix + "-choices");
  box.innerHTML = "";
  for (const choice of event.choices) {
    const button = document.createElement("button");
    button.className = "choice";
    button.innerHTML = escapeHtml(choice.label) +
      (choice.moneys || []).filter(function (m) { return m.yen !== 0; }).map(function (m) {   // 0円は出さない
        // 出ていくお金は「−」つきの赤、入る（ふえる）お金は「+」つきの緑
        return '<small class="' + (m.yen < 0 ? "minus" : "plus") + '">💰 ' + escapeHtml(m.label ? m.label + " " : "") +
          (m.yen < 0 ? "−" : "+") + manText(Math.abs(m.yen)) + escapeHtml((m.after || "").replace("（仮）", "")) + "</small>" +
          ((m.after || "").indexOf("（仮）") !== -1 ? KARI_BADGE : "");
      }).join("") +
      (choice.note ? "<small>" + escapeHtml(choice.note) + "</small>" : "") +
      (choiceExtra ? choiceExtra(choice) : "");
    button.addEventListener("click", function () {
      onChoose(choice.value);
    });
    box.appendChild(button);
  }

  const card = document.getElementById(cardId);
  card.hidden = false;
  card.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

// 社会人のイベント（結婚・子ども・家）のカードを出す関数
function showLifeEvent(event) {
  document.getElementById("btn-work-skip").hidden = true;
  fillEventCard("event", "life-event", event, function (value) {
    chooseLifeEvent(event.id, value);
  });
}

// 大学のイベント（インターンなど）：まだ選んでいないものがあれば、カードを出す
// 選ぶまでは、時間配分を決められないようにする
// 返す値：カードを出したら true
function showUniversityEvent() {
  const c = game.character;
  const age = currentUniversityAge();
  const events = pendingGameEvents(c, age, "university", game.points);
  const card = document.getElementById("uni-event");
  if (events.length === 0) {
    card.hidden = true;
    updateScreenGuide("screen-university");
    return false;
  }
  game.uniHadEvent = true;
  const event = events[0];
  renderTimeControls(true);
  // 選ぶと、同じ大学の100人の中で何人ぬくか（今の配分を続けたら・仮）
  const nowOutlook = previewJobHunting(c, age, game.points).outlook;
  const rankEffect = function (choice) {
    if (!nowOutlook) {
      return "";
    }
    const copy = copyCharacter(c);
    setEventChoice(copy, event.id, age, choice.value);
    const after = previewJobHunting(copy, age, game.points).outlook;
    const moved = rankOf(nowOutlook.center) - rankOf(after.center);
    return moved === 0 ? "" : '<small class="' + (moved > 0 ? "plus" : "risk") + '">🎯 ' + (moved > 0 ? "↑" + moved + "人ぬく" : "↓" + (-moved) + "人にぬかれる") + KARI_BADGE + "</small>";
  };
  fillEventCard("uni-event", "uni-event", event, function (value) {
    setEventChoice(c, event.id, age, value);
    // 次のイベントがあれば出す。なければ、カードの段へ
    if (!showUniversityEvent()) {
      setUniStep("cards");
    }
  }, rankEffect);
  // イベントを出したあとで、画面の上のひとことを書きなおす（「まず、上のイベントを選ぶ」）
  updateScreenGuide("screen-university");
  return true;
}

// イベントで選んだときの関数
function chooseLifeEvent(eventId, value) {
  if (gameEventDef(eventId)) {
    // 確率で起きるイベント（失業など）は character.events に記録する
    setEventChoice(game.character, eventId, game.workAge, value);
  } else {
    applyLifeChoice(game.character, eventId, value, game.workAge);
  }
  game.answeredEvents.push(eventId);
  document.getElementById("life-event").hidden = true;
  document.getElementById("btn-work-skip").hidden = false;
  runWork(prefersReducedMotion());
}

// 「スキップ」：次のイベント（か60歳）まで一気に進む
function skipWork() {
  runWork(true);
}

// 60歳になったら、表と数字を出す関数
function finishWork() {
  stopWorkAnimation();
  drawWorkChart();
  document.getElementById("btn-work-skip").hidden = true;

  // 合計の数字
  const rows = game.workRows;
  const last = rows[rows.length - 1];
  // 社会人のおわり：グラフ（上）と原因3行だけ（くわしい表は 60歳② の「くわしく」。2026-12-07 ユーザー）
  const markers = savingsMarkers(rows, game.character, 5);
  document.getElementById("work-progress").hidden = true;
  document.getElementById("work-causes").innerHTML = '<p class="cause-title">' + last.age + "歳の終わりの貯金 " + manHtml(last.savings) + "</p>" +
    savingsLineSvg(rows, markers) + '<ol class="marker-list">' + markerListHtml(markers) + "</ol>" +
    '<p class="cause-title">おもな原因<small>（ふだんの年とちがう出費）</small></p>' + savingsCausesHtml(rows, 3);
  renderKv("work-stats", lifeStatsRows(rows).concat(mortgageLeftRows(), [
    ["60歳の貯金", manHtml(last.savings), "total"],
  ]));

  // 経済シナリオのメッセージ
  renderMessages("work-messages", scenarioMessages(game.character, rows).concat(incomeLivingMessages(game.character, rows)));

  // 1年ごとの表
  const tbody = document.getElementById("work-table");
  tbody.innerHTML = "";
  for (const r of rows) {
    const tr = document.createElement("tr");
    // col-extra の列は、スマホでは「ほかの列も見る」を押したときだけ見せる
    tr.innerHTML = "<td>" + r.age + "歳" + familyIcons(r) + "</td><td>" + yenHtml(r.gross) +
      '</td><td class="col-extra">' + partnerGrossHtml(r) + "</td><td>" + yenHtml(r.takeHome) +
      '</td><td class="col-extra">' + yenHtml(r.living) + '</td><td class="col-extra">' + yenHtml(r.repayment) +
      '</td><td class="col-extra">' + yenHtml(r.eventCost) + '</td><td class="col-extra">' + yenHtml(r.change) +
      "</td><td>" + yenHtml(r.savings) + "</td>";
    tbody.appendChild(tr);
  }

  document.getElementById("work-done").hidden = false;
}


// 相手の年収のマス：0円の年は「0万円」と書かない（仕事をやめたように見えるため）
// 自分が働いていて育休の給付がある年 ＝ 相手が育休 →「育休」、それ以外（結婚前・働いていない）→「—」
function partnerGrossHtml(r) {
  if (r.partnerGross > 0) {
    return yenHtml(r.partnerGross);
  }
  return r.married && r.gross > 0 && r.leaveBenefit > 0 ? "育休" : "—";
}

// 社会人の年の合計の表（0円の行は出さない）
function lifeStatsRows(rows) {
  const items = [
    ["自分の額面年収の合計", "gross"],
    ["相手の額面年収の合計", "partnerGross"],
    ["世帯の手取りの合計", "takeHome"],
    ["　うち 育休の給付", "leaveBenefit"],
    ["　うち 児童手当", "childAllowance"],
    ["　うち 失業手当", "unemploymentBenefit"],
    ["　うち 介護休業給付", "careLeaveBenefit"],
    ["生活費の合計（家賃・子どもの教育費をふくむ）", "living"],
    ["　うち 家賃", "livingRegional"],
    ["　うち 子どもの教育費（幼稚園〜大学）", "livingChildren"],
    ["　うち 収入に合わせて増えた分", "livingIncomeExtra"],
    ["奨学金の返済の合計", "scholarshipRepayment"],
    ["住宅ローンの返済の合計", "mortgage"],
    ["結婚・出産・頭金の合計", "eventCost"],
    ["介護の費用の合計（仮）", "careCost"],
  ];
  const out = [];
  for (const item of items) {
    const total = sumRows(rows, item[1]);
    // 「自分の年収」「手取り」「生活費」はいつも出す。ほかは 0 円なら出さない
    if (total !== 0 || item[1] === "gross" || item[1] === "takeHome" || item[1] === "living") {
      out.push([item[0], manHtml(total)]);
    }
    // 相手の年収のすぐ下に、自分と相手の額面のうち「経済の伸びの分」（0円なら出さない）
    if (item[1] === "partnerGross") {
      const growth = sumRows(rows, "gross") + sumRows(rows, "partnerGross") - sumRows(rows, "grossToday") - sumRows(rows, "partnerGrossToday");
      const scenario = game.character.scenario ? "（" + SCENARIO_LABELS[game.character.scenario] + "）" : "";
      if (growth > 0) {
        out.push(["自分と相手の給料のうち、国全体の給料アップ分" + scenario + "（国全体で給料が上がった分。自分では変えられない）", manHtml(growth)]);
      }
    }
  }
  return out;
}

// 60歳の時点で残っている住宅ローン（なければ、行を出さない）
function mortgageLeftRows() {
  const left = mortgageLeftAfter(game.character, LAST_WORK_AGE);
  if (left <= 0) {
    return [];
  }
  const house = game.character.life.house;
  const endAge = house.age + DATA.lifeEvents.mortgageYears.value - 1;
  return [["60歳で残っている住宅ローン（" + endAge + "歳まで）", '<span class="minus">' + manText(left) + "</span>"]];
}

// 表の年齢のとなりに出す、家族のマーク（結婚・子ども・家）
function familyIcons(row) {
  let icons = "";
  if (row.married) {
    icons += "💍";
  }
  if (row.children > 0) {
    icons += "👶" + (row.children > 1 ? "×" + row.children : "");
  }
  if (row.ownsHouse) {
    icons += "🏠";
  }
  return icons ? "<br><small>" + icons + "</small>" : "";
}


// ---------- 貯金のグラフ（SVG） ----------
// 1本の折れ線（線の太さ2px）。0円の線を太めに、目盛りの線はうすく。
// マウスや指をのせると、その年の貯金を吹き出しで出す。

// SVG の部品を作る関数
function svgEl(tag, attrs) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const key in attrs) {
    el.setAttribute(key, attrs[key]);
  }
  return el;
}

// きりのいい目盛りの間かくを決める関数（例：最大 9,800万円 → 2,000万円ごと）
function niceStep(range, count) {
  const rough = range / count;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const n = rough / power;
  let nice;
  if (n <= 1) {
    nice = 1;
  } else if (n <= 2) {
    nice = 2;
  } else if (n <= 5) {
    nice = 5;
  } else {
    nice = 10;
  }
  return nice * power;
}

// グラフをかく関数
// rows：全部の年の家計簿、shownCount：何年目までかくか（アニメーション用）
// endAge：横の軸の最後の年齢（なければ、データの最後の年齢）
function drawSavingsChart(rows, shownCount, endAge) {
  const box = document.getElementById("work-chart");
  box.innerHTML = "";
  if (rows.length === 0) {
    return;
  }

  // グラフの大きさ：箱の本当のはば（px）に合わせる
  // （大きくかいて縮めると、スマホで文字が小さくなりすぎるため）
  const W = Math.max(280, Math.round(box.clientWidth) || 600);
  const H = Math.round(Math.min(320, Math.max(200, W * 0.6)));
  const M = { top: 12, right: 12, bottom: 28, left: 68 };
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;

  // たての範囲：全部の年で決める（アニメーション中に目盛りが動かないように）
  let min = 0;
  let max = 0;
  for (const r of rows) {
    min = Math.min(min, r.savings);
    max = Math.max(max, r.savings);
  }
  if (max === min) {
    max = min + 1000000;
  }
  const step = niceStep(max - min, 4);
  min = Math.floor(min / step) * step;
  max = Math.ceil(max / step) * step;

  const firstAge = rows[0].age;
  const lastAge = endAge || rows[rows.length - 1].age;
  const ageSpan = Math.max(1, lastAge - firstAge);

  // 年齢 → 横の位置、金額 → たての位置
  function x(age) {
    return M.left + (age - firstAge) / ageSpan * plotW;
  }
  function y(yen) {
    return M.top + (max - yen) / (max - min) * plotH;
  }

  const svg = svgEl("svg", {
    viewBox: "0 0 " + W + " " + H,
    role: "img",
    "aria-label": "貯金の変化のグラフ（" + firstAge + "歳から" + lastAge + "歳）",
  });

  // 大学の年は、うすい色の帯で見せる
  const uniCount = rows.filter(function (r) { return r.phase === "student"; }).length;
  if (uniCount > 0) {
    const uniEnd = rows[uniCount - 1].age + 0.5;
    svg.appendChild(svgEl("rect", {
      x: M.left, y: M.top, width: Math.max(0, x(Math.min(uniEnd, lastAge)) - M.left), height: plotH,
      fill: "#eef2f8",
    }));
    const label = svgEl("text", { x: M.left + 4, y: M.top + 14, "font-size": 12, fill: "#777" });
    label.textContent = "大学";
    svg.appendChild(label);
  }

  // 横の目盛りの線と金額（万円）
  for (let v = min; v <= max + 1; v += step) {
    const isZero = Math.abs(v) < 1;
    svg.appendChild(svgEl("line", {
      x1: M.left, x2: W - M.right, y1: y(v), y2: y(v),
      stroke: isZero ? "#888" : "#e3e3e3", "stroke-width": isZero ? 1.5 : 1,
    }));
    const t = svgEl("text", { x: M.left - 6, y: y(v) + 4, "text-anchor": "end", "font-size": 12, fill: "#666" });
    t.textContent = okuYenText(v).replace(/円$/, "");   // 1億より上は「1億2,000万」の形
    svg.appendChild(t);
  }

  // 年齢の目盛り（10歳ごと）
  for (let a = Math.ceil(firstAge / 10) * 10; a <= lastAge; a += 10) {
    const t = svgEl("text", { x: x(a), y: H - 10, "text-anchor": "middle", "font-size": 12, fill: "#666" });
    t.textContent = a + "歳";
    svg.appendChild(t);
  }

  // 折れ線（shownCount 年目まで）
  const shown = rows.slice(0, shownCount);
  const points = shown.map(function (r) { return x(r.age) + "," + y(r.savings); }).join(" ");
  svg.appendChild(svgEl("polyline", {
    points: points, fill: "none", stroke: "#3f6fb5", "stroke-width": 2,
    "stroke-linejoin": "round", "stroke-linecap": "round",
  }));

  // 最後の点に丸をつける
  const lastShown = shown[shown.length - 1];
  svg.appendChild(svgEl("circle", {
    cx: x(lastShown.age), cy: y(lastShown.savings), r: 4, fill: "#3f6fb5", stroke: "#fff", "stroke-width": 2,
  }));

  // 上の「今の年齢・貯金」の表示
  document.getElementById("work-age").textContent = lastShown.age + "歳";
  document.getElementById("work-savings").innerHTML = "貯金 " + manHtml(lastShown.savings);

  // マウス・指をのせたときの線と点（最初はかくしておく）
  const hoverLine = svgEl("line", { y1: M.top, y2: M.top + plotH, stroke: "#999", "stroke-width": 1, visibility: "hidden" });
  const hoverDot = svgEl("circle", { r: 5, fill: "#3f6fb5", stroke: "#fff", "stroke-width": 2, visibility: "hidden" });
  svg.appendChild(hoverLine);
  svg.appendChild(hoverDot);

  // マウス・指を受けとる、見えない四角（線より大きくして、さわりやすくする）
  const hit = svgEl("rect", { x: M.left, y: M.top, width: plotW, height: plotH, fill: "transparent" });
  svg.appendChild(hit);

  const tooltip = document.getElementById("chart-tooltip");

  function showHover(event) {
    // 画面の位置 → グラフの中の年齢
    const rect = svg.getBoundingClientRect();
    const scale = W / rect.width;
    const px = (event.clientX - rect.left) * scale;
    let age = Math.round(firstAge + (px - M.left) / plotW * ageSpan);
    age = Math.max(firstAge, Math.min(age, lastShown.age));
    const r = shown.find(function (row) { return row.age === age; });
    if (!r) {
      return;
    }
    hoverLine.setAttribute("x1", x(r.age));
    hoverLine.setAttribute("x2", x(r.age));
    hoverLine.setAttribute("visibility", "visible");
    hoverDot.setAttribute("cx", x(r.age));
    hoverDot.setAttribute("cy", y(r.savings));
    hoverDot.setAttribute("visibility", "visible");

    tooltip.innerHTML = r.age + "歳（" + (r.phase === "student" ? "大学生" : "社会人") + "）<br>貯金 " +
      manText(r.savings) + "<br>この1年 " + (r.change >= 0 ? "+" : "") + manText(r.change);
    tooltip.hidden = false;
    // 吹き出しが画面の外に出ないように、右半分なら左側に出す
    const left = event.clientX > window.innerWidth / 2 ? event.clientX - tooltip.offsetWidth - 12 : event.clientX + 12;
    tooltip.style.left = left + "px";
    tooltip.style.top = (event.clientY - 50) + "px";
  }

  function hideHover() {
    hoverLine.setAttribute("visibility", "hidden");
    hoverDot.setAttribute("visibility", "hidden");
    tooltip.hidden = true;
  }

  hit.addEventListener("pointermove", showHover);
  hit.addEventListener("pointerdown", showHover);
  hit.addEventListener("pointerleave", hideHover);

  box.appendChild(svg);
}


// ---------- 60歳 ----------

// 「何が一番効いたか」を出す関数
// 1つだけ変えて計算しなおした60歳の貯金と、本当の貯金の差を、大きい順にならべる
function renderFactors(c, allRows) {
  const result = savingsFactors(c, allRows, game.timeline.workFrom);
  const box = document.getElementById("factor-list");
  box.innerHTML = "";

  let max = 0;
  for (const f of result.factors) {
    max = Math.max(max, Math.abs(f.effect));
  }
  for (const f of result.factors) {
    const plus = f.effect >= 0;
    const width = max > 0 ? Math.max(2, Math.abs(f.effect) / max * 100) : 0;
    const row = document.createElement("div");
    row.className = "money-row " + (plus ? "plus" : "minus");
    row.innerHTML =
      '<div class="money-top"><span class="money-label">' + escapeHtml(f.label) + "</span>" +
      '<span class="money-amount">' + (plus ? "+" : "−") + manText(Math.abs(f.effect)) + "</span></div>" +
      '<div class="money-bar"><span style="width:' + width.toFixed(1) + '%"></span></div>' +
      '<small class="factor-note">' + escapeHtml(f.compare) + "：60歳の貯金 " + manHtml(f.other) + "</small>";
    box.appendChild(row);
  }
}

// ④ もしも、大学の選択が1つだけちがったら（A いちばん効いた・B 少ない時間で効いた・C やってよかった）
// engine.js の endingWhatIfs（平均どうし）を、3行でかく。大学を自分で選んでいない人には出さない
function renderWhatIfs(c) {
  const result = endingWhatIfs(c);
  const card = document.getElementById("whatif-card");
  card.hidden = !result;
  if (!result) {
    // 大学の選択を変えられない人（22歳より後に始めた・大学なし）には、社会人でもできることを文だけで（数字は出さない・2026-12-05 ユーザー）
    document.getElementById("today-card").hidden = false;
    document.getElementById("today-list").innerHTML = '<p class="today-lead">社会人になってからでも、できることがあります</p>' +
      '<ul class="today-list">' +
      "<li>✅ 給料日に、まず決まった額を別の口座へうつす（先取り貯金）。のこりで暮らすと、貯金がたまりやすい</li>" +
      "<li>✅ 今の仕事で使える資格を1つ調べて、受けてみる。社会人でも、資格をとると正社員になりやすくなる、という調査がある（労働政策研究・研修機構 2016）</li>" +
      "</ul>";
    return;
  }
  // 60年の合計なので、1万円の単位にまるめる（小数の「.4万」は出さない）
  function man(yen) {
    return manText(Math.round(yen / 10000) * 10000);
  }
  // 「」の中は、スマホでことばの途中で折り返さないようにする
  function quote(text) {
    return '<span class="nowrap">「' + escapeHtml(text) + "」</span>";
  }
  // 因果の1行（1年のまとめと同じ形）：[🎾 2年 サークル・部活「入る→幹部」] → [点 +3] → [上から 47→38番目] → [60歳までの年収 +1,050万]
  // glad（やってよかった）は、選んだもの ← 変えていたら、の向きにする（プラスで見せる）
  function causeOf(x, glad) {
    const card = DATA.studentCards.find(function (k) { return k.timeKey === x.key; });
    const icon = x.type === "event" ? (x.key === "club" ? "🎾" : "💼") : (card ? card.icon : "⏱");
    return { icon: icon, label: x.grade + "年 " + x.what, what: glad ? x.from : x.from + "→" + x.to,
      scoreDiff: glad ? -x.scoreDiff : x.scoreDiff, fromCenter: glad ? x.toCenter : x.fromCenter, toCenter: glad ? x.fromCenter : x.toCenter,
      lifetimeDiff: glad ? -x.diff : x.diff };
  }
  function row(icon, title, x, glad, sub) {
    return '<div class="whatif-row"><p class="whatif-title">' + icon + " " + title + "</p>" + choiceCauseHtml(causeOf(x, glad)) +
      (sub ? '<small class="factor-note">' + sub + "</small>" : "") + "</div>";
  }
  // サークルの幹部は1年でも、入っていた年数ぜんぶが武器の深さになる（weaponList）。なぜ大きいかを1行で言う
  const clubYears = [0, 1, 2, 3].filter(function (i) {
    const age = UNIVERSITY_START_AGE + i;
    return isUniversityYear(c, age) && isClubMember(c, age);
  }).length;
  function leadNote(x) {
    return x.what === "サークル・部活" && (x.from + x.to).includes("幹部") ? "幹部をやると、続けてきた" + clubYears + "年が武器になる" : "";
  }
  let html = "";
  if (result.best) {
    html += row("🥇", "こうしていたら、いちばん上がった", result.best, false, leadNote(result.best));
  } else {
    html += '<div class="whatif-row"><p class="whatif-title">🥇 こうしていたら、いちばん上がった</p><p>どれを1つ変えても、上がりませんでした。よく選んでいます！</p></div>';
  }
  // ⚡ は「くわしく」へ（1画面2本まで・2026-12-07 ユーザー）。👍 のあとに足す
  let more = "";
  if (result.perPoint) {
    const p = result.perPoint;
    // 1ポイントのときは、同じ金額を2回言わない
    more = row("⚡", "少しの時間で、よく上がった", p, false,
      (p.points === 1 ? "時間を1ポイントふやすだけで" : "時間 +" + p.points + "ポイントで（1ポイントあたり " + man(p.diff / p.points) + "）") +
      (leadNote(p) ? "。" + leadNote(p) : ""));
  }
  if (result.glad) {
    const g = result.glad;
    // やめていたら下がった ＝ その選択で上がった分として、プラスで見せる（こわがらせない）
    html += row("👍", "やってよかった（これで上がった）", g, true,
      "「" + escapeHtml(g.to) + "」にしていたら、この分 少なかった" + (leadNote(g) ? "。" + leadNote(g) : ""));
  }
  if (more) {
    html += '<details class="more"><summary>くわしく：少しの時間で、よく上がったこと</summary>' + more + "</details>";
  }
  document.getElementById("whatif-list").innerHTML = html;

  // 今日からできること：もしもで上がった行動（上から2つ）を、今日できることの文で
  const actions = todayActions(result);
  let today = "";
  if (actions.length > 0) {
    const f = actions[0].from;
    today += '<p class="today-lead">今のあなたなら：<b>' + f.grade + "年生の" + escapeHtml(f.what) + "</b>を考えてみよう" +
      "（60歳までの給料 +" + man(f.diff) + "・平均" + KARI_BADGE + "）</p>";
    today += '<ul class="today-list">' + actions.map(function (a) {
      return "<li>✅ " + escapeHtml(a.text) + '<small class="factor-note">' + a.from.grade + "年：" + escapeHtml(a.from.what) +
        quote(a.from.to) + " で +" + man(a.from.diff) + "</small></li>";
    }).join("") + "</ul>";
  } else if (result.glad) {
    today += '<p class="today-lead">どれを1つ変えても、上がりませんでした。このまま続けよう：<b>' +
      escapeHtml(result.glad.what) + quote(result.glad.from) + "</b></p>";
  }
  document.getElementById("today-card").hidden = today === "";
  document.getElementById("today-list").innerHTML = today;
}

// 年金と老後のカードを出す関数
function renderRetirement(c, rows) {
  const plan = retirementPlan(c, rows, game.timeline.workFrom);
  const r = plan.runway;
  const kv = [
    ["60〜64歳も働いたあとの貯金（64歳）", manHtml(plan.savings64)],
  ];
  if (plan.mortgageLeft > 0) {
    kv.push(["65歳で残っている住宅ローン（まとめて返す）", '<span class="minus">−' + manText(plan.mortgageLeft) + "</span>"]);
  }
  kv.push(
    ["65歳の貯金", manHtml(plan.savings65), "total"],
    ["年金（1か月・" + SCENARIO_LABELS[c.scenario] + "）" + (plan.married ? "夫婦" : ""), manText(plan.pension.monthly)],
    ["　もう1つのシナリオ（" + SCENARIO_LABELS[plan.altPension.scenario] + "）", manText(plan.altPension.monthly)],
    ["　64歳の世帯の手取りとくらべると", plan.replacementRate === null ? "—" : percentText(plan.replacementRate) +
      "（今の所得代替率 " + percentText(DATA.pension.scenario.replacementRateNow.value) + "）"],
    ["　年金の手取り（× " + plan.takeHomeRate.value + "）", manText(r.net)],
    ["老後の生活費（1か月・" + (plan.married ? "夫婦" : "1人") + (plan.spending.renting ? "・賃貸" : "") + "）",
      manText(plan.spendingMonthly) + (plan.spending.kari ? KARI_BADGE : "")],
    ["　うち 家賃（賃貸・今のゲームの家賃）", plan.spending.renting ? manText(plan.spending.rent) : "—（持ち家）"],
    ["毎月の" + (r.gap >= 0 ? "余り" : "不足"), r.gap >= 0 ? '<span class="plus">+' + manText(r.gap) + "</span>" :
      '<span class="minus">−' + manText(-r.gap) + "</span>"],
    ["貯金がなくなる年齢", r.runOutAge === null ? RETIRE_SIM_MAX_AGE + "歳までもつ" : '<span class="minus">' + r.runOutAge + "歳</span>"],
    ["平均余命（" + ageText(r.endAge) + "）のときの貯金", manHtml(r.leftAtEnd) + (plan.life.kari ? KARI_BADGE : ""), "total"]
  );
  renderKv("retire-stats", kv);
  renderMessages("retire-messages", retirementMessages(c, plan));
}

// 貯金の内訳（入ったお金・出たお金）を出す関数
function renderBreakdown(allRows) {
  const b = savingsBreakdown(allRows);
  // 入ったお金と出たお金の棒を、同じ目もりにする
  let max = 0;
  for (const item of b.inItems.concat(b.outItems)) {
    max = Math.max(max, item.amount);
  }
  document.getElementById("breakdown-title").textContent =
    "貯金の内訳（" + b.fromAge + "〜" + b.toAge + "歳の合計）";
  renderMoney("breakdown-in", b.inItems, [
    ["はじめの貯金（" + b.fromAge + "歳）", manHtml(b.start)],
    ["入ったお金の合計", '<span class="plus">+' + manText(b.inTotal) + "</span>"],
  ], max);
  renderMoney("breakdown-out", b.outItems, [
    ["出たお金の合計", '<span class="minus">−' + manText(b.outTotal) + "</span>"],
    ["60歳の貯金（はじめ ＋ 入った − 出た）", manHtml(b.end)],
  ], max);
}

function openEnd() {
  const rows = game.workRows;
  const last = rows[rows.length - 1];
  const c = game.character;

  // いちばん上は年収（年収が軸・2026-12-05 ユーザー）。貯金はその下
  document.getElementById("end-income-label").textContent = rows[0].age + "〜60歳の年収（額面）の合計";
  let rank = "";
  // 失業のあと非正規・介護で離職した人は、60歳には非正規の年収（engine.js の grossWithLayoffs・grossWithCare）
  const nonRegularLater = layoffEvents(c).some(function (e) { return e.choice === "nonRegular"; }) ||
    careEvents(c).some(function (e) { return e.choice === "quit"; });
  if (c.employment === "freeter") {
    rank = "フリーター（非正規）の年収で計算";
  } else if (nonRegularLater) {
    rank = "途中から非正規の年収で計算";
  } else if (typeof c.wagePosition === "number") {
    // 年収の計算と同じ位置（2〜98% のふたつき）
    rank = "大卒の中で 下から " + Math.round(wagePositionAt(c, 59) * 100) + "%";
  }
  document.getElementById("end-income-rank").textContent = rank;
  countUp(document.getElementById("end-income"), sumRows(rows, "gross"));
  countUp(document.getElementById("end-savings"), last.savings);
  document.getElementById("end-hundred").innerHTML = rank.indexOf("大卒の中で") === 0 ? hundredHtml("end-hundred", c.wagePosition, true) : "";
  renderSavingsStory(c, rows);
  renderWorstYear(rows);
  renderMinusCause(last.savings, rows);

  let job;
  if (c.employment === "freeter") {
    job = "フリーター";
  } else if (c.company) {
    job = jobResultLabel(c.company);
  } else {
    job = "会社員（会社の規模は平均）";
  }

  renderKv("end-stats", [
    ["働き方", escapeHtml(job)],
    ["働いた年数", rows.length + "年"],
  ].concat(lifeStatsRows(rows), mortgageLeftRows()));

  // 貯金の内訳（大学の年もふくめる）
  renderBreakdown(game.uniRows.concat(rows));

  // ④ もしも、大学の選択が1つだけちがったら
  renderWhatIfs(c);

  // この人生で実際に起きたこと（運もふくむ）
  renderFactors(c, game.uniRows.concat(rows));

  // 年金と老後
  renderRetirement(c, rows);

  // ⓪ 2つの人生（このまま がある人だけ）
  const hasTwoLives = renderTwoLives(c, rows);
  // めくるページ：このまま がない人は ⓪ なし、もしもがない人は ③ なし
  game.endPages = [0, 1, 2, 3, 4].filter(function (p) {
    return (p !== 0 || hasTwoLives) && (p !== 3 || !document.getElementById("whatif-card").hidden);
  });
  showScreen("screen-end");
  showEndPage(game.endPages[0]);
}

// ⓪ 2つの人生：入力した過ごし方を卒業まで続けた「このまま」と、あなた（同じ運・同じ結婚など）
// 返す値：出したら true（このまま がない人は false）
function renderTwoLives(c, rows) {
  const keep = keepLife(c, uniStartSavings(), false);
  if (!keep) {
    return false;
  }
  const grow = keepLife(c, uniStartSavings(), false, true);
  const a = lifeSummary(keep.character, keep.workRows);
  const b = lifeSummary(c, rows);
  document.getElementById("two-lives-lead").textContent = "入力した過ごし方のまま卒業した人生（このまま）と、あなたが選んだ人生。線は年齢ごとの年収（今のお金の価値）";
  document.getElementById("two-lives-chart").innerHTML = twoLinesSvg(keep.workRows, rows, grow.workRows);
  const pos = function (x) { return x.position === null ? (x.nonRegular ? "非正規" : "—") : "下から " + Math.round(x.position * 100) + "%"; };
  const line = function (label, keepText, myText, better) {
    return "<tr><th>" + label + "</th><td>" + keepText + '</td><td class="' + (better ? "better" : "") + '">' + myText + "</td></tr>";
  };
  document.getElementById("two-lives-table").innerHTML =
    line("60歳までの年収の合計", manText(a.lifetimeGross), manText(b.lifetimeGross), b.lifetimeGross > a.lifetimeGross) +
    line("大卒の中で", pos(a), pos(b), (b.position || 0) > (a.position || 0)) +
    line("30歳の手取り（月）", manText(a.takeHome30), manText(b.takeHome30), b.takeHome30 > a.takeHome30) +
    line("60歳の貯金", manHtml(a.savings60), manHtml(b.savings60), b.savings60 > a.savings60);
  return true;
}

// ページを1枚だけ出す（上の ● ○ ○ で、どのページにもとべる）
function showEndPage(page) {
  for (let p = 0; p <= 4; p++) {
    document.getElementById("end-page-" + p).hidden = p !== page;
  }
  const names = ["⓪ 2つの人生", "① 年収", "② 貯金", "③ もしも", "④ 今日から"];
  document.getElementById("end-dots").innerHTML = game.endPages.map(function (p) {
    return '<button type="button" class="dot' + (p === page ? " now" : "") + '" data-page="' + p + '" aria-label="' + names[p] + '"' +
      (p === page ? ' aria-current="page"' : "") + ">" + (p === page ? "●" : "○") + "</button>";
  }).join("") + '<span class="dot-name">' + names[page] + "</span>";
  // ③ がない人は、② の次は ④
  const afterSavings = document.getElementById("btn-end-after-savings");
  const has3 = game.endPages.indexOf(3) >= 0;
  afterSavings.dataset.page = has3 ? "3" : "4";
  afterSavings.textContent = has3 ? "③ もしもへ →" : "④ 今日からできることへ →";
  window.scrollTo(0, 0);
}

// ② 貯金：22〜60歳の線グラフ＋大きく動いた年の印、人生全体の帯（2026-12-07 ユーザー。CLAUDE.md 1-2章）
const MARKER_NUMBERS = ["①", "②", "③", "④", "⑤"];
function renderSavingsStory(c, rows) {
  const markers = savingsMarkers(rows, c, 5);
  document.getElementById("end-line").innerHTML = savingsLineSvg(rows, markers);
  document.getElementById("end-markers").innerHTML = markerListHtml(markers);
  // 帯：入ったお金（はじめの貯金・手取り）と、出たお金のまとまり。ふだんの出費は灰色、ふだんとちがう出費のいちばん大きいものに印
  const g = savingsGroups(rows);
  const biggest = g.causes[0];
  const items = [{ label: "手取りの合計（世帯）", amount: roundMan(g.takeHome), kind: "plus" }].concat(g.groups.map(function (x) {
    return { label: x.icon + " " + x.label + (x.usual ? "（ふだんの出費）" : ""), amount: roundMan(x.amount), kind: x.usual ? "usual" : "minus",
      mark: x === biggest ? "いちばん大きい" : "" };
  }));
  document.getElementById("end-band-title").textContent = "お金の出入り（" + g.fromAge + "〜" + g.toAge + "歳の合計）";
  renderMoney("end-band", items, [
    [g.fromAge + "歳のはじめの貯金", manHtml(g.start)],
    ["60歳の貯金", manHtml(g.end)],
  ]);
}

// 印のリスト。同じ出来事・同じ金額が続くときは1行にまとめる（「③〜⑤ 44・46・48歳 子どもの大学（4年分）各 −677万円」）
function markerListHtml(markers) {
  const groups = [];
  markers.forEach(function (m, i) {
    const last = groups[groups.length - 1];
    if (last && last.m.text === m.text && Math.round(last.m.amount / 10000) === Math.round(m.amount / 10000)) {
      last.to = i;
      last.ages.push(m.age);
    } else {
      groups.push({ m: m, from: i, to: i, ages: [m.age] });
    }
  });
  return groups.map(function (g) {
    const no = MARKER_NUMBERS[g.from] + (g.to > g.from ? "〜" + MARKER_NUMBERS[g.to] : "");
    return '<li><span class="mk-no">' + no + "</span> " + g.ages.join("・") + "歳 " + g.m.icon + " " + escapeHtml(g.m.text) + ' <b class="' + (g.m.amount >= 0 ? "plus" : "minus") + '">' +
      (g.ages.length > 1 ? "各 " : "") + (g.m.perYear ? "毎年 " : "") + signedManText(g.m.amount) + "</b></li>";
  }).join("");
}

// おもな原因（ふだんの年とちがう出費）を、因果の1行で n 本：[🥇 👶 子ども] → [22〜59歳で −8,325万]
function savingsCausesHtml(rows, n) {
  const g = savingsGroups(rows);
  if (g.causes.length === 0) {
    return '<p class="note">ふだんの年とちがう大きな出費は、ありませんでした。</p>';
  }
  return g.causes.slice(0, n).map(function (x, i) {
    return causeLineHtml([{ text: ["🥇", "🥈", "🥉"][i] + " " + x.icon + " " + x.label }, { text: g.fromAge + "〜" + g.toAge + "歳で " + signedManText(-x.amount), cls: "minus" }]);
  }).join("");
}

// 貯金の線グラフ（SVG）。0 より上はうすい緑、下はうすい赤。印は ①〜⑤ の丸
function savingsLineSvg(rows, markers) {
  const W = 360, H = 190, L = 46, R = 10, T = 12, B = 22;
  const values = rows.map(function (r) { return r.savings; });
  let min = Math.min(0, Math.min.apply(null, values));
  let max = Math.max(0, Math.max.apply(null, values));
  if (max === min) {
    max = min + 1000000;
  }
  const a0 = rows[0].age, a1 = rows[rows.length - 1].age;
  const x = function (age) { return L + (age - a0) / Math.max(1, a1 - a0) * (W - L - R); };
  const y = function (yen) { return T + (max - yen) / (max - min) * (H - T - B); };
  const pts = rows.map(function (r) { return x(r.age).toFixed(1) + "," + y(r.savings).toFixed(1); }).join(" ");
  const area = x(a0).toFixed(1) + "," + y(0).toFixed(1) + " " + pts + " " + x(a1).toFixed(1) + "," + y(0).toFixed(1);
  const label = function (yen) { return (yen < 0 ? "−" : "") + Math.round(Math.abs(yen) / 10000).toLocaleString("ja-JP") + "万"; };
  let svg = '<svg class="savings-line" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + a0 + "歳から" + a1 + "歳までの貯金の線グラフ。60歳の貯金 " + manText(rows[rows.length - 1].savings) + '">' +
    '<defs><clipPath id="sl-up"><rect x="0" y="0" width="' + W + '" height="' + y(0).toFixed(1) + '"/></clipPath>' +
    '<clipPath id="sl-down"><rect x="0" y="' + y(0).toFixed(1) + '" width="' + W + '" height="' + H + '"/></clipPath></defs>' +
    '<polygon points="' + area + '" class="sl-up" clip-path="url(#sl-up)"/>' +
    '<polygon points="' + area + '" class="sl-down" clip-path="url(#sl-down)"/>' +
    '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '" class="sl-zero"/>' +
    '<polyline points="' + pts + '" class="sl-line"/>' +
    '<text x="' + (L - 4) + '" y="' + (y(max) + 4).toFixed(1) + '" class="sl-y">' + label(max) + "</text>" +
    '<text x="' + (L - 4) + '" y="' + (y(0) + 4).toFixed(1) + '" class="sl-y">0</text>' +
    (min < 0 ? '<text x="' + (L - 4) + '" y="' + (y(min) + 4).toFixed(1) + '" class="sl-y">' + label(min) + "</text>" : "");
  for (let age = Math.ceil(a0 / 10) * 10; age <= a1; age += 10) {
    svg += '<text x="' + x(age).toFixed(1) + '" y="' + (H - 6) + '" class="sl-x">' + age + "歳</text>";
  }
  markers.forEach(function (m, i) {
    const r = rows.find(function (row) { return row.age === m.age; });
    svg += '<circle cx="' + x(m.age).toFixed(1) + '" cy="' + y(r.savings).toFixed(1) + '" r="8" class="sl-mk"/>' +
      '<text x="' + x(m.age).toFixed(1) + '" y="' + (y(r.savings) + 4).toFixed(1) + '" class="sl-mk-no">' + (i + 1) + "</text>";
  });
  return svg + "</svg>";
}

// ② 60歳の貯金がマイナスのとき：おもな原因（いちばんへった年の、いちばん大きい出費）と、④ へのボタン
function renderMinusCause(savings60, rows) {
  const box = document.getElementById("end-minus-cause");
  box.hidden = savings60 >= 0;
  if (savings60 >= 0) {
    return;
  }
  // おもな原因は、ふだんの年とちがう出費のいちばん大きいもの（生活費・家賃は「ふだんの出費」なので原因にしない。2026-12-07 ユーザー：B）
  // 原因は、下のグラフの印と帯の「いちばん大きい」で見せる（同じことを3回言わない）。ここは ④ へのリンクだけ
  const cause = savingsGroups(rows).causes[0];
  box.innerHTML = (cause ? "" : "ふだんの生活費が手取りより多かった。") +
    ' <button type="button" class="end-go link-button" data-page="4">→ ④ 今日からできること</button>';
}

// ② いちばん貯金がへった年のお金の流れ（へった年がなければ出さない）
function renderWorstYear(rows) {
  let worst = null;
  for (const r of rows) {
    if (r.change < 0 && (!worst || r.change < worst.change)) {
      worst = r;
    }
  }
  document.getElementById("end-worst-card").hidden = !worst;
  if (!worst) {
    return;
  }
  document.getElementById("end-worst-title").textContent = "いちばん貯金がへった年：" + worst.age + "歳（" + manText(worst.change) + "）";
  document.getElementById("end-worst").innerHTML = waterfallHtml(cashFlowSteps(worst));
}


// ---------- ボタンの準備 ----------

// タイトル画面
document.getElementById("btn-start").addEventListener("click", function () {
  showScreen("screen-mode");
});
document.getElementById("btn-continue").addEventListener("click", function () {
  const saved = loadCharacter();
  if (saved) {
    openConfirm(saved);
  }
});
document.getElementById("btn-delete").addEventListener("click", function () {
  // すぐには消さず、画面の中で「消す／やめる」を聞く
  document.getElementById("delete-ask").hidden = false;
});
document.getElementById("btn-delete-yes").addEventListener("click", function () {
  deleteCharacter();
  document.getElementById("delete-ask").hidden = true;
  openTitle();
});
document.getElementById("btn-delete-no").addEventListener("click", function () {
  document.getElementById("delete-ask").hidden = true;
});

// モード選択画面
document.getElementById("btn-mode-self").addEventListener("click", openForm);
document.getElementById("btn-mode-random").addEventListener("click", function () {
  openConfirm(createRandomCharacter());
});
document.getElementById("btn-mode-back").addEventListener("click", openTitle);

// キャラクター作成画面
document.getElementById("university").addEventListener("change", updateTimeSection);
document.getElementById("housing").addEventListener("change", updateHousingSection);
document.getElementById("btn-form-next").addEventListener("click", submitForm);
document.getElementById("btn-form-back").addEventListener("click", function () {
  showScreen("screen-mode");
});

// 確認画面
document.getElementById("btn-confirm-ok").addEventListener("click", confirmCharacter);
document.getElementById("btn-confirm-back").addEventListener("click", backFromConfirm);

// ゲームの画面（振り返り・大学・就活・社会人・60歳）
document.getElementById("btn-review-next").addEventListener("click", goToPart2);
document.getElementById("btn-uni-decide").addEventListener("click", decideUniversityYear);
document.getElementById("btn-card-next").addEventListener("click", nextCard);
document.getElementById("btn-card-back").addEventListener("click", backCard);
document.getElementById("btn-time-back").addEventListener("click", backToCards);
document.getElementById("btn-how").addEventListener("click", openHowDialog);
document.getElementById("btn-uni-next").addEventListener("click", nextAfterUniversityYear);
document.getElementById("btn-job-reveal").addEventListener("click", function () {
  this.disabled = true;
  const result = game.job && game.job.result;
  jobStairsPlay(result && result.log ? result.log : [], function () {
    document.getElementById("btn-job-reveal").disabled = false;
    revealJobResult();
  });
});
document.getElementById("btn-past-see").addEventListener("click", seePastResult);
document.getElementById("btn-past-start").addEventListener("click", startFromPast);
document.getElementById("btn-past-first").addEventListener("click", startFromPast);
document.getElementById("btn-chapter-next").addEventListener("click", nextChapterStep);
// 60歳のページ：ページの中のボタンと、上の ● ○ ○
document.getElementById("screen-end").addEventListener("click", function (e) {
  const b = e.target.closest("[data-page]");
  if (b) {
    showEndPage(Number(b.dataset.page));
  }
});
// 結果を見たあとで入力を変えたら、結果をかくして「入力を変えました」と出す（入力中は点・順位を出さない）
document.getElementById("past-form").addEventListener("change", function () {
  updatePastWhen();
  if (!document.getElementById("past-result").hidden) {
    document.getElementById("past-result").hidden = true;
    document.getElementById("past-form-card").hidden = false;
    document.getElementById("past-changed").hidden = false;
  }
});
// 結果の画面の「入力をなおす」：入力のカードをもう一度出す
document.getElementById("btn-past-edit").addEventListener("click", function () {
  document.getElementById("past-result").hidden = true;
  document.getElementById("past-form-card").hidden = false;
});
document.getElementById("btn-job-day30").addEventListener("click", function () {
  document.getElementById("job-result").hidden = true;
  document.getElementById("job-day30").hidden = false;
  document.getElementById("job-title").textContent = "30歳のある1日";
  updateScreenGuide("screen-job");
  window.scrollTo(0, 0);
});
document.getElementById("btn-job-next").addEventListener("click", openWork);
document.getElementById("btn-work-skip").addEventListener("click", skipWork);
// 社会人の表：ほかの列も見る／しまう（スマホ用）
document.getElementById("btn-work-columns").addEventListener("click", function () {
  const table = document.getElementById("work-year-table");
  table.classList.toggle("compact");
  this.textContent = table.classList.contains("compact") ? "ほかの列も見る（相手の給料・生活費・返済など）" : "列を少なくする";
});
document.getElementById("btn-work-next").addEventListener("click", openEnd);
document.getElementById("btn-end-retry").addEventListener("click", function () {
  // 同じキャラクターで、シードだけ変えてもう一度
  startGame(game.baseCharacter, null);
});
document.getElementById("btn-end-title").addEventListener("click", openTitle);


// ---------- 最初の準備 ----------

// セレクトボックスの選択肢を入れる
fillSelect("sex");
fillSelect("region");
fillSelect("highSchool");
fillSelect("university");
renderScenarioOptions();
fillSelect("housing");

// 「空欄なら：〇〇」の説明を出す
fillHints();

// タイトル画面から始める
openTitle();
