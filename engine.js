// =============================================================
// engine.js — ゲームの「計算」をするファイル
// -------------------------------------------------------------
// ルール：
//   - 画面（HTML）には触らない。画面の仕事は main.js がする
//   - 統計の数字はここに書かない。必ず data.js の DATA から読む
//   - ここに書いてよい数字は、ゲームの「設定」（統計ではない数字）だけ
// =============================================================


// ---------- 設定（ゲームの調整用の数字。統計ではない） ----------

// 入力できる年齢の上限（60歳でゲームが終わるので59まで）
const MAX_START_AGE = 59;

// 大学生の時間配分のポイントの合計
const TIME_TOTAL = 10;

// ランダムキャラの年齢の範囲（ゲームの対象＝大学生くらい）
const RANDOM_AGE_MIN = 18;
const RANDOM_AGE_MAX = 22;

// 年収を年齢でなめらかにするとき（ageGroupBlend・ゲームの設定・仮）、この年齢（定年）をまたぐところはつながない
// （60歳で給料が下がるのは、定年・再雇用という本当の段なので）
const WAGE_STEP_AGE = 60;

// エンディングのもしも（endingWhatIfs・ゲームの設定）：60歳までの年収の差がこれより小さい候補は「効いた」に出さない
// （行動の点が少しだけ動いて、数千円の差になる候補を、いちばん効いた分かれ道にしないため）
const WHATIF_MIN_DIFF = 10000;


// ---------- 選択肢 ----------

// 画面の選択肢（value はプログラム用の名前、label は画面に出す文字）
const OPTIONS = {
  sex: [
    { value: "none",   label: "答えない" },
    { value: "male",   label: "男性" },
    { value: "female", label: "女性" },
  ],
  // value は DATA.rent.byPrefecture の名前と同じにしてある
  region: [
    { value: "tokyo",    label: "東京都" },
    { value: "kanagawa", label: "神奈川県" },
    { value: "osaka",    label: "大阪府" },
    { value: "tottori",  label: "鳥取県" },
    { value: "national", label: "その他（全国平均）" },
  ],
  highSchool: [
    { value: "public",  label: "公立" },
    { value: "private", label: "私立" },
  ],
  university: [
    { value: "none",           label: "進学しない" },
    { value: "national",       label: "国公立" },
    { value: "privateArts",    label: "私立文系" },
    { value: "privateScience", label: "私立理系" },
  ],
  // value は DATA.playerDefaults の byHousing の名前と同じにしてある
  housing: [
    { value: "parents", label: "実家" },
    { value: "alone",   label: "一人暮らし" },
  ],
};

// 時間配分の項目
const TIME_ITEMS = [
  { key: "study",   label: "勉強" },
  { key: "work",    label: "バイト" },
  { key: "play",    label: "遊び" },
  { key: "jobHunt", label: "就活の準備" },
  { key: "rest",    label: "休み" },
];

// キャラクターの項目の名前の一覧（この順番で処理・表示する）
// ※ housing（住まい）は、住まいで初期値が変わる項目より「前」に置くこと
const CHARACTER_FIELDS = [
  "currentAge",
  "sex",
  "region",
  "highSchool",
  "university",
  "largeCompanyShare",
  "housing",
  "scholarshipTotal",
  "savings",
  "partTimeMonthly",
  "monthlySaving",
  "allowance",
  "livingCost",
  "time",
];

// 住まいで意味が変わる項目
//   一人暮らし：仕送り（親から）・生活費（家賃をふくむ）
//   実家　　　：小遣い（親から）・生活費（自分で払う分）
const HOUSING_MONEY_FIELDS = ["allowance", "livingCost"];

// お金の項目（入力チェックで使う）
const MONEY_FIELDS = [
  { key: "scholarshipTotal", label: "奨学金" },
  { key: "savings",          label: "今の貯金" },
  { key: "partTimeMonthly",  label: "バイト収入" },
  { key: "monthlySaving",    label: "毎月の貯金" },
  { key: "allowance",        label: "仕送り・小遣い" },
  { key: "livingCost",       label: "生活費" },
];


// ---------- 初期値（日本の平均・仮） ----------

// ある項目の初期値のデータ（value・source・kari など）を返す関数
// 項目の名前と DATA の名前がちがうものは、ここで対応させる
function getDefaultInfo(field) {
  if (field === "scholarshipTotal") {
    return DATA.scholarship.averageTotal;
  }
  if (field === "time") {
    return DATA.playerDefaults.timeAllocation;
  }
  if (field === "allowance") {
    return byHousingInfo(DATA.playerDefaults.parentsStudent.allowance, DATA.playerDefaults.allowanceAlone);
  }
  if (field === "livingCost") {
    return byHousingInfo(DATA.playerDefaults.parentsStudent.spending, DATA.playerDefaults.livingCostAlone);
  }
  if (field === "largeCompanyShare") {
    return nationalLargeShareInfo();
  }
  return DATA.playerDefaults[field];
}

// 「大学の就職先：1,000人以上の割合（%）」の初期値（全国平均）の情報を返す関数
// DATA の割合（0.348 など）を、入力欄と同じ「%」の数（34.8）にする
function nationalLargeShareInfo() {
  const share = DATA.jobHunting.companySizeShare;
  return {
    value: Math.round(share.value.large * 1000) / 10,
    kari: true,
    source: share.source + (share.old ? "（" + share.year + "年の古いデータ）" : ""),
  };
}

// 実家と一人暮らしで初期値がちがう項目の情報を、1つにまとめる関数
// parents：自宅生のデータ、alone：一人暮らしのデータ（どちらも data.js）
function byHousingInfo(parents, alone) {
  return {
    byHousing: { parents: parents.value, alone: alone.value },
    kari: !!(parents.kari || alone.kari),
    source: "自宅生：" + parents.source + "（" + parents.year + "年）／一人暮らし：" + alone.source + "（" + alone.year + "年）",
  };
}

// 住まいの初期値（空欄のとき）
function getDefaultHousing() {
  return DATA.playerDefaults.housing.value;
}

// ある項目の初期値（数字や選択肢の名前）だけを返す関数
// housing：住まい（"parents" か "alone"）。住まいで初期値が変わる項目で使う
function getDefaultValue(field, housing) {
  const info = getDefaultInfo(field);

  // 住まいで値が変わる項目（byHousing がある項目）
  if (info.byHousing) {
    const key = housing || getDefaultHousing();
    return info.byHousing[key];
  }

  // 時間配分はオブジェクトなので、コピーして返す
  // （コピーしないと、あとで変更したときに DATA の中身まで変わってしまう）
  if (field === "time") {
    return Object.assign({}, info.value);
  }
  return info.value;
}


// ---------- 入力チェック ----------

// 入力が正しいかを調べて、まちがいの説明のリストを返す関数
// （まちがいがなければ、空のリスト [] を返す）
// input の中の null は「空欄」という意味
function validateInput(input) {
  const errors = [];

  // 年齢：0〜59 の整数
  if (input.currentAge !== null) {
    if (!Number.isInteger(input.currentAge) ||
        input.currentAge < 0 || input.currentAge > MAX_START_AGE) {
      errors.push("年齢は 0〜" + MAX_START_AGE + " の整数で入れてください。");
    }
  }

  // お金：0 以上の整数
  for (const item of MONEY_FIELDS) {
    const value = input[item.key];
    if (value !== null && value !== undefined &&
        (!Number.isInteger(value) || value < 0)) {
      errors.push(item.label + "は 0 以上の整数で入れてください。");
    }
  }

  // 時間配分：どれか1つでも入れたら、合計がちょうど10になること
  if (input.time !== null) {
    let total = 0;
    let allOk = true;
    for (const item of TIME_ITEMS) {
      const points = input.time[item.key];
      if (!Number.isInteger(points) || points < 0) {
        allOk = false;
      }
      total += points;
    }
    if (!allOk) {
      errors.push("時間の使い方は 0 以上の整数で入れてください。");
    } else if (total !== TIME_TOTAL) {
      errors.push("時間の使い方の合計を " + TIME_TOTAL + " にしてください（いまは " + total + "）。");
    }
  }

  return errors;
}


// ---------- キャラクターを作る ----------

// 入力からキャラクターを作る関数（自分モード）
// 空欄（null）の項目は、初期値（平均・仮）を使う
function createCharacter(input) {
  const character = {
    mode: "self",
    usedDefault: [], // 初期値を使った項目の名前のリスト（確認画面で「平均」「仮」と表示するため）
  };

  for (const field of CHARACTER_FIELDS) {
    const value = input[field];
    if (value === null || value === undefined || value === "") {
      // 住まいはこの前に決まっているので、住まいに合った初期値を使える
      character[field] = getDefaultValue(field, character.housing);
      character.usedDefault.push(field);
    } else {
      character[field] = value;
    }
  }

  fixForNoUniversity(character);
  return character;
}

// 「初期値を使った」リストから、ある項目を外す関数
function removeUsedDefault(character, field) {
  character.usedDefault = character.usedDefault.filter(function (f) {
    return f !== field;
  });
}

// 大学に行かない人は、大学生の項目を使わないようにする関数
function fixForNoUniversity(character) {
  // 奨学金を空欄にしていたなら 0 にする（借りていない人も空欄にするので。2026-12-07 ユーザー：大学に行く人も 0）
  if (character.usedDefault.includes("scholarshipTotal")) {
    character.scholarshipTotal = 0;
    removeUsedDefault(character, "scholarshipTotal");
  }
  if (character.university !== "none") {
    return;
  }
  // 時間配分は大学生だけのものなので、なしにする
  character.time = null;
  removeUsedDefault(character, "time");
  // 大学の就職先の割合も、大学生だけのもの
  character.largeCompanyShare = null;
  removeUsedDefault(character, "largeCompanyShare");
}


// ---------- ランダムキャラ ----------

// min〜max の整数をランダムに1つ返す関数
function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

// 選択肢のリストから、ランダムに1つ選んで value を返す関数（どれも同じ確率）
function pickRandom(list) {
  return list[randomInt(0, list.length - 1)].value;
}

// 割合（重み）つきで、ランダムに1つ選ぶ関数
// weights の例：{ national: 0.2, privateArts: 0.4, privateScience: 0.4 }
// 割合が大きいものほど選ばれやすい
// random：ランダムな数を出す関数（シード付きランダムを使うとき）。なければ Math.random
function pickWeighted(weights, random) {
  random = random || Math.random;
  let total = 0;
  for (const key in weights) {
    total += weights[key];
  }
  let r = random() * total;
  for (const key in weights) {
    r -= weights[key];
    if (r < 0) {
      return key;
    }
  }
  // 計算の誤差で最後まで来たときは、最後の項目を返す
  const keys = Object.keys(weights);
  return keys[keys.length - 1];
}

// 大学をランダムに選ぶ関数
// 進学するかどうか：進学率のデータがまだないので、選択肢の数で等分（仮）
// 進学する場合：DATA の学部生の割合（国立・公立・私立）を使う
function randomUniversity() {
  if (Math.random() < 1 / OPTIONS.university.length) {
    return "none";
  }
  const share = DATA.playerDefaults.university.share;
  // 私立のうち文系の割合（data.js から読む）
  const privateArtsRate = DATA.playerDefaults.university.privateArtsShare;
  // 国立＋公立 → 「国公立」、私立 → 文系と理系に分ける
  return pickWeighted({
    national: share.national + share.public,
    privateArts: share.private * privateArtsRate,
    privateScience: share.private * (1 - privateArtsRate),
  });
}

// 時間の10ポイントを、ランダムに5つの項目に配る関数
function randomTime() {
  const time = {};
  for (const item of TIME_ITEMS) {
    time[item.key] = 0;
  }
  // 1ポイントずつ、ランダムな項目に足していく
  for (let i = 0; i < TIME_TOTAL; i++) {
    const item = TIME_ITEMS[randomInt(0, TIME_ITEMS.length - 1)];
    time[item.key] += 1;
  }
  return time;
}

// 1,000円単位に丸める関数（ランダムな金額を見やすくするため）
function roundTo1000(yen) {
  return Math.round(yen / 1000) * 1000;
}

// 平均の金額を、ランダムに 0.5〜1.5倍 にする関数（人によるちがいを出すため）
function varyAmount(average) {
  return roundTo1000(average * (0.5 + Math.random()));
}

// ランダムキャラを作る関数
// ※ 割合のデータがない項目は、どの選択肢も同じ確率で選ぶ（仮）
function createRandomCharacter() {
  const housing = pickRandom(OPTIONS.housing);
  const savingsInfo = DATA.playerDefaults.savings;

  const character = {
    mode: "random",
    usedDefault: [],
    currentAge: randomInt(RANDOM_AGE_MIN, RANDOM_AGE_MAX),
    // 「答えない」は選ばない（ランダムキャラは男性か女性）
    sex: pickRandom(OPTIONS.sex.filter(function (o) { return o.value !== "none"; })),
    region: pickRandom(OPTIONS.region),
    highSchool: pickRandom(OPTIONS.highSchool),
    university: randomUniversity(),
    // 大学ごとのデータがまだないので、全国平均（仮）
    largeCompanyShare: getDefaultValue("largeCompanyShare"),
    housing: housing,
    // 奨学金：借りる人の割合のデータがまだないので、半分の確率（仮）
    scholarshipTotal: Math.random() < 0.5 ? 0 : getDefaultValue("scholarshipTotal"),
    // 貯金：貯金をしている人の割合（DATA）で、するかどうかを決める
    savings: Math.random() < savingsInfo.share ? varyAmount(savingsInfo.value) : 0,
    // バイト収入・毎月の貯金：住まいに合った平均をもとにする
    partTimeMonthly: varyAmount(getDefaultValue("partTimeMonthly", housing)),
    monthlySaving: varyAmount(getDefaultValue("monthlySaving", housing)),
    // 仕送り（実家なら小遣い）・生活費：住まいに合った平均をもとにする
    allowance: varyAmount(getDefaultValue("allowance", housing)),
    livingCost: varyAmount(getDefaultValue("livingCost", housing)),
    time: randomTime(),
  };

  // 大学に行かないキャラは、奨学金と時間配分をなしにする
  if (character.university === "none") {
    character.scholarshipTotal = 0;
    character.time = null;
    character.largeCompanyShare = null;
  } else {
    character.usedDefault.push("largeCompanyShare");
  }
  return character;
}


// =============================================================
// 家計簿エンジン（1年ごとのお金の計算）
// -------------------------------------------------------------
// 毎年の計算：
//   世帯の手取り（自分 ＋ 結婚相手 ＋ 育休の給付 ＋ 児童手当）
//   − 生活費（家賃・子どもの費用をふくむ）
//   − 返済（奨学金 ＋ 住宅ローン）
//   − その年だけの出費（結婚式・出産・家の頭金）
//   ＝ 貯金の増減
// =============================================================


// ---------- 数字の計算の道具 ----------

// 2つの点 (x1, y1) と (x2, y2) を直線でつないで、x のときの y を返す関数
// （「線でつなぐ」計算。データが少ないときに、間の値を作るのに使う）
function lerp(x, x1, y1, x2, y2) {
  return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
}


// ---------- 1. 額面年収 ----------
// データ：DATA.wageCensus2025（賃金構造基本統計調査 令和7年）
// 計算のしかた（DATA.wageCensus2025.howToUse）：
//   1年目（就職した年）：
//     年収 ＝ 初任給（円/月） × （12か月 ＋ 1年目のボーナスの月数）
//   2年目から：
//     年収 ＝ 学歴別の月給[性][学歴][年齢]
//           × 会社の規模の倍率（規模別の月給[性][規模][年齢] ÷ 全体の月給[性][年齢]）
//           × 12か月 × 1000（千円 → 円） × 年収にする倍率（残業代＋ボーナス）

// ---------- 設定（統計ではない、ゲームのルール） ----------
// 就職する年齢：高卒は18歳、大卒は22歳
const WORK_START_AGE = { highSchool: 18, university: 22 };

// 年齢から、データの何番目の年齢グループかを返す関数
// 例：22歳 → "20-24" → 0番目、37歳 → "35-39" → 3番目
// グループの中は同じ値を使う（5歳ごとの階段の形になる）
// データより若い・年上の年齢は、いちばん端のグループを使う
function ageGroupIndex(age) {
  const groups = DATA.wageCensus2025.ageGroups;
  for (let i = 0; i < groups.length; i++) {
    const parts = groups[i].split("-");
    const from = Number(parts[0]);
    const to = Number(parts[1]);
    if (age >= from && age <= to) {
      return i;
    }
  }
  // どのグループにも入らないとき：若ければ最初、年上なら最後のグループ
  const firstFrom = Number(groups[0].split("-")[0]);
  return age < firstFrom ? 0 : groups.length - 1;
}

// 年齢を、となりの2つの年齢グループの「まぜ方」にする関数（年収を年齢でなめらかにするため）
// グループのまん中の年齢（例："25-29" なら 27歳）にグループの値を置き、そのあいだを線でつなぐ（ゲームの設定・仮）
// 返す値：{ index, next, weight }（値 ＝ index の値 ×（1 − weight）＋ next の値 × weight）
// 例：22歳 → 20-24 だけ（weight 0）、25歳 → 20-24 と 25-29 を 2:3 でまぜる（weight 0.6）
// いちばん若いまん中より前・いちばん年上のまん中より後は、端のグループの値のまま
function ageGroupBlend(age) {
  const groups = DATA.wageCensus2025.ageGroups;
  const mids = groups.map(function (g) {
    const parts = g.split("-");
    return (Number(parts[0]) + Number(parts[1])) / 2;
  });
  if (age <= mids[0]) {
    return { index: 0, next: 0, weight: 0 };
  }
  for (let i = 0; i < mids.length - 1; i++) {
    const nextFrom = Number(groups[i + 1].split("-")[0]);
    if (nextFrom === WAGE_STEP_AGE) {
      // 定年の前は前のグループ、定年からはあとのグループの値のまま（つながない）
      const j = age < WAGE_STEP_AGE ? i : i + 1;
      return { index: j, next: j, weight: 0 };
    }
    if (age < mids[i + 1]) {
      return { index: i, next: i + 1, weight: (age - mids[i]) / (mids[i + 1] - mids[i]) };
    }
  }
  const last = mids.length - 1;
  return { index: last, next: last, weight: 0 };
}

// 学歴の名前を、データの名前にする関数
// 大学に行かない人は高卒、それ以外は大卒として計算する
function educationKey(university) {
  return university === "none" ? "highSchool" : "university";
}

// 会社の規模の倍率 ＝ 規模別の月給 ÷ 全体（規模計）の月給
// company が決まっていない（null など）ときは 1.0（全部の会社の平均）
function companySizeFactor(sex, company, index) {
  const census = DATA.wageCensus2025;
  const bySize = census.byCompanySize[sex];
  if (!bySize[company]) {
    return 1;
  }
  return bySize[company][index] / census.all[sex][index];
}

// 1つの性別（"male" か "female"）の額面年収を計算する関数
// employment：働き方（"freeter" ならフリーター＝非正規。それ以外は正社員）
function grossIncomeForSex(sex, university, company, employment, age) {
  const census = DATA.wageCensus2025;
  const education = educationKey(university);
  const startAge = WORK_START_AGE[education];

  // 就職する前（学生）は、給料は 0（バイト代は別に計算する）
  if (age < startAge) {
    return 0;
  }

  // フリーター（非正規）：
  //   年収 ＝ 非正規の月給 × 12 × 1000 × 非正規の年収倍率（残業代の分・仮）
  //        ＋ 非正規の年間ボーナス（実データ・2021年）
  // ※ 非正規のデータは学歴・会社の規模に分かれていないので、性別と年齢だけで決まる
  // ※ ボーナスは年齢が上がってもほとんど増えないので、毎年同じ額を足す
  // ※ 1年目も同じ計算（初任給のデータは正社員のものなので使わない）
  if (employment === "freeter") {
    const index = ageGroupIndex(age);
    const monthlyPart = census.nonRegular[sex][index] * 12 * 1000 * census.nonRegularAnnualMultiplier.value;
    return monthlyPart + census.nonRegularAnnualBonus.value;
  }

  // 1年目：初任給 × （12か月 ＋ ボーナスの月数）
  // ※ 初任給は「円/月」（千円ではない）。会社の規模の倍率はかけない（データの計算方法どおり）
  if (age === startAge) {
    const starting = census.startingSalary[sex][education];
    return starting * (12 + census.firstYearBonusMonths.value);
  }

  // 2年目から
  const index = ageGroupIndex(age);

  // 学歴別の月給（千円）
  const monthly = census.byEducation[sex][education][index];
  // 会社の規模の倍率
  const sizeFactor = companySizeFactor(sex, company, index);

  // 千円/月 → 円/年 にして、残業代＋ボーナスの分をかける
  return monthly * sizeFactor * 12 * 1000 * census.annualMultiplier.value;
}

// =============================================================
// 年収の位置（大卒）：「大卒の中で、下から◯%」で年収を決める
// -------------------------------------------------------------
// データ：DATA.wageDistribution（賃金構造基本統計調査 令和7年 第3表・第1表）
//   分布は「月の所定内給与」の5つの点（下から10%・25%・真ん中・75%・90%）
// 年収 ＝ その位置の所定内給与 × 12
//        ＋ 残業代の平均 × 12（きまって支給 − 所定内・平均）
//        ＋ ボーナスの平均 ×（その位置の所定内 ÷ 平均の所定内）← ボーナスは所定内に比例する、とした（仮）
// ※ 位置は「同じ年齢の大卒の中で」の位置。年をとっても同じ位置なら、分布が広がる分だけ差も広がる
// ※ 分布は「同じ年に、ちがう年齢の人をくらべた数字」で、同じ人を追いかけた数字ではない（位置を一生同じとするのは仮）
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
const WAGE_POSITION_MIN = 0.02;  // 位置のいちばん下（下から2%）
const WAGE_POSITION_MAX = 0.98;  // 位置のいちばん上（下から98%）

// ふつうの分布（正規分布）の「下から◯%」を計算する関数（z → 0〜1）
// ※ 中の式（近似式）はむずかしいので、使い方だけ覚えればOK
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp(-z * z / 2);
  const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

// normalCdf の逆（0〜1 → z）：くり返し近づける方法（二分法）で求める
function normalInv(p) {
  let lo = -8;
  let hi = 8;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < p) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

// 分布の表で使う性別の名前（「答えない」は男女計）
function wageSexKey(sex) {
  return sex === "male" || sex === "female" ? sex : "all";
}

// 5つの点（その年齢グループ）を返す関数
// size：会社の規模（"all"／"large"／"medium"／"small"）
function wageQuantiles(sexKey, size, index) {
  const rows = DATA.wageDistribution.university[sexKey][size];
  return rows.map(function (row) { return row[index]; });
}

// 位置（0〜1）→ その位置の月の所定内給与（千円）
// 5つの点のあいだは直線でつなぐ。10%より下・90%より上は、となりの区間と同じかたむきでのばす（仮）
function wageAtPosition(quantiles, position) {
  const ps = DATA.wageDistribution.percentiles;
  const p = Math.min(WAGE_POSITION_MAX, Math.max(WAGE_POSITION_MIN, position));
  let i = 0;
  if (p > ps[ps.length - 1]) {
    i = ps.length - 2;
  } else {
    while (i < ps.length - 2 && p > ps[i + 1]) {
      i++;
    }
  }
  const slope = (quantiles[i + 1] - quantiles[i]) / (ps[i + 1] - ps[i]);
  return quantiles[i] + (p - ps[i]) * slope;
}

// 月の所定内給与（千円）→ 位置（0〜1）。wageAtPosition の逆
function positionOfWage(quantiles, wage) {
  const ps = DATA.wageDistribution.percentiles;
  let i = 0;
  if (wage > quantiles[quantiles.length - 1]) {
    i = ps.length - 2;
  } else {
    while (i < ps.length - 2 && wage > quantiles[i + 1]) {
      i++;
    }
  }
  const slope = (ps[i + 1] - ps[i]) / (quantiles[i + 1] - quantiles[i]);
  const p = ps[i] + (wage - quantiles[i]) * slope;
  return Math.min(WAGE_POSITION_MAX, Math.max(WAGE_POSITION_MIN, p));
}

// 位置（0〜1）から、1つの性別の額面年収（円/年）を計算する関数
// firstYear が true なら、1年目（ボーナスは firstYearBonusMonths か月分）
// 年齢のグループの値は、となりのグループと線でつなぐ（ageGroupBlend。25歳などで年収が段にならないように）
function grossFromPosition(sexKey, position, age, firstYear) {
  const blend = ageGroupBlend(age);
  const here = grossFromPositionInGroup(sexKey, position, blend.index, firstYear);
  if (blend.weight === 0) {
    return here;
  }
  return here * (1 - blend.weight) + grossFromPositionInGroup(sexKey, position, blend.next, firstYear) * blend.weight;
}

// 1つの年齢グループ（index）の中で、位置から額面年収（円/年）を計算する関数
function grossFromPositionInGroup(sexKey, position, index, firstYear) {
  const avg = DATA.wageDistribution.averageUniversity[sexKey];
  const base = wageAtPosition(wageQuantiles(sexKey, "all", index), position); // 所定内（千円/月）
  const overtime = Math.max(0, avg.kimatte[index] - avg.base[index]);        // 残業代など（平均・千円/月）
  let bonus;
  if (firstYear) {
    // 1年目：ボーナスは少ない（firstYearBonusMonths か月分・仮）
    bonus = base * DATA.wageCensus2025.firstYearBonusMonths.value;
  } else {
    // ボーナスは所定内に比例する、とした（仮）
    bonus = avg.bonus[index] * base / avg.base[index];
  }
  return (base * 12 + overtime * 12 + bonus) * 1000;
}

// 会社の規模の「真ん中の人」が、大卒全体の中で下から何%か（年収の位置がまだないときに使う）
function companyMedianPosition(sexKey, company, age) {
  const index = ageGroupIndex(age);
  if (!DATA.wageDistribution.university[sexKey][company]) {
    return 0.5;
  }
  const median = wageQuantiles(sexKey, company, index)[2];
  return positionOfWage(wageQuantiles(sexKey, "all", index), median);
}

// その年齢の、年収の位置（0〜1）を返す関数
// character.wagePosition：22歳で決まった位置（大卒・正社員）
// まだないとき（古いデータ）は、会社の規模の真ん中の人の位置にする
// ※ 社会人の選択（転職・管理職）やイベントで動く分は、あとで wagePositionShift に足す
function wagePositionAt(character, age) {
  const sexKey = wageSexKey(character.sex);
  let position;
  if (typeof character.wagePosition === "number") {
    position = character.wagePosition;
  } else {
    position = companyMedianPosition(sexKey, character.company, age);
  }
  // 位置の動き（イベント・社会人の選択）
  position = positionAfterEvents(character, age, position);
  return Math.min(WAGE_POSITION_MAX, Math.max(WAGE_POSITION_MIN, position));
}

// イベントで動いたあとの位置（0〜1）を返す関数
// base：22歳で決まった位置
// 失業して正社員をさがした（"regular"）：再就職の給料の変わり方（増えた・同じ・へった）のサイコロで、
//   「その年齢の給料 × 倍率」が大卒の中で何%になるかを計算して、位置を動かす（そのあとも、その位置のまま）
// ※ 社会人の選択（転職・管理職）も、あとでここに足す
function positionAfterEvents(character, age, base) {
  const sexKey = wageSexKey(character.sex);
  let position = base;
  for (const e of layoffEvents(character)) {
    if (e.age > age) {
      break;
    }
    if (e.choice !== "regular") {
      continue;
    }
    const quantiles = wageQuantiles(sexKey, "all", ageGroupIndex(e.age));
    const multiplier = layoffWageMultiplier(character, e.age, !!character.layoffExpected);
    position = positionOfWage(quantiles, wageAtPosition(quantiles, position) * multiplier);
  }
  return position;
}

// フリーターの年収の出典（ボーナスは実データ、残業代の倍率は仮）
// 出典の文の後ろにつけて使う
function freeterIncomeSource() {
  const bonus = DATA.wageCensus2025.nonRegularAnnualBonus;
  return "／非正規のボーナス：" + bonus.source + (bonus.old ? "（" + bonus.year + "年の少し古いデータ）" : "") +
    "／非正規の残業代の倍率は仮";
}

// ---------- 経済シナリオ（ステップ9） ----------
// 楽観 ＝ 2024年財政検証「成長型経済移行・継続ケース」、悲観 ＝「過去30年投影ケース」
// ゲームのお金は、すべて「今のお金の価値」で表す（物価は上がらない、とする）
// → 給料は「実質賃金の上昇率」の分だけ、毎年すこしずつ上がる
const SCENARIO_LABELS = { optimistic: "楽観", pessimistic: "悲観" };

// プレイヤーの選んだシナリオ（"optimistic"／"pessimistic"／"random"）を決める関数
// "random" のときは、シードで決める（同じシードなら同じシナリオ ＝「もしも」でくらべられる）
function resolveScenario(choice, seed) {
  if (choice === "optimistic" || choice === "pessimistic") {
    return choice;
  }
  // 就職の運とは別の乱数にするため、シードを少し変えて使う
  const random = createRandom((seed ^ 0x5CE7A110) >>> 0);
  return random() < 0.5 ? "optimistic" : "pessimistic";
}

// キャラクターのシナリオのデータ（決まっていなければ null）
function scenarioOf(character) {
  return character.scenario ? DATA.pension.scenario[character.scenario] : null;
}

// 実質賃金の上昇の倍率：今の年齢から何年たったか × シナリオの上昇率
// 例：年1.5% で 20年たつと 1.015 の 20乗 ＝ 約1.35倍
// シナリオが決まっていないときは 1（上がらない）
function wageGrowthFactor(character, age) {
  const s = scenarioOf(character);
  if (!s) {
    return 1;
  }
  const years = Math.max(0, age - character.currentAge);
  return Math.pow(1 + s.realWageGrowth, years);
}

// 年収の位置のしくみを使うか：大卒・正社員で、働きはじめたあと
// （高卒の人は、まだ分布のデータを入れていないので、今までの計算のまま）
function usesWagePosition(character, age) {
  return educationKey(character.university) === "university" &&
    character.employment !== "freeter" &&
    age >= WORK_START_AGE.university;
}

// 額面年収（1年）を計算する関数
// 大卒・正社員：年収の位置で決める（usesWagePosition）
// それ以外：性別が「答えない」のときは、男性と女性の平均にする
// 経済シナリオの「実質賃金の上昇」をかける
function grossIncome(character, age) {
  let income;
  const c = character;
  if (usesWagePosition(c, age)) {
    // 大卒・正社員：年収の位置で決める（性別が「答えない」なら男女計の分布）
    income = grossFromPosition(wageSexKey(c.sex), wagePositionAt(c, age), age, age === WORK_START_AGE.university);
  } else if (c.sex === "male" || c.sex === "female") {
    income = grossIncomeForSex(c.sex, c.university, c.company, c.employment, age);
  } else {
    const male = grossIncomeForSex("male", c.university, c.company, c.employment, age);
    const female = grossIncomeForSex("female", c.university, c.company, c.employment, age);
    income = (male + female) / 2;
  }
  // 失業（イベント）があれば、その影響を入れる
  income = grossWithLayoffs(c, age, income);
  // 介護（イベント）で仕事を休んだ・やめたら、その影響を入れる
  income = grossWithCare(c, age, income);
  return Math.round(income * wageGrowthFactor(character, age));
}


// ---------- 2. 手取り ----------

// 手取り率を返す関数
// DATA.takeHomeRate.table の間は直線でつなぐ
// 表より小さい年収・大きい年収は、表のいちばん端の率を使う
function getTakeHomeRate(gross) {
  const table = DATA.takeHomeRate.table;
  const first = table[0];
  const last = table[table.length - 1];

  if (gross <= first.income) {
    return first.rate;
  }
  if (gross >= last.income) {
    return last.rate;
  }
  for (let i = 0; i < table.length - 1; i++) {
    const a = table[i];
    const b = table[i + 1];
    if (gross >= a.income && gross <= b.income) {
      return lerp(gross, a.income, a.rate, b.income, b.rate);
    }
  }
  return last.rate;
}


// ---------- 3. ライフイベントの選択（結婚・子ども・家） ----------
// プレイヤーの選択は character.life に「データ」として入れておく。
// 計算（下の simulateYear）は、これを読むだけ。
// → 「もしも」比較（ステップ10）で、選択を1つ変えて計算しなおせる
//
// character.life の形：
//   marriageAge：結婚した年齢（しないなら null）
//   partnerWorks：結婚相手が働くか（true ＝ 共働き）
//   partnerJob：共働きの相手の働き方（"regular" ＝ 正社員、"nonRegular" ＝ パート・非正規）
//               結婚する前は、どちらも正社員として働いていた、とする
//   childBirthAges：子どもが生まれたときの、プレイヤーの年齢のリスト（例：[30, 32]）
//   childrenDone：「もう子どもはもたない」を選んだか
//   school：子どもの学校（"public" ＝ 公立、"private" ＝ 私立）
//   house：家を買ったとき { type: DATA.house.types の名前, age: 買った年齢 }（買わないなら null）

// ---------- 設定（ゲームのルール。統計ではない） ----------
const MAX_CHILDREN = 3;               // 子どもは3人まで
const PARENTAL_LEAVE_MONTHS = 12;     // 育休は1年（子どもが生まれた年）
const LEAVE_FIRST_MONTHS = 6;         // 育休の最初の6か月（180日）は 67%、残りは 50%
const CHILD_UNIVERSITY_AGES = [18, 19, 20, 21]; // 子どもが大学に行く年齢（全員が行く、とする）
const PRIVATE_SCHOOL_AGES = [3, 17];  // 幼稚園〜高校の教育費（公立／私立）を、3〜17歳（15年）に分ける

// 何も選んでいないときの life（結婚しない・子どもなし・賃貸）
function emptyLife() {
  return { marriageAge: null, partnerWorks: true, partnerJob: "regular", childBirthAges: [], childrenDone: false, school: "public", house: null };
}

// character.life を返す関数（古いセーブデータで life がないときも動くように）
function lifeOf(character) {
  return character.life || emptyLife();
}

// その年齢で結婚しているか
function isMarried(character, age) {
  const life = lifeOf(character);
  return life.marriageAge !== null && age >= life.marriageAge;
}

// その年齢で家を持っているか（買った年から）
function ownsHouse(character, age) {
  const life = lifeOf(character);
  return life.house !== null && age >= life.house.age;
}

// 結婚相手の性別（プレイヤーが「答えない」ときは null ＝ 男女の平均）
function partnerSex(character) {
  if (character.sex === "male") {
    return "female";
  }
  if (character.sex === "female") {
    return "male";
  }
  return null;
}

// 子どもを産むのはだれか："self"（プレイヤー）か "partner"（結婚相手）
// プレイヤーが女性なら自分。男性・「答えない」なら相手（「答えない」は仮のルール）
function motherIs(character) {
  return character.sex === "female" ? "self" : "partner";
}

// その年に子どもが生まれたか
function isBirthYear(character, age) {
  return lifeOf(character).childBirthAges.indexOf(age) !== -1;
}


// ---------- 4. 結婚相手の年収 ----------
// 相手は同じ年齢で、学歴・会社の規模は「平均」（賃金構造基本統計調査の 学歴計・企業規模計）とする

// 1つの性別の、平均の額面年収
function averageGrossForSex(sex, age) {
  const census = DATA.wageCensus2025;
  const index = ageGroupIndex(age);
  return census.all[sex][index] * 12 * 1000 * census.annualMultiplier.value;
}

// 結婚相手の「ふだんの」額面年収（育休は考えない）
function partnerNormalGross(character, age) {
  const life = lifeOf(character);
  if (!isMarried(character, age) || !life.partnerWorks) {
    return 0;
  }
  return partnerGrossIfWorking(character, age);
}

// 1つの性別の、パート・非正規の額面年収（フリーターと同じ計算）
// ※ 非正規のデータは学歴・会社の規模に分かれていないので、性別と年齢だけで決まる
function nonRegularGrossForSex(sex, age) {
  return grossIncomeForSex(sex, "privateArts", null, "freeter", age);
}

// 相手が働いていたら、その年齢の額面年収はいくらか（結婚しているかは見ない）
// 正社員：同じ年齢の平均（一般労働者）
// パート・非正規（partnerJob が "nonRegular"）：結婚したあとは、非正規の年収（結婚する前は正社員）
// ※ 相手の給料も、経済シナリオの「実質賃金の上昇」で上がる
function partnerGrossIfWorking(character, age) {
  const sex = partnerSex(character);
  const life = lifeOf(character);
  const partTime = life.partnerJob === "nonRegular" && life.marriageAge !== null && age >= life.marriageAge;
  const grossFor = partTime ? nonRegularGrossForSex : averageGrossForSex;
  let gross;
  if (sex) {
    gross = grossFor(sex, age);
  } else {
    gross = (grossFor("male", age) + grossFor("female", age)) / 2;
  }
  return Math.round(gross * wageGrowthFactor(character, age));
}

// 育児休業給付（1年ぶん）：休む前の月給 × （6か月 × 67% ＋ 6か月 × 50%）
// normalGross：休む人の、ふだんの額面年収
// ※ 給付は税金がかからないので、そのまま手取りになる
function parentalLeaveBenefit(normalGross) {
  const leave = DATA.lifeEvents.parentalLeave;
  const monthly = normalGross / 12;
  const later = PARENTAL_LEAVE_MONTHS - LEAVE_FIRST_MONTHS;
  return Math.round(monthly * (LEAVE_FIRST_MONTHS * leave.first180days + later * leave.after180days));
}


// ---------- 5. 生活費 ----------

// 物価の倍率：何年たったかで、物価が何倍になったかを返す関数
// 例：年2% で 10年たつと 1.02 の 10乗 ＝ 約1.22倍
function inflationFactor(yearsPassed) {
  return Math.pow(1 + DATA.inflation.rate.value, yearsPassed);
}

// ファミリー向けの家賃（1か月）を返す関数
// 東京都 → 東京23区、大阪府 → 大阪市 のデータ。ほかはまだデータがない
// データがないときは、その地域のワンルームの家賃を代わりに使う（仮・安めになる）
// 返す値：{ value: 家賃, kari: 仮かどうか, source: 出典 }
function familyRentMonthly(region) {
  const family = DATA.lifeEvents.familyRent;
  const map = { tokyo: family.tokyo23ku, osaka: family.osakaCity };
  const data = map[region] || family.national;
  if (data && data.value !== null) {
    // 東京都・大阪府の全体ではなく、23区・大阪市のデータなので「仮」とする
    return { value: data.value, kari: true, source: data.source };
  }
  const rents = DATA.rent.byPrefecture;
  const oneRoom = rents[region] || rents.national;
  return { value: oneRoom.value, kari: true, source: oneRoom.source + "（ワンルームの家賃で代用・仮）" };
}

// 子ども1人の、その年の「追加の」教育費
// childAge：子どもの年齢（生まれた年 ＝ 0歳）
// ※ 子どもの毎日の生活費（食費・服・公立の学校など）は、家族の生活費
//    （単身の生活費 × 人数の倍率）にふくまれている。だから childRearing（子育て費）は足さない
//    ここで足すのは、その中に入っていない「私立 − 公立」の差と、大学の費用だけ
function childCostForAge(character, childAge) {
  const life = lifeOf(character);
  let cost = 0;

  if (CHILD_UNIVERSITY_AGES.indexOf(childAge) !== -1) {
    // 大学：1年目は入学費用も
    const uni = DATA.education.university;
    cost += uni.perYear.value;
    if (childAge === CHILD_UNIVERSITY_AGES[0]) {
      cost += uni.entrance.value;
    }
  }

  // 幼稚園〜高校：すべて公立／すべて私立の合計を、15年に分けて足す
  // （生活費のもとから家計調査の「教育」を引いたので、公立の分もここで足す）
  const from = PRIVATE_SCHOOL_AGES[0];
  const to = PRIVATE_SCHOOL_AGES[1];
  if (childAge >= from && childAge <= to) {
    const k = DATA.education.kindergartenToHighSchool;
    cost += (life.school === "private" ? k.allPrivate.value : k.allPublic.value) / (to - from + 1);
  }
  return cost;
}

// 子ども1人の、その年の児童手当（1年）
// order：何人目か（0 ＝ 1人目）
function childAllowanceForAge(childAge, order) {
  const a = DATA.lifeEvents.childAllowance;
  if (childAge >= a.untilAge) {
    return 0;
  }
  let monthly;
  if (order >= 2) {
    monthly = a.thirdChildOrLater;   // 3人目から
  } else if (childAge < 3) {
    monthly = a.under3;
  } else {
    monthly = a.age3toHighSchool;
  }
  return monthly * 12;
}

// その年の子どもの費用・児童手当をまとめて計算する関数
// 返す値：{ count: 子どもの人数, cost: 費用, allowance: 児童手当 }
function childrenYearly(character, age) {
  const births = lifeOf(character).childBirthAges.slice().sort(function (a, b) { return a - b; });
  let count = 0;
  let cost = 0;
  let allowance = 0;
  births.forEach(function (birthAge, order) {
    if (age < birthAge) {
      return;
    }
    const childAge = age - birthAge;
    count += 1;
    cost += childCostForAge(character, childAge);
    allowance += childAllowanceForAge(childAge, order);
  });
  return { count: count, cost: Math.round(cost), allowance: allowance };
}

// 子ども1人の、その年の「生活の分」（1年・円・今の水準）：食費・衣類・生活用品など（DATA.childRearing.livingByAge）
// 教育費は childCostForAge で別に足す。保育費は 3〜5歳 だけのぞく（文部科学省の学習費の幼稚園と重なる）
// 18歳から（大学）は 高3 の値（仮）
function childLivingForAge(childAge) {
  const t = DATA.childRearing.livingByAge;
  const i = Math.min(childAge, t.food.length - 1);
  const from = PRIVATE_SCHOOL_AGES[0];
  const nursery = childAge >= from && childAge <= from + 2 ? 0 : t.childcare[i];
  return t.clothing[i] + t.food[i] + t.goods[i] + t.medical[i] + nursery + t.phone[i] + t.allowance[i] + t.events[i] + t.leisure[i];
}

// 家にいる子どもの人数（生まれた年から、大学を出るまで ＝ 家族の人数に入れる）
function childrenAtHome(character, age) {
  const lastAge = CHILD_UNIVERSITY_AGES[CHILD_UNIVERSITY_AGES.length - 1];
  return lifeOf(character).childBirthAges.filter(function (b) {
    return age >= b && age - b <= lastAge;
  }).length;
}

// 世帯の人数（結婚していれば2人 ＋ 家にいる子ども）
function householdSize(character, age) {
  return isMarried(character, age) ? 2 + childrenAtHome(character, age) : 1;
}

// 単身の勤労者の生活費（1か月）：年齢で、使うデータを変える（34歳以下／35〜59歳）
function singleMonthlyLiving(age) {
  return age <= 34 ? DATA.livingCost.singleUnder34.value : DATA.livingCost.single35to59.value;
}

// 結婚した世帯の生活費（1か月・住居費をのぞく）：世帯の年収（今の水準）で決める
// 家計調査 2025 第2-4表（年間収入五分位）の5つの階級の「平均の年収 → 消費支出 − 住居 − 教育関係費」を線でつなぐ
// 人数では変えない（ゲームの決めごと・仮）：同じ調査の世帯人員別では、人数が多い世帯ほど収入も多く、
//   手取りのうち使う割合は 2〜5人で 61〜63% とほぼ同じ（第3-1表。同じ収入どうしのくらべではない）。教育費（幼稚園〜大学）は別に足す
// 子どもの生活の分（国立成育医療研究センター 2024）は足さない（2026-12-07 ユーザー：案A。足すと 片働き・子2・家 の60歳の貯金が
//   −617万 → −3,935万になり、現実の純資産と大きくずれたため。同じ収入で子どもの数がちがう世帯の差のデータが見つかったら見なおす：todo）
// 教育関係費（給食・制服・大学生への仕送りもふくむ）を引くのは、子どもの教育費（幼稚園〜大学）を childCostForAge で別に足すから
// 大学生の子への仕送りは、ゲームでは数えていない（仮）。習い事の月謝は少し二重（仮）
// 一番下の階級より下・一番上の階級より上は、端の値のまま（仮）
function familyMonthlyByIncome(householdGrossToday) {
  const t = DATA.consumptionByIncome.workers2025;
  const points = t.income.map(function (inc, i) {
    return { x: inc, y: t.spending[i] - t.housing[i] - t.educationRelated[i] };
  });
  if (householdGrossToday <= points[0].x) {
    return points[0].y;
  }
  for (let i = 1; i < points.length; i++) {
    if (householdGrossToday <= points[i].x) {
      const share = (householdGrossToday - points[i - 1].x) / (points[i].x - points[i - 1].x);
      return points[i - 1].y + (points[i].y - points[i - 1].y) * share;
    }
  }
  return points[points.length - 1].y;
}

// 世帯のふだんの額面年収（育休で 0 になる前の給料。生活費を決めるのに使う）
function householdNormalGross(character, age) {
  return grossIncome(character, age) + partnerNormalGross(character, age);
}

// 生活費（1年）を計算する関数
// ※ DATA.livingCost（一人暮らし）には家賃がふくまれている
// ※ 家族の生活費 ＝ 世帯の年収で決めた生活費（住居費をのぞく。familyMonthlyByIncome）
//    子どもの毎日の生活費もこの中に入っている。家賃・住宅ローンは別に足す（二重に数えない）
//
//   一人暮らし・賃貸：単身の生活費 − 住居費 ＋ 地域のワンルームの家賃
//   一人暮らし・持ち家：単身の生活費 − 住居費（家のお金は「返済」の住宅ローンで数える）
//   結婚・賃貸：年収で決めた生活費（住居費をのぞく）＋ ファミリー向けの家賃
//   結婚・持ち家：年収で決めた生活費（住居費をのぞく）（家のお金は「返済」の住宅ローンで数える）
//   子ども：教育費（幼稚園〜高校の公立／私立・大学）だけを足す
//
// ※ 経済シナリオで給料（実質）が上がると、生活費（住居費をのぞく）も同じ倍率で上がる、とする
//    根拠：手取りのうち生活費に使う割合（平均消費性向）は、2020〜2025年の6年間ずっと 61〜65%
//    （DATA.consumptionPropensity：総務省「家計調査」二人以上の勤労者世帯）
//    → 収入が伸びると、生活費もほぼ同じ割合で伸びている
//    家賃・住宅ローン・教育費（幼稚園〜大学）は「値段」なので、上げない（今のお金の価値のまま）
//
// householdGross：世帯のふだんの額面年収（書かなければ、ここで計算する）
// 返す値：{ base: 生活費（住居費をのぞく）, regional: 家賃, children: 子どもの追加の教育費, size: 人数, growth: 上がった倍率, total: 合計 }
function livingCostYearly(character, age, yearsPassed, householdGross) {
  const factor = inflationFactor(yearsPassed);
  const rents = DATA.rent.byPrefecture;
  const owns = ownsHouse(character, age);

  const size = householdSize(character, age);
  const housing = DATA.lifeEvents.familyLivingCost.housingInLivingCost;
  const growth = wageGrowthFactor(character, age);
  let monthly;
  let housingInside;
  let rentMonthly = 0;
  if (isMarried(character, age)) {
    // 家族：年収で決めた生活費（住居費はもう引いてある）＋（賃貸なら家賃。持ち家ならローンは「返済」で数える）
    const gross = householdGross === undefined ? householdNormalGross(character, age) : householdGross;
    monthly = familyMonthlyByIncome(gross / growth);
    housingInside = 0;
    if (!owns) {
      rentMonthly = familyRentMonthly(character.region).value;
    }
  } else {
    // 一人：単身の生活費 − その中の住居費 ＋（賃貸なら地域のワンルームの家賃。持ち家ならローンは「返済」で数える）
    monthly = singleMonthlyLiving(age);
    housingInside = housing.singleWorker.value;
    if (!owns) {
      rentMonthly = (rents[character.region] || rents.national).value;
    }
  }

  // 1年ぶん（× 12）にして、物価の上がりぶんをかける
  // 住居費をのぞいた生活費だけ、給料と同じ倍率（経済シナリオ）で上げる
  const base = Math.round((monthly - housingInside) * 12 * factor * growth);
  const regional = Math.round(rentMonthly * 12 * factor);
  const children = Math.round(childrenYearly(character, age).cost * factor);
  return { base: base, regional: regional, children: children, size: size, growth: growth, total: base + regional + children };
}


// ---------- 6. 返済 ----------

// 奨学金の返済（1年）
// 合計 ÷ 返済年数 を、返済開始の年齢から毎年返す（仮）
function scholarshipRepaymentYearly(character, age) {
  const total = character.scholarshipTotal || 0;
  const startAge = DATA.scholarship.repayStartAge.value;
  const years = DATA.scholarship.repayYears.value;

  if (total <= 0 || age < startAge || age >= startAge + years) {
    return 0;
  }
  const perYear = Math.round(total / years);
  // 最後の年は「残り全部」を返す（四捨五入のずれで、合計が少しちがわないように）
  if (age === startAge + years - 1) {
    return total - perYear * (years - 1);
  }
  return perYear;
}

// 住宅ローンの返済（1年）：毎月の返済 × 12 を、買った年から返済期間のあいだ
// ※ 毎月の返済額は DATA.house（フラット35利用者の平均）。物価が上がっても変わらない
function mortgageYearly(character, age) {
  const house = lifeOf(character).house;
  if (!house) {
    return 0;
  }
  const years = DATA.lifeEvents.mortgageYears.value;
  if (age < house.age || age >= house.age + years) {
    return 0;
  }
  return DATA.house.types[house.type].monthly * 12;
}

// fromAge 歳から先に返す、奨学金の残り
function scholarshipLeftFrom(character, fromAge) {
  let total = 0;
  for (let a = fromAge; a <= LAST_WORK_AGE; a++) {
    total += scholarshipRepaymentYearly(character, a);
  }
  return total;
}

// afterAge 歳より後に残っている住宅ローン（例：60歳の時点で、あといくら返すか）
function mortgageLeftAfter(character, afterAge) {
  const house = lifeOf(character).house;
  if (!house) {
    return 0;
  }
  const lastAge = house.age + DATA.lifeEvents.mortgageYears.value - 1;
  let total = 0;
  for (let a = afterAge + 1; a <= lastAge; a++) {
    total += mortgageYearly(character, a);
  }
  return total;
}


// afterAge 歳より後に残っている住宅ローンの「元本」（利息をのぞく。現実の「負債」とくらべるときに使う）
// 借りた額（価格 − 頭金）・毎月の返済・返済年数（どれも DATA）から月の金利を逆算し、
// のこりの返済を、その金利で今の価値にもどす（元利均等返済とした・仮）
function mortgagePrincipalLeftAfter(character, afterAge) {
  const house = lifeOf(character).house;
  if (!house) {
    return 0;
  }
  const type = DATA.house.types[house.type];
  const months = DATA.lifeEvents.mortgageYears.value * 12;
  const loan = type.price - type.downPayment;
  // 毎月の返済の今の価値の合計（月の金利 r）
  function presentValue(r, n) {
    return r === 0 ? type.monthly * n : type.monthly * (1 - Math.pow(1 + r, -n)) / r;
  }
  // 借りた額 ＝ presentValue(r, 全部の月) になる r を、半分ずつにして探す
  let low = 0;
  let high = 0.05;
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2;
    if (presentValue(mid, months) > loan) {
      low = mid;
    } else {
      high = mid;
    }
  }
  const lastAge = house.age + DATA.lifeEvents.mortgageYears.value - 1;
  if (afterAge < house.age) {
    return 0;  // まだ買っていない
  }
  const monthsLeft = Math.max(0, (lastAge - afterAge) * 12);
  return Math.round(presentValue(low, monthsLeft));
}


// ---------- 7. その年だけの出費（結婚式・出産・頭金） ----------
// 返す値：{ wedding, birth, downPayment, total }
function eventCostsYearly(character, age) {
  const life = lifeOf(character);
  let wedding = 0;
  let birth = 0;
  let downPayment = 0;

  if (life.marriageAge === age) {
    wedding = weddingCostAfterAid();
  }
  if (isBirthYear(character, age)) {
    // 出産費用 − 出産育児一時金（東京都だけ東京のデータ、ほかは全国平均）
    const b = DATA.birth;
    const cost = character.region === "tokyo" ? b.tokyo.value : b.national.value;
    birth = cost - b.lumpSumGrant.value;
  }
  if (life.house && life.house.age === age) {
    downPayment = DATA.house.types[life.house.type].downPayment;
  }
  return { wedding: wedding, birth: birth, downPayment: downPayment, total: wedding + birth + downPayment };
}


// ---------- 7-2. 収入に合わせた生活費（年収が高いほど、多く使う） ----------
// 生活費 ＝ 今の計算（人数・家賃・子ども）と「収入から見た下限」の大きいほう
//   消費性向：家計調査 2016年（二人以上の勤労者世帯・年間収入五分位階級別）→ 古いので「仮」
//   階級の境目：2016年の境目がないので、令和6年全国家計構造調査の境目を使う（仮）
//   世帯の年収は「今の給料の水準」に直して階級を決める（給料（実質）の伸びの分は割る）
// 返す値：手取り − 返済 − max(0, 手取り ×（1 − 消費性向）− 返済）× SAVING_SHARE_SCALE（1年）

// 世帯の年収（今の水準）から、年間収入五分位の階級（0〜4）を返す関数
// upTos：階級の上の境目（4つ）
function incomeQuintileIndex(householdGrossToday, upTos) {
  for (let i = 0; i < upTos.length; i++) {
    if (householdGrossToday <= upTos[i]) {
      return i;
    }
  }
  return upTos.length;
}

// 平均消費性向（手取りのうち使う割合）
// 結婚した世帯：家計調査 2025 第2-4表（二人以上の勤労者世帯）と、その境目
// 一人：前のまま（2016年の二人以上の勤労者世帯の割合 ＋ 全国家計構造調査の境目・仮）
function consumptionRate(character, age, householdGrossToday) {
  const c = DATA.consumptionByIncome;
  if (isMarried(character, age)) {
    return c.workers2025.propensity[incomeQuintileIndex(householdGrossToday, c.workers2025.upTo)];
  }
  const upTos = c.quintiles.slice(0, -1).map(function (q) { return q.upTo; });
  return c.propensity2016.value[incomeQuintileIndex(householdGrossToday, upTos)];
}

// 手取りのうち「使わずに残る割合（1 − 消費性向）」のうち、現金の貯金として残す倍率（ゲームの設定・仮）
// 理由：家計調査の黒字（1年の流れ）のまま貯めると、60歳の貯金が現実の残高の3〜6倍になった。
// 年齢別・収入の階級別・賃貸・一人ぐらしの純資産（DATA.realSavings）に、平均どうしで合わせた値（tools/cal.js）
// 2026-12-04 に 0.3。2026-12-05 に結婚した世帯の生活費を「年収で決める」に変えたので、合わせなおして 0.25
const SAVING_SHARE_SCALE = 0.25;

// 収入から見た生活費の下限（1年）
// repayment：その年の住宅ローン・奨学金の返済。家計調査では、返済は「使わなかった分（黒字）」の中に入る。
// だから、使わなかった分から返済を先に引き、のこりの SAVING_SHARE_SCALE だけが貯金にのこるようにする（二重に数えない）
//   下限 ＝ 手取り − 返済 − max(0, 使わなかった分 − 返済) × SAVING_SHARE_SCALE
function incomeBasedLiving(character, age, householdGross, takeHome, repayment) {
  const today = householdGross / wageGrowthFactor(character, age);
  const rate = consumptionRate(character, age, today);
  const unused = takeHome * (1 - rate);
  return Math.round(takeHome - repayment - Math.max(0, unused - repayment) * SAVING_SHARE_SCALE);
}


// ---------- 8. 1年の家計簿 ----------

// 1年ぶんの家計簿を計算して、表の1行ぶんのデータを返す関数
// savings：その年の初めの貯金
// yearsPassed：計算を始めてから何年目か（物価の計算に使う）
//
// 貯金の増減 ＝ 世帯の手取り − 生活費 − 返済 − その年だけの出費
//   世帯の手取り ＝ 自分の手取り ＋ 相手の手取り ＋ 育休の給付 ＋ 児童手当
function simulateYear(character, age, savings, yearsPassed) {
  // 大学生の年は、学生の家計簿で計算する（下の「大学4年間」のところ）
  if (isUniversityYear(character, age)) {
    return simulateStudentYear(character, age, savings, yearsPassed);
  }

  // 子どもが生まれた年は、産む人が1年育休をとる（給料のかわりに育児休業給付）
  const birthYear = isBirthYear(character, age);
  const mother = motherIs(character);

  // 自分の給料
  let gross = grossIncome(character, age);
  let leaveBenefit = 0;
  if (birthYear && mother === "self") {
    leaveBenefit += parentalLeaveBenefit(gross);
    gross = 0;
  }
  const rate = getTakeHomeRate(gross);
  const ownTakeHome = Math.round(gross * rate);

  // 結婚相手の給料
  let partnerGross = partnerNormalGross(character, age);
  if (birthYear && mother === "partner" && partnerGross > 0) {
    leaveBenefit += parentalLeaveBenefit(partnerGross);
    partnerGross = 0;
  }
  const partnerTakeHome = Math.round(partnerGross * getTakeHomeRate(partnerGross));

  // 児童手当
  const kids = childrenYearly(character, age);

  // 失業手当（基本手当）：税金はかからないので、そのまま手取り
  const unemploymentBenefit = unemploymentBenefitYearly(character, age);

  // 介護休業給付：税金はかからないので、そのまま手取り
  const careLeaveBenefit = careLeaveBenefitYearly(character, age);

  const takeHome = ownTakeHome + partnerTakeHome + leaveBenefit + kids.allowance + unemploymentBenefit + careLeaveBenefit;
  // 返済（住宅ローン・奨学金）：生活費の下限より先に計算する（下限は返済を引いてから決めるため）
  const scholarshipRepayment = scholarshipRepaymentYearly(character, age);
  const mortgage = mortgageYearly(character, age);
  const repayment = scholarshipRepayment + mortgage;
  const living = livingCostYearly(character, age, yearsPassed, householdNormalGross(character, age));
  // 収入が多い年は、生活費も多くなる（収入から見た下限より少なくはならない）
  const incomeExtra = Math.max(0, incomeBasedLiving(character, age, gross + partnerGross, takeHome, repayment) - living.total);
  living.total += incomeExtra;
  // 失業した年：生活費は、前の年より少なくはならない（ゲームの設定・仮）
  let layoffExtra = 0;
  const layoffThisYear = layoffEvents(character).some(function (e) { return e.age === age; });
  if (KEEP_LIVING_IN_LAYOFF_YEAR && layoffThisYear && !isUniversityYear(character, age - 1)) {
    const lastYear = simulateYear(character, age - 1, 0, yearsPassed - 1);
    layoffExtra = Math.max(0, lastYear.living - living.total);
    living.total += layoffExtra;
  }
  const events = eventCostsYearly(character, age);

  // 介護の費用（1年）
  const careCost = careCostYearly(character, age);

  const change = takeHome - living.total - repayment - events.total - careCost;

  return {
    age: age,
    phase: "work",                // 社会人の年（学生の年は "student"）
    allowance: 0,                 // 仕送り（学生だけ）
    partTime: 0,                  // バイト代（学生だけ）
    scholarshipIncome: 0,         // 奨学金で入ってくるお金（学生だけ）
    gross: gross,                 // 自分の額面年収（経済の伸びの分をふくむ）
    grossToday: Math.round(gross / wageGrowthFactor(character, age)), // 自分の額面年収（今の水準。経済の伸びの分をのぞく）
    takeHomeRate: rate,           // 自分の手取り率
    ownTakeHome: ownTakeHome,     // 自分の手取り
    partnerGross: partnerGross,   // 相手の額面年収（経済の伸びの分をふくむ）
    partnerGrossToday: Math.round(partnerGross / wageGrowthFactor(character, age)), // 相手の額面年収（今の水準）
    partnerTakeHome: partnerTakeHome, // 相手の手取り
    leaveBenefit: leaveBenefit,   // 育児休業給付
    childAllowance: kids.allowance, // 児童手当
    unemploymentBenefit: unemploymentBenefit, // 失業手当（基本手当）
    careLeaveBenefit: careLeaveBenefit, // 介護休業給付
    takeHome: takeHome,           // 世帯の手取り（上の4つの合計）
    married: isMarried(character, age),
    children: kids.count,         // 子どもの人数
    ownsHouse: ownsHouse(character, age),
    livingBase: living.base,      // 生活費（住居費をのぞく。経済シナリオで上がる）
    livingRegional: living.regional, // 家賃（持ち家なら 0）
    livingGrowth: living.growth,  // 生活費が上がった倍率
    livingChildren: living.children, // 子どもの教育費（幼稚園〜大学）
    livingIncomeExtra: incomeExtra,  // 収入に合わせて増えた生活費
    livingLayoffExtra: layoffExtra,  // 失業した年に、前の年の生活費をつづけた分（仮）
    householdSize: living.size,   // 世帯の人数
    living: living.total,         // 生活費の合計
    scholarshipRepayment: scholarshipRepayment, // 奨学金の返済
    mortgage: mortgage,           // 住宅ローンの返済
    repayment: repayment,         // 返済の合計
    wedding: events.wedding,      // 結婚費用
    birthCost: events.birth,      // 出産費用（一時金を引いたあと）
    downPayment: events.downPayment, // 家の頭金
    eventCost: events.total,      // その年だけの出費の合計
    careCost: careCost,           // 介護の費用
    change: change,               // 貯金の増減
    savings: savings + change,    // その年の終わりの貯金（マイナスなら借金）
  };
}


// fromAge 歳から toAge 歳まで、毎年の家計簿を計算する関数
// 結果は、1年1行のリスト
function simulateYears(character, fromAge, toAge, startSavings) {
  const rows = [];
  let savings = startSavings;
  for (let age = fromAge; age <= toAge; age++) {
    const row = simulateYear(character, age, savings, age - fromAge);
    rows.push(row);
    savings = row.savings;
  }
  return rows;
}

// 表のある列の合計を計算する関数（例：額面年収の合計）
// （その列がない行は 0 として数える）
function sumRows(rows, key) {
  let total = 0;
  for (const row of rows) {
    total += row[key] || 0;
  }
  return total;
}

// ---------- 1年のお金の流れ（ウォーターフォールの図のデータ。spec 3-3） ----------
// 社会人の1年の行を「手取り → 出ていくお金の段 → のこり」にする。0円の段は出さない
// 返す値：[{ key, label, amount（入る ＋・出る −・円）, kind（plus／minus／loan／left）, largest（いちばん大きい出費か） }]
//   出る段の合計 ＋ 手取り ＝ のこり（＝ その年の貯金の増減）
const CASH_FLOW_OUT = [
  ["rent",      "家賃",                         function (r) { return r.livingRegional; }, "minus"],
  ["living",    "生活費（家賃のほか）",          function (r) { return r.living - r.livingRegional - r.livingChildren; }, "minus"],
  ["children",  "子どもの教育費（幼稚園〜大学）", function (r) { return r.livingChildren; }, "minus"],
  ["scholarship", "奨学金の返済",               function (r) { return r.scholarshipRepayment; }, "loan"],
  ["mortgage",  "住宅ローンの返済",              function (r) { return r.mortgage; }, "minus"],
  ["wedding",   "結婚費用",                      function (r) { return r.wedding; }, "minus"],
  ["birth",     "出産費用",                      function (r) { return r.birthCost; }, "minus"],
  ["downPayment", "家の頭金",                    function (r) { return r.downPayment; }, "minus"],
  ["care",      "介護の費用",                    function (r) { return r.careCost; }, "minus"],
];
function cashFlowSteps(row) {
  if (row.phase !== "work") {
    return null;
  }
  const steps = [{ key: "takeHome", label: "手取り（世帯）", amount: row.takeHome, kind: "plus", largest: false }];
  let biggest = null;
  for (const [key, label, read, kind] of CASH_FLOW_OUT) {
    const yen = read(row) || 0;
    if (yen === 0) {
      continue;
    }
    const step = { key: key, label: label, amount: -yen, kind: kind, largest: false };
    steps.push(step);
    if (!biggest || yen > -biggest.amount) {
      biggest = step;
    }
  }
  if (biggest) {
    biggest.largest = true;
  }
  steps.push({ key: "left", label: "のこり（貯金の増減）", amount: row.change, kind: "left", largest: false });
  return steps;
}

// ---------- その年の出来事（出来事カードのデータ。spec 3-2） ----------
// rows：社会人の家計簿（働きはじめから）、i：何番目の年か。数字は家計簿の値だけ（新しい統計は使わない）
// 返す値：[{ kind, icon, title, amount（その年のお金の動き・円）, detail }]（なければ []）
function yearHappenings(rows, i, character) {
  const row = rows[i];
  const prev = i > 0 ? rows[i - 1] : null;
  const age = row.age;
  const list = [];
  const add = function (kind, icon, title, amount, detail) {
    list.push({ kind: kind, icon: icon, title: age + "歳 " + title, amount: amount, detail: detail });
  };
  if (i === 0) {
    add("job", "💼", character.employment === "freeter" ? "非正規ではたらきはじめた" : "はたらきはじめた", row.ownTakeHome,
      "1年の手取り " + manYenText(row.ownTakeHome) + "（額面 " + manYenText(row.gross) + "）");
  }
  if (row.wedding > 0) {
    add("marriage", "💍", "結婚した", -row.wedding, "結婚費用 " + manYenText(row.wedding) + "。このあとの生活費は、世帯の年収で決まる");
  }
  if (isBirthYear(character, age)) {
    add("birth", "👶", "子どもが生まれた", -row.birthCost,
      "出産費用 " + manYenText(row.birthCost) + "（一時金を引いたあと）" + (row.leaveBenefit > 0 ? "。育休の給付 " + manYenText(row.leaveBenefit) : ""));
  }
  if (row.downPayment > 0) {
    add("house", "🏠", "家を買った", -row.downPayment, "頭金 " + manYenText(row.downPayment) + "。ローンの返済は1年 " + manYenText(row.mortgage));
  }
  if (layoffEvents(character).some(function (e) { return e.age === age; })) {
    add("layoff", "📉", "会社の都合で仕事を失った", row.unemploymentBenefit, "失業手当 " + manYenText(row.unemploymentBenefit));
  }
  if (row.careCost > 0 && (!prev || !(prev.careCost > 0))) {
    add("care", "🧓", "家族の介護が始まった", -row.careCost, "介護の費用 1年 " + manYenText(row.careCost));
  }
  const negativeBefore = rows.slice(0, i).some(function (r) { return r.savings < 0; });
  if (row.savings < 0 && !negativeBefore) {
    add("negative", "⚠️", "貯金がマイナスになった", row.change, "今年 " + manYenText(row.change) + "／貯金 " + manYenText(row.savings));
  } else if (prev && prev.savings < 0 && row.savings >= 0) {
    add("recovered", "🌱", "貯金がプラスにもどった", row.change, "貯金 " + manYenText(row.savings));
  }
  return list;
}

// ---------- 貯金の内訳（入ったお金・出たお金の合計） ----------

// 内訳の項目：[行の列の名前, 画面に出す名前, 種類（plus：入った／loan：借りた／minus：出た）]
const BREAKDOWN_IN = [
  ["allowance",         "仕送り・小遣い（大学）", "plus"],
  ["partTime",          "バイト代（大学）",       "plus"],
  ["scholarshipIncome", "奨学金（大学）",         "loan"],
  ["ownTakeHome",       "自分の手取り",           "plus"],
  ["partnerTakeHome",   "相手の手取り",           "plus"],
  ["leaveBenefit",      "育休の給付",             "plus"],
  ["childAllowance",    "児童手当",               "plus"],
  ["unemploymentBenefit", "失業手当（基本手当）", "plus"],
  ["careLeaveBenefit",  "介護休業給付",           "plus"],
];
const BREAKDOWN_OUT = [
  ["livingBase",           "生活費（家賃をのぞく）",            "minus"],
  ["livingIncomeExtra",    "生活費（収入に合わせて増えた分）",  "minus"],
  ["livingLayoffExtra",    "生活費（失業の年も前の年と同じ・仮）", "minus"],
  ["livingRegional",       "家賃",                              "minus"],
  ["livingChildren",       "子どもの教育費（幼稚園〜大学）",  "minus"],
  ["scholarshipRepayment", "奨学金の返済",                      "minus"],
  ["mortgage",             "住宅ローンの返済",                  "minus"],
  ["downPayment",          "家の頭金",                          "minus"],
  ["wedding",              "結婚費用",                          "minus"],
  ["birthCost",            "出産費用（一時金を引いたあと）",    "minus"],
  ["careCost",             "介護の費用（自分の世帯が払う・仮）", "minus"],
  ["medicalCost",          "治療費（病気）",                    "minus"],
  ["clubCost",             "サークルの費用（仮）",              "minus"],
  ["examCost",             "資格の受験料",                      "minus"],
];

// 大学から60歳までの行（rows）を、項目ごとに合計する関数
// 返す値：{ start: はじめの貯金, inItems, outItems（0円の項目はのぞく）, inTotal, outTotal, end: 最後の貯金 }
//   はじめの貯金 ＋ 入ったお金の合計 − 出たお金の合計 ＝ 最後の貯金
// ※ 大学の一人暮らしの年は、家賃が「生活費」の中に入っている（学生のデータに家賃がふくまれているため）
function savingsBreakdown(rows) {
  const first = rows[0];
  const last = rows[rows.length - 1];
  const start = first.savings - first.change;

  function collect(list) {
    const items = [];
    let total = 0;
    for (const item of list) {
      const amount = sumRows(rows, item[0]);
      if (Math.round(amount) !== 0) {
        items.push({ key: item[0], label: item[1], kind: item[2], amount: amount });
      }
      total += amount;
    }
    return { items: items, total: total };
  }
  const plus = collect(BREAKDOWN_IN);
  const minus = collect(BREAKDOWN_OUT);
  return {
    start: start,
    inItems: plus.items,
    outItems: minus.items,
    inTotal: plus.total,
    outTotal: minus.total,
    end: last.savings,
    fromAge: first.age,
    toAge: last.age,
  };
}


// ---------- 60歳の貯金：人生全体のまとまり と、大きく動いた年（2026-12-07・CLAUDE.md 1-2章） ----------
// 出ていったお金を、見てわかるまとまりに分ける。合計は「はじめの貯金 ＋ 手取り − まとまりの合計 ＝ 最後の貯金」
// usual：ふだんの出費（灰色で見せるだけ。原因の印はつけない）。ほかは「ふだんの年とちがう出費」（2026-12-07 ユーザー：B）
const SAVINGS_GROUPS = [
  { key: "living", icon: "🛒", label: "ふだんの生活費", usual: true,
    read: function (r) { return (r.livingBase || 0) + (r.livingIncomeExtra || 0) + (r.livingLayoffExtra || 0); } },
  { key: "rent", icon: "🏢", label: "家賃", usual: true, read: function (r) { return r.livingRegional || 0; } },
  { key: "kids", icon: "👶", label: "子ども（教育・出産）",
    read: function (r) { return (r.livingChildren || 0) + (r.birthCost || 0); } },
  { key: "house", icon: "🏠", label: "家（頭金・ローン）", read: function (r) { return (r.downPayment || 0) + (r.mortgage || 0); } },
  { key: "wedding", icon: "💍", label: "結婚費用", read: function (r) { return r.wedding || 0; } },
  { key: "scholarship", icon: "🎓", label: "奨学金の返済", read: function (r) { return r.scholarshipRepayment || 0; } },
  { key: "care", icon: "🧓", label: "介護（仮）", read: function (r) { return r.careCost || 0; } },
];

// rows：社会人の家計簿（働きはじめから）
// 返す値：{ start, takeHome, groups: [{ key, icon, label, usual, amount }]（0円はのぞく）, causes（ふだんとちがう出費・大きい順）, end, fromAge, toAge }
function savingsGroups(rows) {
  const groups = SAVINGS_GROUPS.map(function (g) {
    let amount = 0;
    for (const r of rows) {
      amount += g.read(r);
    }
    return { key: g.key, icon: g.icon, label: g.label, usual: !!g.usual, amount: amount };
  }).filter(function (g) { return Math.round(g.amount) !== 0; });
  const causes = groups.filter(function (g) { return !g.usual; }).sort(function (a, b) { return b.amount - a.amount; });
  return {
    start: rows[0].savings - rows[0].change,
    takeHome: sumRows(rows, "takeHome"),
    groups: groups,
    causes: causes,
    end: rows[rows.length - 1].savings,
    fromAge: rows[0].age,
    toAge: rows[rows.length - 1].age,
  };
}

// その年の1つのまとまりの額
function groupAmount(key, row) {
  return SAVINGS_GROUPS.find(function (g) { return g.key === key; }).read(row);
}

// 貯金の線グラフにつける印（大きく動いた年。最大 max こ・年齢の順）
// 印にするのは、ふだんの年とちがう出来事だけ：結婚・家・子どもが生まれた・子どもの大学・子どもが独立・失業・介護
// impact：その出来事で、その年の貯金の増減がどれだけ動いたか（並べる順番に使う）
// 返す値：[{ age, icon, text, amount（円。毎年の額なら perYear: true）, perYear, impact }]
function savingsMarkers(rows, character, max) {
  const list = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const prev = i > 0 ? rows[i - 1] : null;
    const kidsBefore = prev ? groupAmount("kids", prev) : 0;
    if (r.wedding > 0) {
      list.push({ age: r.age, icon: "💍", text: "結婚費用", amount: -r.wedding, perYear: false, impact: r.wedding });
    }
    if (r.downPayment > 0) {
      list.push({ age: r.age, icon: "🏠", text: "家の頭金（このあとローン 毎年 " + manYenText(r.mortgage) + "）", amount: -r.downPayment, perYear: false, impact: r.downPayment + r.mortgage });
    }
    if (isBirthYear(character, r.age)) {
      // 生まれた年の一時の出産費用（出産育児一時金を引いた分）。0歳の毎年の教育費は 0 なので、毎年の額は出さない
      list.push({ age: r.age, icon: "👶", text: "子どもが生まれた（出産費用）", amount: -(r.birthCost || 0), perYear: false, impact: Math.abs(r.birthCost || 0) });
    }
    // 子どもの大学（入学の年に、その子の4年分の教育費。上の子の卒業と重なっても、その子の分だけ）
    // shortcut: 物価の上がり分（DATA.inflation・今は 0%）をかけていない。0% でなくしたら、行の livingChildren から数える
    if (lifeOf(character).childBirthAges.some(function (b) { return r.age - b === CHILD_UNIVERSITY_AGES[0]; })) {
      const uni = CHILD_UNIVERSITY_AGES.reduce(function (t, k) { return t + childCostForAge(character, k); }, 0);
      list.push({ age: r.age, icon: "🎓", text: "子どもの大学（4年分）", amount: -uni, perYear: false, impact: uni });
    }
    // 子どもが全員独立：いちばん下の子が大学を出た次の年（教育費がまだ 0 の小さい子の年をまちがえないよう、年齢で決める）
    const births = lifeOf(character).childBirthAges;
    const lastUni = CHILD_UNIVERSITY_AGES[CHILD_UNIVERSITY_AGES.length - 1];
    if (prev && kidsBefore > 0 && births.length > 0 && Math.max.apply(null, births) + lastUni + 1 === r.age) {
      list.push({ age: r.age, icon: "🌱", text: "子どもが独立", amount: kidsBefore, perYear: true, impact: kidsBefore });
    }
    if (layoffEvents(character).some(function (e) { return e.age === r.age; })) {
      const d = prev ? r.change - prev.change : r.change;
      list.push({ age: r.age, icon: "📉", text: "仕事を失った", amount: d, perYear: false, impact: Math.abs(d) });
    }
    if (r.careCost > 0 && !(prev && prev.careCost > 0)) {
      list.push({ age: r.age, icon: "🧓", text: "家族の介護", amount: -r.careCost, perYear: true, impact: r.careCost });
    }
  }
  return list.filter(function (m) { return Math.round(m.amount / 10000) !== 0; })
    .sort(function (a, b) { return b.impact - a.impact; }).slice(0, max || 5)
    .sort(function (a, b) { return a.age - b.age; });
}


// =============================================================
// 大学4年間と就職活動
// -------------------------------------------------------------
// 18〜21歳（1〜4年生）：毎年、10ポイントを5つの使い道に配る
//   バイト → バイト代
//   勉強 ＋ 就活・資格 → 就活スコア
// 21歳（4年生）：就活スコアで、就職先（大企業／中企業／小企業／フリーター）が決まる
// 22歳から：社会人の家計簿（上の simulateYear）
// =============================================================


// ---------- 設定（ゲームのルール。統計ではない） ----------

// 大学に入る年齢と、大学の年数
const UNIVERSITY_START_AGE = 18;
const UNIVERSITY_YEARS = 4;

// バイトのポイントの上限（仮）：これより多く入れても、バイト代は増えない
// （10ポイント全部バイトにすると、平均の5倍のバイト代になってしまい、現実的でないため）
const PART_TIME_MAX_POINTS = 4;

// 就活スコアの倍率（r）の下限と上限（仮）
const JOB_SCORE_RATIO_MIN = 0.25;
const JOB_SCORE_RATIO_MAX = 3.0;

// 就職先の選択肢（画面に出す名前）
const JOB_RESULTS = [
  { key: "large",   label: "大企業（1,000人以上）" },
  { key: "medium",  label: "中企業（100〜999人）" },
  { key: "small",   label: "小企業（10〜99人）" },
  { key: "freeter", label: "フリーター（非正規）" },
];


// ---------- シード付きランダム ----------

// シード（種の数字）から、ランダムな数を出す関数を作る
// 同じシードなら、何回やっても同じ順番で同じ数が出る
// →「もしも」の比較で、選択だけを変えて公平にくらべられる
// ※ 中の計算（mulberry32 という方法）はむずかしいので、使い方だけ覚えればOK
// 使い方：
//   const random = createRandom(12345);
//   random();  // 0以上1未満の数が出る（Math.random() と同じ使い方）
function createRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


// ---------- 大学生の年かどうか ----------

// その年齢が、大学生の年（18〜21歳）かどうかを返す関数
function isUniversityYear(character, age) {
  if (character.university === "none" || !character.university) {
    return false;
  }
  return age >= UNIVERSITY_START_AGE && age < UNIVERSITY_START_AGE + UNIVERSITY_YEARS;
}

// その年の時間配分を返す関数
// character.timeByYear（1年ごとの配分のリスト）があればそれを使う
// なければ、自分で入れた配分・ランダムキャラなら character.time、空欄の人は学年に合ったおすすめ（仮）
function timeForYear(character, age) {
  const yearIndex = age - UNIVERSITY_START_AGE; // 0〜3（1年生〜4年生）
  if (character.timeByYear && character.timeByYear[yearIndex]) {
    return character.timeByYear[yearIndex];
  }
  // 空欄（おすすめの配分）の人は、学年に合ったおすすめ。自分で入れた人・ランダムキャラは、その配分
  if (character.time && !(character.usedDefault || []).includes("time")) {
    return character.time;
  }
  return defaultTimeForAge(age);
}

// おすすめの配分（DATA.playerDefaults.timeAllocation・仮）。1・2年生は就活の準備が効かないので、その分を休みにする
function defaultTimeForAge(age) {
  const time = Object.assign({}, getDefaultValue("time"));
  if (age < PREP_FROM_AGE) {
    time.rest += time.jobHunt;
    time.jobHunt = 0;
  }
  return time;
}

// 次の年の配分：1・2年生で就活の準備が 0 のまま3年生になったら、おすすめの分（DATA の配分・仮）を休みから回す
// （1・2年生では就活の準備は効かないので 0 にしている。ほかの配分は変えない）
// 画面（年が変わるとき）と、見込み（4年続けたら）の両方で使う
function carryTimeTo(points, fromAge, toAge) {
  const amount = defaultTimeForAge(toAge).jobHunt;
  // 休みが「必要な休み」より少なくなる人には回さない（プレイヤーが選んでいない疲れ・病気をつけないため）
  if (fromAge < PREP_FROM_AGE && toAge >= PREP_FROM_AGE && !points.jobHunt && points.rest - amount >= REST_NEEDED_PER_YEAR) {
    return Object.assign({}, points, { jobHunt: amount, rest: points.rest - amount });
  }
  return points;
}


// ---------- 疲れと病気（大学4年間） ----------
// 休みが少ない年は「疲れ」がたまり、休みが多い年は「疲れ」がへる。
//   今年の疲れ ＝ 去年の疲れ ＋（必要な休み − 今年の休み）　※ 0 より下にはならない
// 疲れがライン（SICK_LINE）以上になると、病気になる確率が出る。疲れが多いほど確率が高い。
// 病気になるかどうかは、シード付きのランダムで決める（同じシードなら同じ結果）。
// 病気の年：勉強・バイト・就活の効果が下がる（SICK_EFFECT_RATE 倍）。治療費もかかる。
// 病気になったら、その年はむりやり休むので、疲れは 0 にもどる。

// ---------- 設定（ゲームのルール。統計ではない） ----------
const REST_NEEDED_PER_YEAR = 2;       // 1年に必要な休みのポイント（初期値の時間配分と同じ）
const SICK_LINE = 2;                  // 疲れがこの数字以上になると、病気になる確率が出る
const SICK_CHANCE_PER_FATIGUE = 0.25; // ラインから疲れが1ふえるごとに、病気の確率がふえる量
const SICK_CHANCE_MAX = 0.9;          // 病気の確率の上限
const SICK_EFFECT_RATE = 0.5;         // 病気の年の、勉強・バイト・就活の効果の倍率
const FATIGUE_METER_MAX = 6;          // 画面の「疲れ」メーターの右はし
const ILLNESS_SEED_SALT = 0x1B2C3D4E; // 就職・経済とは別の乱数にするための数

// 疲れから、病気になる確率を返す関数
// 例（ライン2、1あたり25%）：疲れ1 → 0%、2 → 25%、3 → 50%、4 → 75%、5以上 → 90%
function sickChance(fatigue) {
  if (fatigue < SICK_LINE) {
    return 0;
  }
  return Math.min(SICK_CHANCE_MAX, (fatigue - SICK_LINE + 1) * SICK_CHANCE_PER_FATIGUE);
}

// 1年たったあとの疲れ
function nextFatigue(fatigue, rest) {
  return Math.max(0, fatigue + REST_NEEDED_PER_YEAR - rest);
}

// その年のサイコロ（0以上1未満）
// 年齢ごとに決まった数なので、時間配分を変えても同じ数が出る（「もしも」でくらべやすい）
function illnessRoll(character, age) {
  const seed = (((character.seed || 1) ^ ILLNESS_SEED_SALT) + age * 7919) >>> 0;
  return createRandom(seed)();
}

// 4年間の疲れと病気を、1年生から順に計算する関数
// 返す値：1年ごとのリスト [{ age, rest, fatigueBefore, fatigue, chance, sick }]
//   fatigueBefore：その年の初めの疲れ、fatigue：その年の終わりの疲れ（病気になる前）
// ※ character.healthyFromAge があると、その年齢からは「病気にならない」として計算する
//    （大学の画面の見込みで、まだ決めていない年のサイコロを見せないため）
function illnessHistory(character) {
  const list = [];
  let fatigue = 0;
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    const time = timeForYear(character, age);
    const before = fatigue;
    const now = nextFatigue(before, time.rest);
    const chance = sickChance(now);
    const hidden = character.healthyFromAge !== undefined && age >= character.healthyFromAge;
    // 2〜4年生の入力で答えた年（終わった年）は、病気にしない（本人が答えていないことで点を下げない）
    const answered = !!character.pastInput && age < character.currentAge;
    const sick = !hidden && !answered && chance > 0 && illnessRoll(character, age) < chance;
    list.push({ age: age, rest: time.rest, fatigueBefore: before, fatigue: now, chance: chance, sick: sick });
    fatigue = sick ? 0 : now;
  }
  return list;
}

// その年齢の病気の情報（大学生の年でなければ null）
function illnessAt(character, age) {
  if (!isUniversityYear(character, age)) {
    return null;
  }
  return illnessHistory(character)[age - UNIVERSITY_START_AGE];
}

// 病気の分をふくめた「効果のある」時間配分（勉強・バイト・就活の効果が下がる）
function effectiveTime(character, age) {
  // イベント（インターンなど）で変わった配分を使う
  const time = timeWithEvents(character, age, timeForYear(character, age));
  const ill = illnessAt(character, age);
  if (!ill || !ill.sick) {
    return time;
  }
  return Object.assign({}, time, {
    study: time.study * SICK_EFFECT_RATE,
    work: time.work * SICK_EFFECT_RATE,
    jobHunt: time.jobHunt * SICK_EFFECT_RATE,
  });
}

// 病気の年の治療費（1年）：データがないあいだは 0円（仮）
function treatmentCostYearly() {
  return valueOr(DATA.illness.treatmentCost.value, 0);
}

// 大学の画面の見込み：今の配分で今年をすごしたら、疲れと病気の確率はどうなるか
// age：今遊んでいる年齢、points：今の画面の時間配分
function fatiguePreview(character, age, points) {
  const before = illnessAt(character, age).fatigueBefore;
  const after = nextFatigue(before, points.rest);
  return { before: before, after: after, chance: sickChance(after), line: SICK_LINE, max: FATIGUE_METER_MAX };
}

// 病気をさけるのに、その年の休みが何ポイント必要だったか（疲れがラインの下になる休み）
function restToAvoidSickness(fatigueBefore) {
  return Math.max(0, fatigueBefore + REST_NEEDED_PER_YEAR - SICK_LINE + 1);
}



// =============================================================
// イベントのしくみ（確率で起きる出来事と、途中の選択）
// -------------------------------------------------------------
// 1. イベントの定義は、下の GAME_EVENTS に1か所でまとめる
//      id：名前、phase："university"（大学）か "work"（社会人）、ages：起きるかもしれない年齢
//      chance(character, age)：起きる確率（DATA から。データがなければ「仮」の設定）
//      card(character, age, points)：画面に出すカード（タイトル・質問・選択肢・メッセージ）
//      baseline：「何も選ばなかった」のと同じになる選択（「何が効いたか」でくらべる相手）
// 2. 起きるかどうかは、シード付きのサイコロで決める
//      サイコロ ＝ シード ＋ イベントごとの数 ＋ 年齢 から1回だけ出す数
//      → ほかの選択を変えても、サイコロの数は変わらない（「もしも」で公平にくらべられる）
// 3. 選んだ結果は character.events に [{ id, age, choice }] で記録する
//      計算（家計簿・就活スコア）は、それを読むだけ
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
// イベントごとのサイコロの数（ほかのランダムと重ならないようにするため）
const EVENT_SEED_SALTS = {
  boki2: 0x3B0C1F27,
  fe: 0x4D1E2F3A,
  toeic: 0x5E2F3A4B,
  club: 0x1C2D3E4F,
  internship: 0x2B3C1D5E,
  layoff: 0x4C0FF123,
  layoffWage: 0x5A9E0C47,
  care: 0x6CA7E201,
  careDuration: 0x7D1A3B95,
};

// インターンの募集（大学3年生）
// 起きる確率は、インターンの参加率（data.js）を使う
const INTERNSHIP_AGE = 20;           // 3年生の年齢
const INTERNSHIP_WORK_POINTS = 0.5;  // 行くと、へるバイトのポイント（半日・1日の短いものが中心なので 0.5）
const INTERNSHIP_SCORE_POINTS = 1;   // 行くと、ふえる就活・資格のポイント（仮）


// ---------- サイコロと記録 ----------

// そのイベント・その年齢のサイコロ（0以上1未満）
function eventRoll(character, id, age) {
  const seed = (((character.seed || 1) ^ EVENT_SEED_SALTS[id]) + age * 7919) >>> 0;
  return createRandom(seed)();
}

// 選んだ結果を返す関数（まだ選んでいない・起きていないなら null）
function eventChoice(character, id, age) {
  const list = character.events || [];
  for (const e of list) {
    if (e.id === id && e.age === age) {
      return e.choice;
    }
  }
  return null;
}

// 選んだ結果を記録する関数
function setEventChoice(character, id, age, choice) {
  if (!character.events) {
    character.events = [];
  }
  character.events = character.events.filter(function (e) {
    return !(e.id === id && e.age === age);
  });
  character.events.push({ id: id, age: age, choice: choice });
}

// イベントの定義を名前でさがす
function gameEventDef(id) {
  return GAME_EVENTS.find(function (d) { return d.id === id; });
}

// その年齢で、そのイベントが起きるか（サイコロ ＜ 確率）
function gameEventOccurs(def, character, age) {
  const inAge = def.isAge ? def.isAge(age) : def.ages.indexOf(age) >= 0;
  if (!inAge) {
    return false;
  }
  const chance = def.chance(character, age);
  return chance !== null && eventRoll(character, def.id, age) < chance;
}

// その年齢で起きて、まだ選んでいないイベントのカードのリスト
// phase："university" か "work"、points：大学の画面の今の時間配分（大学のイベントで使う）
function pendingGameEvents(character, age, phase, points) {
  const list = [];
  for (const def of GAME_EVENTS) {
    if (def.phase !== phase || eventChoice(character, def.id, age) !== null) {
      continue;
    }
    if (gameEventOccurs(def, character, age)) {
      list.push(Object.assign({ id: def.id }, def.card(character, age, points)));
    }
  }
  return list;
}


// ---------- イベントが時間配分を変える（大学） ----------

// その年の時間配分に、イベントの効果を入れて返す関数
// サークルに入った人（大学のあいだ毎年）：遊びが CLUB_PLAY_POINTS ふえる
// インターンに行った年：バイトが INTERNSHIP_WORK_POINTS へり、就活・資格が INTERNSHIP_SCORE_POINTS ふえる
function timeWithEvents(character, age, time) {
  const result = Object.assign({}, time);
  for (const adj of eventTimeAdjustments(character, age)) {
    // 0 より下にはしない
    result[adj.key] = Math.max(0, result[adj.key] + adj.delta);
  }
  return result;
}

// その年に、イベントが時間配分をどう変えるかのリスト（画面の注記にも使う）
// 返す値：[{ key: "play", delta: 1, label: "サークル", icon: "🎾" }, ...]
function eventTimeAdjustments(character, age) {
  const list = [];
  if (isClubMember(character, age)) {
    list.push({ key: "play", delta: CLUB_PLAY_POINTS, label: "サークル", icon: "🎾" });
  }
  if (eventChoice(character, "internship", age) === "go") {
    list.push({ key: "work", delta: -INTERNSHIP_WORK_POINTS, label: "インターン", icon: "🧭" });
    list.push({ key: "jobHunt", delta: INTERNSHIP_SCORE_POINTS, label: "インターン", icon: "🧭" });
  }
  return list;
}


// ---------- イベント：サークル・部活の勧誘（大学1年生） ----------
// かならず出る。入るかどうかをプレイヤーが選ぶ（本当の所属率は「現実」のメッセージで見せる）
// 入ると、大学のあいだ（1〜4年生）ずっと：
//   ・時間：遊び +1（ゲームの設定・仮）。勉強はへらさない（2026-12-04：根拠がなく、荒井・大藤 2022 とも逆なので 0 にした）
//   ・お金：毎年、サークルの費用がかかる（課外活動費の平均 ÷ 所属率・仮）

// ---------- 設定（ゲームのルール。統計ではない） ----------
const CLUB_AGE = 18;            // 1年生の年齢
const CLUB_PLAY_POINTS = 1;     // 入ると、ふえる遊びのポイント（仮）

// その年齢で、サークルに入っているか（1年生で「入る」を選んだら、大学のあいだずっと）
function isClubMember(character, age) {
  return eventChoice(character, "club", CLUB_AGE) === "join" &&
    isUniversityYear(character, age) && age >= CLUB_AGE;
}

// サークルに入っている人の1年の費用（物価の上がりぶんは、ふくめない）
// データは「入っていない人もふくめた平均」なので、所属率で割って「入っている人の平均」にする（仮）
// （入っていない人の課外活動費は 0円 とした計算）
function clubCostPerMember() {
  const d = DATA.events.club;
  return Math.round(d.activityCostYearly.value / d.memberRate.value);
}

// その年のサークルの費用（入っていない年は 0円）
function clubCostYearly(character, age, yearsPassed) {
  if (!isClubMember(character, age)) {
    return 0;
  }
  return Math.round(clubCostPerMember() * inflationFactor(yearsPassed || 0));
}

// サークルの勧誘のカード
function clubCard(character, age, points) {
  const d = DATA.events.club;
  const time = points || timeForYear(character, age);
  const perYear = clubCostPerMember();
  const total = perYear * UNIVERSITY_YEARS;
  // 入ったときに、4年間でふえる「つながり」（ゲームの目安・仮）
  const connectionGain = CLUB_PLAY_POINTS * UNIVERSITY_YEARS;

  // 入って幹部をやったときの、就活の見込み（武器は1年だけ幹部でも同じなので、同じ配分を続ける計算のままでよい）
  // 入るだけでは見込みは変わらないので、幹部をやったときとくらべる。時間がたりないなら出さない
  const withJoin = JSON.parse(JSON.stringify(character));
  setEventChoice(withJoin, "club", age, "join");
  const leadTime = shiftTime(time, "clubLead", 1);
  const join = previewJobHunting(withJoin, age, time);
  const lead = leadTime ? previewJobHunting(withJoin, age, leadTime) : null;

  const messages = [
    {
      kind: "fact",
      icon: "📊",
      short: "サークル・部活に入っている大学生 " + percentText(d.memberRate.value) + "（1年生は " + percentText(d.memberRateFreshman.value) + "）",
      text: "サークル・部活に入っている大学生は " + percentText(d.memberRate.value) + "、1年生では " +
        percentText(d.memberRateFreshman.value) + "（" + d.memberRate.year + "年）。" +
        "大学生活でいちばん大事にしていることは、「よき友、豊かな人間関係」が " + percentText(d.priorityFriends.value) +
        "、「部活動・サークル」が " + percentText(d.priorityClub.value) + "。" +
        "サークルなどの課外活動に使うお金は、入っていない人もふくめた平均で 1年 " + manYenText(d.activityCostYearly.value) + "。",
      source: d.memberRate.source + "／" + d.priorityFriends.source + "／" + d.activityCostYearly.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🎾",
      short: "入ると：つながり +" + connectionGain + "（4年で・仮）／1年 約" + manYenText(perYear) + "（4年で 約" + manYenText(total) + "）",
      text: "入ると、サークルの費用が 1年 約" + manYenText(perYear) + "（4年で 約" + manYenText(total) + "）かかる" +
        "（平均 " + manYenText(d.activityCostYearly.value) + " ÷ 所属率 " + percentText(d.memberRate.value) + " で計算・仮）。" +
        "時間は、毎年 遊び +" + CLUB_PLAY_POINTS + "（仮）。" +
        "遊びがふえる分、「つながり（友だち・満足度）」が 4年で +" + connectionGain + "（ゲームの目安・仮。お金・就職には効かない）。" +
        "入るだけでは、就活の見込みは変わらない。",
      source: "費用：" + d.activityCostYearly.source + "（所属率で割った・仮）／時間の効果はゲームの設定（仮）",
      kari: true,
      tone: "info",
    },
    {
      kind: "action",
      icon: "💡",
      short: "入るなら、2年以上続けて幹部をやると武器になる",
      text: "サークルは友だちや経験が増える。" +
        "2年生か3年生で1年 幹部をやる（1ポイント）と、入っていた年数が「武器」になる" +
        (lead ? "（" + outlookChangeText(join, lead) + "・仮）" : "") + "。",
      source: "ゲームの設定（仮）",
      kari: true,
      tone: "good",
    },
  ];

  return {
    icon: "🎾",
    title: age + "歳（1年生）：サークル・部活の勧誘",
    question: "新入生の勧誘がたくさん来た。サークル・部活に入りますか？",
    choices: [
      // moneys：選ぶと動くお金（円。マイナス＝出ていく）。画面で「−」つきの赤（＋は緑）で出す。label は前、after はうしろの文
      { value: "join", label: "入る", note: "つながり +" + connectionGain + "（4年で）", moneys: [{ yen: -perYear, after: "／年（仮）" }] },
      { value: "skip", label: "入らない", note: "今のまま" },
    ],
    messages: messages,
  };
}


// ---------- イベント：インターンの募集（大学3年生） ----------

// インターンの募集のカード
function internshipCard(character, age, points) {
  const data = DATA.events.internship;
  const time = points || timeForYear(character, age);

  // 行ったときと、行かなかったときの見込み（同じ配分を続けたら）
  const withGo = JSON.parse(JSON.stringify(character));
  setEventChoice(withGo, "internship", age, "go");
  const before = previewJobHunting(character, age, time);
  const after = previewJobHunting(withGo, age, time);
  const lostPay = Math.max(0, partTimeMonthly(character, time.work, time.workJob) - partTimeMonthly(character, Math.max(0, time.work - INTERNSHIP_WORK_POINTS), time.workJob)) * 12;

  const rate = data.participationRate;
  const ref = data.participationRateMynavi;
  const messages = [];
  messages.push({
    kind: "fact",
    icon: "📊",
    short: "インターンに参加した学生 " + percentText(rate.value) + "（平均 " + rate.companies + "社）",
    text: "2026年卒の大学生で、インターンシップに参加した人は " + percentText(rate.value) + "（平均 " + rate.companies + "社）。" +
      "別の調査では " + percentText(ref.value) + "（平均 " + ref.companies + "社）。半日・1日の短いものが中心。",
    source: rate.source + "／" + ref.source,
    kari: false,
    tone: "info",
  });
  messages.push({
    kind: "you",
    icon: "🧭",
    short: "行くと：バイト代 −" + manYenText(lostPay) + "、" + outlookDeltaText(before, after),
    text: "行くと、バイトを休むので、今年のバイト代が 約 " + manYenText(lostPay) + " へる（バイト " + INTERNSHIP_WORK_POINTS +
      "ポイント分）。そのかわり、就活の準備が +" + INTERNSHIP_SCORE_POINTS + "ポイント（仮）。今の配分を続けたら、" +
      outlookChangeText(before, after) + "。",
    source: "効果はゲームの設定（仮）",
    kari: true,
    tone: "info",
  });
  // 行ったときに、60歳までの年収の見込み（平均）がどれだけふえるか
  const gain = expectedLifetimeFor(character, after) - expectedLifetimeFor(character, before);
  messages.push({
    kind: "action",
    icon: "💡",
    short: outlookDeltaText(before, after) + "（60歳までに 約+" + manYenText(gain) + "）。バイト代は −" + manYenText(lostPay),
    text: "行くと、60歳までの年収の見込み（平均）が 約 " + manYenText(gain) + " ふえる（ゲームの目安・仮）。今年のバイト代 " + manYenText(lostPay) +
      " とくらべて決めよう。",
    source: DATA.wageCensus2025.source,
    kari: true,
    tone: "good",
  });

  return {
    icon: "🧭",
    title: age + "歳（3年生）：インターンの募集",
    question: "夏休みのインターンの募集が来た。行きますか？",
    choices: [
      { value: "go", label: "行く", note: "就活の準備 +" + INTERNSHIP_SCORE_POINTS + "ポイント", moneys: lostPay > 0 ? [{ yen: -lostPay, after: "（今年のバイト代）" }] : [] },
      { value: "skip", label: "行かない", note: "今のまま" },
    ],
    messages: messages,
  };
}


// ---------- イベント：失業（会社の都合・社会人） ----------
// 起きるかどうか：毎年、会社都合の離職率（雇用動向調査・男女別）のサイコロ
// 起きたあとに選ぶ：
//   "regular"   ：正社員の仕事をさがす → 手当（基本手当）をもらいながら さがす。
//                 さがす期間は、データがないので「手当の日数のあいだ」とする（仮）
//                 再就職したあとの給料は、転職した人の給料の変わり方（増えた・同じ・へった）のサイコロ
//   "nonRegular"：すぐ非正規（パート・派遣）で働く → 手当はなし、給料は非正規の年収になる（そのあとずっと・仮）
//   "none"      ：失業しなかった（「何が効いたか」でくらべる相手）
// ※ 失業は年の初めに起きる、とする。60〜64歳は画面で選べないので、59歳まで
// ※ フリーター（非正規）と、失業して非正規を選んだあとの人には、起きない（データが正社員の失業を中心に考えているため・仮）

// ---------- 設定（ゲームのルール。統計ではない） ----------
const WAGE_CHANGE_UP_KARI = 0.10;   // 再就職で給料が「増えた」ときの増え方（データがないので仮）
const WAGE_CHANGE_DOWN_KARI = 0.10; // 「へった」ときのへり方（データ：1割以上へった人が多い → 1割とする・仮）
const DAYS_PER_MONTH = 30;          // 手当の日数を月にするときの日数
// 失業した年は、収入がへっても、生活費は前の年と同じだけかかる（生活はすぐには小さくできない・仮）
// → その年の生活費 ＝ 今年の計算と、前の年の生活費の大きいほう
const KEEP_LIVING_IN_LAYOFF_YEAR = true;

// 失業のイベントのリスト（「失業しなかった」はのぞく）。年齢の小さい順
function layoffEvents(character) {
  return (character.events || []).filter(function (e) {
    return e.id === "layoff" && e.choice !== "none";
  }).sort(function (a, b) { return a.age - b.age; });
}

// 働きはじめた年齢
function workStartAge(character) {
  return WORK_START_AGE[educationKey(character.university)];
}

// 失業の確率（1年）
function layoffChance(character, age) {
  if (character.employment === "freeter" || age <= workStartAge(character)) {
    return 0;
  }
  // 前に失業して非正規を選んだ人には、もう起きない（仮）
  const past = layoffEvents(character).filter(function (e) { return e.age < age; });
  if (past.some(function (e) { return e.choice === "nonRegular"; })) {
    return 0;
  }
  // 介護で仕事をやめた人には、もう起きない（介護のあいだは仕事がなく、そのあとは非正規・仮）
  if (careEvents(character).some(function (e) { return e.choice === "quit" && e.age <= age; })) {
    return 0;
  }
  const rate = DATA.events.layoff.rate;
  if (character.sex === "male") {
    return rate.male;
  }
  if (character.sex === "female") {
    return rate.female;
  }
  return (rate.male + rate.female) / 2;
}

// 雇用保険に入っていた年数（今の会社で働いた年数）：働きはじめた年か、前の失業の年から数える
function insuredYearsAt(character, age) {
  let start = workStartAge(character);
  for (const e of layoffEvents(character)) {
    if (e.age < age) {
      start = e.age;
    }
  }
  return age - start;
}

// 基本手当の日数（会社都合の表：特定受給資格者）
function benefitDays(age, years) {
  const table = DATA.events.layoff.benefitDays.specific;
  let row;
  if (age < 30) row = table.under30;
  else if (age < 35) row = table.age30to34;
  else if (age < 45) row = table.age35to44;
  else if (age < 60) row = table.age45to59;
  else row = table.age60to64;
  const index = years < 1 ? 0 : years < 5 ? 1 : years < 10 ? 2 : years < 20 ? 3 : 4;
  // 「―」（null）のところは、となりの短い期間の日数を使う
  for (let i = index; i >= 0; i--) {
    if (row[i] !== null) {
      return row[i];
    }
  }
  return 0;
}

// 基本手当の1日の額 ＝ 賃金日額 × 給付率（上限あり）
// 賃金日額：ボーナスをのぞいた月給 × 6 ÷ 180（月給 ＝ 年収 ÷（12 × 年収にする倍率））→ 仮の近似
// 給付率：賃金が低いほど高い（50〜80%）。細かい表がないので、下の端（50%、60〜64歳は45%）を使う（仮）
function benefitDaily(character, age, grossBefore) {
  const b = DATA.events.layoff.benefit;
  const monthly = grossBefore / (12 * DATA.wageCensus2025.annualMultiplier.value);
  const wageDaily = monthly * 6 / 180;
  const rate = age >= 60 ? b.rateMin60to64 : b.rateMin;
  const cap = age < 30 ? b.dailyCap.under30 : age < 45 ? b.dailyCap.age30to44 : age < 60 ? b.dailyCap.age45to59 : b.dailyCap.age60to64;
  return Math.min(Math.round(wageDaily * rate), cap);
}

// 再就職したあとの給料の倍率（転職した人の給料の変わり方のサイコロ）
// expected が true なら、サイコロではなく「見込み」（平均）を返す（カードの説明で使う。結果を先に見せないため）
function layoffWageMultiplier(character, age, expected) {
  const w = DATA.events.layoff.wageChange;
  const total = w.up + w.same + w.down;  // 「不詳」の分をのぞいて 100% にそろえる
  if (expected) {
    return (w.up * (1 + WAGE_CHANGE_UP_KARI) + w.same + w.down * (1 - WAGE_CHANGE_DOWN_KARI)) / total;
  }
  const seed = (((character.seed || 1) ^ EVENT_SEED_SALTS.layoffWage) + age * 7919) >>> 0;
  const r = createRandom(seed)() * total;
  if (r < w.up) return 1 + WAGE_CHANGE_UP_KARI;
  if (r < w.up + w.same) return 1;
  return 1 - WAGE_CHANGE_DOWN_KARI;
}

// 非正規の年収（自分の性別。「答えない」なら男女の平均）
function ownNonRegularGross(character, age) {
  if (character.sex === "male" || character.sex === "female") {
    return nonRegularGrossForSex(character.sex, age);
  }
  return (nonRegularGrossForSex("male", age) + nonRegularGrossForSex("female", age)) / 2;
}

// 失業が、その年の額面年収をどう変えるか
// base：失業がなかったときの額面年収（給料の伸びをかける前）
// character.layoffExpected が true なら、再就職の給料はサイコロではなく見込みを使う
function grossWithLayoffs(character, age, base) {
  let gross = base;
  for (const e of layoffEvents(character)) {
    if (e.age > age) {
      break;
    }
    if (e.choice === "nonRegular") {
      gross = ownNonRegularGross(character, age);
    } else if (!usesWagePosition(character, age)) {
      // 高卒など：給料に倍率をかける（大卒・正社員は、位置が動く → positionAfterEvents）
      gross *= layoffWageMultiplier(character, e.age, !!character.layoffExpected);
    }
    // 失業した年：正社員をさがす期間（手当の日数のあいだ・仮）は、給料がない
    if (e.age === age && e.choice === "regular") {
      const months = benefitDays(age, insuredYearsAt(character, age)) / DAYS_PER_MONTH;
      gross *= Math.max(0, 1 - months / 12);
    }
  }
  return gross;
}

// その年にもらう失業手当（基本手当・1年）。税金はかからないので、そのまま手取り
function unemploymentBenefitYearly(character, age) {
  const e = layoffEvents(character).find(function (x) { return x.age === age; });
  if (!e || e.choice !== "regular") {
    return 0;
  }
  // 失業する前の年の給料で、手当の額を決める
  const before = grossIncome(character, age - 1);
  const days = benefitDays(age, insuredYearsAt(character, age));
  return benefitDaily(character, age, before) * days;
}

// 自分の手取りの合計（fromAge〜59歳）＋ 失業手当（カードの「見こみ」で使う）
function ownTakeHomeFrom(character, fromAge) {
  let total = 0;
  for (let a = fromAge; a <= LAST_WORK_AGE; a++) {
    const g = grossIncome(character, a);
    total += g * getTakeHomeRate(g) + unemploymentBenefitYearly(character, a);
  }
  return Math.round(total);
}

// 失業のカード
function layoffCard(character, age) {
  const d = DATA.events.layoff;
  const years = insuredYearsAt(character, age);
  const days = benefitDays(age, years);
  const before = grossIncome(character, age - 1);
  const daily = benefitDaily(character, age, before);

  // 選んだときの見込み（59歳までの自分の手取り）
  function preview(choice) {
    const c = JSON.parse(JSON.stringify(character));
    c.layoffExpected = true;
    setEventChoice(c, "layoff", age, choice);
    return ownTakeHomeFrom(c, age);
  }
  const keep = preview("none");
  const reg = preview("regular");
  const non = preview("nonRegular");
  const w = d.wageChange;

  const messages = [
    {
      kind: "fact",
      icon: "📊",
      short: "会社の都合で仕事を失う人は、1年に " + percentText(d.rate.value) + "（男性 " + percentText(d.rate.male) + "・女性 " + percentText(d.rate.female) + "）",
      text: "会社の都合（倒産・解雇など）で仕事をやめた人は、1年に働く人の " + percentText(d.rate.value) + "（" + d.rate.year + "年）。" +
        "転職した人の給料は、増えた " + percentText(w.up) + "、変わらない " + percentText(w.same) + "、へった " + percentText(w.down) +
        "（1割以上へった " + percentText(w.down10plus) + "）（" + w.year + "年）。",
      source: d.rate.source + "／" + w.source + "（" + w.note + "）",
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🏢",
      short: age + "歳で失業。手当は 1日 " + yenText(daily) + " × " + days + "日 ＝ " + manYenText(daily * days),
      text: "今の会社で働いた年数は " + years + "年。会社の都合なので、失業手当（基本手当）は " + days + "日（約" +
        Math.round(days / DAYS_PER_MONTH) + "か月）。1日 " + yenText(daily) + "（前の給料の約半分・上限あり）で、合計 " + manYenText(daily * days) + "。",
      source: d.benefitDays.source + "／" + d.benefit.source + "（給付率は下の端の50%で計算・仮）",
      kari: true,
      tone: "bad",
    },
    {
      kind: "action",
      icon: "💡",
      short: "正社員をさがす：59歳までの手取り 約" + manYenText(reg) + "／すぐ非正規：約" + manYenText(non),
      text: "59歳までの自分の手取り（手当をふくむ・見込み）は、失業しなかったら 約" + manYenText(keep) + "。" +
        "手当をもらいながら正社員をさがすと 約" + manYenText(reg) + "（" + manYenText(reg - keep) + "）、" +
        "すぐ非正規で働くと 約" + manYenText(non) + "（" + manYenText(non - keep) + "）。" +
        "さがす期間は手当の日数のあいだ（仮）。再就職の給料は、増えたら +" + Math.round(WAGE_CHANGE_UP_KARI * 100) + "%、へったら −" +
        Math.round(WAGE_CHANGE_DOWN_KARI * 100) + "% とした（仮）。",
      source: w.source + "／" + DATA.wageCensus2025.source,
      kari: true,
      tone: "good",
    },
  ];

  return {
    icon: "📉",
    title: age + "歳：会社の都合で失業",
    question: "会社の都合で、仕事を失った。どうしますか？",
    choices: [
      { value: "regular", label: "手当をもらいながら、正社員の仕事をさがす", note: "約" + Math.round(days / DAYS_PER_MONTH) + "か月は手当だけ。再就職の給料はサイコロ" },
      { value: "nonRegular", label: "すぐに非正規（パート・派遣）で働く", note: "手当はなし。給料は非正規の年収に" },
    ],
    messages: messages,
  };
}


// ---------- イベント：家族の介護（社会人） ----------
// 起きるかどうか：毎年、サイコロ ＜ 介護が始まる確率
//   介護が始まる確率 ＝ その年齢の「介護をしている人の割合」÷ 平均の介護期間（年）（仮）
//   （データは「今、介護している人」の割合なので、1年に始まる人の割合に直す。統計ではなく、ゲームの計算）
// 介護の期間：介護期間の分布（生命保険文化センター）どおりに、シード付きのサイコロで決める
// 起きたあとに選ぶ：
//   "leave"    ：介護休業をとる → 最初の年に93日休む（給料のかわりに介護休業給付 67%）。
//                そのあいだは自分で介護するので、サービスの費用がかからない。そのあとは働きながらサービスを使う
//   "services" ：休まずに働きつづけて、介護サービスを使う → 月々の費用（平均）がかかる
//   "quit"     ：仕事をやめて自分で介護する → 介護のあいだは給料なし。費用は在宅の平均。
//                介護が終わったら非正規で働く（再就職のデータがないので仮）
//   "none"     ：介護がなかった（「何が効いたか」でくらべる相手）
// ※ どの選択でも、最初の年に一時的な費用（住宅改造・ベッドなど）がかかる
// ※ 介護しているあいだは、次の介護は起きない（仮）

// ---------- 設定（ゲームのルール。統計ではない） ----------
const CARE_10Y_PLUS_MAX_YEARS = 15; // 「10年以上」の人の、いちばん長い期間（データがないので仮）

// 介護のイベントのリスト（「介護がなかった」はのぞく）。年齢の小さい順
function careEvents(character) {
  return (character.events || []).filter(function (e) {
    return e.id === "care" && e.choice !== "none";
  }).sort(function (a, b) { return a.age - b.age; });
}

// その年齢の「介護をしている人の割合」
function careRateAt(age) {
  const r = DATA.events.care.rateByAge.value;
  if (age < 30) return r.under30;
  if (age < 40) return r.age30to39;
  if (age < 45) return r.age40to44;
  if (age < 50) return r.age45to49;
  if (age < 55) return r.age50to54;
  if (age < 60) return r.age55to59;
  if (age < 65) return r.age60to64;
  if (age < 70) return r.age65to69;
  return r.age70plus;
}

// 平均の介護期間（年）
function careMeanYears() {
  return DATA.events.care.durationDistribution.meanMonths / 12;
}

// 介護の期間（年・1年以上の整数）
// expected が true なら、サイコロではなく平均（カードの見込みで使う。結果を先に見せないため）
function careDurationYears(character, age, expected) {
  if (expected) {
    return Math.max(1, Math.round(careMeanYears()));
  }
  const d = DATA.events.care.durationDistribution.value;
  let total = 0;
  for (const b of d) total += b.share;  // 「不明」をのぞいて 100% にそろえる
  const random = createRandom((((character.seed || 1) ^ EVENT_SEED_SALTS.careDuration) + age * 7919) >>> 0);
  let r = random() * total;
  let bucket = d[d.length - 1];
  for (const b of d) {
    if (r < b.share) { bucket = b; break; }
    r -= b.share;
  }
  // 区分の中は、同じ確率でどこかにする
  const to = bucket.toYears === null ? CARE_10Y_PLUS_MAX_YEARS : bucket.toYears;
  const years = bucket.fromYears + random() * (to - bucket.fromYears);
  // ゲームは1年ごとなので、1年未満も「1年」とする（切り上げ）
  return Math.max(1, Math.ceil(years));
}

// その年齢に、介護をしている介護のイベント（なければ null）
function careActiveEvent(character, age) {
  for (const e of careEvents(character)) {
    const years = careDurationYears(character, e.age, !!character.careExpected);
    if (age >= e.age && age < e.age + years) {
      return e;
    }
  }
  return null;
}

// 介護が始まる確率（1年）
function careChance(character, age) {
  if (age <= workStartAge(character)) {
    return 0;
  }
  // 介護しているあいだは、次の介護は起きない（仮）
  if (careActiveEvent(character, age)) {
    return 0;
  }
  return careRateAt(age) / careMeanYears();
}

// 介護が、その年の額面年収をどう変えるか（base：介護がなかったときの額面年収）
function grossWithCare(character, age, base) {
  let gross = base;
  for (const e of careEvents(character)) {
    if (e.age > age) {
      break;
    }
    const years = careDurationYears(character, e.age, !!character.careExpected);
    if (e.choice === "quit") {
      // 介護のあいだは給料なし。終わったら非正規（仮）
      gross = age < e.age + years ? 0 : ownNonRegularGross(character, age);
    } else if (e.choice === "leave" && age === e.age) {
      // 最初の年に93日休む
      gross *= Math.max(0, 1 - DATA.events.care.leaveBenefit.maxDays / 365);
    }
  }
  return gross;
}

// 介護休業をとる前の、1か月の給料（ボーナスをのぞく・仮の近似）
function careMonthlyWage(character, age) {
  const c = JSON.parse(JSON.stringify(character));
  c.events = (c.events || []).filter(function (e) { return !(e.id === "care" && e.age === age); });
  const gross = grossIncome(c, age);
  return gross / (12 * DATA.wageCensus2025.annualMultiplier.value);
}

// その年にもらう介護休業給付（税金はかからないので、そのまま手取り）
function careLeaveBenefitYearly(character, age) {
  const e = careEvents(character).find(function (x) { return x.age === age; });
  if (!e || e.choice !== "leave") {
    return 0;
  }
  const b = DATA.events.care.leaveBenefit;
  const monthly = Math.min(careMonthlyWage(character, age), b.monthlyWageCap);
  return Math.round(monthly * b.rate * b.maxDays / DAYS_PER_MONTH);
}

// その年の介護の費用（1年）
function careCostYearly(character, age) {
  const e = careActiveEvent(character, age);
  if (!e) {
    return 0;
  }
  const c = DATA.events.care.cost;
  let months = 12;
  if (e.choice === "leave" && age === e.age) {
    months -= DATA.events.care.leaveBenefit.maxDays / DAYS_PER_MONTH; // 休んで自分で介護した月は、サービスの費用なし
  }
  const monthly = e.choice === "quit" ? c.monthlyHome : c.monthly;
  const oneTime = age === e.age ? c.oneTime : 0;
  return Math.round(monthly * months + oneTime);
}

// 59歳までの「自分の手取り ＋ 給付 − 介護の費用」の合計（カードの見込みで使う）
function careNetFrom(character, fromAge) {
  let total = 0;
  for (let a = fromAge; a <= LAST_WORK_AGE; a++) {
    const g = grossIncome(character, a);
    total += g * getTakeHomeRate(g) + unemploymentBenefitYearly(character, a) +
      careLeaveBenefitYearly(character, a) - careCostYearly(character, a);
  }
  return Math.round(total);
}

// 介護のカード
function careCard(character, age) {
  const d = DATA.events.care;
  const dist = d.durationDistribution;
  const meanYears = careDurationYears(character, age, true);

  // 選んだときの見込み（期間は平均・59歳まで）
  function preview(choice) {
    const c = JSON.parse(JSON.stringify(character));
    c.careExpected = true;
    c.layoffExpected = true;
    setEventChoice(c, "care", age, choice);
    return careNetFrom(c, age);
  }
  const none = preview("none");
  const leave = preview("leave");
  const services = preview("services");
  const quit = preview("quit");
  const rate = careRateAt(age);
  const over4 = dist.value[5].share + dist.value[6].share;

  function diff(x) {
    return (x - none >= 0 ? "+" : "−") + manYenText(Math.abs(x - none));
  }
  // 選択肢のお金：59歳までの見込み（介護がなかったときとの差・円）
  function diffMoney(x) {
    return { label: "59歳までの見込み", yen: x - none };
  }

  const messages = [
    {
      kind: "fact",
      icon: "📊",
      short: "あなたの年齢で、介護をしている人は " + percentText(rate) + "。介護は平均 " + Math.floor(dist.meanMonths / 12) + "年" + Math.round(dist.meanMonths % 12) + "か月",
      text: "働いている人のうち、家族の介護をしている人は、" + age + "歳くらいで " + percentText(rate) + "（" + d.rateByAge.year + "年）。" +
        "介護の期間は平均 " + dist.meanMonths + "か月で、4年以上は " + percentText(over4) + "。" +
        "費用は、最初に 約" + manYenText(d.cost.oneTime) + "、そのあと毎月 約" + manYenText(d.cost.monthly) +
        "（在宅 " + manYenText(d.cost.monthlyHome) + "・施設 " + manYenText(d.cost.monthlyFacility) + "）。" +
        "介護・看護のために仕事をやめた人は、1年に 約" + Math.round(d.quitPeople.value / 10000 * 10) / 10 + "万人。",
      source: d.rateByAge.source + "／" + dist.source + "／" + d.cost.source + "／" + d.quitPeople.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🧓",
      short: age + "歳で家族の介護が始まった。どれくらい続くかは分からない",
      text: age + "歳で、家族の介護が始まった。介護がどれくらい続くかは、だれにも分からない（このゲームでは、本当の期間の分布どおりのサイコロで決まる）。" +
        "下の見込みは、平均の " + meanYears + "年 続いたときの数字。介護の費用は、自分の世帯が払うとした（仮）。",
      source: dist.source + "（介護が始まる確率は「介護している人の割合 ÷ 平均の期間」で計算・仮）",
      kari: true,
      tone: "bad",
    },
    {
      kind: "action",
      icon: "💡",
      short: "休業：" + diff(leave) + "／働きながらサービス：" + diff(services) + "／離職：" + diff(quit),
      text: "59歳までの「自分の手取り ＋ 給付 − 介護の費用」の見込み（介護がなかったときとの差）は、" +
        "介護休業をとる " + diff(leave) + "、休まずにサービスを使う " + diff(services) + "、仕事をやめる " + diff(quit) + "。" +
        "介護休業は93日まで（3回まで分けられる）で、給料の67%の給付が出る。" +
        "仕事をやめると、介護が終わったあとも非正規の給料になる（仮）。やめる前に、休業とサービスを組み合わせよう。",
      source: d.leaveBenefit.source + "／" + d.cost.source,
      kari: true,
      tone: "good",
    },
  ];

  return {
    icon: "🧓",
    title: age + "歳：家族の介護が始まった",
    question: "家族の介護が必要になった。どうしますか？",
    choices: [
      { value: "leave", label: "介護休業をとってから、働きながらサービスを使う", note: "93日休む（給料の67%の給付）", moneys: [diffMoney(leave)] },
      { value: "services", label: "休まずに働いて、介護サービスを使う", note: "", moneys: [{ label: "毎月 約", yen: -d.cost.monthly }, diffMoney(services)] },
      { value: "quit", label: "仕事をやめて、自分で介護する", note: "介護のあいだ給料なし。そのあと非正規（仮）", moneys: [diffMoney(quit)] },
    ],
    messages: messages,
  };
}


// ---------- イベントの一覧 ----------
const GAME_EVENTS = [
  {
    id: "club",
    phase: "university",
    ages: [CLUB_AGE],
    affectsJob: true,   // 勉強がへって就活スコアが変わるので、「もしも」では就職先も決めなおす
    baseline: "skip",
    // 勧誘は、かならず来る（入るかどうかはプレイヤーが選ぶ）
    chance: function () { return 1; },
    card: clubCard,
    factorLabel: function () { return "サークル・部活（4年間）"; },
    factorCompare: "入らなかったら",
  },
  {
    id: "internship",
    phase: "university",
    ages: [INTERNSHIP_AGE],
    affectsJob: true,   // 就活スコアが変わるので、「もしも」では就職先も決めなおす
    baseline: "skip",
    // 募集が来る確率 ＝ インターンの参加率（参加した人は、募集が来て行った人と考える）
    chance: function () {
      return DATA.events.internship.participationRate.value;
    },
    card: internshipCard,
    factorLabel: function (e) { return "インターン（" + e.age + "歳）"; },
    factorCompare: "行かなかったら",
  },
  {
    id: "layoff",
    phase: "work",
    // 19〜59歳（LAST_WORK_AGE はこのあとで決まるので、関数にして あとで読む）
    isAge: function (age) { return age >= 19 && age <= LAST_WORK_AGE; },
    affectsJob: false,
    baseline: "none",
    chance: layoffChance,
    card: layoffCard,
    factorLabel: function (e) { return "失業（" + e.age + "歳・" + (e.choice === "regular" ? "正社員をさがした" : "非正規で働いた") + "）"; },
    factorCompare: "失業しなかったら",
  },
  {
    id: "care",
    phase: "work",
    isAge: function (age) { return age >= 19 && age <= LAST_WORK_AGE; },
    affectsJob: false,
    baseline: "none",
    chance: careChance,
    card: careCard,
    factorLabel: function (e) {
      const label = { leave: "休業してサービス", services: "働きながらサービス", quit: "仕事をやめた" }[e.choice];
      return "介護（" + e.age + "歳・" + label + "）";
    },
    factorCompare: "介護がなかったら",
  },
];


// ---------- バイト代 ----------

// バイト代（1か月）を計算する関数
// 基準：バイトをしている大学生の平均の月収 5.91万円（DATA.partTimeJobs.monthlyWorking）を、
//       初期値の時間配分のバイトのポイント（仮：2）のときの額と考える
//   バイト代 ＝ 5.91万円 × 職種の比率 ×（バイトのポイント ÷ 初期値のバイトのポイント）
// 職種の比率は partTimeJobRatio（求人の時給の比率だけを使う）。jobId がなければ平均の職種（1）
// ※ どの職種でも働く時間は同じ、とする（仮）
// ポイントは上限（PART_TIME_MAX_POINTS）まで
function partTimeMonthly(character, workPoints, jobId) {
  const average = DATA.partTimeJobs.monthlyWorking.value;
  const basePoints = DATA.playerDefaults.timeAllocation.value.work;
  const points = Math.min(workPoints || 0, PART_TIME_MAX_POINTS);
  return Math.round(average * partTimeJobRatio(jobId) * points / basePoints);
}


// ---------- 学生の家計簿 ----------

// 値が入っていればその値、入っていなければ代わりの値を返す関数
function valueOr(value, fallback) {
  if (value === null || value === undefined) {
    return fallback;
  }
  return value;
}

// 学生の1か月の仕送り（小遣い）と生活費を返す関数
// 一人暮らし：キャラクターの値（入力 or 平均）
// 実家：自宅生のデータ（DATA.playerDefaults.parentsStudent）
function studentMonthlyBudget(character) {
  if (character.housing === "alone") {
    return {
      allowance: valueOr(character.allowance, DATA.playerDefaults.allowanceAlone.value),
      living: valueOr(character.livingCost, DATA.playerDefaults.livingCostAlone.value),
      hasRent: true, // 一人暮らしの生活費には家賃がふくまれている
    };
  }
  // 実家：小遣い（親から）と、自分で払う生活費。入力がなければ自宅生の平均
  const parents = DATA.playerDefaults.parentsStudent;
  return {
    allowance: valueOr(character.allowance, parents.allowance.value),
    living: valueOr(character.livingCost, parents.spending.value),
    hasRent: false, // 実家なので家賃はない
  };
}

// 奨学金で、その年に入ってくるお金を返す関数
// 借りる合計を4年間で等分する（最後の年は、四捨五入のずれの分も入れる）
function scholarshipIncomeYearly(character, age) {
  const total = character.scholarshipTotal || 0;
  if (total <= 0) {
    return 0;
  }
  const yearIndex = age - UNIVERSITY_START_AGE;
  const perYear = Math.round(total / UNIVERSITY_YEARS);
  if (yearIndex === UNIVERSITY_YEARS - 1) {
    return total - perYear * (UNIVERSITY_YEARS - 1);
  }
  return perYear;
}

// 大学生の1年の家計簿を計算する関数
// 貯金の増減 ＝（仕送り ＋ バイト代）× 12 ＋ 奨学金 − 生活費 × 12 − 治療費（病気の年）
// 返す値は、社会人の年（simulateYear）と同じ形にしてある（表で一緒に使えるように）
function simulateStudentYear(character, age, savings, yearsPassed) {
  const time = timeForYear(character, age);
  const ill = illnessAt(character, age);
  const sick = !!(ill && ill.sick);
  const budget = studentMonthlyBudget(character);
  const factor = inflationFactor(yearsPassed);

  const allowance = budget.allowance * 12;
  // 病気の年は、バイトの効果が下がる
  const partTime = partTimeMonthly(character, effectiveTime(character, age).work, time.workJob) * 12;
  const medicalCost = sick ? treatmentCostYearly() : 0;
  // 資格の受験料（受けた年だけ）
  const examCost = licenseExamCostYearly(character, age);
  // サークルの費用（入っている年だけ。物価の上がりぶんもかける）
  const clubCost = clubCostYearly(character, age, yearsPassed);
  const scholarshipIncome = scholarshipIncomeYearly(character, age);

  // 生活費（物価の上がりぶんをかける）
  const livingBase = Math.round(budget.living * 12 * factor);
  // 一人暮らしなら、社会人と同じように「地域の家賃の差」をたす（家賃は二重に数えない）
  let livingRegional = 0;
  if (budget.hasRent) {
    const rents = DATA.rent.byPrefecture;
    if (rents[character.region]) {
      livingRegional = Math.round((rents[character.region].value - rents.national.value) * 12 * factor);
    }
  }
  let living = livingBase + livingRegional;

  let change = allowance + partTime + scholarshipIncome - living - medicalCost - clubCost - examCost;

  // お金の管理のカード「毎月、先に貯金する」：平均の人と同じだけ貯金できるように、生活費をへらす
  // へらせるのは生活費の MONEY_CUT_MAX まで（仮）。もう平均より貯金できていれば、何も変わらない
  // 奨学金（借りたお金）でふえた分は「貯金できている」に入れない（借りたお金は、あとで返すため）
  let moneyCut = 0;
  if (time.saveFirst) {
    const need = monthlySavingTarget(character) * 12 - (change - scholarshipIncome);
    if (need > 0) {
      moneyCut = Math.min(need, Math.round(living * MONEY_CUT_MAX));
      living -= moneyCut;
      change += moneyCut;
    }
  }

  return {
    age: age,
    phase: "student",
    time: time,                   // その年の時間配分
    sick: sick,                   // その年に病気になったか
    fatigue: ill ? ill.fatigue : 0, // その年の終わりの疲れ（病気になる前）
    sickChance: ill ? ill.chance : 0, // その年の病気の確率
    medicalCost: medicalCost,     // 治療費
    clubCost: clubCost,           // サークルの費用
    examCost: examCost,           // 資格の受験料
    allowance: allowance,         // 仕送り（1年）
    partTime: partTime,           // バイト代（1年）
    scholarshipIncome: scholarshipIncome, // 奨学金で入ってくるお金（1年）
    gross: 0,                     // 学生なので給料はない
    takeHomeRate: 1,
    takeHome: 0,
    livingBase: livingBase,
    livingRegional: livingRegional,
    living: living,
    moneyCut: moneyCut,           // お金の管理でへらした生活費（1年）
    repayment: 0,
    // 社会人の年と同じ項目（学生の年は 0）
    ownTakeHome: 0,
    partnerGross: 0,
    partnerTakeHome: 0,
    leaveBenefit: 0,
    childAllowance: 0,
    married: false,
    children: 0,
    ownsHouse: false,
    livingChildren: 0,
    householdSize: 1,
    scholarshipRepayment: 0,
    mortgage: 0,
    wedding: 0,
    birthCost: 0,
    downPayment: 0,
    eventCost: 0,
    change: change,
    savings: savings + change,
  };
}


// ---------- 就活スコア ----------

// 就活スコア（＝ 行動の点）を計算する関数
// 行動の点 ＝ 授業（基礎）＋ 就活の準備 ＋ 武器の上から2つ。合計は ACTION_TOTAL_MIN〜ACTION_TOTAL_MAX（actionBreakdown）
// ふつう（初期値の時間配分で、武器なし）の人は 0 点
// 倍率 r ＝ 2 の（行動の点 ÷ ACTION_POINTS_FOR_DOUBLE）乗。0点なら 1（ふつう）
//   → 年収の位置・フリーターの確率の計算は、今までどおり r を使う
// withoutWeapons が true なら、武器の分を入れない（ES の通りやすさで使う）
function jobHuntingScore(character, withoutWeapons) {
  const b = actionBreakdown(character);
  // fixedActionScore：くらべるために、行動の点を決めた値にした人（jobHuntAtScores）。ES も面接も同じ点にする（武器なし）
  const fixed = character.fixedActionScore;
  const score = fixed !== undefined ? fixed : (withoutWeapons ? clampActionTotal(b.basic + b.prep) : b.total);
  return {
    score: Math.round(score * 10) / 10,
    baseline: 0,
    ratio: Math.pow(2, score / ACTION_POINTS_FOR_DOUBLE),
    breakdown: b,
  };
}


// ---------- 就職先の確率 ----------

// 大学の種類に合った就職率（データ）を返す関数
function employmentRateFor(character) {
  const jh = DATA.jobHunting;
  if (character.university === "national") {
    return jh.employmentRateNational;
  }
  if (character.university === "privateArts" || character.university === "privateScience") {
    return jh.employmentRatePrivate;
  }
  return jh.employmentRate;
}

// 会社の規模の割合（大企業・中企業・小企業。合計1）を返す関数
// 大企業：キャラ作成で入れた「あなたの大学の 1,000人以上の割合」。なければ全国平均（仮）
// 中企業・小企業：残り（1 − 大企業）を、全国の 中:小 の比で分ける
// 返す値：{ large, medium, small, fromUniversity（大学の数字を使ったら true） }
function companySizeShareFor(character) {
  const national = DATA.jobHunting.companySizeShare.value;
  const input = character.largeCompanyShare;
  const usedDefault = (character.usedDefault || []).includes("largeCompanyShare");
  if (input === null || input === undefined || usedDefault) {
    return { large: national.large, medium: national.medium, small: national.small, fromUniversity: false };
  }
  const large = Math.min(1, Math.max(0, input / 100));
  const rest = 1 - large;
  const mediumPart = national.medium / (national.medium + national.small);
  return {
    large: large,
    medium: rest * mediumPart,
    small: rest * (1 - mediumPart),
    fromUniversity: true,
  };
}

// 就職先ごとの確率を計算する関数
// 1. 基本の確率：
//    就職できる ＝ 就職率（98%くらい）、その中を会社の規模の割合で分ける
//    （大企業の割合は、あなたの大学の数字。なければ全国平均・仮 → companySizeShareFor）
//    フリーター ＝ 残り（2%くらい）
// 2. 就活スコアの倍率 r で重みを変える（仮）：
//    大企業 × r、中企業 × √r、小企業 × 1、フリーター ÷ r
// 3. 合計が 1（100%）になるように割る
// → r ＝ 1（ふつう）のときは、基本の確率とまったく同じになる
function jobHuntingChances(character) {
  const rate = employmentRateFor(character).value;
  const share = companySizeShareFor(character);
  const r = jobHuntingScore(character).ratio;

  const weights = {
    large:   rate * share.large * r,
    medium:  rate * share.medium * Math.sqrt(r),
    small:   rate * share.small,
    freeter: (1 - rate) / r,
  };

  let total = 0;
  for (const key in weights) {
    total += weights[key];
  }
  const chances = {};
  for (const key in weights) {
    chances[key] = weights[key] / total;
  }
  return chances;
}

// 大学の画面で使う「見込み」を計算する関数（＋／−ボタンを押すたびに呼ばれる）
// age：今遊んでいる大学の年齢、points：今の画面の時間配分
// 4年間のスコアを、次のように見こむ：
//   もう終わった年 → その年の配分
//   今年と、このあとの年 → 今の画面の配分（同じ配分を続けたら、と考える）
// 返す値：{ score, baseline, ratio, chances, cap }
//   cap：これ以上スコアを上げても確率が変わらない点（倍率の上限）
// ※ キャラクターのコピーを使うので、元のキャラクターは変わらない
function previewJobHunting(character, age, points) {
  const copy = previewCharacter(character, age, points);
  const score = jobHuntingScore(copy);
  return {
    score: score.score,
    baseline: score.baseline,
    ratio: score.ratio,
    chances: jobHuntingChances(copy),
    cap: ACTION_TOTAL_MAX,
    breakdown: score.breakdown,
    outlook: positionOutlook(copy),   // 年収の位置の見込み（大卒だけ。高卒は null）
  };
}

// ---------- 年収の位置の見込み（画面で見せる） ----------

// 見こみの表に出す年齢（年をとると差が広がることを見せる）
const OUTLOOK_AGES = [25, 35, 45, 55];

// 年収の位置の見込みを返す関数（大卒だけ。高卒は null）
// position を入れたら（就職が決まったあと）、その位置で計算する
// 返す値：{ center, low, high（運のはば）, freeter（フリーターになる確率）, incomes（年齢ごとの年収）, sizes（会社の規模の中での位置） }
// ※ 年収は今のお金の価値（給料の上がり方・シナリオはかけない）
function positionOutlook(character, position) {
  if (educationKey(character.university) !== "university") {
    return null;
  }
  const sexKey = wageSexKey(character.sex);
  const z = jobPositionZ(character);
  const decided = typeof position === "number";
  const center = decided ? position : normalCdf(z);
  const incomes = OUTLOOK_AGES.map(function (age) {
    const mine = grossFromPosition(sexKey, center, age, false);
    const median = grossFromPosition(sexKey, 0.5, age, false);
    return { age: age, mine: Math.round(mine), median: Math.round(median) };
  });
  return {
    decided: decided,
    center: center,
    low: decided ? center : normalCdf(z - JOB_POSITION_LUCK),
    high: decided ? center : normalCdf(z + JOB_POSITION_LUCK),
    freeter: decided ? 0 : freeterChance(character),
    incomes: incomes,
    sizes: companySizePositions(sexKey, center, 40),
    fromUniversity: companySizeShareFor(character).fromUniversity,
  };
}

// 会社の規模を「見せるだけ」：その年収が、それぞれの規模の会社の中だと下から何%か
function companySizePositions(sexKey, position, age) {
  const index = ageGroupIndex(age);
  const wage = wageAtPosition(wageQuantiles(sexKey, "all", index), position);
  const out = {};
  for (const size of ["large", "medium", "small"]) {
    out[size] = positionOfWage(wageQuantiles(sexKey, size, index), wage);
  }
  return out;
}

// 「現実」：大卒の生涯賃金（ユースフル労働統計2025）の文
function lifetimeWageFactText(sex) {
  const u = DATA.lifetimeWage.useful2025;
  function line(key, name) {
    const r = u.regularUniversity[key];
    return name + "は 1,000人以上 " + okuYenText(r.large) + "・10〜99人 " + okuYenText(r.small) +
      "、非正社員を続けると " + okuYenText(u.nonRegularUniversity[key]);
  }
  if (sex === "male") {
    return line("male", "大卒男性");
  }
  if (sex === "female") {
    return line("female", "大卒女性");
  }
  return line("male", "大卒男性") + "。" + line("female", "大卒女性");
}

// ---------- つながり（友だち・満足度）：ゲームの目安（仮） ----------
// CLAUDE.md 4-1「遊び：人間関係・満足度が上がる」を、数字で見せるためのもの。
// つながり ＝ 4年間の「遊び」のポイントの合計（サークルに入ると、遊び +1 がここに入る）
// ※ 統計ではない、ゲームの目安（仮）。お金・就職には効かない

// ---------- 設定（ゲームのルール。統計ではない） ----------
const CONNECTION_METER_MAX_RATIO = 3; // メーターのいちばん右 ＝ ふつうの何倍か

// つながりを計算する関数
// 返す値：{ score: 4年間の合計, baseline: ふつう（初期値の配分で4年間）, cap: メーターの右はし }
function connectionScore(character) {
  let score = 0;
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    // イベント（サークル）で変わった配分を使う。病気の年でも、遊びの分はそのまま
    score += timeWithEvents(character, age, timeForYear(character, age)).play;
  }
  const baseline = DATA.playerDefaults.timeAllocation.value.play * UNIVERSITY_YEARS;
  return { score: score, baseline: baseline, cap: baseline * CONNECTION_METER_MAX_RATIO };
}

// 大学の画面の見込み：今の配分を4年間続けたら、つながりはどうなるか（previewJobHunting と同じ考え方）
function previewConnection(character, age, points) {
  const copy = Object.assign({}, character);
  copy.timeByYear = [];
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const a = UNIVERSITY_START_AGE + i;
    copy.timeByYear[i] = a < age ? timeForYear(character, a) : points;
  }
  return connectionScore(copy);
}

// 大学生活のまとめに出す「つながり」のメッセージ（あなたの場合）
function connectionMessage(character) {
  const c = connectionScore(character);
  const club = eventChoice(character, "club", CLUB_AGE) === "join";
  let comment;
  if (c.score > c.baseline) {
    comment = "ふつうより多い";
  } else if (c.score < c.baseline) {
    comment = "ふつうより少ない";
  } else {
    comment = "ちょうど、ふつう";
  }
  return {
    kind: "you",
    icon: "🤝",
    short: "つながり（友だち・満足度）" + c.score + " / ふつう " + c.baseline + "：" + comment,
    text: "4年間の「つながり」（友だち・満足度）は " + c.score + "（ふつう " + c.baseline + "）で、" + comment + "。" +
      "遊びのポイント" + (club ? "と、サークル（毎年 +" + CLUB_PLAY_POINTS + "）" : "") + "でたまる。" +
      "ゲームの目安（仮）で、お金・就職には効かない。",
    source: "ゲームの設定（仮）",
    kari: true,
    tone: "info",
  };
}


// ---------- 「できること」：就活・資格をふやしたら？ ----------

// 「できること」で、就活・資格にふやすポイント数（ゲームの設定。統計ではない）
const TIP_EXTRA_JOB_HUNT = 2;
// 就活の準備がまだ効かない学年（1〜2年生）の「できること」で、授業の勉強にふやすポイント数（ゲームの設定）
const TIP_EXTRA_STUDY = 1;

// 時間配分の「遊び → バイト → 休み」の順にポイントをへらして、就活・資格にうつす関数
// （勉強はもともとスコアになるので、へらさない。休みはへらすと疲れがたまるので、いちばん最後）
// 返す値：新しい配分（元の配分は変えない）。うつせないときは null
// toKey：うつす先（省くと "jobHunt" ＝ 就活の準備。"study" なら授業の勉強）
function moveToJobHunt(points, extra, toKey) {
  const target = toKey || "jobHunt";
  const moved = Object.assign({}, points);
  let left = extra;
  for (const key of ["play", "work", "rest"]) {
    const take = Math.min(moved[key], left);
    moved[key] -= take;
    left -= take;
  }
  if (left > 0) {
    return null;
  }
  moved[target] += extra;
  return moved;
}

// 就職先の確率から、60歳までの額面年収の「見込み（平均）」を計算する関数
// 見込み ＝ それぞれの就職先の確率 × その就職先の60歳までの年収 を全部たしたもの
// ---------- 見込みの文（大卒は年収の位置、高卒は大企業の確率） ----------
// preview：previewJobHunting の結果（chances と outlook）

// 短い文：「年収の位置 下から 52%」／「大企業 34.8%」
function outlookShort(chances, outlook) {
  return outlook ? "年収の位置 下から " + Math.round(outlook.center * 100) + "%" : "大企業 " + percentText(chances.large);
}

// 長い文：「年収の位置は 大卒の中で 下から 52%くらい、フリーターになる確率 2.0%」
function outlookChancesText(chances, outlook) {
  if (outlook) {
    return "年収の位置は 大卒の中で 下から " + Math.round(outlook.center * 100) + "%くらい（ゲームの目安・仮）、フリーターになる確率 " + percentText(outlook.freeter);
  }
  return "大企業に入れる確率 " + percentText(chances.large) + "、フリーターになる確率 " + percentText(chances.freeter);
}

// 変わり方の文：「年収の位置の見込みは 下から 50% → 55%」
function outlookChangeText(before, after) {
  if (before.outlook) {
    return "年収の位置の見込みは 下から " + Math.round(before.outlook.center * 100) + "% → " + Math.round(after.outlook.center * 100) + "%";
  }
  return "大企業に入れる確率は " + percentText(before.chances.large) + " → " + percentText(after.chances.large);
}

// ふえた分の文：「年収の位置 +5ポイント」／「大企業の確率 +3.0%」
function outlookDeltaText(before, after) {
  if (before.outlook) {
    const d = Math.round((after.outlook.center - before.outlook.center) * 100);
    return "年収の位置 " + (d >= 0 ? "+" : "−") + Math.abs(d) + "ポイント";
  }
  return "大企業の確率 +" + percentText(after.chances.large - before.chances.large);
}

// 60歳までの年収の見込み（平均）：大卒は「位置の年収 ×（1 − フリーターの確率）＋ フリーターの年収 × 確率」
function expectedLifetimeFor(character, preview) {
  if (!preview.outlook) {
    return expectedLifetimeGross(character, preview.chances);
  }
  const copy = Object.assign({}, character, { wagePosition: preview.outlook.center });
  const regular = lifetimeGrossFor(copy, "regular");
  const freeter = lifetimeGrossFor(character, "freeter");
  return (1 - preview.outlook.freeter) * regular + preview.outlook.freeter * freeter;
}

function expectedLifetimeGross(character, chances) {
  let total = 0;
  for (const key in chances) {
    total += chances[key] * lifetimeGrossFor(character, key);
  }
  return total;
}

// 1年のまとめの「因果の1行」（2026-12-07・CLAUDE.md 1-2章）
// 今年の選択を1つずつ「いちばん少ない選択肢（しない・最低限）」にもどしたら、見込みがどう変わるか
// 見込みは、画面の上の順位と同じ（今年とこのあとの年は今の配分・previewJobHunting）。運は入れない
// 返す値：[{ icon, label, what（選んだもの）, scoreDiff, fromCenter, toCenter, lifetimeDiff（60歳までの年収の差・円） }]
//   年収の差が大きい順。1万円未満の差はのぞく
function yearChoiceEffects(character, age, points) {
  const now = previewJobHunting(character, age, points);
  const nowLifetime = expectedLifetimeFor(character, now);
  const grade = age - UNIVERSITY_START_AGE + 1;
  const out = [];
  function add(icon, label, what, c, pts) {
    if (!pts) {
      return;   // 時間をうつせない（shiftTime が null）ときは出さない
    }
    const p = previewJobHunting(c, age, pts);
    const diff = nowLifetime - expectedLifetimeFor(c, p);
    if (Math.abs(diff) < 10000) {
      return;
    }
    out.push({ icon: icon, label: label, what: what, scoreDiff: now.score - p.score,
      fromCenter: p.outlook ? p.outlook.center : null, toCenter: now.outlook ? now.outlook.center : null, lifetimeDiff: diff });
  }
  // カード（生活のカードは年収に効かないので出さない）と、3〜4年生の就活の準備
  const cards = universityHand(character, age).map(studentCard);
  if (age >= PREP_FROM_AGE) {
    cards.push(studentCard("prep"));
  }
  for (const card of cards) {
    if (card.type === "life") {
      continue;
    }
    const options = card.options.filter(function (o) { return !o.grades || o.grades.indexOf(grade) >= 0; });
    const chosen = points[card.timeKey] || 0;
    if (chosen === options[0].points) {
      continue;
    }
    add(card.icon, card.label, optionLabelFor(card, chosen), character, shiftTime(points, card.timeKey, options[0].points));
  }
  // 大学のイベント（サークル・インターン）：「何も選ばなかった」のと同じ選択（baseline）とくらべる
  for (const def of GAME_EVENTS) {
    if (def.phase !== "university" || def.ages.indexOf(age) < 0) {
      continue;
    }
    const chosen = eventChoice(character, def.id, age);
    if (!chosen || chosen === def.baseline) {
      continue;
    }
    const c = copyCharacter(character);
    setEventChoice(c, def.id, age, def.baseline);
    const label = def.id === "club" ? "サークル・部活" : "インターン";
    const what = (def.card(character, age).choices.find(function (x) { return x.value === chosen; }) || {}).label || chosen;
    // サークルに入らなかったら、幹部の時間は使えないので遊びにもどす（endingWhatIfs と同じ）
    const pts = def.id === "club" && def.baseline === "skip" ? shiftTime(points, "clubLead", 0) || points : points;
    add(def.id === "club" ? "🎾" : "💼", label, what, c, pts);
  }
  return out.sort(function (a, b) { return b.lifetimeDiff - a.lifetimeDiff; });
}

// 「できること」のメッセージを作る関数
// before / after：変える前と後の { chances }（previewJobHunting などの結果）
// when：いつ変えるか（例：「卒業まで毎年」）
// isPast：もう終わったこと（就活のあと）なら true →「〜していたら」の文にする
// move：{ label（うつす先の名前）, extra（うつすポイント） }。省くと「就活の準備 +2」
// 同じ大学の100人の順位の動き（1人きざみなので、同じ順位のときは「位置は少し上がる」）
function rankMoveText(character, beforePos, afterPos) {
  const people = hundredPeople(character);
  const r0 = hundredRank(people, beforePos);
  const r1 = hundredRank(people, afterPos);
  return r0 === r1 ? "同じ大学の100人で 上から " + r0 + "番目のまま（位置は少し上がる）" : "同じ大学の100人で 上から " + r0 + " → " + r1 + "番目";
}

function jobHuntTipMessage(character, before, after, when, isPast, move) {
  const m = move || { label: "就活の準備", extra: TIP_EXTRA_JOB_HUNT };
  const rate = employmentRateFor(character);
  const share = DATA.jobHunting.companySizeShare;
  const source = "就職率：" + rate.source + "／会社の規模の割合：" + share.source +
    (share.old ? "（" + share.year + "年の古いデータ）" : "") + "／スコアの効き方は仮";

  const largeBefore = before.chances.large;
  const largeAfter = after.chances.large;
  // 変わった大きさ（大卒は位置、高卒は大企業の確率）
  const changed = before.outlook ? after.outlook.center - before.outlook.center : largeAfter - largeBefore;

  // もうスコアが上限で、ふやしても変わらないとき
  if (changed < 0.0005) {
    return {
      kind: "action",
      icon: "💡",
      short: m.label + "でふやせる点はもう最大。ゼミ・サークル・バイトの工夫など「深さ」のカードで点を上げられる",
      text: (m.key === "study" ? "授業の点は、行動の点の上限に届いている。" : "就活の準備は、1年に2ポイントで最大（3〜4年生だけ効く）。") + "これ以上ふやしても、見込みは変わらない。続けると武器になる「深さ」のカード（ゼミ・卒論、サークルの幹部、バイトの工夫）を選ぶか、バイトで貯金をふやしたり、休んで体を整えたりするのもよい選択。",
      source: source,
      kari: true,
      tone: "good",
    };
  }

  const gain = expectedLifetimeFor(character, after) - expectedLifetimeFor(character, before);
  const freeterBefore = before.outlook ? before.outlook.freeter : before.chances.freeter;
  const freeterAfter = after.outlook ? after.outlook.freeter : after.chances.freeter;
  return {
    kind: "action",
    icon: "💡",
    short: (isPast ? "もし毎年 " + m.label + "を +" + m.extra + " にしていたら" :
      m.label + "を +" + m.extra + " にすると") +
      "：" + (before.outlook ? rankMoveText(character, before.outlook.center, after.outlook.center) :
        "大企業 " + percentText(largeBefore) + " → " + percentText(largeAfter)),
    text: "遊び（足りなければバイト）から" + m.extra + "ポイントを" + m.label + "にうつして、" + when +
      (isPast ? "つづけていたら、" : "つづけると、") +
      outlookChangeText(before, after) + "、" +
      "フリーターになる確率は " + percentText(freeterBefore) + " → " + percentText(freeterAfter) + "。" +
      "60歳までの年収の見込み（平均）は 約" + manYenText(gain) + (isPast ? " ふえていた。" : " ふえる。"),
    source: source,
    kari: true,
    tone: "good",
  };
}

// 大学の画面（遊んでいる年）の「できること」を返す関数
// 今年から卒業まで、毎年 就活の準備を +2（1〜2年生は授業の勉強を +1）したら？（previewJobHunting で計算）
// うつせるポイントがないときは null
// whenText：「いつ」の文（なければ、年齢から自動で決める）
// 就活の準備は3年生（PREP_FROM_AGE）から効くので、1〜2年生には、今の学年で効く「授業の勉強」をすすめる
function jobHuntTipLive(character, age, points, whenText) {
  const prepWorks = age >= PREP_FROM_AGE;
  const move = prepWorks ? { label: "就活の準備", extra: TIP_EXTRA_JOB_HUNT, key: "jobHunt" } :
    { label: "授業の勉強", extra: TIP_EXTRA_STUDY, key: "study" };
  // 授業は「しっかり」（いちばん多いポイント）より上にはできない
  const studyMax = Math.max.apply(null, studentCard("class").options.map(function (o) { return o.points; }));
  if (!prepWorks && points.study + move.extra > studyMax) {
    return null;
  }
  const better = moveToJobHunt(points, move.extra, move.key);
  if (better === null) {
    return null;
  }
  const before = previewJobHunting(character, age, points);
  const after = previewJobHunting(character, age, better);
  const yearsLeft = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - age;
  const when = whenText || (yearsLeft > 1 ? "卒業まで毎年" : "今年");
  return jobHuntTipMessage(character, before, after, when, false, move);
}

// 3〜4年生のあいだ毎年、就活の準備を +2 にした人のコピー（うつせない年は、その年はそのまま）
function withMorePrep(character) {
  const copy = Object.assign({}, character);
  copy.timeByYear = [];
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const time = timeForYear(character, UNIVERSITY_START_AGE + i);
    const prepWorks = UNIVERSITY_START_AGE + i >= PREP_FROM_AGE;
    copy.timeByYear[i] = (prepWorks && moveToJobHunt(time, TIP_EXTRA_JOB_HUNT)) || time;
  }
  return copy;
}

// 就活の結果のあとの「できること」：もし3〜4年生のあいだ、毎年 就活の準備を +2 していたら？
// 就活の準備は3年生（PREP_FROM_AGE）から効くので、うつすのは3〜4年生の年だけ。うつせない年は、その年はそのまま
function jobHuntTipPast(character) {
  const copy = withMorePrep(character);
  // 大卒は年収の位置の見込みもくらべる（運はふくまない見込み）
  const before = { chances: jobHuntingChances(character), outlook: positionOutlook(character) };
  const after = { chances: jobHuntingChances(copy), outlook: positionOutlook(copy) };
  return jobHuntTipMessage(character, before, after, "3〜4年生のあいだ毎年", true);
}

// 就職先を決める関数（random にシード付きランダムをわたす）
// 返す値：大卒は { result: "regular"／"freeter", position }、高卒は "large" / "medium" / "small" / "freeter"
function decideJob(character, random) {
  // 高卒の人は、まだ分布のデータがないので、今までどおり会社の規模で決める
  if (educationKey(character.university) !== "university") {
    return pickWeighted(jobHuntingChances(character), random);
  }
  // 大卒：受ける段で ES → 面接 → 内定。受け方は自動で「上の段に挑戦（だめなら秋・冬に下の段）」（2026-12-04 に決めた）
  // どの受け方でもフリーターになる確率は同じで、上まで受けるのがいちばん得なので、プレイヤーには選ばせない
  const strategy = character.jobStrategy || AUTO_JOB_STRATEGY;
  return decideJobStaged(character, random, strategy);
}

// ---------- 22歳の年収の位置（大卒） ----------
// 位置（z）＝ 大学の分 ＋ スコアの分 ＋ 運の分　→ 下から◯% にする
//   大学の分：あなたの大学の「1,000人以上の割合」で、会社の規模別の分布をまぜた「真ん中の人」の位置（データ）
//            （同じ規模の会社なら、どの大学の人も同じ分布、とした・仮）
//   スコアの分：JOB_POSITION_SLOPE × log（スコアの倍率）← スコアがふつうの2倍で 下から73%（仮）
//   運の分：−JOB_POSITION_LUCK 〜 +JOB_POSITION_LUCK の中で、シード付きのサイコロ（仮）
// ※ 大きさの順番を「大学の選択 ＞ 社会人の選択 ＞ 運」にするための設定（CLAUDE.md の目的）
//   ふつう（2倍）で73% にすると、スコアが低い人（半分）と高い人（2倍）の平均の生涯年収の差が 約1億円 になる
//   （ユースフル労働統計2025：大卒男性の生涯賃金は 1,000人以上 3億130万・10〜99人 2億1,420万、非正社員 1億5,040万）

// ---------- 設定（ゲームのルール。統計ではない） ----------
const JOB_POSITION_AT_DOUBLE_SCORE = 0.73; // スコアがふつうの2倍の人の位置（運がふつうのとき・仮）
const JOB_POSITION_SLOPE = normalInv(JOB_POSITION_AT_DOUBLE_SCORE) / Math.log(2);
const JOB_POSITION_LUCK = 0.15;            // 運のはば（z）。位置で約±6ポイント（仮）
const FREETER_SCORE_POWER = 2;             // フリーターになる確率 ＝（1 − 就職率）÷ 倍率の2乗（仮）
const FREETER_CHANCE_MAX = 0.5;            // フリーターになる確率の上限（仮）
const UNIVERSITY_MIX_AGE = 32;             // 大学の分を計算するときの年齢（30〜34歳の分布を使う）

// フリーター（非正規）になる確率
// ふつう（倍率1）なら「1 − 就職率」（データ：約2%）。スコアが低いほど高くなる（仮）
function freeterChance(character) {
  const rate = employmentRateFor(character).value;
  const r = jobHuntingScore(character).ratio;
  return Math.min(FREETER_CHANCE_MAX, (1 - rate) / Math.pow(r, FREETER_SCORE_POWER));
}

// 大学の分（z）：会社の規模別の分布を、あなたの大学の割合でまぜたときの「真ん中の人」の位置
// 全国平均の割合なら、ほぼ 0（下から50%）になる
function universityPositionZ(character) {
  return normalInv(universityMixedPosition(character, 0.5));
}

// あなたの大学の人だけをならべたとき「下から q」の人が、大卒全体で下から何%か（0〜1）
// 会社の規模別の分布（30〜34歳）を、大学の割合でまぜる。まぜた分布で「下から q」になる給料を、二分法（はさんで半分ずつしぼる）でさがす
function universityMixedPosition(character, q) {
  const sexKey = wageSexKey(character.sex);
  const index = ageGroupIndex(UNIVERSITY_MIX_AGE);
  const share = companySizeShareFor(character);
  const all = wageQuantiles(sexKey, "all", index);
  function mixedBelow(wage) {
    return share.large * positionOfWage(wageQuantiles(sexKey, "large", index), wage) +
      share.medium * positionOfWage(wageQuantiles(sexKey, "medium", index), wage) +
      share.small * positionOfWage(wageQuantiles(sexKey, "small", index), wage);
  }
  let lo = all[0] * 0.5;
  let hi = all[4] * 1.5;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (mixedBelow(mid) < q) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return positionOfWage(all, (lo + hi) / 2);
}

// ---------- 100人の中のあなた（③） ----------
// 同じ大学で就職を希望した100人。サイコロは使わないので、同じ大学なら、いつも同じ100人
// 下の人はフリーター（人数 ＝ 就職できなかった割合 × 100・データ）。のこりの正社員 j 人目（1〜正社員の数）は、
// あなたの大学の分布の「下から (j − 0.5) ÷ 正社員の数」の人（第3表は働いている人だけの分布なので、正社員の中でならべる）
// 返す値：[{ position（大卒全体で下から◯%。フリーターは null）, freeter, outsideData（第3表の 10〜90% の外＝のばした仮の値） }]（下から順）
const HUNDRED = 100;
function hundredPeople(character) {
  const ps = DATA.wageDistribution.percentiles;
  const freeters = Math.round((1 - employmentRateFor(character).value) * HUNDRED);
  const people = [];
  for (let k = 1; k <= HUNDRED; k++) {
    if (k <= freeters) {
      people.push({ position: null, freeter: true, outsideData: false });
      continue;
    }
    const position = universityMixedPosition(character, (k - freeters - 0.5) / (HUNDRED - freeters));
    people.push({ position: position, freeter: false, outsideData: position < ps[0] || position > ps[ps.length - 1] });
  }
  return people;
}

// 100人の中で、あなたは上から何番目か（あなたより位置が高い人の数 ＋ 1。フリーターなら、フリーターの中のいちばん上）
// myPosition：大卒全体で下から◯%（0〜1）。null ならフリーター
function hundredRank(people, myPosition) {
  let above = 0;
  for (const person of people) {
    if (myPosition === null ? !person.freeter : (!person.freeter && person.position > myPosition)) {
      above++;
    }
  }
  const workers = people.filter(function (p) { return !p.freeter; }).length;
  return Math.min(myPosition === null ? HUNDRED : workers, above + 1);
}

// 位置の見込み（z）：大学の分 ＋ スコアの分（運はふくまない）
function jobPositionZ(character) {
  const r = jobHuntingScore(character).ratio;
  return universityPositionZ(character) + JOB_POSITION_SLOPE * Math.log(r);
}


// =============================================================
// 大学の行動のカードと「武器」（CLAUDE.md 4-1b）
// -------------------------------------------------------------
// ・授業のカード：最低限／ふつう／しっかり（時間配分の「勉強」のポイントになる）
// ・簿記2級のカード：かける時間を選ぶ（しない／2ポイント／3ポイント）。1年すごすと合格・不合格が出る
// ・武器：就活で話せること。強さ ＝ 続けた年数（最大3）＋ 結果のボーナス。就活で効くのは上から2つだけ（数より深さ）
// ※ 根拠：企業が重視するのは人柄・熱意・今後の可能性で、題材そのものは下位（就職白書2026）。
//   資格をとっても収入の変化「特になし」70.5%（JILPT No.129）→ 簿記は「とっただけ」では小さい
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない・すべて仮） ----------
// カードの効果は、カードごとに決めない。type ごとの共通ルールで決める（CLAUDE.md 16章）
//   basic（基礎）  ：1年ごとに、選択肢の順に −1／0／+1
//   license（資格）：合格で +1 だけ（「使える仕事 +2.5・独占 +3」は業界のしくみを作ったあとに効かせる）
//   depth（深さ）  ：続けた年数で 1年 +1.5・2年 +3・3年以上 +4、成果が出たら +1（武器になる）
//   prep（就活準備）：3〜4年生の1年ごとに、選択肢の順に −3／0／+2
//   work（働く）   ：お金がふえる。「工夫する」を2年以上続けたら、深さのルールで武器になる
//   life（生活）   ：年収の位置には効かない（お金・疲れ・病気に効く）
const CARD_RULES = {
  basic:   { byOption: [-1, 0, 1] },
  license: { pass: 1 },
  depth:   { byYears: [0, 1.5, 3, 4], result: 1 },
  prep:    { byOption: [-3, 0, 2] },
};
const CARD_MAX = 5;                  // 1枚のカードで上がる点の上限
const ACTION_TOTAL_MIN = -14;        // 行動の点の合計の下限
const ACTION_TOTAL_MAX = 20;         // 行動の点の合計の上限
const WEAPON_TOP_COUNT = 2;          // 就活で効く武器の数（上から2つ・数より深さ）
// 行動の点 +20 を、前の設定の「スコアがふつうの2倍」（下から73%）と同じ位置にする（仮）
// ※ 約1億円の差に合わせるための数ではない（出典のある根拠がないため）
const ACTION_POINTS_FOR_DOUBLE = 20;
const PREP_FROM_AGE = 20;            // 就活の準備が効きはじめる年齢（3年生）
// 資格（簿記2級・基本情報・TOEIC）。2ポイントの合格率はデータ（DATA.events の passRate）、3ポイントは仮
const LICENSE_HARD_RATE = 1.5;       // 3ポイントかけたときは、合格率 × 1.5（2026-12-01 に決めた共通ルール・仮）
const LICENSE_PASS_MAX = 0.9;        // 3ポイントでも、合格率はここまで（仮）
const BOKI_RETRY_BONUS = 0.10;       // 2回目からの合格率のふえ方（前の年の勉強が残る・仮）
const WORK_LEAD_MIN_POINTS = 1;      // 「工夫する」が数えられる、バイトの最低のポイント（仮）
const MONEY_CUT_MAX = 0.10;          // お金の管理：生活費をへらせる上限（生活費の1割・仮）

// カードを id でさがす（data.js の DATA.studentCards）
function studentCard(id) {
  return DATA.studentCards.find(function (c) { return c.id === id; });
}

// 選択肢のポイント数にあわせて、ルールの値をなめらかにつなぐ関数
// 例：授業（1→−1、2→0、3→+1）で 1.5ポイントなら −0.5。はしより外は、はしの値
// （サークルや病気でポイントが 0.5 へったときも、効果が少しだけへるようにするため）
function valueByPoints(card, values, points) {
  const opts = card.options;
  const p = points || 0;
  if (p <= opts[0].points) {
    return values[0];
  }
  for (let i = 1; i < opts.length; i++) {
    if (p <= opts[i].points) {
      const t = (p - opts[i - 1].points) / (opts[i].points - opts[i - 1].points);
      return values[i - 1] + (values[i] - values[i - 1]) * t;
    }
  }
  return values[values.length - 1];
}

// 深さのルール：続けた年数と成果から、武器の強さ（CARD_MAX まで）
function depthStrength(years, hasResult) {
  const r = CARD_RULES.depth;
  const base = r.byYears[Math.min(years, r.byYears.length - 1)];
  return Math.min(CARD_MAX, base + (hasResult ? r.result : 0));
}

// 行動の点の合計を、下限・上限のあいだにおさめる
function clampActionTotal(x) {
  return Math.min(ACTION_TOTAL_MAX, Math.max(ACTION_TOTAL_MIN, x));
}

// 行動の点の内わけ
// 返す値：{ basic（授業）, prep（就活の準備）, weapons（武器・強い順）, top（効く武器）, weaponSum, raw（ふた前の合計）, total }
function actionBreakdown(character) {
  const classCard = studentCard("class");
  const prepCard = studentCard("prep");
  let basic = 0;
  let prep = 0;
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    if (!isUniversityYear(character, age)) {
      continue;
    }
    // 病気の年・サークル・インターンで変わった「効果のある」時間を使う
    const time = effectiveTime(character, age);
    basic += valueByPoints(classCard, CARD_RULES.basic.byOption, time.study);
    if (age >= PREP_FROM_AGE) {
      prep += valueByPoints(prepCard, CARD_RULES.prep.byOption, time.jobHunt);
    }
  }
  basic = Math.min(CARD_MAX, basic);
  prep = Math.min(CARD_MAX, prep);
  const weapons = weaponList(character);
  const top = weapons.slice(0, WEAPON_TOP_COUNT);
  const weaponSum = top.reduce(function (sum, w) { return sum + w.strength; }, 0);
  const raw = basic + prep + weaponSum;
  return { basic: basic, prep: prep, weapons: weapons, top: top, weaponSum: weaponSum, raw: raw, total: clampActionTotal(raw) };
}

// 時間配分の5つの行（勉強・バイト・遊び・就活・休み）と、時間を使わないカードのキー
const BASE_TIME_KEYS = ["study", "work", "play", "jobHunt", "rest"];
const CARD_FLAG_KEYS = ["saveFirst"];
// 行動のカードが使う時間のキー（data.js のカードから作る。カードを足してもここは変えなくてよい）
function cardTimeKeys() {
  return DATA.studentCards.map(function (c) { return c.timeKey; }).filter(function (k) {
    return BASE_TIME_KEYS.indexOf(k) < 0 && CARD_FLAG_KEYS.indexOf(k) < 0;
  });
}

// 資格のカード（type が license）と、その試験のデータ（DATA.events の card.exam）
function licenseCards() {
  return DATA.studentCards.filter(function (c) { return c.type === "license"; });
}
function examData(cardId) {
  return DATA.events[studentCard(cardId).exam];
}

// 資格の受験料（1回）
function licenseFee(cardId) {
  const d = examData(cardId);
  return d.fee.value + (d.handlingFee ? d.handlingFee.value : 0);
}

// 2ポイントの合格率（データ）。簿記はネット試験の数字
function licenseBaseRate(cardId) {
  const d = examData(cardId);
  return (d.passRate || d.passRateNet).value;
}

// 資格に points ポイントかけたときの合格率（tries：何回目か。1回目は 1）
function licensePassChance(cardId, points, tries) {
  if (!points) {
    return 0;
  }
  const base = licenseBaseRate(cardId);
  const rate = points >= 3 ? Math.min(LICENSE_PASS_MAX, base * LICENSE_HARD_RATE) : base;
  return Math.min(0.95, rate + (tries - 1) * BOKI_RETRY_BONUS);
}

// 資格の記録（大学の4年間）。cardId：資格のカードの id（省くと簿記2級）
// 返す値：{ attempts: [{ age, points, chance, passed（true／false、見込みの年は null） }], passedAge, passProb（4年で合格している確率） }
// character.previewFromAge より後の年は、サイコロではなく見込み（確率）にする（結果を先に見せないため）
function licenseRecord(character, cardId) {
  const card = studentCard(cardId);
  const passedInput = (character.licensePassedAge || {})[cardId];
  const attempts = [];
  let notYet = 1;        // まだ合格していない確率
  let passedAge = null;
  let tries = 0;
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    if (!isUniversityYear(character, age) || passedAge !== null) {
      continue;
    }
    const time = timeForYear(character, age);
    const points = time[card.timeKey] || 0;
    if (!points) {
      continue;
    }
    tries++;
    const chance = licensePassChance(cardId, points, tries);
    const isPreview = typeof character.previewFromAge === "number" && age >= character.previewFromAge;
    if (passedInput === age) {
      // 2〜4年生の入力で「もっている」と答えた年は、合格に決める（applyPastInput）
      attempts.push({ age: age, points: points, chance: chance, passed: true });
      passedAge = age;
      notYet = 0;
    } else if (isPreview) {
      attempts.push({ age: age, points: points, chance: chance, passed: null });
      notYet *= (1 - chance);
    } else {
      // シード付きのサイコロ（同じシードなら同じ結果）
      const roll = createRandom((((character.seed || 1) ^ EVENT_SEED_SALTS[cardId]) + age * 7919) >>> 0)();
      const passed = roll < chance;
      attempts.push({ age: age, points: points, chance: chance, passed: passed });
      if (passed) {
        passedAge = age;
        notYet = 0;
      }
    }
  }
  return { attempts: attempts, passedAge: passedAge, passProb: 1 - notYet };
}

// その年の資格の受験料（受けた年だけ。いくつも受けたら合計）
function licenseExamCostYearly(character, age) {
  return licenseCards().reduce(function (sum, card) {
    const a = licenseRecord(character, card.id).attempts.find(function (x) { return x.age === age; });
    return sum + (a ? licenseFee(card.id) : 0);
  }, 0);
}

// 武器のリスト（強い順）。見込みの年の資格は「合格する確率 × 強さ」で入れる
// beforeAge：この年齢より前の年だけを見る（2〜4年生の入力で「今の武器」を出すとき。省くと4年全部）
// 返す値：[{ id, label, strength, detail }]
function weaponList(character, beforeAge) {
  const list = [];
  let seminarYears = 0;   // ゼミ・卒論（入った年数）
  let thesis = false;     // 4年生で卒論・研究に力を入れた（成果）
  let clubYears = 0;      // サークルに入っていた年数
  let clubLead = false;   // 幹部をやった
  let workLeadYears = 0;  // バイトで工夫した年数
  let internYears = 0;    // 長期インターンを続けた年数
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    if (!isUniversityYear(character, age) || age >= (beforeAge || Infinity)) {
      continue;
    }
    const time = timeForYear(character, age);
    if ((time.seminar || 0) >= 1) {
      seminarYears++;
      if (age === UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1 && time.seminar >= 2) {
        thesis = true;
      }
    }
    if (isClubMember(character, age)) {
      clubYears++;
      if ((time.clubLead || 0) >= 1) {
        clubLead = true;
      }
    }
    if ((time.longIntern || 0) >= 1) {
      internYears++;
    }
    if ((time.workLead || 0) >= 1 && (time.work || 0) >= WORK_LEAD_MIN_POINTS) {
      workLeadYears++;
    }
  }
  // ゼミ・卒論（深さ）：入った年数 ＋ 成果（4年生で卒論に力を入れた）
  if (seminarYears > 0) {
    list.push({ id: "seminar", label: "ゼミ・卒論（" + seminarYears + "年" + (thesis ? "・卒論に力を入れた" : "") + "）",
      strength: depthStrength(seminarYears, thesis), detail: thesis ? "続けた年数＋成果" : "続けた年数" });
  }
  // サークル（深さ）：2年以上 入っていて、幹部をやったときだけ。幹部は「なる条件」なので成果の +1 はつけない（仮）
  if (clubYears >= 2 && clubLead) {
    list.push({ id: "club", label: "サークルの幹部（" + clubYears + "年）", strength: depthStrength(clubYears, false), detail: "続けた年数" });
  }
  // バイト（働く → 深さ）：「工夫する」を2年以上続けたときだけ
  if (workLeadYears >= 2) {
    list.push({ id: "work", label: "バイトで工夫した（" + workLeadYears + "年）", strength: depthStrength(workLeadYears, false), detail: "続けた年数" });
  }
  // 長期インターン（深さ）：続けた年数（ゼミと同じルール。成果の +1 はなし・仮）
  if (internYears > 0) {
    list.push({ id: "longIntern", label: "長期インターン（" + internYears + "年）", strength: depthStrength(internYears, false), detail: "続けた年数" });
  }
  // 資格：合格で +1 だけ（TOEIC は 545点以上を合格とする）
  const pass = CARD_RULES.license.pass;
  for (const card of licenseCards()) {
    const rec = licenseRecord(character, card.id);
    const word = card.id === "toeic" ? "545点以上" : "合格";
    if (rec.passedAge !== null) {
      list.push({ id: card.id, label: card.label + "（" + rec.passedAge + "歳で" + word + "）", strength: pass, detail: "合格" });
    } else if (rec.passProb > 0) {
      list.push({ id: card.id, label: card.label + "（" + word + "の見込み " + percentText(rec.passProb) + "）",
        strength: pass * rec.passProb, detail: "見込み" });
    }
  }
  list.sort(function (a, b) { return b.strength - a.strength; });
  return list;
}

// その年に出すカード（手札）の id のリスト
// ・授業はかならず。続けているカード（受けなおしの簿記・ゼミ・サークル・バイト）もかならず
// ・のこりは、その学年に出るカードから、シード付きのサイコロで選ぶ。合計 3〜5枚（仮）
// ・休み・就活の準備は、時間配分の行で毎年決めるので、手札には入れない
const HAND_MIN = 3;
const HAND_MAX = 5;
const HAND_SEED_SALT = 0x2C4A6E81;
function universityHand(character, age) {
  const grade = age - UNIVERSITY_START_AGE + 1;
  const prev = age > UNIVERSITY_START_AGE ? timeForYear(character, age - 1) : null;
  const inGrade = DATA.studentCards.filter(function (c) {
    return c.grades.indexOf(grade) >= 0 && c.timeKey !== "rest" && c.timeKey !== "jobHunt";
  });
  // そのカードを出せるか（サークルは入っている人だけ、資格は合格したら出さない）
  const before = Object.assign({}, character, { previewFromAge: age });
  const records = {};
  for (const c of licenseCards()) {
    records[c.id] = licenseRecord(before, c.id);
  }
  const usable = inGrade.filter(function (c) {
    if (c.id === "club") {
      return isClubMember(character, age);
    }
    if (c.type === "license") {
      return !records[c.id].attempts.some(function (a) { return a.passed === true && a.age < age; });
    }
    return true;
  });
  const must = usable.filter(function (c) {
    if (c.always || c.id === "seminar") {
      return true;   // 授業、ゼミ（3〜4年生はみんな選ぶ）
    }
    if (c.type === "license") {
      return records[c.id].attempts.some(function (a) { return a.age < age; });   // 受けなおし
    }
    if (c.id === "longIntern") {
      return (prev && prev.longIntern || 0) >= 1;   // 続けている長期インターン
    }
    if (c.id === "club") {
      return true;   // 入っている人は、続けるか・幹部をやるかを毎年決める
    }
    return false;
  });
  // バイトは手札の3〜5枚に数えない（2026-12-01 に決めた）。する・しないと時間は「のこりの時間」で決め、
  // カードでは職種（とやり方）を選ぶだけ。手札を決めたあとで、最後に足す
  const workCard = usable.find(function (c) { return c.id === "work"; });
  const rest = usable.filter(function (c) { return must.indexOf(c) < 0 && c !== workCard; });
  const random = createRandom((((character.seed || 1) ^ HAND_SEED_SALT) + age * 7919) >>> 0);
  const target = HAND_MIN + Math.floor(random() * (HAND_MAX - HAND_MIN + 1));
  const hand = must.slice();
  while (hand.length < target && rest.length > 0) {
    hand.push(rest.splice(Math.floor(random() * rest.length), 1)[0]);
  }
  if (workCard) {
    hand.push(workCard);   // 枚数に数えない
  }
  return hand.map(function (c) { return c.id; });
}

// バイトの職種の月収の比率
// ゲームの月収の基準（5.91万円）は、全部の職種の平均。だから「職種の割合で重みをつけた求人時給の平均」で割る
//   平均 ＝ 飲食 × 29.0% ＋ コンビニ・スーパー × 16.5% ＋ 教育 × 15.9% ＋ 全職種の平均（その他）× 38.6%
// jobId がない（職種を選んでいない）ときは 1（平均の職種）
function partTimeJobRatio(jobId) {
  if (!jobId) {
    return 1;
  }
  const w = DATA.partTimeJobs.wages.value;
  const s = DATA.partTimeJobs.jobShare.value;
  const average = s.food * w.food + s.conv * w.conv + s.edu * w.edu + s.other * w.all;
  const job = studentCard("work").jobs.find(function (j) { return j.id === jobId; });
  return job ? w[job.wageKey] / average : 1;
}

// お金の管理：「毎月、先に貯金する」の目安（1か月。住まいごと）
function monthlySavingTarget(character) {
  const housing = character.housing || getDefaultHousing();
  return DATA.playerDefaults.monthlySaving.byHousing[housing];
}

// お金の管理のカードの効き方（画面で金額を見せる）
// 返す値：{ gain（今年ふえる貯金）, max（へらせる生活費の上限・1年）, target（平均の貯金・1年） }
function moneyCardEffect(character, age, points) {
  function rowWith(flag) {
    const copy = Object.assign({}, character);
    copy.timeByYear = (character.timeByYear || []).slice();
    copy.timeByYear[age - UNIVERSITY_START_AGE] = Object.assign({}, points, { saveFirst: flag });
    return simulateStudentYear(copy, age, 0, age - UNIVERSITY_START_AGE);
  }
  const without = rowWith(0);
  const withSave = rowWith(1);
  return {
    gain: withSave.change - without.change,
    max: Math.round(without.living * MONEY_CUT_MAX),
    target: monthlySavingTarget(character) * 12,
  };
}


// =============================================================
// 22歳の就活：ES → 面接 → 内定（大卒）
// -------------------------------------------------------------
// 会社を3つの段に分ける（年収の位置のはば）。プレイヤーは「どの段を受けるか」を選ぶ
// ・ES：授業と就活の準備（武器なし）のスコアで通りやすさが決まる
// ・面接：武器をふくめたスコア（いちばん強い武器が効く）で通りやすさが決まる
// ・内定が出た段のはばの中で、見込み（行動・大学）と運で位置が決まる（案B・仮）。どの段も通らなければフリーター（非正規）
// ・下の段はかならず最後に受ける。その通りやすさは、どの受け方でもフリーターになる確率が
//   freeterChance（（1 − 就職率）÷ 倍率²）になるように合わせる（jobHuntingRounds）
// ※ 通りやすさ（JOB_STAGE_SIGMA・JOB_ES_EASE）は、統計ではない「ゲームの設定（仮）」。
//   「大学での行動の差 ＞ 大学の差・運」の順番を守るように合わせる（金額の目標は置かない・4-2章）
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
const JOB_TIERS = [
  { key: "top", label: "上の段", note: "大卒の中で 下から70%以上の年収", lo: 0.70, hi: WAGE_POSITION_MAX },
  { key: "mid", label: "真ん中の段", note: "下から45〜70%", lo: 0.45, hi: 0.70 },
  { key: "low", label: "下の段", note: "下から45%未満", lo: WAGE_POSITION_MIN, hi: 0.45 },
];
const JOB_STRATEGIES = [
  { key: "challenge", label: "上の段に挑戦する（上と真ん中を受ける。だめなら秋・冬に下の段）", tiers: ["top", "mid"] },
  { key: "steady",    label: "真ん中と下にしぼる", tiers: ["mid", "low"] },
  { key: "safe",      label: "下の段にしぼる（確実に）", tiers: ["low"] },
];
// 2026-12-01 に案Bにした（前は 0.35・0.6。ふつう0点の人が上の段に入れるのが 1.2% で、
// 「大卒の約30%が上の段（下から70%以上）」という分布の目安と合わなかった）。今は ふつう0点で 約27%
const JOB_STAGE_SIGMA = 1.5;   // 通りやすさのはば（z。小さいほど、スコアの差がはっきり出る・仮）
const JOB_ES_EASE = 1.0;       // ES は面接より通りやすい分（z・仮）

function jobTier(key) {
  return JOB_TIERS.find(function (t) { return t.key === key; });
}
function jobStrategy(key) {
  return JOB_STRATEGIES.find(function (s) { return s.key === key; });
}

// 実際に受ける順番と、それぞれの通りやすさ：[{ tier, season, es, interview, total, reach（ここまで来る確率） }]
// 案1（2026-12-01 に決めた）：春〜夏に選んだ段がどこも落ちたら、秋・冬に下の段をもう一度受けられる
// ・下の段を受けない受け方（上の段に挑戦）だけ、最後に「秋・冬の下の段」が足される
// ・最後の下の段（4月までに受ける下の段）の通りやすさは、どの受け方でも
//   フリーターになる確率が freeterChance（ふつう0点なら 1 − 就職率）になるように合わせる（2026-12-01 に決めた）
//   → 受け方で変わるのは「どの段に入るか」だけ。フリーターの確率は受け方によらない
function jobHuntingRounds(character, strategy) {
  const rounds = strategy.tiers.map(function (t) { return { tier: t, season: "spring" }; });
  if (strategy.tiers.indexOf("low") < 0) {
    rounds.push({ tier: "low", season: "autumn" });
  }
  const freeter = freeterChance(character);
  let reach = 1;   // その回まで、まだ内定がない確率
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i];
    const last = i === rounds.length - 1;
    let c;
    if (last) {
      // 最後の下の段：ここで落ちる確率 × ここまで来る確率 ＝ freeter になるように
      const total = reach > freeter ? 1 - freeter / reach : 0;
      c = { es: Math.sqrt(total), interview: Math.sqrt(total), total: total };
    } else {
      c = tierPassChances(character, r.tier);
    }
    r.es = c.es;
    r.interview = c.interview;
    r.total = c.total;
    r.reach = reach;
    reach *= (1 - c.total);
  }
  return rounds;
}

// その段の ES と面接の通りやすさ（0〜1）
function tierPassChances(character, tierKey) {
  // 下の段はかならず最後の回なので、ここではなく jobHuntingRounds が通りやすさを決める
  const tier = jobTier(tierKey);
  const zLine = normalInv(tier.lo);
  const zEs = universityPositionZ(character) + JOB_POSITION_SLOPE * Math.log(jobHuntingScore(character, true).ratio);
  const zInterview = jobPositionZ(character);
  const es = normalCdf((zEs - zLine) / JOB_STAGE_SIGMA + JOB_ES_EASE);
  const interview = normalCdf((zInterview - zLine) / JOB_STAGE_SIGMA);
  return { es: es, interview: interview, total: es * interview };
}

// 内定が出た段の中での位置（0〜1）。luckRoll：0〜1（0.5 なら運はふつう）
// 段のはばの中で、見込みの位置（下から何%か）と同じ割合のところに置く（案B・2026-12-04 に決めた・仮）
// 例：見込みが下から60%の人が上の段（70〜98%）に入ったら、70% ＋ 28ポイント × 0.6
// ※ 前は見込みを段のはしで止めていたので、上の段では行動の点がちがっても全員が下限（70%）になっていた
function positionInTier(character, tierKey, luckRoll) {
  const tier = jobTier(tierKey);
  const luck = (luckRoll * 2 - 1) * JOB_POSITION_LUCK;
  const p = normalCdf(jobPositionZ(character) + luck);
  return tier.lo + (tier.hi - tier.lo) * p;
}

// 受ける段を決めて、ES → 面接 → 内定 をサイコロで決める
// 返す値：{ result: "regular"／"freeter", position, tier, season, strategy, log: [{ tier, season, es, interview }] }
function decideJobStaged(character, random, strategyKey) {
  const strategy = jobStrategy(strategyKey) || JOB_STRATEGIES[1];
  const log = [];
  for (const round of jobHuntingRounds(character, strategy)) {
    const tierKey = round.tier;
    const esRoll = random();
    const interviewRoll = random();
    const es = esRoll < round.es;
    const interview = es && interviewRoll < round.interview;
    log.push({ tier: tierKey, season: round.season, es: es, interview: interview });
    if (interview) {
      return { result: "regular", position: positionInTier(character, tierKey, random()), tier: tierKey, season: round.season, strategy: strategy.key, log: log };
    }
  }
  return { result: "freeter", position: null, tier: null, strategy: strategy.key, log: log };
}

// 受ける段ごとの見込み（画面で、選ぶ前に見せる）
// luckRoll：運のサイコロ（0〜1。省くと 0.5 ＝ 運はふつう。check.js で運の差をくらべるときに使う）
// 返す値：{ key, label, offers: [{ tier, season（"spring"／"autumn"＝秋・冬にもう一度）, chance（その段で内定が出る確率） }], freeter, position（内定したときの位置の平均）, lifetime（60歳までの年収の見込み） }
function jobStrategyOutlook(character, strategyKey, luckRoll) {
  const luck = luckRoll === undefined ? 0.5 : luckRoll;
  const strategy = jobStrategy(strategyKey);
  let notYet = 1;
  let positionSum = 0;
  const offers = [];
  for (const round of jobHuntingRounds(character, strategy)) {
    const tierKey = round.tier;
    const pass = round.total;
    const chance = notYet * pass;
    offers.push({ tier: tierKey, season: round.season, chance: chance, es: round.es, interview: round.interview });
    positionSum += chance * positionInTier(character, tierKey, luck);
    notYet *= (1 - pass);
  }
  const regularChance = 1 - notYet;
  const position = regularChance > 0 ? positionSum / regularChance : null;
  // 60歳までの年収の見込み（平均）。受かった段ごと・落ちたとき（フリーター）の年収も返す（画面で分けて見せる）
  const freeterLifetime = lifetimeGrossFor(character, "freeter");
  let lifetime = notYet * freeterLifetime;
  for (let i = 0; i < offers.length; i++) {
    const copy = Object.assign({}, character, { wagePosition: positionInTier(character, offers[i].tier, luck) });
    offers[i].lifetime = lifetimeGrossFor(copy, "regular");   // その段で受かったら（運は luck）
    lifetime += offers[i].chance * offers[i].lifetime;
  }
  return { key: strategy.key, label: strategy.label, offers: offers, freeter: notYet, freeterLifetime: freeterLifetime, position: position, lifetime: lifetime };
}

// ---------- 画面で使う：カードの選択肢の見込み ----------

// 大学の画面の行動のカード（その年の手札）の選択肢と、選んだときの見込み
// どのカードも同じ形で返す（新しいカードを data.js に足しても、ここは変えなくてよい）
// points：今の画面の時間配分（study・boki・seminar などもふくむ）
// 返す値：[{ card, options: [{ id, label, points, value（時間配分に入れる値）, center（見込み）, chance（資格の合格率） }], tries, jobs }]
function actionCardOptions(character, age, points) {
  function centerWith(change) {
    const p = Object.assign({}, points, change);
    const prev = previewJobHunting(character, age, p);
    return prev.outlook ? prev.outlook.center : null;
  }
  const before = Object.assign({}, character, { previewFromAge: age });
  const triesBefore = function (cardId) {
    return licenseRecord(before, cardId).attempts.filter(function (a) { return a.age < age; }).length;
  };

  const grade = age - UNIVERSITY_START_AGE + 1;
  return universityHand(character, age).map(function (id) {
    const card = studentCard(id);
    // 学年がきまっている選択肢（卒論は4年生だけ）は、その学年でなければ出さない
    const usableOptions = card.options.filter(function (o) {
      return !o.grades || o.grades.indexOf(grade) >= 0;
    });
    const options = usableOptions.map(function (o) {
      // 授業は「勉強」のポイントそのもの。ほかのカードは、選択肢のポイント（お金の管理は 0／1 の印）
      const value = card.id === "money" ? (o.id === "save" ? 1 : 0) : o.points;
      const change = {};
      change[card.timeKey] = value;
      const item = { id: o.id, label: o.label, points: o.points, value: value, center: centerWith(change) };
      if (card.type === "license") {
        item.chance = licensePassChance(card.id, o.points, triesBefore(card.id) + 1);
      }
      return item;
    });
    const result = { card: card, options: options };
    if (card.type === "license") {
      result.tries = triesBefore(card.id);
    }
    if (card.id === "money") {
      // 選ぶと何が起きるか（金額）：今の配分で今年をすごしたとき、「先に貯金する」で貯金がいくらふえるか
      result.moneyEffect = moneyCardEffect(character, age, points);
    }
    if (card.id === "work") {
      // 職種ごとの月収（今のバイトのポイントで）
      result.jobs = card.jobs.map(function (j) {
        return { id: j.id, label: j.label, monthly: partTimeMonthly(character, points.work || 0, j.id), kari: !!j.kari };
      });
    }
    return result;
  });
}

// 1年すごしたあとの、資格のメッセージ（受けた資格だけ）。現実 → あなたの場合 → できること
function licenseYearMessages(character, age) {
  let list = [];
  for (const card of licenseCards()) {
    const a = licenseRecord(character, card.id).attempts.find(function (x) { return x.age === age; });
    if (a) {
      list = list.concat(oneLicenseMessages(card, a));
    }
  }
  return list;
}

function oneLicenseMessages(card, a) {
  const d = examData(card.id);
  const noChange = DATA.events.boki2.noIncomeChange;   // 資格と収入の関係（JILPT。資格全体の調査）
  const toeic = card.id === "toeic";
  const passWord = toeic ? "545点以上に届いた" : "合格した";
  const fee = licenseFee(card.id);
  // 合格率の文（data.js の試験のデータから）。TOEIC は点数の試験なので、カードの「現実」の文を使う
  let rateText;
  if (card.id === "boki2") {
    rateText = "日商簿記2級の合格率は、ネット試験 " + percentText(d.passRateNet.value) + "（" + d.passRateNet.period + "）、統一試験 " +
      percentText(d.passRateUnified.value) + "（" + d.passRateUnified.period + "）";
  } else if (toeic) {
    rateText = card.facts[0].text;
  } else {
    rateText = card.label + "の合格率は " + percentText(d.passRate.value) + "（" + d.passRate.period + "）";
  }
  const rateSource = card.id === "boki2" ? d.passRateNet.source + "／" + d.passRateUnified.source : toeic ? card.facts[0].source : d.passRate.source;
  // 「収入は特に変化なし 70.5%」は職業資格の調査なので、TOEIC には出さない
  const fact = {
    kind: "fact",
    icon: "📊",
    short: toeic ? rateText : card.label + "の合格率 " + percentText(licenseBaseRate(card.id)),
    text: rateText + "。" + (toeic ? "採用での使い方でいちばん多いのは「参考にする」。" :
      "ただし、資格をとった人のうち、収入が「特に変化なし」は " + percentText(noChange.value) + "。資格が給料と関係するのは、仕事で実際に使うとき。"),
    source: rateSource + (toeic ? "" : "／" + noChange.source),
    kari: toeic,
    tone: "info",
  };
  const you = a.passed ? {
    kind: "you",
    icon: "🎉",
    short: card.label + "：" + passWord + "！ 武器「" + card.label + "」がふえた（強さ +" + CARD_RULES.license.pass + "）",
    text: a.points + "ポイントかけて、" + passWord + "（確率は " + percentText(a.chance) + "だった）。受験料 " + manYenText(fee) +
      "。武器「" + card.label + "」がふえたが、とっただけなので強さは +" + CARD_RULES.license.pass + "（仮）と小さい。",
    source: d.fee.source + "／武器の強さはゲームの設定（仮）",
    kari: true,
    tone: "good",
  } : {
    kind: "you",
    icon: "📝",
    short: card.label + "は" + (toeic ? "545点に届かなかった" : "不合格") + "（確率 " + percentText(a.chance) + "）。次の年にもう一度受けられる",
    text: a.points + "ポイントかけたが、" + (toeic ? "545点に届かなかった" : "不合格だった") + "（確率は " + percentText(a.chance) + "）。受験料 " + manYenText(fee) +
      "。次の年に受けなおすと、前の勉強が残るので届きやすくなる（+" + Math.round(BOKI_RETRY_BONUS * 100) + "ポイント・仮）。",
    source: d.fee.source + "／受けなおしの効果はゲームの設定（仮）",
    kari: true,
    tone: "bad",
  };
  const action = {
    kind: "action",
    icon: "💡",
    short: "資格は「何に使うか」が大事。仕事やゼミで使った話ができると、武器が深くなる",
    text: "資格をとるだけでは、就活の武器としては小さい。授業やゼミ・インターンで実際に使うと、話の深さがちがう。" +
      "かける時間をふやすと届きやすくなる（2ポイント " + percentText(licensePassChance(card.id, 2, 1)) + "・3ポイント " + percentText(licensePassChance(card.id, 3, 1)) + "（仮））。",
    source: "RIETI DP 17-J-009（資格が賃金と関係するのは、仕事で使うとき）／時間の効果はゲームの設定（仮）",
    kari: true,
    tone: "good",
  };
  return [fact, you, action];
}

// 武器の一覧のメッセージ（あなたの場合）
function weaponMessage(character) {
  const list = weaponList(character);
  const top = list.slice(0, WEAPON_TOP_COUNT);
  const text = list.length === 0 ? "まだ、就活で話せる武器がない。授業を「しっかり」続けたり、資格に合格したりすると、ふえる。" :
    "就活で話せる武器：" + list.map(function (w) { return w.label + "（強さ " + (Math.round(w.strength * 10) / 10) + "）"; }).join("、") +
    "。就活で効くのは、強い方から " + WEAPON_TOP_COUNT + "つだけ（数より深さ）。";
  return {
    kind: "you",
    icon: "🗡️",
    short: list.length === 0 ? "武器はまだない" : "武器：" + top.map(function (w) { return w.label; }).join("・"),
    text: text,
    source: "就職白書2026（企業が重視するのは人柄・熱意・今後の可能性。題材そのものは下位）／武器の強さはゲームの設定（仮）",
    kari: true,
    tone: "info",
  };
}

// 就活（ES → 面接 → 内定）のふりかえりのメッセージ
// decided：decideJob の結果（大卒の形）
function jobStageMessages(character, decided) {
  if (!decided || typeof decided !== "object" || !decided.log) {
    return [];
  }
  const strategy = jobStrategy(decided.strategy);
  const steps = decided.log.map(function (l) {
    // 秋・冬にもう一度受けた下の段は、名前でわかるようにする
    const name = jobTier(l.tier).label + (l.season === "autumn" ? "（秋・冬にもう一度）" : "");
    if (!l.es) {
      return name + "：ES で落ちた";
    }
    if (!l.interview) {
      return name + "：ES 通過 → 面接で落ちた";
    }
    return name + "：ES 通過 → 面接 通過 → 内定";
  });
  const weapons = weaponList(character).slice(0, WEAPON_TOP_COUNT);
  const offered = decided.tier ? jobTier(decided.tier) : null;
  const weaponText = weapons.length > 0 ?
    "面接で話した武器：" + weapons.map(function (w) { return w.label; }).join("、") + "。" :
    "面接で話せる武器がなかった。";
  return [{
    kind: "you",
    icon: "📨",
    // 受け方は自動なので見出しには入れない（かっこが重ならないように。くわしくは text に）
    short: offered ? offered.label + "に内定" : "どの段からも内定が出なかった",
    text: "受け方：" + strategy.label + "。" + steps.join("／") + "。" + weaponText +
      (offered ? "この武器とスコアで、" + offered.label + "（" + offered.note + "）に入れた。" : "フリーター（非正規）で働きはじめる。"),
    source: "ES・面接の通りやすさはゲームの設定（仮）",
    kari: true,
    tone: offered ? "good" : "bad",
  }];
}

// 自動の受け方（ゲームの設定）：上の段に挑戦し、だめなら秋・冬に下の段
const AUTO_JOB_STRATEGY = "challenge";

// 「今の配分を卒業まで続けたら」の人のコピー（見込みの計算に使う）
function previewCharacter(character, age, points) {
  const copy = Object.assign({}, character);
  copy.healthyFromAge = age;   // 今年とこれからの年は、病気にならないとして見こむ（サイコロは見せない）
  copy.previewFromAge = age;   // 今年とこれからの資格の合否も、サイコロではなく見込み（合格する確率）にする
  copy.timeByYear = [];
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const a = UNIVERSITY_START_AGE + i;
    if (a < age) {
      copy.timeByYear[i] = timeForYear(character, a);
    } else {
      copy.timeByYear[i] = carryTimeTo(points, age, a);
    }
  }
  return copy;
}

// 就活の画面の比較：同じ人で、行動の点が「何もしなかった人」「よく選んだ人」だったら（運はふつう・受け方は同じ）
// 点の目安（ゲームの設定・仮）。check.js の「何もしない −10点 → よく選んだ +14点」と同じ
const ACTION_SCORE_NOTHING = -10;
const ACTION_SCORE_WELL = 14;
// 返す値：[{ key（"nothing"／"you"／"well"）, score, outlook（jobStrategyOutlook の結果） }]
function jobHuntAtScores(character) {
  const strategy = character.jobStrategy || AUTO_JOB_STRATEGY;
  const rows = [
    { key: "nothing", score: ACTION_SCORE_NOTHING },
    { key: "you", score: jobHuntingScore(character).score },
    { key: "well", score: ACTION_SCORE_WELL },
  ];
  return rows.map(function (r) {
    const copy = r.key === "you" ? character : Object.assign({}, character, { fixedActionScore: r.score });
    return { key: r.key, score: r.score, outlook: jobStrategyOutlook(copy, strategy) };
  });
}

// 就職の結果をキャラクターに入れる関数
// → このあと grossIncome() が、会社の規模や働き方で年収を計算する
// result：decideJob の結果
//   大卒：{ result: "regular"／"freeter", position: 位置 }
//   高卒・古い形：会社の規模の名前（"large" など）か "freeter"
function applyJobResult(character, result) {
  if (result && typeof result === "object") {
    character.employment = result.result === "freeter" ? "freeter" : "regular";
    character.company = null;          // 会社の規模は見せるだけ（年収は位置で決める）
    character.wagePosition = result.position;
    character.jobResult = result.result;
    return;
  }
  if (result === "freeter") {
    character.employment = "freeter";
    character.company = null;
  } else if (result === "regular") {
    character.employment = "regular";  // 位置（wagePosition）はそのまま
  } else {
    character.employment = "regular";
    character.company = result;
    delete character.wagePosition;     // 会社の規模で計算する（その規模の真ん中の人の位置）
  }
  character.jobResult = result;
}

// 就職先の名前（画面用）を返す関数
function jobResultLabel(result) {
  if (result && typeof result === "object") {
    if (result.result === "freeter") {
      return "フリーター（非正規）";
    }
    return "正社員（大卒の中で 下から " + Math.round(result.position * 100) + "%）";
  }
  if (result === "regular") {
    return "正社員";
  }
  const item = JOB_RESULTS.find(function (j) { return j.key === result; });
  return item ? item.label : result;
}


// ---------- 現実を突きつけるメッセージ ----------
// 画面には出さない。メッセージのデータ（文・出典・仮かどうか）を返すだけ
// 形：{ text: "文", source: "出典", kari: true か false,
//       icon: "絵文字", short: "短い見出し", tone: "good" / "bad" / "warn" / "info" }
//   short：カードに大きく出す短い文。くわしい text は「詳しく見る」の中に出す
//   tone：カードの色（good＝緑、bad＝赤、warn＝黄色、info＝青）

// 人数を「21.3万人」の文字にする関数
function manNinText(people) {
  return (Math.round(people / 1000) / 10).toLocaleString("ja-JP") + "万人";
}

// 金額を「12.3万円」の短い文字にする関数（見出し用）
// 1億円以上は「2億2,291万円」の形にする（okuYenText）
function manYenText(yen) {
  if (Math.abs(yen) >= 100000000) {
    return okuYenText(yen);
  }
  // 1,000万円以上は小数を出さない
  if (Math.abs(yen) >= 10000000) {
    return Math.round(yen / 10000).toLocaleString("ja-JP") + "万円";
  }
  return (Math.round(yen / 1000) / 10).toLocaleString("ja-JP") + "万円";
}

// 大きな金額を「3億130万円」の文字にする関数（1億円より小さいときは「◯万円」）
function okuYenText(yen) {
  const man = Math.round(yen / 10000);
  const oku = Math.floor(Math.abs(man) / 10000);
  if (oku === 0) {
    return man.toLocaleString("ja-JP") + "万円";
  }
  const rest = Math.abs(man) % 10000;
  return (man < 0 ? "−" : "") + oku + "億" + (rest > 0 ? rest.toLocaleString("ja-JP") + "万" : "") + "円";
}

// 金額を「1,234,567円」の文字にする関数
// 大きい金額（100万円以上）は「123.4万円」「2億2,291万円」の形にそろえる（manYenText）
const BIG_YEN = 1000000;
function yenText(yen) {
  if (Math.abs(yen) >= BIG_YEN) {
    return manYenText(yen);
  }
  return Math.round(yen).toLocaleString("ja-JP") + "円";
}

// 割合を「73.4%」の文字にする関数
function percentText(rate) {
  return (rate * 100).toFixed(1) + "%";
}

// 遊びのポイントのうち、バイトに移せるポイント数を返す関数
// バイトには上限（PART_TIME_MAX_POINTS）があるので、遊びを全部は移せないことがある
// 例：バイト2・遊び6 → 上限4 − 2 ＝ 2ポイントだけ移せる
function movablePlayPoints(time) {
  const room = Math.max(0, PART_TIME_MAX_POINTS - time.work);
  return Math.min(time.play, room);
}

// 大学のまとめのメッセージ（同じメッセージを毎年くり返さず、合計で1回だけ出す）
// rows：大学の家計簿（ふつうは4年分。20歳から始めた人は2年分など）
function universitySummaryMessages(character, rows) {
  const messages = [];
  if (rows.length === 0) {
    return messages;
  }
  const years = rows.length + "年間"; // 「4年間」「2年間」など

  // --- 1. 遊びの時間をバイトにしていたら？（4年間の合計） ---
  let extraTotal = 0;
  const movedList = []; // 年ごとの「移せるポイント数」
  for (const row of rows) {
    const moved = movablePlayPoints(row.time);
    movedList.push(moved);
    const now = partTimeMonthly(character, row.time.work, row.time.workJob);
    const ifWorked = partTimeMonthly(character, row.time.work + moved, row.time.workJob);
    extraTotal += (ifWorked - now) * 12;
  }
  if (extraTotal > 0) {
    // 4年間ずっと同じポイント数なら「遊びのうち2ポイント」のように数を書く
    const allSame = movedList.every(function (m) { return m === movedList[0]; });
    const anyCapped = rows.some(function (row) { return movablePlayPoints(row.time) < row.time.play; });
    let what;
    if (allSame && anyCapped) {
      what = "遊びのうち" + movedList[0] + "ポイント";
    } else if (allSame) {
      what = "遊びの" + movedList[0] + "ポイント";
    } else {
      what = "遊びの時間の一部";
    }
    let text = what + "をバイトにしていたら、" + years + "で +" + yenText(extraTotal) + "。";
    if (anyCapped) {
      text += "（バイトは" + PART_TIME_MAX_POINTS + "ポイントまで）";
    }
    messages.push({
      text: text,
      source: DATA.partTimeJobs.monthlyWorking.source + "（ポイントの計算は仮）",
      kari: true,
      kind: "action",
      icon: "💼",
      short: "遊びをバイトにしていたら " + years + "で +" + manYenText(extraTotal),
      tone: "good",
    });
  }

  // --- 2. 奨学金がなければ？（4年間の合計） ---
  const changeTotal = sumRows(rows, "change");
  const loanTotal = sumRows(rows, "scholarshipIncome");
  const withoutLoan = changeTotal - loanTotal;
  if (loanTotal > 0 && withoutLoan < 0) {
    messages.push({
      text: "奨学金がなければ、" + years + "で貯金は " + yenText(-withoutLoan) + " 減っていた。" +
        "貯金が増えたように見えるのは、借りたお金（あとで返す）のおかげ。",
      source: "",
      kari: false,
      kind: "you",
      icon: "⚠️",
      short: "奨学金がなければ " + years + "で −" + manYenText(-withoutLoan),
      tone: "warn",
    });
  }

  // --- 3. 貯金が減った（4年間の合計） ---
  if (changeTotal < 0) {
    messages.push({
      text: years + "で貯金が " + yenText(-changeTotal) + " 減った。",
      source: "",
      kari: false,
      kind: "you",
      icon: "📉",
      short: years + "で貯金 −" + manYenText(-changeTotal),
      tone: "bad",
    });
  }

  return messages;
}


// ---------- 就職先で、60歳までの年収はどう変わる？ ----------

// 60歳になる前の、最後に働く年齢（ゲームは60歳で終わる）
const LAST_WORK_AGE = 59;

// ある就職先だったら、60歳までの額面年収の合計がいくらになるかを計算する関数
// キャラクターのコピーを使うので、元のキャラクターは変わらない
function lifetimeGrossFor(character, result) {
  const copy = Object.assign({}, character);
  applyJobResult(copy, result);
  const startAge = WORK_START_AGE[educationKey(copy.university)];
  let total = 0;
  for (let age = startAge; age <= LAST_WORK_AGE; age++) {
    total += grossIncome(copy, age);
  }
  return total;
}

// 就職の結果のあとのメッセージ：大企業・フリーターとくらべて、60歳までの年収はいくらちがう？
function lifetimeImpactMessages(character, result) {
  const messages = [];
  const mine = lifetimeGrossFor(character, result);
  const census = DATA.wageCensus2025;
  const startAge = WORK_START_AGE[educationKey(character.university)];
  const range = "（" + startAge + "〜" + LAST_WORK_AGE + "歳の額面年収の合計）";

  // 大卒・正社員：真ん中（下から50%）の人とくらべる（年収の位置のしくみ）
  if (result === "regular" && typeof character.wagePosition === "number") {
    const median = lifetimeGrossFor(Object.assign({}, character, { wagePosition: 0.5 }), "regular");
    const diff = mine - median;
    messages.push({
      text: "大卒の真ん中（下から50%）の人とくらべて、60歳までの年収は " + yenText(Math.abs(diff)) + (diff >= 0 ? " 多い" : " 少ない") + range +
        "。あなたは 下から " + Math.round(character.wagePosition * 100) + "%。",
      source: DATA.wageDistribution.source,
      kari: true,
      kind: "you",
      icon: "📈",
      short: "真ん中の人より 60歳までに " + (diff >= 0 ? "+" : "−") + manYenText(Math.abs(diff)),
      tone: diff >= 0 ? "good" : "info",   // 真ん中より下でも、赤（お金が出る）ではなく、ふつうの色
    });
  } else if (result !== "large") {
    // 大企業とくらべる（自分が大企業でなければ）
    const large = lifetimeGrossFor(character, "large");
    messages.push({
      text: "大企業と比べて、60歳までの年収は " + yenText(large - mine) + " 少ない" + range + "。",
      source: census.source + (result === "freeter" ? freeterIncomeSource() : ""),
      kari: result === "freeter",
      kind: "you",
      icon: "🏢",
      short: "大企業より 60歳までに −" + manYenText(large - mine),
      tone: "bad",
    });
  }

  // フリーターとくらべる（自分がフリーターでなければ）
  if (result !== "freeter") {
    const freeter = lifetimeGrossFor(character, "freeter");
    messages.push({
      text: "フリーターと比べて、60歳までの年収は " + yenText(mine - freeter) + " 多い" + range + "。",
      source: census.source + freeterIncomeSource(),
      kari: true,
      kind: "you",
      icon: "💰",
      short: "フリーターより 60歳までに +" + manYenText(mine - freeter),
      tone: "good",
    });
  }

  return messages;
}

// 就活（4年生）のメッセージ
function jobHuntingMessages(character, result) {
  const jh = DATA.jobHunting;
  const t = jh.offerRateTimeline;
  const chances = jobHuntingChances(character);
  const score = jobHuntingScore(character);
  const rate = employmentRateFor(character);
  // 2027年卒の会社の規模別の求人数。1,000人以上 ＝ 1,000〜4,999人 ＋ 5,000人以上
  const o = jh.openingsBySize2027;
  const largeOpenings = o.from1000to4999 + o.over5000;

  const messages = [
    {
      text: "4年生の10月1日の時点で、内定をもらえた学生は " + percentText(t.oct1) +
        "。4人に1人はまだ内定がない。",
      source: t.source + "（" + t.year + "年）",
      kari: false,
      kind: "fact",
      icon: "📅",
      short: "4年生の10月、内定があるのは " + percentText(t.oct1),
      tone: "info",
    },
    {
      text: "12月1日で " + percentText(t.dec1) + "、2月1日で " + percentText(t.feb1) +
        "、卒業後の4月1日で " + percentText(t.apr1) + "。",
      source: t.source + "（" + t.year + "年）",
      kari: false,
      kind: "fact",
      icon: "📅",
      short: "卒業後の4月で、やっと内定 " + percentText(t.apr1),
      tone: "info",
    },
    // 現実：大企業の求人は、就職したい学生の半分以下
    {
      kind: "fact",
      icon: "🏢",
      short: "1,000人以上の企業の求人は" + manNinText(largeOpenings) + "。就職希望者" +
        manNinText(o.jobSeekers) + "の半分以下",
      text: "2027年卒の求人は、1,000人以上の企業で " + manNinText(largeOpenings) + "（1,000〜4,999人 " +
        manNinText(o.from1000to4999) + "、5,000人以上 " + manNinText(o.over5000) + "）。" +
        "民間企業に就職したい学生は " + manNinText(o.jobSeekers) + "。全員は大企業に入れない。" +
        "300人未満の企業の求人は " + manNinText(o.under300) + "。",
      source: o.source,
      kari: false,
      tone: "warn",
    },
    universityShareFact(),
    universityShareYou(character, chances),
    {
      text: "あなたの行動の点は " + score.score + "（ふつうは " + score.baseline + "）。" +
        outlookChancesText(chances, positionOutlook(character)) + "。",
      source: "就職率：" + rate.source + "／会社の規模の割合：" + jh.companySizeShare.source +
        (jh.companySizeShare.old ? "（" + jh.companySizeShare.year + "年の古いデータ）" : ""),
      kari: true,
      kind: "you",
      icon: "🎯",
      short: "行動の点 " + score.score + "（ふつう " + score.baseline + "）",
      tone: score.score >= score.baseline ? "good" : "bad",
    },
  ];

  if (result) {
    messages.push({
      text: "結果：" + jobResultLabel(result) + "。",
      source: "",
      kari: false,
    });
    if (result === "freeter") {
      messages.push({
        text: "就職を希望した大学生の " + percentText(rate.value) + " が就職している。あなたは残りの " +
          percentText(1 - rate.value) + " に入った。",
        source: rate.source,
        kari: false,
        kind: "you",
        icon: "😢",
        short: "就職できなかったのは " + percentText(1 - rate.value) + "。その中に入った",
        tone: "bad",
      });
    }
    // できること：もし毎年、就活・資格を +2 していたら？
    messages.push(jobHuntTipPast(character));
  }
  return messages;
}

// 現実：大学によって、大企業に入る割合はちがう（参考データ）
function universityShareFact() {
  const ref = DATA.jobHunting.largeShareReference;
  const k = ref.kwanseiGakuin;
  const kLarge = k.value.over5000 + k.value.from1000to4999;
  const r = ref.ranking400;
  const rankText = Object.keys(r.value).map(function (key) {
    return r.labels[key] + " " + percentText(r.value[key]);
  }).join("、");
  return {
    kind: "fact",
    icon: "🎓",
    short: "大学によって、大企業に入る割合はちがう（" + k.label + "は1,000人以上が " + percentText(kLarge) + "）",
    text: k.label + "（" + k.year + "年度）では、就職者のうち 1,000人以上の企業が " + percentText(kLarge) +
      "（5,000人以上 " + percentText(k.value.over5000) + "、1,000〜4,999人 " + percentText(k.value.from1000to4999) + "）。" +
      "有名企業400社への実就職率は、" + rankText + "（" + r.year + "年）。" +
      "※「有名企業400社」と「1,000人以上」は定義がちがうので、そのままはくらべられない。",
    source: k.source + "（" + k.note + "）／" + r.source + "（" + r.note + "）",
    kari: false,
    tone: "info",
  };
}

// あなたの場合：あなたの大学の割合と、大企業に入れる確率
function universityShareYou(character, chances) {
  const share = companySizeShareFor(character);
  const national = nationalLargeShareInfo();
  const head = share.fromUniversity ?
    "あなたの大学の就職先は、1,000人以上の企業が " + percentText(share.large) + "（全国平均 " + national.value + "%・仮）。" :
    "あなたの大学の数字は入っていないので、全国平均 " + national.value + "%（仮）を使った。";
  return {
    kind: "you",
    icon: "🏫",
    short: (share.fromUniversity ? "あなたの大学：1,000人以上 " + percentText(share.large) : "大学の数字なし → 全国平均 " + national.value + "%") +
      " → " + outlookShort(chances, positionOutlook(character)),
    text: head + "これを出発点にして、行動の点と運を合わせると、" + outlookChancesText(chances, positionOutlook(character)) + "。",
    source: (share.fromUniversity ? "大学の割合：キャラクター作成で入力／" : "") + companyShareSource(),
    kari: !share.fromUniversity,
    tone: "info",
  };
}

// 卒業のときのメッセージ：奨学金（現実 → あなたの場合 → できること）
function graduationMessages(character) {
  const messages = [];
  const total = character.scholarshipTotal || 0;
  if (total <= 0) {
    return messages;
  }
  const s = DATA.scholarship;
  const perYear = total / s.repayYears.value;

  // 現実
  messages.push({
    kind: "fact",
    icon: "📊",
    short: "奨学金を借りた人の借入総額：平均 " + manYenText(s.averageTotal.value),
    text: "奨学金（JASSO の貸与型）を借りた人の借入総額は、平均 " + manYenText(s.averageTotal.value) + "。",
    source: s.averageTotal.source,
    kari: false,
    tone: "info",
  });

  // あなたの場合
  messages.push({
    kind: "you",
    icon: "💸",
    short: "奨学金の返済：" + repayAgeText() + "、1年に約" + manYenText(perYear),
    text: "奨学金 " + yenText(total) + " を、" + repayAgeText() + "の" + s.repayYears.value +
      "年間で返す（1年に約 " + yenText(perYear) + "）。",
    source: s.averageTotal.source + "／返済の年数・開始年齢は仮",
    kari: true,
    tone: "warn",
  });

  // できること（ふりかえり）：もし4年間、毎年バイトを +1 していたら？
  let raiseTotal = 0;
  for (let a = UNIVERSITY_START_AGE; a <= lastUniversityAge(); a++) {
    raiseTotal += workRaiseYearly(character, timeForYear(character, a));
  }
  if (raiseTotal > 0) {
    messages.push(loanTipMessage(
      { short: "毎年バイトを +" + TIP_EXTRA_WORK + " にして", text: "遊びから" + TIP_EXTRA_WORK + "ポイントをバイトにうつして" },
      "バイト代が4年間で +" + manYenText(raiseTotal),
      Math.min(raiseTotal, total), "4年間", true));
  } else {
    // バイトが毎年上限だったときは、生活費をへらす道
    const cut = TIP_LIVING_CUT_MONTHLY * 12 * UNIVERSITY_YEARS;
    messages.push(loanTipMessage(
      { short: "生活費を月" + manYenText(TIP_LIVING_CUT_MONTHLY) + "へらして", text: "生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらして" },
      "4年間で " + manYenText(cut) + " うく",
      Math.min(cut, total), "4年間", true));
  }
  return messages;
}


// ---------- 大学4年間をまとめて計算する ----------

// 大学4年間 → 就活 → 就職、をまとめて計算する関数
// seed：シード（同じシードなら同じ就活の結果になる）
// 返す値：{ rows: 4年間の家計簿, chances: 確率, result: 就職先, messages: メッセージ }
// ※ character の中身（employment・company・jobResult）を書きかえる
function simulateUniversity(character, startSavings, seed) {
  const lastAge = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1;
  const rows = simulateYears(character, UNIVERSITY_START_AGE, lastAge, startSavings);
  const job = finishJobHunting(character, rows, seed);
  return { rows: rows, chances: job.chances, result: job.result, messages: job.messages };
}

// 就活をして、結果とメッセージを返す関数（画面で1年ずつ遊んだあとにも使う）
// rows：プレイヤーが遊んだ大学の年の家計簿（まとめのメッセージに使う。なければ []）
// ※ character の中身（employment・company・jobResult）を書きかえる
function finishJobHunting(character, rows, seed) {
  const lastAge = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1;
  const chances = jobHuntingChances(character);
  const decided = decideJob(character, createRandom(seed));
  applyJobResult(character, decided);
  // メッセージには「regular／freeter」（高卒は会社の規模の名前）をわたす
  const result = typeof decided === "object" ? decided.result : decided;

  // メッセージを集める（4年生＝21歳のときに、まとめて出す）
  const summary = universitySummaryMessages(character, rows);
  const jobMessages = jobHuntingMessages(character, result);
  const impact = lifetimeImpactMessages(character, result);
  const graduation = graduationMessages(character);
  const all = summary.concat(jobMessages, impact, graduation);
  for (const m of all) {
    m.age = lastAge;
  }

  return {
    chances: chances,
    result: decided,               // 画面の「就職先」に出す（位置をふくむ）
    messages: all,
    // 画面で分けて表示できるように、種類ごとにも返す
    summary: summary,
    jobMessages: jobMessages,
    impact: impact,
    graduation: graduation,
  };
}


// =============================================================
// 遊べる画面のための計算（ステップ6）
// =============================================================

// ---------- ゲームの流れ（どの年を自動で進め、どの年を遊ぶか） ----------

// キャラクターの年齢から、ゲームの流れを決める関数
// 返す値：
//   hasUniversity：大学に行くか
//   playYears：プレイヤーが遊ぶ大学の年齢のリスト（例：[20, 21]）
//   autoYears：自動で進める（もう終わった）大学の年齢のリスト（例：[18, 19]）
//   jobHuntIsPast：就活がもう終わっているか（22歳以上の大卒）
//   workFrom：社会人の家計簿を始める年齢
function gameTimeline(character) {
  const age = character.currentAge;
  const uniStart = UNIVERSITY_START_AGE;
  const uniEnd = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1; // 21

  // 大学に行かない人：18歳（か今の年齢）から働く。就活はなし
  if (character.university === "none") {
    return {
      hasUniversity: false,
      playYears: [],
      autoYears: [],
      jobHuntIsPast: false,
      workFrom: Math.max(age, WORK_START_AGE.highSchool),
    };
  }

  // 大学に行く人
  const playYears = [];
  const autoYears = [];
  for (let a = uniStart; a <= uniEnd; a++) {
    // 17歳以下の人は、18歳から全部遊ぶ。今の年齢より前の年は、もう終わった年
    if (a < age) {
      autoYears.push(a);
    } else {
      playYears.push(a);
    }
  }
  return {
    hasUniversity: true,
    playYears: playYears,
    autoYears: autoYears,
    jobHuntIsPast: age > uniEnd,
    workFrom: Math.max(age, WORK_START_AGE.university),
  };
}


// ---------- Part 1：振り返り（あなたにかかったお金） ----------

// 0歳から今の年齢までに「あなたのために使われたお金」のリストを返す関数
// 形：{ items: [{ label, amount, source, kari, note }], total }
// ※ childRearing（子育て費）には教育費がふくまれているので、education（教育費）は重ねて使わない
function costOfRaising(character) {
  const age = character.currentAge;
  const items = [];

  // 1. 0〜15歳（中学3年まで）の子育て費
  //    データは16年分（0〜15歳）の合計。まだ16歳になっていない人は、年数の分だけ（仮）
  const CHILD_YEARS = 16;
  const childYears = Math.min(age, CHILD_YEARS);
  if (childYears > 0) {
    const data = DATA.childRearing.age0to15;
    items.push({
      label: "0〜15歳の子育て費（教育費もふくむ）",
      amount: Math.round(data.value * childYears / CHILD_YEARS),
      source: data.source,
      kari: childYears < CHILD_YEARS,
      note: childYears < CHILD_YEARS ? childYears + "年分（16年分のデータを年数でわった仮の値）" : "",
    });
  }

  // 2. 高校（16〜18歳の3年間）
  const hsYears = Math.max(0, Math.min(age - 15, 3));
  if (hsYears > 0) {
    const data = DATA.childRearing.highSchoolPerYear;
    items.push({
      label: "高校の子育て費",
      amount: data.value * hsYears,
      source: data.source,
      kari: true,
      note: hsYears + "年分",
    });
  }

  // 3. 大学（入学費用 ＋ 終わった年数 × 1年の費用）
  if (character.university !== "none" && age >= UNIVERSITY_START_AGE) {
    const data = DATA.education.university;
    const uniYears = Math.max(0, Math.min(age - UNIVERSITY_START_AGE, UNIVERSITY_YEARS));
    const amount = data.entrance.value + data.perYear.value * uniYears;
    items.push({
      label: "大学の費用（入学＋在学" + uniYears + "年）",
      amount: amount,
      source: data.perYear.source,
      kari: false,
      note: "大学の種類（国公立・私立）による差は、まだ入っていない",
    });
  }

  let total = 0;
  for (const item of items) {
    total += item.amount;
  }
  return { items: items, total: total };
}


// ---------- 大学の1年ごとのメッセージ ----------
// CLAUDE.md 1-1 のルール：毎年「現実 → あなたの場合 → できること」の3つをセットで出す
//   1年生：奨学金（借りていない人は「借りていない」セット）
//   2年生：バイト
//   3年生：就活はもう始まっている
//   4年生：就活スコアの結果と、大企業以外の道

// 「できること」の設定（ゲームの調整用。統計ではない）
const TIP_EXTRA_WORK = 1;               // バイトにふやすポイント数
const TIP_LIVING_CUT_MONTHLY = 10000;   // 生活費をへらす額（1か月）

// 大学の最後の年齢（21歳＝4年生）
function lastUniversityAge() {
  return UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1;
}

// 遊びから1ポイントをバイトにうつしたら、バイト代が1年にいくらふえるかを返す関数
// バイトが上限、または遊びが0なら 0（休みはへらすと疲れがたまるので、うつさない）
function workRaiseYearly(character, time) {
  if (time.work + TIP_EXTRA_WORK > PART_TIME_MAX_POINTS) {
    return 0;
  }
  if (time.play < TIP_EXTRA_WORK) {
    return 0;
  }
  return (partTimeMonthly(character, time.work + TIP_EXTRA_WORK, time.workJob) - partTimeMonthly(character, time.work, time.workJob)) * 12;
}

// age より後の年（来年から卒業まで）に、奨学金でまだ借りる額を返す関数
function loanLeftAfter(character, age) {
  let total = 0;
  for (let a = age + 1; a <= lastUniversityAge(); a++) {
    total += scholarshipIncomeYearly(character, a);
  }
  return total;
}

// 奨学金の返済の年齢（例：23〜37歳）の文字
function repayAgeText() {
  const s = DATA.scholarship;
  return s.repayStartAge.value + "〜" + (s.repayStartAge.value + s.repayYears.value - 1) + "歳";
}

// 借りる額を lessLoan 円へらせる、という「できること」のメッセージを作る関数
// how：何をするか { short: 見出し用, text: 文用 }
// gainText：それでいくら入るか（例：「バイト代が1年に +27.6万円」）
// when：いつ（例：「来年から卒業まで（3年）」）
// isPast：もう終わったこと（卒業のあと）なら true →「〜していたら」の文にする
function loanTipMessage(how, gainText, lessLoan, when, isPast) {
  const s = DATA.scholarship;
  const lessRepay = lessLoan / s.repayYears.value;
  return {
    kind: "action",
    icon: "💡",
    short: (isPast ? "もし" : "") + how.short + (isPast ? "いたら" : "と") + "、借りる額 −" + manYenText(lessLoan) + "（" + when + "）",
    text: how.text + "、" + when + (isPast ? "つづけていたら" : "つづけると") + "、" + gainText + "。" +
      "そのぶん借りる額を " + manYenText(lessLoan) + " へらせ" + (isPast ? "た" : "る") + "。" +
      "卒業後の返済は1年に約 " + manYenText(lessRepay) + " 少なくな" + (isPast ? "っていた" : "る") +
      "（" + repayAgeText() + "）。",
    source: DATA.partTimeJobs.monthlyWorking.source + "（ポイントの計算は仮）／返済の年数・開始年齢は仮",
    kari: true,
    tone: "good",
  };
}

// 奨学金のセット（1年生・借りている人）
function loanTrio(character, row) {
  const s = DATA.scholarship;
  const total = character.scholarshipTotal;
  const perYear = total / s.repayYears.value;
  const messages = [];

  // 現実
  messages.push({
    kind: "fact",
    icon: "💍",
    short: "奨学金を借りた人の " + percentText(s.affectsMarriage.value) + "：返済が結婚に影響",
    text: "奨学金を借りた人の " + percentText(s.affectsMarriage.value) +
      " が「返済が結婚に影響している」と答えている。",
    source: s.affectsMarriage.source,
    kari: false,
    tone: "warn",
  });

  // あなたの場合
  messages.push({
    kind: "you",
    icon: "💸",
    short: repayAgeText() + "、1年に約" + manYenText(perYear) + " 返す",
    text: "あなたは4年間で " + manYenText(total) + " 借りる。卒業後、" + repayAgeText() + "の" +
      s.repayYears.value + "年間、1年に約 " + manYenText(perYear) + "（1か月 約" + manYenText(perYear / 12) + "）返す。",
    source: "返済の年数・開始年齢は仮",
    kari: true,
    tone: "warn",
  });

  // できること：来年から卒業まで、バイトをふやして借りる額をへらす
  const yearsLeft = lastUniversityAge() - row.age;
  const loanLeft = loanLeftAfter(character, row.age);
  if (yearsLeft > 0 && loanLeft > 0) {
    const when = "来年から卒業まで（" + yearsLeft + "年）";
    const raise = workRaiseYearly(character, row.time);
    if (raise > 0) {
      messages.push(loanTipMessage(
        { short: "バイトを +" + TIP_EXTRA_WORK + " にする", text: "遊びから" + TIP_EXTRA_WORK + "ポイントをバイトにうつして" },
        "バイト代が1年に +" + manYenText(raise),
        Math.min(raise * yearsLeft, loanLeft), when, false));
    } else {
      // バイトが上限のときは、生活費をへらす道
      const cut = TIP_LIVING_CUT_MONTHLY * 12;
      messages.push(loanTipMessage(
        { short: "生活費を月" + manYenText(TIP_LIVING_CUT_MONTHLY) + "へらす", text: "生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらして" },
        "1年に " + manYenText(cut) + " うく",
        Math.min(cut * yearsLeft, loanLeft), when, false));
    }
  }
  return messages;
}

// 奨学金を借りていない人のセット（1年生）
function noLoanTrio() {
  const s = DATA.scholarship;
  const avgPerYear = s.averageTotal.value / s.repayYears.value;
  return [
    {
      kind: "fact",
      icon: "📊",
      short: "奨学金を借りた人の借入総額：平均 " + manYenText(s.averageTotal.value),
      text: "奨学金（JASSO の貸与型）を借りた人の借入総額は、平均 " + manYenText(s.averageTotal.value) + "。",
      source: s.averageTotal.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🙂",
      short: "あなたは奨学金を借りていない。卒業後の返済は 0円",
      text: "あなたは奨学金を借りていないので、卒業後に返すお金はない。",
      source: "",
      kari: false,
      tone: "good",
    },
    {
      kind: "action",
      icon: "💡",
      short: "このまま借りずにいれば、1年 約" + manYenText(avgPerYear) + " を貯金にまわせる",
      text: "平均の額を借りた人は、" + repayAgeText() + "に1年 約 " + manYenText(avgPerYear) +
        " を返す。借りずにすめば、そのお金を貯金にまわせる。",
      source: s.averageTotal.source + "／返済の年数・開始年齢は仮",
      kari: true,
      tone: "good",
    },
  ];
}

// バイトのセット（2年生）
function workTrio(character, row) {
  const housing = character.housing || getDefaultHousing();
  const pt = DATA.playerDefaults.partTimeMonthly;
  const time = row.time;
  // 実際のバイト代（病気の年は効果が下がっている）
  const mine = Math.round(row.partTime / 12);
  const full = partTimeMonthly(character, time.work, time.workJob);
  const who = housing === "alone" ? "一人暮らし" : "自宅";
  const messages = [];

  // 現実
  messages.push({
    kind: "fact",
    icon: "📊",
    short: who + "の大学生のバイト収入：平均 月" + manYenText(pt.byHousing[housing]) + "（バイトをしていない人もふくむ）",
    text: who + "の大学生のバイト収入は、平均で月 " + yenText(pt.byHousing[housing]) + "（バイトをしていない人もふくむ平均）。" +
      "バイトをしている人だけだと、平均 月 " + manYenText(DATA.partTimeJobs.monthlyWorking.value) + "（手取り）。ゲームのバイト代は、こちらを基準にしている。",
    source: pt.source + "／" + DATA.partTimeJobs.monthlyWorking.source,
    kari: false,
    tone: "info",
  });

  // あなたの場合
  messages.push({
    kind: "you",
    icon: "💼",
    short: "あなたのバイト代：月" + manYenText(mine) + "（" + time.work + "ポイント）",
    text: "バイトに " + time.work + "ポイント使って、バイト代は月 " + yenText(mine) + "、1年で " + yenText(row.partTime) + "。" +
      (row.sick ? "（病気の年なので、ふつうの月 " + yenText(full) + " より少ない）" : ""),
    source: pt.source + "（ポイントの計算は仮）",
    kari: true,
    tone: "info",
  });

  // できること：遊びをバイトにうつしたら？
  const moved = movablePlayPoints(time);
  if (moved > 0) {
    const extra = (partTimeMonthly(character, time.work + moved, time.workJob) - full) * 12;
    let text = "遊びの " + moved + "ポイントをバイトにうつすと、1年で +" + yenText(extra) + "。";
    if (moved < time.play) {
      text += "（バイトは" + PART_TIME_MAX_POINTS + "ポイントまで）";
    }
    messages.push({
      kind: "action",
      icon: "💡",
      short: "遊び" + moved + "ポイントをバイトにうつすと、1年で +" + manYenText(extra),
      text: text,
      source: pt.source + "（ポイントの計算は仮）",
      kari: true,
      tone: "good",
    });
  } else {
    // バイトが上限か、遊びが0 → 就活・資格の道を見せる
    const tip = jobHuntTipLive(character, row.age + 1, time, "来年から卒業まで毎年");
    if (tip) {
      messages.push(tip);
    }
  }
  return messages;
}

// 会社の規模の割合の出典（古いデータなら、そう書く）
function companyShareSource() {
  const share = DATA.jobHunting.companySizeShare;
  return "会社の規模の割合：" + share.source + (share.old ? "（" + share.year + "年の古いデータ）" : "") +
    "／スコアの効き方は仮";
}

// 就活のセット（3年生）
function jobStartTrio(character, row) {
  const jh = DATA.jobHunting;
  const messages = [];

  // 現実
  messages.push({
    kind: "fact",
    icon: "📅",
    short: "来年10月、就職を希望する4年生のうち内定がある人は " + percentText(jh.offerRateTimeline.oct1) + "。就活はもう始まっている",
    text: "来年の10月1日の時点で、就職を希望する4年生のうち、内定をもらえている人は " + percentText(jh.offerRateTimeline.oct1) +
      "。就活はもう始まっている。",
    source: jh.offerRateTimeline.source,
    kari: false,
    tone: "info",
  });

  // あなたの場合：来年も同じ配分なら、4年間のスコアは？
  const p = previewJobHunting(character, row.age + 1, row.time);
  messages.push({
    kind: "you",
    icon: "🎯",
    short: "このままだと行動の点 " + p.score + "（ふつう " + p.baseline + "）、" + outlookShort(p.chances, p.outlook),
    text: "来年も同じ配分なら、4年間の行動の点は " + p.score + "（ふつうは " + p.baseline + "）。" +
      outlookChancesText(p.chances, p.outlook) + "。",
    source: companyShareSource(),
    kari: true,
    tone: p.score >= p.baseline ? "good" : "bad",
  });

  // できること：来年、就活の準備を +2（来年が1〜2年生なら授業の勉強を +1）したら？
  const tip = jobHuntTipLive(character, row.age + 1, row.time, "来年1年間");
  if (tip) {
    messages.push(tip);
  }
  return messages;
}

// 4年生のセット：就活スコアの結果と、大企業以外の道
function jobEndTrio(character) {
  const jh = DATA.jobHunting;
  const o = jh.openingsBySize2027;
  const score = jobHuntingScore(character);
  const chances = jobHuntingChances(character);
  const smallGap = lifetimeGrossFor(character, "small") - lifetimeGrossFor(character, "freeter");
  const startAge = WORK_START_AGE[educationKey(character.university)];

  return [
    {
      kind: "fact",
      icon: "📊",
      short: "就職を希望した大学生のうち、就職できたのは " + percentText(jh.employmentRate.value),
      text: "就職を希望した大学生のうち、就職できたのは " + percentText(jh.employmentRate.value) + "。",
      source: jh.employmentRate.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🎯",
      short: "あなたの行動の点 " + score.score + "（ふつう " + score.baseline + "）、" + outlookShort(chances, positionOutlook(character)),
      text: "4年間の行動の点は " + score.score + "（ふつうは " + score.baseline + "）。" +
        outlookChancesText(chances, positionOutlook(character)) + "。",
      source: companyShareSource(),
      kari: true,
      tone: score.score >= score.baseline ? "good" : "bad",
    },
    {
      kind: "action",
      icon: "💡",
      short: "300人未満の企業の求人は" + manNinText(o.under300) + "。小企業の正社員でも、フリーターより +" + manYenText(smallGap),
      text: "大企業だけをねらわなくてもよい。2027年卒の求人は、300人未満の企業で " + manNinText(o.under300) + "。" +
        "小企業（10〜99人）の正社員でも、フリーターとくらべて60歳までの額面年収は 約" + manYenText(smallGap) +
        " 多い（" + startAge + "〜" + LAST_WORK_AGE + "歳の合計）。",
      source: o.source + "／" + DATA.wageCensus2025.source + freeterIncomeSource(),
      kari: true,
      tone: "good",
    },
  ];
}

// この1年のお金の「あなたの場合」（奨学金がなければ？／貯金が減った）
function studentMoneyMessages(row) {
  const messages = [];
  const withoutLoan = row.change - row.scholarshipIncome;
  if (row.scholarshipIncome > 0 && withoutLoan < 0) {
    messages.push({
      kind: "you",
      icon: "⚠️",
      short: "奨学金がなければ、この1年で貯金 −" + manYenText(-withoutLoan),
      text: "奨学金がなければ、この1年で貯金は " + yenText(-withoutLoan) + " 減っていた。" +
        "貯金がふえたように見えるのは、借りたお金（あとで返す）のおかげ。",
      source: "",
      kari: false,
      tone: "warn",
    });
  }
  if (row.change < 0) {
    messages.push({
      kind: "you",
      icon: "📉",
      short: "この1年で貯金 −" + manYenText(-row.change),
      text: "この1年で貯金が " + yenText(-row.change) + " 減った。",
      source: "",
      kari: false,
      tone: "bad",
    });
  }
  return messages;
}

// 大学の1年のメッセージを、まとめて返す関数（画面で1年すごしたあとに出す）
// 順番：現実 → あなたの場合（＋この1年のお金の話）→ できること
// yearIndex：0＝1年生、1＝2年生、2＝3年生、3＝4年生
// ---------- 病気のメッセージ（現実 → あなたの場合 → できること） ----------
// 病気になった年だけ出す。病気でなければ []
function illnessTrio(character, row) {
  if (!row.sick) {
    return [];
  }
  const ill = illnessAt(character, row.age);
  const time = row.time;
  const data = DATA.illness;

  // 現実：大学生の休学・病気のデータ（まだないときは「データ待ち」と書く）
  let factText;
  let factShort;
  if (data.studentLeaveRate.value !== null) {
    factShort = "大学生の " + percentText(data.studentLeaveRate.value) + " が休学している";
    factText = "大学生のうち " + percentText(data.studentLeaveRate.value) + " が休学している。";
    if (data.leaveForIllnessShare.value !== null) {
      factShort += "（病気・けがが理由 " + percentText(data.leaveForIllnessShare.value) + "）";
      factText += "休学の理由のうち、病気・けがは " + percentText(data.leaveForIllnessShare.value) + "。";
    }
  } else {
    factShort = "大学生の病気・休学のデータは、まだ入っていない";
    factText = "大学生がどれくらい病気で休むかのデータは、まだ入っていない（仮）。";
  }
  const fact = {
    kind: "fact",
    icon: "📊",
    short: factShort,
    text: factText,
    source: data.studentLeaveRate.source + "／" + data.leaveForIllnessShare.source,
    kari: data.studentLeaveRate.value === null,
    tone: "info",
  };

  // あなたの場合：疲れと、下がった効果
  const lostScore = (time.study + time.jobHunt) * (1 - SICK_EFFECT_RATE);
  const lostPay = (partTimeMonthly(character, time.work, time.workJob) - partTimeMonthly(character, time.work * SICK_EFFECT_RATE, time.workJob)) * 12;
  const costKari = data.treatmentCost.value === null;
  const you = {
    kind: "you",
    icon: "🤒",
    short: "休み " + time.rest + "ポイントで、疲れが " + ill.fatigue + "（ライン " + SICK_LINE + "）。今年は病気に（確率 " + percentText(ill.chance) + "）",
    text: "休みが " + time.rest + "ポイント（必要な休みは " + REST_NEEDED_PER_YEAR + "ポイント）で、疲れが " + ill.fatigue +
      " までたまった。病気になる確率は " + percentText(ill.chance) + " で、今年は病気になった。" +
      "勉強・バイト・就活の効果が " + Math.round(SICK_EFFECT_RATE * 100) + "% に下がり、" +
      "勉強・就活の準備の時間の効果 −" + lostScore + "ポイント分、バイト代 −" + manYenText(lostPay) + "。" +
      "治療費は " + manYenText(row.medicalCost) + (costKari ? "（データ待ち・仮）" : "") + "。",
    source: "疲れのライン・確率・効果の下がり方は、ゲームの設定（統計ではない）／" + data.treatmentCost.source,
    kari: true,
    tone: "bad",
  };

  // できること：今年の休みを何ポイントにしていたら、病気をさけられたか
  const need = restToAvoidSickness(ill.fatigueBefore);
  const extra = need - time.rest;
  let how;
  if (time.play >= extra) {
    how = "遊びを " + extra + "ポイント へらせばOK";
  } else {
    how = "遊び（足りなければバイトなど）から " + extra + "ポイント うつす";
  }
  const after = nextFatigue(ill.fatigueBefore, need);
  const action = {
    kind: "action",
    icon: "💡",
    short: "休みを " + need + "ポイント（+" + extra + "）にしていたら、病気の確率は " + percentText(ill.chance) + " → 0%",
    text: "今年の休みを " + need + "ポイント（あと +" + extra + "）にしていたら、疲れは " + after + " でライン " + SICK_LINE +
      " の下。病気になる確率は " + percentText(ill.chance) + " → 0% だった（" + how + "）。" +
      "毎年 " + REST_NEEDED_PER_YEAR + "ポイント以上休めば、疲れはたまらない。",
    source: "ゲームの設定（統計ではない）",
    kari: true,
    tone: "good",
  };
  return [fact, you, action];
}

function universityYearMessages(character, row, yearIndex) {
  let trio;
  if (yearIndex === 0) {
    trio = (character.scholarshipTotal || 0) > 0 ? loanTrio(character, row) : noLoanTrio();
  } else if (yearIndex === 1) {
    trio = workTrio(character, row);
  } else if (yearIndex === 2) {
    trio = jobStartTrio(character, row);
  } else {
    trio = jobEndTrio(character);
  }

  // 病気になった年は、病気のメッセージを先に入れる
  trio = illnessTrio(character, row).concat(trio);

  const facts = trio.filter(function (m) { return m.kind === "fact"; });
  const yours = trio.filter(function (m) { return m.kind === "you"; });
  const actions = trio.filter(function (m) { return m.kind === "action"; });
  return facts.concat(yours, studentMoneyMessages(row), actions);
}


// =============================================================
// ライフイベント（ステップ8）：結婚・子ども・学校・家
// -------------------------------------------------------------
// 社会人の年を1年ずつ進めて、イベントの年齢になったら止まる。
// プレイヤーが選んだら character.life に書きこみ、その年の家計簿を計算する。
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
const MARRIAGE_EVENT_AGES = [25, 28, 31, 35]; // 結婚のイベントが出る年齢（結婚するまで）
const HOUSE_EVENT_AGES = [30, 35, 40];         // 家のイベントが出る年齢（買うまで）
const CHILD_EVENT_FIRST_GAP = 1;   // 結婚の何年後に、はじめて子どものイベントが出るか
const CHILD_EVENT_EVERY = 2;       // そのあと、何年ごとに出るか
const CHILD_EVENT_MAX_AGE = 40;    // 子どものイベントが出る、産む人の年齢の上限（相手も同じ年齢とする）
const SCHOOL_EVENT_CHILD_AGE = 3;  // 1人目が何歳のときに、学校（公立／私立）を選ぶか

// 子どものイベントが出る年齢か
function isChildEventAge(character, age) {
  const life = lifeOf(character);
  if (life.marriageAge === null || life.childrenDone) {
    return false;
  }
  if (life.childBirthAges.length >= MAX_CHILDREN || age > CHILD_EVENT_MAX_AGE) {
    return false;
  }
  const first = life.marriageAge + CHILD_EVENT_FIRST_GAP;
  return age >= first && (age - first) % CHILD_EVENT_EVERY === 0;
}

// その年齢で出るイベントのリストを返す関数（なければ []）
// savings：その年の初めの貯金（メッセージの「あなたの場合」に使う）
// 形：{ id, icon, title, question, choices: [{ value, label, note }], messages: [] }
// ※ メッセージ（現実 → あなたの場合 → できること）はイベントごとに足していく
function lifeEventsAt(character, age, savings) {
  const life = lifeOf(character);
  const events = [];

  // 💍 結婚
  if (life.marriageAge === null && MARRIAGE_EVENT_AGES.indexOf(age) !== -1) {
    events.push({
      id: "marriage",
      icon: "💍",
      title: age + "歳：結婚",
      question: "結婚しますか？",
      choices: [
        { value: "dual", label: "結婚する（共働き・相手は正社員）" },
        { value: "dualPart", label: "結婚する（共働き・相手はパート・非正規）" },
        { value: "single", label: "結婚する（相手は働かない）" },
        { value: "no", label: "今はしない" },
      ],
      messages: marriageEventMessages(character, age, savings),
    });
  }

  // 👶 子ども
  if (isChildEventAge(character, age)) {
    const n = life.childBirthAges.length;
    events.push({
      id: "child",
      icon: "👶",
      title: age + "歳：子ども（" + (n + 1) + "人目）",
      question: (n === 0 ? "子どもを" : "もう1人、子どもを") + "もちますか？",
      choices: [
        { value: "yes", label: "子どもをもつ" },
        { value: "later", label: "今はまだ" },
        { value: "done", label: n === 0 ? "子どもはもたない" : "もう子どもはもたない" },
      ],
      messages: childEventMessages(character, age, savings),
    });
  }

  // 🏫 学校（1人目が3歳のとき）
  const births = life.childBirthAges;
  if (births.length > 0 && age === births[0] + SCHOOL_EVENT_CHILD_AGE) {
    events.push({
      id: "school",
      icon: "🏫",
      title: age + "歳：子どもの学校",
      question: "子どもの学校（幼稚園〜高校）は、公立と私立のどちらにしますか？（全員同じ）",
      choices: [
        { value: "public", label: "公立" },
        { value: "private", label: "私立" },
      ],
      messages: schoolEventMessages(character, age, savings),
    });
  }

  // 🏠 家
  if (life.house === null && HOUSE_EVENT_AGES.indexOf(age) !== -1) {
    const choices = [];
    const types = DATA.house.types;
    for (const key in types) {
      const t = types[key];
      choices.push({
        value: key,
        label: t.label + "を買う",
        note: "価格 " + manYenText(t.price),
        moneys: [{ label: "頭金", yen: -t.downPayment }, { label: "毎月", yen: -t.monthly, after: burdenNote(character, age, t.monthly) }],
      });
    }
    choices.push({ value: "rent", label: "賃貸のまま" });
    events.push({
      id: "house",
      icon: "🏠",
      title: age + "歳：家",
      question: "家を買いますか？",
      choices: choices,
      messages: houseEventMessages(character, age, savings),
    });
  }
  return events;
}

// 選択肢の説明に「（月収の◯%）」をつける
function burdenNote(character, age, monthly) {
  const rate = repaymentBurdenRate(character, age, monthly);
  return rate === null ? "" : "（月収の " + percentText(rate) + "）";
}

// プレイヤーの選択を character.life に書きこむ関数
function applyLifeChoice(character, eventId, value, age) {
  if (!character.life) {
    character.life = emptyLife();
  }
  const life = character.life;
  if (eventId === "marriage" && value !== "no") {
    life.marriageAge = age;
    life.partnerWorks = value === "dual" || value === "dualPart";
    life.partnerJob = value === "dualPart" ? "nonRegular" : "regular";
  } else if (eventId === "child") {
    if (value === "yes") {
      life.childBirthAges.push(age);
    } else if (value === "done") {
      life.childrenDone = true;
    }
  } else if (eventId === "school") {
    life.school = value;
  } else if (eventId === "house" && value !== "rent") {
    life.house = { type: value, age: age };
  }
}

// 貯金を文字にする（マイナスなら「マイナス ◯万円（借金）」）
function savingsText(savings) {
  return savings >= 0 ? manYenText(savings) : "マイナス " + manYenText(-savings) + "（借金）";
}

// ---------- 💍 結婚のメッセージ（現実 → あなたの場合 → できること） ----------

// 相手が fromAge 歳から60歳まで働いたときの、相手の手取りの合計（育休は考えない）
function partnerLifetimeTakeHome(character, fromAge) {
  let total = 0;
  for (let a = fromAge; a <= LAST_WORK_AGE; a++) {
    const gross = partnerGrossIfWorking(character, a);
    total += gross * getTakeHomeRate(gross);
  }
  return Math.round(total);
}

// 結婚費用のうち、自分の世帯が払う分（総額 − 親・親族の援助の平均）（2026-12-07 ユーザー：案C・仮）
// 援助の平均 ＝ 援助があった割合（全体）× 援助額の平均（援助があった人のうち金額を答えた人）＝ 全員の平均の目安（分母がちがうので仮）
function weddingCostAfterAid() {
  const aid = DATA.marriage.parentAid;
  return Math.round(DATA.marriage.totalCost.value - aid.share.value * aid.amount.value);
}

// 結婚のイベントのメッセージ
// savings：今（この年の初め）の貯金
function marriageEventMessages(character, age, savings) {
  const messages = [];
  const facts = DATA.lifeEvents.facts;
  const marriageAge = facts.firstMarriageAge;
  const cost = DATA.marriage.totalCost;

  // 現実：初婚の年齢と、結婚費用
  messages.push({
    kind: "fact",
    icon: "📊",
    short: "初婚の平均年齢 男性" + ageText(marriageAge.male) + "・女性" + ageText(marriageAge.female) + "。結婚費用は平均 " + manYenText(cost.value),
    text: "初めて結婚する人の平均年齢は、男性 " + ageText(marriageAge.male) + "、女性 " + ageText(marriageAge.female) + "（" + marriageAge.year + "年）。" +
      "結婚費用（婚約〜新婚旅行）は、平均 " + manYenText(cost.value) + "。式を挙げた人の " + percentText(DATA.marriage.parentAid.share.value) +
      " が親・親族から援助を受け、式に使った援助は平均 " + manYenText(DATA.marriage.parentAid.amount.value) + "（援助があった人の平均）。" +
      "ゲームでは、援助の平均を引いた 約 " + manYenText(weddingCostAfterAid()) + " を自分たちで払う（仮）。",
    source: marriageAge.source + "／" + cost.source + "／" + DATA.marriage.parentAid.share.source + "／" + DATA.marriage.parentAid.amount.source,
    kari: true,
    tone: "info",
  });

  // 現実：奨学金を返している人は、結婚への影響のデータも出す
  const repayLeft = scholarshipLeftFrom(character, age);
  if (repayLeft > 0) {
    const s = DATA.scholarship;
    messages.push({
      kind: "fact",
      icon: "📊",
      short: "奨学金の返済が「結婚」に影響している人 " + percentText(s.affectsMarriage.value),
      text: "奨学金を返している人のうち " + percentText(s.affectsMarriage.value) + " が、返済が結婚に影響していると答えている。",
      source: s.affectsMarriage.source,
      kari: false,
      tone: "info",
    });
  }

  // あなたの場合：今の貯金で、結婚費用をはらえるか
  // 自分たちで払う分（総額 − 援助の平均・仮）でくらべる。ゲームの家計簿と同じ額
  const after = savings - weddingCostAfterAid();
  let youText = "今の貯金は " + savingsText(savings) + "。結婚費用（援助の平均を引いた 約 " + manYenText(weddingCostAfterAid()) + "）をはらうと、" +
    (after >= 0 ? "のこりは " + yenText(after) + "。" : yenText(-after) + " 足りない。");
  if (repayLeft > 0) {
    youText += "奨学金の返済は、まだ " + yenText(repayLeft) + " のこっている。";
  }
  messages.push({
    kind: "you",
    icon: "👛",
    short: "今の貯金 " + savingsText(savings) + "。結婚費用をはらうと " + (after >= 0 ? "のこり " + manYenText(after) : manYenText(-after) + " 足りない"),
    text: youText,
    source: cost.source + "／" + DATA.marriage.parentAid.amount.source,
    kari: true,
    tone: after >= 0 ? "good" : "bad",
  });

  // できること：共働きにすると、60歳までに世帯の手取りがどれくらい増えるか
  const dual = facts.dualIncomeShare;
  // 相手が正社員のときと、パート・非正規のとき（どちらも、この年齢で結婚したとして計算する）
  const asRegular = JSON.parse(JSON.stringify(character));
  asRegular.life = Object.assign(emptyLife(), lifeOf(character), { marriageAge: age, partnerJob: "regular" });
  const asPart = JSON.parse(JSON.stringify(character));
  asPart.life = Object.assign(emptyLife(), lifeOf(character), { marriageAge: age, partnerJob: "nonRegular" });
  const plus = partnerLifetimeTakeHome(asRegular, age);
  const plusPart = partnerLifetimeTakeHome(asPart, age);
  messages.push({
    kind: "action",
    icon: "💡",
    short: "共働きは " + percentText(dual.value) + "。共働きなら、60歳までに世帯の手取り 約 +" + manYenText(plus),
    text: "共働きの世帯は " + manNinText(dual.households).replace("人", "世帯") + "、片働きの世帯は " +
      manNinText(dual.singleIncomeHouseholds).replace("人", "世帯") + "。共働きが " + percentText(dual.value) + "（" + dual.year + "年）。" +
      "相手も " + age + "〜" + LAST_WORK_AGE + "歳まで働くと、世帯の手取りは 正社員なら 約 " + manYenText(plus) +
      "、パート・非正規なら 約 " + manYenText(plusPart) + " 増える" +
      "（相手の年収は、同じ年齢の平均。育休の年は入れていない）。",
    source: dual.source + "／" + DATA.wageCensus2025.source,
    kari: false,
    tone: "good",
  });
  return messages;
}
// ---------- 👶 子どものメッセージ（現実 → あなたの場合 → できること） ----------

// 子どもが1人ふえると、大学を出るまでにかかる教育費（幼稚園〜大学）の合計
// 生活の分（食費・衣類など）は、ゲームでは足さない（案A）。oneChildLivingTotal はメッセージの参考だけ
function oneChildExtraCost(character) {
  const lastAge = CHILD_UNIVERSITY_AGES[CHILD_UNIVERSITY_AGES.length - 1];
  let education = 0;
  for (let k = 0; k <= lastAge; k++) {
    education += childCostForAge(character, k);
  }
  return Math.round(education);
}

// 子どもが1人ふえると、大学を出るまでにかかる「生活の分」（食費・衣類など）の合計（今の水準）
function oneChildLivingTotal() {
  const lastAge = CHILD_UNIVERSITY_AGES[CHILD_UNIVERSITY_AGES.length - 1];
  let sum = 0;
  for (let k = 0; k <= lastAge; k++) {
    sum += childLivingForAge(k);
  }
  return Math.round(sum);
}

// 子ども1人がもらう児童手当の合計（order：何人目か。0 ＝ 1人目）
function oneChildAllowanceTotal(order) {
  let total = 0;
  for (let k = 0; k < DATA.lifeEvents.childAllowance.untilAge; k++) {
    total += childAllowanceForAge(k, order);
  }
  return total;
}

// 産む人の、ふだんの額面年収（働いていなければ 0）
function motherNormalGross(character, age) {
  return motherIs(character) === "self" ? grossIncome(character, age) : partnerNormalGross(character, age);
}

// 子どものイベントのメッセージ
function childEventMessages(character, age, savings) {
  const messages = [];
  const facts = DATA.lifeEvents.facts;
  const order = lifeOf(character).childBirthAges.length;   // これから生まれる子は何人目か（0 ＝ 1人目）
  const rearing = DATA.childRearing.age0to15;
  const lastAge = CHILD_UNIVERSITY_AGES[CHILD_UNIVERSITY_AGES.length - 1];

  // 現実：子育て費と出生率（1人目のときは、第1子を産む平均年齢も）
  let factText = "0〜15歳の子育て費（教育費もふくむ）は、子ども1人 " + manYenText(rearing.value) + "。" +
    "合計特殊出生率（1人の女性が一生に産む子どもの数）は " + facts.totalFertilityRate.value + "（" + facts.totalFertilityRate.year + "年）。";
  let factSource = rearing.source + "／" + facts.totalFertilityRate.source;
  if (order === 0) {
    const first = facts.firstBirthMotherAge;
    factText += "1人目を産む母親の平均年齢は " + ageText(first.value) + "。";
    factSource += "／" + first.source;
  }
  messages.push({
    kind: "fact",
    icon: "📊",
    short: "子育て費 0〜15歳で " + manYenText(rearing.value) + "。出生率 " + facts.totalFertilityRate.value,
    text: factText,
    source: factSource,
    kari: false,
    tone: "info",
  });

  // あなたの場合：この子にかかるお金と、育休の年の収入
  const total = oneChildExtraCost(character);
  const size = householdSize(character, age);
  const motherGross = motherNormalGross(character, age);
  const who = motherIs(character) === "self" ? "あなた" : "相手";
  const bySize = DATA.consumptionByIncome.bySizeWorkersUnder60;
  let youText = "家族が " + size + "人 → " + (size + 1) + "人。この子が大学を出る " + (lastAge + 1) + "歳までに、教育費（幼稚園〜高校は" +
    (lifeOf(character).school === "private" ? "私立" : "公立") + "・大学）約 " + manYenText(total) + "。" +
    "食費・衣類などの生活の分（子育て費の調査では 約 " + manYenText(oneChildLivingTotal()) + "・仮）は、ゲームでは足さない" +
    "（現実：手取りのうち使う割合は 2〜5人で " + percentText(Math.min.apply(null, bySize.propensity)) + "〜" +
    percentText(Math.max.apply(null, bySize.propensity)) + " とほぼ同じ。家族がふえても、同じ収入の中でやりくりしている家が多いと考える・仮）。";
  if (motherGross > 0) {
    youText += "生まれる年は" + who + "が1年育休をとり、給料 " + manYenText(motherGross) +
      " のかわりに、育児休業給付 約 " + manYenText(parentalLeaveBenefit(motherGross)) + "（税金はかからない）。";
  }
  youText += "今の貯金は " + savingsText(savings) + "。";
  messages.push({
    kind: "you",
    icon: "👶",
    short: "この子に " + (lastAge + 1) + "歳までに 教育費 約 " + manYenText(total),
    text: youText,
    source: DATA.childRearing.livingByAge.source + "／" + bySize.source + "／" +
      DATA.education.kindergartenToHighSchool.allPublic.source + "／" + DATA.education.university.perYear.source + "／" + DATA.lifeEvents.parentalLeave.source,
    kari: true,
    tone: "warn",
  });

  // できること：児童手当（と、両親とも育休をとったときの上乗せ）
  const a = DATA.lifeEvents.childAllowance;
  const allowance = oneChildAllowanceTotal(order);
  let actionText = "児童手当で、この子が " + a.untilAge + "歳になるまでに 合計 " + manYenText(allowance) + " もらえる" +
    "（" + (order >= 2 ? "3人目からは月 " + manYenText(a.thirdChildOrLater) : "3歳まで月 " + manYenText(a.under3) +
      "、そのあと月 " + manYenText(a.age3toHighSchool)) + "）。";
  const leave = DATA.lifeEvents.parentalLeave;
  const otherGross = motherIs(character) === "self" ? partnerNormalGross(character, age) : grossIncome(character, age);
  if (motherGross > 0 && otherGross > 0) {
    // 両親とも14日以上の育休 → 最大28日間、給付が 13% 上乗せ（2人とも）
    const bonus = leave.bothParentsBonus;
    const plus = (motherGross + otherGross) / 365 * bonus.maxDays * bonus.rate;
    actionText += "両親とも14日以上育休をとると、" + bonus.maxDays + "日間は給付が 80%（手取りでほぼ10割）になり、2人で 約 +" +
      manYenText(plus) + "。";
  }
  messages.push({
    kind: "action",
    icon: "💡",
    short: "児童手当で、この子に " + a.untilAge + "歳までに 合計 +" + manYenText(allowance),
    text: actionText,
    source: a.source + "／" + leave.source,
    kari: false,
    tone: "good",
  });
  return messages;
}


// ---------- 🏫 学校のメッセージ（現実 → あなたの場合 → できること） ----------
function schoolEventMessages(character, age, savings) {
  const k = DATA.education.kindergartenToHighSchool;
  const n = lifeOf(character).childBirthAges.length;
  const diff = k.allPrivate.value - k.allPublic.value;
  const years = PRIVATE_SCHOOL_AGES[1] - PRIVATE_SCHOOL_AGES[0] + 1;
  const uni = DATA.education.university.fourYears;

  return [
    {
      kind: "fact",
      icon: "📊",
      short: "幼稚園〜高校の学習費：全部公立 " + manYenText(k.allPublic.value) + "、全部私立 " + manYenText(k.allPrivate.value),
      text: "幼稚園から高校までの15年間の学習費は、全部公立で " + manYenText(k.allPublic.value) + "、全部私立で " +
        manYenText(k.allPrivate.value) + "（" + k.allPublic.year + "年度）。",
      source: k.allPublic.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🏫",
      short: "子ども" + n + "人を私立にすると +" + manYenText(diff * n) + "（1人 1年に約 " + manYenText(diff / years) + "）",
      text: "あなたの子どもは今 " + n + "人。全員を私立にすると、公立より 約 " + manYenText(diff * n) +
        " 多くかかる（1人 1年に約 " + manYenText(diff / years) + "、" + years + "年間）。今の貯金は " + savingsText(savings) + "。",
      source: k.allPublic.source,
      kari: false,
      tone: "warn",
    },
    {
      kind: "action",
      icon: "💡",
      short: "公立なら 1人 " + manYenText(diff) + " 少なくてすむ。大学4年間の費用は " + manYenText(uni.value),
      text: "公立にすると、1人 " + manYenText(diff) + " 少なくてすむ。大学の費用（入学＋4年間）は平均 " + manYenText(uni.value) +
        "。そのぶんを、大学のためにためておける。",
      source: k.allPublic.source + "／" + uni.source,
      kari: false,
      tone: "good",
    },
  ];
}
// ---------- 🏠 家のメッセージ（現実 → あなたの場合 → できること） ----------

// 世帯の月収（額面）：自分 ＋ 相手 の年収 ÷ 12
function householdMonthlyGross(character, age) {
  return (grossIncome(character, age) + partnerNormalGross(character, age)) / 12;
}

// 今の家賃（1か月）：結婚していればファミリー向け、一人ならワンルーム
function currentRentMonthly(character, age) {
  if (isMarried(character, age)) {
    return familyRentMonthly(character.region).value;
  }
  const rents = DATA.rent.byPrefecture;
  return (rents[character.region] || rents.national).value;
}

// 毎月の返済が、世帯の月収の何%か（月収がなければ null）
function repaymentBurdenRate(character, age, monthly) {
  const income = householdMonthlyGross(character, age);
  return income > 0 ? monthly / income : null;
}

// 家のイベントのメッセージ
function houseEventMessages(character, age, savings) {
  const h = DATA.house;
  const types = h.types;
  const burden = h.repaymentBurden;
  const years = DATA.lifeEvents.mortgageYears;
  const endAge = age + years.value - 1;
  const own = DATA.lifeEvents.facts.homeOwnershipRate;

  // 価格の安い順・高い順
  const keys = Object.keys(types).sort(function (a, b) { return types[a].price - types[b].price; });
  const cheap = types[keys[0]];
  const expensive = types[keys[keys.length - 1]];

  // あなたの場合：月収の何%か・頭金をはらえるか
  const income = householdMonthlyGross(character, age);
  const okBurden = keys.filter(function (k) {
    const rate = repaymentBurdenRate(character, age, types[k].monthly);
    return rate !== null && rate <= burden.max;
  }).map(function (k) { return types[k].label; });
  const okDown = keys.filter(function (k) { return types[k].downPayment <= savings; })
    .map(function (k) { return types[k].label; });
  const rent = currentRentMonthly(character, age);

  // 家賃のデータがない地域は、ワンルームの家賃で代用している（familyRentMonthly）
  const rentNote = isMarried(character, age) && familyRentMonthly(character.region).source.indexOf("代用") !== -1
    ? "（ファミリー向けの家賃のデータがまだないので、ワンルームの家賃で代用・仮）" : "（データでの目安）";
  let youText = "あなたの世帯の月収（額面）は 約 " + manYenText(income) + "、今の家賃は 月 " + manYenText(rent) +
    rentNote + "。今の貯金は " + savingsText(savings) + "。" +
    "返済が月収の " + percentText(burden.max) + " 以内になる家：" + (okBurden.length ? okBurden.join("・") : "なし") + "。" +
    "頭金を今の貯金ではらえる家：" + (okDown.length ? okDown.join("・") : "なし") + "。" +
    "今、" + years.value + "年のローンを組むと、返し終わるのは " + endAge + "歳。";
  if (endAge > LAST_WORK_AGE) {
    youText += "60歳をこえても返済がつづく。";
  }

  // できること：中古マンションと新築マンションの差
  const used = types.usedCondo;
  const newer = types.newCondo;
  const monthlyDiff = newer.monthly - used.monthly;

  return [
    {
      kind: "fact",
      icon: "📊",
      short: "持ち家率 " + percentText(own.workerHouseholds) + "（34歳以下 " + percentText(own.under34) + "）。家の価格 " +
        manYenText(cheap.price) + "〜" + manYenText(expensive.price),
      text: "家を持っている世帯は " + percentText(own.workerHouseholds) + "（二人以上の勤労者世帯・" + own.year + "年）。" +
        "世帯主が34歳以下では " + percentText(own.under34) + "、35〜39歳では " + percentText(own.age35to39) + "。" +
        "家を買った人の平均の価格は、" + cheap.label + " " + manYenText(cheap.price) + " 〜 " + expensive.label + " " +
        manYenText(expensive.price) + "。毎月の返済は、世帯の月収の " + percentText(burden.min) + "〜" + percentText(burden.max) + "。",
      source: own.source + "／" + h.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "🏠",
      short: "世帯の月収 約 " + manYenText(income) + "。" + years.value + "年ローンなら " + endAge + "歳まで返済",
      text: youText,
      source: h.source + "／" + DATA.wageCensus2025.source + "／返済期間は仮",
      kari: true,
      tone: endAge > LAST_WORK_AGE || okBurden.length === 0 ? "bad" : "warn",
    },
    {
      kind: "action",
      icon: "💡",
      short: "中古マンションなら、新築より 価格 −" + manYenText(newer.price - used.price) + "・毎月 −" + manYenText(monthlyDiff),
      text: "中古マンションは、新築のマンションより 価格が " + manYenText(newer.price - used.price) + " 安く、頭金は " +
        manYenText(newer.downPayment - used.downPayment) + " 少なく、毎月の返済は " + manYenText(monthlyDiff) +
        " 少ない（" + years.value + "年で 約 " + manYenText(monthlyDiff * 12 * years.value) + "）。" +
        "賃貸のままなら、頭金も住宅ローンもいらない（家賃ははらいつづける）。",
      source: h.source + "／返済期間は仮",
      kari: true,
      tone: "good",
    },
  ];
}


// ---------- 経済シナリオのメッセージ（現実 → あなたの場合 → できること） ----------
// 社会人の年が終わったあとに出す
// rows：社会人の家計簿
// 収入に合わせた生活費のメッセージ（現実 → あなたの場合 → できること）
function incomeLivingMessages(character, rows) {
  const c = DATA.consumptionByIncome;
  const q = c.quintiles;
  const p = c.workers2025;
  const extraRows = rows.filter(function (r) { return (r.livingIncomeExtra || 0) > 0; });
  const extra = sumRows(rows, "livingIncomeExtra");
  const messages = [];

  messages.push({
    kind: "fact",
    icon: "📊",
    short: "年収が高い世帯ほど、生活費も多い：1か月 " + manYenText(q[0].spending) + "（年収の低い20%）〜 " +
      manYenText(q[4].spending) + "（高い20%）",
    text: "勤労者世帯の1か月の消費支出は、年収で5つに分けると、低いほうから " +
      q.map(function (x) { return manYenText(x.spending); }).join("、") + "（" + c.year + "年）。" +
      "手取りのうち使う割合（平均消費性向）は、年収の低い世帯で " + percentText(p.propensity[0]) + "、高い世帯で " +
      percentText(p.propensity[4]) + "（" + p.year + "年・二人以上の勤労者世帯）。収入が上がると、使うお金も上がりやすい。",
    source: c.source + "（" + c.note + "）／" + p.source,
    kari: false,
    tone: "info",
  });
  // ゲームの設定（仮）：使わなかった分のうち、現金の貯金にのこる割合
  messages.push({
    kind: "you",
    icon: "🧾",
    short: "ゲームでは、使わなかった分のうち " + percentText(SAVING_SHARE_SCALE) + " だけが貯金にのこる（仮）",
    text: "このゲームでは、手取りのうち使わなかった分のうち " + percentText(SAVING_SHARE_SCALE) + " だけが現金の貯金にのこる、とした（仮）。" +
      "使わなかった分をそのまま貯めると、ゲームの試算で60歳の貯金が現実の貯蓄の残高の3〜6倍になったため、現実の残高（平均）に合わせた。",
    source: "ゲームの設定（仮）／くらべた現実（純資産の平均）：総務省「家計調査（貯蓄・負債編）」第8-3・8-5・8-6表、「令和6年全国家計構造調査」図Ⅲ-7（単身世帯）",
    kari: true,
    tone: "info",
  });

  if (extra <= 0) {
    messages.push({
      kind: "you",
      icon: "🧾",
      short: "あなたの生活費は、ずっと手取りの平均的な割合より多かった",
      text: "あなたの世帯の生活費（人数・家賃・子ども）は、どの年も「年収の階級の消費性向から決めた下限」より多かった。収入に合わせて増えた分は 0円。",
      source: p.source + "（古いデータ・仮）",
      kari: true,
      tone: "info",
    });
    return messages;
  }

  messages.push({
    kind: "you",
    icon: "🧾",
    short: "収入に合わせて、生活費が " + extraRows.length + "年ぶん 増えた：合計 " + manYenText(extra),
    text: "あなたの世帯は " + extraRows.length + "年（" + extraRows[0].age + "〜" + extraRows[extraRows.length - 1].age +
      "歳のうち）、人数・家賃で決まる生活費が「年収の階級の消費性向から決めた下限」より少なかったので、そこまで増えた。" +
      "増えた分の合計は " + manYenText(extra) + "。",
    source: p.source + "（古いデータ・仮）／階級の境目：" + c.source,
    kari: true,
    tone: "bad",
  });

  messages.push({
    kind: "action",
    icon: "💡",
    short: "給料が上がったら、上がった分の一部を先に貯金にまわす",
    text: "収入が上がると、生活のレベルも上がりやすい。給料が上がったときに「上がった分の一部を先に貯金にまわす」（先取り貯金）と、" +
      "生活費が増えすぎるのをふせげる。",
    source: p.source + "（古いデータ）",
    kari: false,
    tone: "good",
  });
  return messages;
}

function scenarioMessages(character, rows) {
  const s = scenarioOf(character);
  if (!s || rows.length === 0) {
    return [];
  }
  const cp = DATA.consumptionPropensity;
  const rates = Object.values(cp.byYear);
  const years = Object.keys(cp.byYear);
  const minRate = Math.min.apply(null, rates);
  const maxRate = Math.max.apply(null, rates);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const growth = wageGrowthFactor(character, last.age) / wageGrowthFactor(character, first.age);

  // 給料が上がっても、生活費を今（ゲームを始めた年齢）の水準のままにしていたら、いくら多く残ったか
  let saved = 0;
  for (const r of rows) {
    if (r.livingGrowth) {
      saved += r.livingBase - r.livingBase / r.livingGrowth;
    }
  }

  return [
    {
      kind: "fact",
      icon: "📊",
      short: SCENARIO_LABELS[character.scenario] + "：給料（実質）が毎年 +" + percentText(s.realWageGrowth) +
        "。手取りの " + percentText(minRate) + "〜" + percentText(maxRate) + " を生活費に使う",
      text: "このゲームの経済は「" + s.label + "」（2024年財政検証）。給料（実質）が毎年 +" + percentText(s.realWageGrowth) + " 上がる。" +
        "手取りのうち生活費に使う割合（平均消費性向）は、" + years[0] + "〜" + years[years.length - 1] + "年のあいだ " +
        percentText(minRate) + "〜" + percentText(maxRate) + " で、ほとんど変わらない。" +
        "だからこのゲームでは、給料が上がると生活費（家賃・ローンをのぞく）も同じ割合で上がる、としている。",
      source: s.source + "／" + cp.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "you",
      icon: "📈",
      short: "あなたの給料は " + first.age + "歳から" + last.age + "歳までに ×" + growth.toFixed(2) + "。生活費も ×" + growth.toFixed(2),
      text: "経済の成長で、あなたの給料は " + first.age + "歳から" + last.age + "歳までに 約" + growth.toFixed(2) + "倍になった（年齢による上がり分は別）。" +
        "生活費（家賃・ローンをのぞく）も、同じ割合で上がった。",
      source: s.source + "／" + cp.source,
      kari: false,
      tone: "info",
    },
    {
      kind: "action",
      icon: "💡",
      short: "給料が上がっても生活費を上げなければ、60歳までに 約 +" + manYenText(saved),
      text: "給料が上がっても、生活費（家賃・ローンをのぞく）を 今（" + character.currentAge + "歳）の水準のままにしていたら、" +
        "60歳までに 約 " + manYenText(saved) + " 多く貯金できた。",
      source: s.source + "／" + cp.source,
      kari: false,
      tone: "good",
    },
  ];
}


// =============================================================
// 年金（ステップ9）
// -------------------------------------------------------------
// 年金（1年）＝ 老齢基礎年金 ＋ 老齢厚生年金（報酬比例部分）
//   基礎年金 ＝ 満額 ×（払った月数 ÷ 480か月）
//   厚生年金 ＝ 平均標準報酬額 × 5.481/1000 × 加入月数
//            ＝ 毎年の「年金の計算に入る年収」の合計 × 5.481/1000
//              （平均標準報酬額 × 月数 ＝ 毎月の報酬の合計、なので）
//
// 今のお金の価値で計算する：
//   ・昔の給料は、もらい始める年の給料の水準に直して計算される（再評価）
//     → 経済が伸びた分（実質賃金の上昇）だけ、昔の給料を上げて計算する
//   ・基礎年金の満額も、給料の水準に合わせて上がる
//   ・そのあと、財政検証の「所得代替率がどれだけ下がるか」（シナリオの factor）をかける
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
const WORK_UNTIL_AGE = 64;         // 60〜64歳も働く（ユーザーと決めたルール）
const BONUS_PAYMENTS_PER_YEAR = 2; // ボーナスは年2回とする（上限の計算に使う・仮）
const PARTNER_WORK_START_AGE = 22; // 結婚相手が働きはじめる年齢（大卒と同じ・仮）

// 年金の計算に入る年収の上限（1年）：標準報酬月額の上限 × 12 ＋ 標準賞与額の上限 × 回数
function pensionablePayCap() {
  const f = DATA.pensionFormula;
  return f.monthlyPayCap.value * 12 + f.bonusCapPerPayment.value * BONUS_PAYMENTS_PER_YEAR;
}

// 毎年の額面年収から、厚生年金（1年）を計算する関数
// grossAt(age)：その年齢の額面年収を返す関数（働いていない年は 0）
// character：経済シナリオ（再評価の倍率）に使う
function employeePensionFrom(character, grossAt, fromAge, toAge) {
  const f = DATA.pensionFormula;
  const startAge = f.startAge.value;
  const cap = pensionablePayCap();
  let total = 0;
  for (let age = fromAge; age <= toAge; age++) {
    const gross = grossAt(age);
    if (gross <= 0) {
      continue;
    }
    // その年の上限（上限も給料の水準に合わせて上がる、とする）
    const capped = Math.min(gross, cap * wageGrowthFactor(character, age));
    // もらい始める年の給料の水準に直す（再評価）
    const revalued = capped * wageGrowthFactor(character, startAge) / wageGrowthFactor(character, age);
    total += revalued;
  }
  return total * f.employeeRate.value;
}

// 基礎年金（1年）：20〜59歳の40年間、ずっと払った（学生の間も払った）とする（仮）
function basicPension(character) {
  const f = DATA.pensionFormula;
  const months = f.monthsForFullBasic.value;
  return f.basicFullAnnual.value * (months / f.monthsForFullBasic.value) * wageGrowthFactor(character, f.startAge.value);
}

// 結婚相手が働いた年の額面年収（年金の計算用）
// 結婚する前は働いていた、とする。結婚したあとは、共働きのときだけ
// ※ 育休の年も「休む前の給料で払った」あつかいになる（育休中の保険料免除）ので、ふだんの年収を使う
function partnerPensionGross(character, age) {
  const life = lifeOf(character);
  if (life.marriageAge === null || age < PARTNER_WORK_START_AGE) {
    return 0;
  }
  if (age < life.marriageAge || life.partnerWorks) {
    return partnerGrossIfWorking(character, age);
  }
  return 0;
}

// 年金の見込み額（1年）を計算する関数
// scenarioKey：計算するシナリオ（"optimistic"／"pessimistic"）
// 返す値：{ self: 自分の年金, partner: 相手の年金, household: 合計, monthly: 世帯の1か月, ... }
function pensionEstimate(character, scenarioKey) {
  // シナリオだけ変えたコピーで計算する（元のキャラクターは変えない）
  const c = JSON.parse(JSON.stringify(character));
  c.scenario = scenarioKey;
  const factor = DATA.pension.scenario[scenarioKey].factor;
  const workStart = WORK_START_AGE[educationKey(c.university)];

  // 自分：就職から64歳まで、厚生年金に入る（フリーターも入る・仮）
  // ※ 育休の年も、ふだんの年収で払ったあつかい
  const selfEmployee = employeePensionFrom(c, function (age) { return grossIncome(c, age); }, workStart, WORK_UNTIL_AGE);
  const selfBasic = basicPension(c);
  const self = (selfBasic + selfEmployee) * factor;

  // 結婚相手：結婚していれば、基礎年金（働いていない期間も第3号被保険者で満額）＋ 働いた年の厚生年金
  let partner = 0;
  let partnerEmployee = 0;
  if (lifeOf(c).marriageAge !== null) {
    partnerEmployee = employeePensionFrom(c, function (age) { return partnerPensionGross(c, age); },
      PARTNER_WORK_START_AGE, WORK_UNTIL_AGE);
    partner = (basicPension(c) + partnerEmployee) * factor;
  }

  return {
    scenario: scenarioKey,
    factor: factor,
    selfBasic: Math.round(selfBasic * factor),
    selfEmployee: Math.round(selfEmployee * factor),
    self: Math.round(self),
    partner: Math.round(partner),
    household: Math.round(self + partner),
    monthly: Math.round((self + partner) / 12),
    selfMonthly: Math.round(self / 12),
  };
}


// =============================================================
// 年金と老後（ステップ9-3）
// -------------------------------------------------------------
// 1. 60〜64歳も働く（社会人の家計簿と同じ計算）→ 65歳の貯金
// 2. 65歳から：年金の手取り − 老後の生活費 ＝ 毎月の不足（または余り）
//    年金の手取り ＝ 年金 × 手取り率（家計調査：可処分所得 ÷ 社会保障給付）
//    老後の生活費 ＝ 65歳以上の無職世帯の消費支出（夫婦 or 1人）× 給料（実質）の伸び
// 3. 65歳の貯金（残った住宅ローンを引く）から、毎年の不足を引いていく
//    → 何歳で貯金がなくなるか、平均余命までに いくら足りないか
// ※ 今の物価で計算する（物価の上がりぶんは入れない）。給料（実質）の伸びは入れる
// =============================================================

// ---------- 設定（ゲームのルール。統計ではない） ----------
const PENSION_START_AGE = 65;      // 年金をもらい始める年齢
const RETIRE_SIM_MAX_AGE = 100;    // 貯金がなくなる年齢を、何歳まで調べるか

// 65歳の平均余命（年）：性別で変える。「答えない」は男女の平均（仮）
function lifeExpectancyYears(character) {
  const e = DATA.lifeExpectancyAt65;
  if (character.sex === "male") {
    return { years: e.male, kari: false };
  }
  if (character.sex === "female") {
    return { years: e.female, kari: false };
  }
  return { years: (e.male + e.female) / 2, kari: true };
}

// 60〜64歳の家計簿（社会人と同じ計算）
// rows：60歳までの社会人の行（最後の行の貯金から続ける）、workFrom：働きはじめた年齢
function simulateAge60to64(character, rows, workFrom) {
  const last = rows[rows.length - 1];
  const list = [];
  let savings = last.savings;
  for (let age = last.age + 1; age <= WORK_UNTIL_AGE; age++) {
    const row = simulateYear(character, age, savings, age - workFrom);
    list.push(row);
    savings = row.savings;
  }
  return list;
}

// 65歳からの老後の計算をする関数
// savings65：65歳の貯金（残った住宅ローンを引いたあと）
// pensionMonthly：世帯の年金（1か月・額面）、takeHomeRate：年金の手取り率
// spendingMonthly：老後の生活費（1か月）、years：平均余命
// 返す値：{ net: 年金の手取り, gap: 毎月の不足（マイナス）か余り, runOutAge: 貯金がなくなる年齢（なくならなければ null）,
//           endAge: 平均余命の年齢, leftAtEnd: 平均余命のときの貯金 }
function retirementRunway(savings65, pensionMonthly, takeHomeRate, spendingMonthly, years) {
  const net = Math.round(pensionMonthly * takeHomeRate);
  const gap = net - spendingMonthly;
  const endAge = PENSION_START_AGE + years;
  let runOutAge = null;
  if (savings65 < 0) {
    runOutAge = PENSION_START_AGE;
  } else if (gap < 0) {
    // 1年ずつ引いていく（年の途中でなくなったら、その年齢）
    let s = savings65;
    for (let age = PENSION_START_AGE; age < RETIRE_SIM_MAX_AGE; age++) {
      s += gap * 12;
      if (s < 0) {
        runOutAge = age;
        break;
      }
    }
  }
  return {
    net: net,
    gap: gap,
    runOutAge: runOutAge,
    endAge: endAge,
    leftAtEnd: Math.round(savings65 + gap * 12 * years),
  };
}

// 老後の生活費（1か月）を計算する関数
// 持ち家：家計調査の消費支出 × 給料（実質）の伸び
// 賃貸　：（消費支出 − その中の住居費）× 給料（実質）の伸び ＋ 今のゲームの家賃（社会人のときと同じやり方）
//         家計調査のデータは持ち家の人が中心なので、賃貸の人の数字は「仮」
// 返す値：{ total, base（住居費をのぞく）, rent（家賃。持ち家なら 0）, renting, kari }
function retirementSpendingMonthly(character, married, growth) {
  const data = married ? DATA.retirementCouple : DATA.retirementSingle;
  const renting = !ownsHouse(character, PENSION_START_AGE);
  if (!renting) {
    const total = Math.round(data.spending.value * growth);
    return { total: total, base: total, rent: 0, renting: false, kari: false };
  }
  // 住居費のデータがまだない（null）ときは 0 を引く（仮）
  const housingInside = valueOr(data.housing.value, 0);
  const base = Math.round((data.spending.value - housingInside) * growth);
  let rent;
  if (married) {
    rent = familyRentMonthly(character.region).value;
  } else {
    const rents = DATA.rent.byPrefecture;
    rent = (rents[character.region] || rents.national).value;
  }
  return { total: base + rent, base: base, rent: rent, renting: true, kari: true };
}

// 年金と老後のまとめを計算する関数
// rows：社会人の行（22〜59歳など）、workFrom：働きはじめた年齢
// 返す値：画面とメッセージで使う数字のセット
function retirementPlan(character, rows, workFrom) {
  const late = simulateAge60to64(character, rows, workFrom);
  const lastRow = late.length > 0 ? late[late.length - 1] : rows[rows.length - 1];
  const married = lifeOf(character).marriageAge !== null;

  // 65歳の時点で残っている住宅ローン（まとめて返す、と考える）
  const mortgageLeft = mortgageLeftAfter(character, WORK_UNTIL_AGE);
  const savings65 = lastRow.savings - mortgageLeft;

  // 年金：あなたのシナリオと、もう1つのシナリオ
  const other = character.scenario === "optimistic" ? "pessimistic" : "optimistic";
  const mine = pensionEstimate(character, character.scenario);
  const alt = pensionEstimate(character, other);

  // 所得代替率（このゲームでの目安）＝ 世帯の年金 ÷ 64歳の世帯の手取り
  const replacementRate = lastRow.takeHome > 0 ? mine.household / lastRow.takeHome : null;

  // 老後の生活費（夫婦 or 1人）と、年金の手取り率
  const spendingData = married ? DATA.retirementCouple.spending : DATA.retirementSingle.spending;
  const rateData = married ? DATA.pensionTakeHomeRate.couple : DATA.pensionTakeHomeRate.single;
  const growth = wageGrowthFactor(character, PENSION_START_AGE);
  const spending = retirementSpendingMonthly(character, married, growth);
  const spendingMonthly = spending.total;

  const life = lifeExpectancyYears(character);
  const runway = retirementRunway(savings65, mine.monthly, rateData.value, spendingMonthly, life.years);
  const altRunway = retirementRunway(savings65, alt.monthly, rateData.value, spendingMonthly, life.years);
  // できること：老後の生活費を月1万円へらしたら
  const cutRunway = retirementRunway(savings65, mine.monthly, rateData.value,
    spendingMonthly - TIP_LIVING_CUT_MONTHLY, life.years);

  return {
    lateRows: late,
    savings64: lastRow.savings,
    mortgageLeft: mortgageLeft,
    savings65: savings65,
    married: married,
    pension: mine,
    altPension: alt,
    replacementRate: replacementRate,
    lastTakeHome: lastRow.takeHome,
    growth: growth,
    spendingMonthly: spendingMonthly,
    spending: spending,
    spendingData: spendingData,
    takeHomeRate: rateData,
    life: life,
    runway: runway,
    altRunway: altRunway,
    cutRunway: cutRunway,
  };
}

// 年齢を「84.7歳」のように出す
function ageText(age) {
  return (Math.round(age * 10) / 10) + "歳";
}

// 年金と老後のメッセージ（現実 → あなたの場合 → できること）
function retirementMessages(character, plan) {
  const messages = [];
  const s = DATA.pension.scenario;
  const shortageData = plan.married ? DATA.retirementCouple.shortage : DATA.retirementSingle.shortage;
  const who = plan.married ? "65歳以上の夫婦のみの無職世帯" : "65歳以上の単身無職世帯";
  const e = DATA.lifeExpectancyAt65;

  // 現実：老後の家計は、毎月足りない
  messages.push({
    kind: "fact",
    icon: "📊",
    short: who + "は、毎月 " + manYenText(shortageData.value) + " 足りない",
    text: who + "の家計は、毎月 " + manYenText(shortageData.value) + " 足りず、貯金を取りくずしている。" +
      "65歳の平均余命は 男性 " + e.male + "年・女性 " + e.female + "年（" + ageText(65 + e.male) + "・" + ageText(65 + e.female) + "まで）。",
    source: shortageData.source + "／" + e.source,
    kari: false,
    tone: "info",
  });

  // 現実：所得代替率
  messages.push({
    kind: "fact",
    icon: "🏛️",
    short: "年金は、今は現役の手取りの " + percentText(s.replacementRateNow.value) + "。将来は " +
      percentText(s.pessimistic.replacementRate) + "〜" + percentText(s.optimistic.replacementRate),
    text: "所得代替率（モデル夫婦の年金 ÷ 現役男性の手取り）は、今 " + percentText(s.replacementRateNow.value) + "。" +
      "将来は「" + s.optimistic.label + "」で " + percentText(s.optimistic.replacementRate) +
      "、「" + s.pessimistic.label + "」で " + percentText(s.pessimistic.replacementRate) + " に下がる見こみ。",
    source: s.replacementRateNow.source,
    kari: false,
    tone: "info",
  });

  // あなたの場合：年金
  const p = plan.pension;
  let rateText = "";
  if (plan.replacementRate !== null) {
    rateText = "64歳の世帯の手取りの " + percentText(plan.replacementRate) + "（今の所得代替率 " +
      percentText(s.replacementRateNow.value) + "）。";
  }
  messages.push({
    kind: "you",
    icon: "💴",
    short: "年金 月" + manYenText(p.monthly) + "（" + SCENARIO_LABELS[character.scenario] + "）",
    text: (plan.married ? "夫婦" : "あなた") + "の年金は 1か月 " + manYenText(p.monthly) + "（" +
      SCENARIO_LABELS[character.scenario] + "）。もう1つのシナリオ（" + SCENARIO_LABELS[plan.altPension.scenario] + "）なら " +
      manYenText(plan.altPension.monthly) + "。" + rateText +
      "※ 今の物価での金額。給料（実質）の伸びの分は入っている。",
    source: DATA.pensionFormula.employeeRate.source + "／" + s[character.scenario].source,
    kari: true,
    tone: "info",
  });

  // あなたの場合：何歳までもつか
  const r = plan.runway;
  let runText;
  let tone;
  if (r.gap >= 0) {
    runText = "年金の手取りだけで、毎月 " + manYenText(r.gap) + " 余る。貯金は へらない。";
    tone = "good";
  } else if (r.runOutAge === null) {
    runText = "毎月 " + manYenText(-r.gap) + " 足りないが、" + RETIRE_SIM_MAX_AGE + "歳まで貯金はもつ。";
    tone = "good";
  } else {
    runText = "毎月 " + manYenText(-r.gap) + " 足りず、" + r.runOutAge + "歳で貯金がなくなる。";
    tone = r.runOutAge < r.endAge ? "bad" : "info";
  }
  messages.push({
    kind: "you",
    icon: "⏳",
    short: r.gap >= 0 ? "年金だけで毎月 " + manYenText(r.gap) + " 余る" :
      (r.runOutAge === null ? RETIRE_SIM_MAX_AGE + "歳まで貯金はもつ" : r.runOutAge + "歳で貯金がなくなる"),
    text: "年金の手取り 月" + manYenText(r.net) + " − 老後の生活費 月" + manYenText(plan.spendingMonthly) + "。" + runText +
      "平均余命（" + ageText(r.endAge) + "）のときの貯金は " + savingsText(r.leftAtEnd) + "。",
    source: plan.spendingData.source + "／手取り率：" + plan.takeHomeRate.source + "／" + e.source +
      (plan.spending.renting ? "／賃貸：住居費を引いて家賃を足した（データが持ち家中心なので仮）" : ""),
    kari: plan.life.kari || plan.spending.kari,
    tone: tone,
  });

  // できること：老後の生活費を月1万円へらしたら
  const c = plan.cutRunway;
  let actionText;
  if (r.gap >= 0) {
    actionText = "生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらすと、平均余命のときの貯金は " +
      savingsText(r.leftAtEnd) + " → " + savingsText(c.leftAtEnd) + "。";
  } else if (r.runOutAge !== null && c.runOutAge !== null && c.runOutAge > r.runOutAge) {
    actionText = "老後の生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらすと、貯金がなくなるのは " +
      r.runOutAge + "歳 → " + c.runOutAge + "歳。";
  } else if (r.runOutAge !== null && c.runOutAge === null) {
    actionText = "老後の生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらすと、" +
      RETIRE_SIM_MAX_AGE + "歳まで貯金がもつ。";
  } else {
    actionText = "老後の生活費を1か月 " + manYenText(TIP_LIVING_CUT_MONTHLY) + " へらすと、平均余命のときの貯金は " +
      savingsText(r.leftAtEnd) + " → " + savingsText(c.leftAtEnd) + "。";
  }
  messages.push({
    kind: "action",
    icon: "💡",
    short: "老後の生活費を月" + manYenText(TIP_LIVING_CUT_MONTHLY) + "へらすと：" +
      (r.runOutAge !== null && (c.runOutAge === null || c.runOutAge > r.runOutAge) ?
        r.runOutAge + "歳 → " + (c.runOutAge === null ? RETIRE_SIM_MAX_AGE + "歳以上" : c.runOutAge + "歳") :
        "平均余命のときの貯金 +" + manYenText(c.leftAtEnd - r.leftAtEnd)),
    text: actionText + "60歳までに貯金をふやしておくと、65歳からの不足をうめられる。",
    source: plan.spendingData.source,
    kari: true,
    tone: "good",
  });

  return messages;
}


// =============================================================
// 60歳の貯金：何が一番効いたか（ステップ9-3）
// -------------------------------------------------------------
// 1つだけ変えた人生を、同じシード・同じ条件で計算しなおして、60歳の貯金をくらべる。
//   効いた額 ＝ 本当の60歳の貯金 − 1つだけ変えたときの60歳の貯金
//   （プラスなら、その選択で貯金が ふえた。マイナスなら へった）
// ※ 1つずつ変えて計算するので、全部をたしても、ぴったりは合わない
// ※ この計算は、ステップ10の「もしも」比較にも使える
// =============================================================

// 大学（または今の年齢）から59歳までを、ゲームと同じ順番で計算しなおす関数
// fromAge：最初の行の年齢、startSavings：その年の初めの貯金、workFrom：働きはじめる年齢
// 返す値：60歳の貯金（59歳の終わりの貯金）から、60歳で残っている住宅ローンを引いた額
//   （家を買った人が、実際より有利に見えないようにするため）
function savingsAt60(character, fromAge, startSavings, workFrom) {
  let savings = startSavings;
  for (let age = fromAge; age <= LAST_WORK_AGE; age++) {
    // 物価の計算に使う「何年目か」：大学の年は最初の行から、社会人の年は働きはじめてから（ゲームと同じ）
    const yearsPassed = isUniversityYear(character, age) ? age - fromAge : age - workFrom;
    savings = simulateYear(character, age, savings, yearsPassed).savings;
  }
  return savings - mortgageLeftAfter(character, LAST_WORK_AGE);
}

// 「1つだけ変える」ためのキャラクターのコピーを作る関数
function copyCharacter(character) {
  return JSON.parse(JSON.stringify(character));
}


// ---------- ⑤ 30歳のある1日（給料日の1か月のお金の流れ） ----------
// spec/SPEC-day-at-30.md。社会人の年と同じ計算（simulateYear）を、条件を決めたコピーで1回だけ動かす
// 条件：ひとりぐらし・賃貸（結婚・家なし）、失業・介護なし、今のお金の価値（経済の伸び・物価を入れない）
// 返す値（1か月・円）：{ gross, takeHome, rent, living, repayment, left }
const DAY_AT_AGE = 30;   // 「30歳のある1日」の年齢
function dayAt30(character) {
  const c = copyCharacter(character);
  c.life = emptyLife();
  c.events = [];
  c.scenario = null;     // 経済の伸びを入れない（今のお金の価値）
  const y = simulateYear(c, DAY_AT_AGE, 0, 0);
  const month = function (yen) { return Math.round(yen / 12); };
  const r = {
    gross: month(y.gross),
    takeHome: month(y.takeHome),
    rent: month(y.livingRegional),
    living: month(y.living - y.livingRegional),
    repayment: month(y.repayment),
  };
  // のこりは、まるめたあとの数字から出す（画面の引き算が1円もずれないように）
  r.left = r.takeHome - r.rent - r.living - r.repayment;
  return r;
}

// 30歳の手取り（1か月）の差：あなたと「何もしなかった人（行動の点 −10）」を、運をのぞいた見込みの位置どうしでくらべる（仮）
// 大卒の正社員だけ。フリーター・大学に行っていない人は null
function dayAt30Gap(character) {
  const mine = positionOutlook(character);
  if (!mine || character.employment === "freeter") {
    return null;
  }
  const nothing = positionOutlook(Object.assign({}, character, { fixedActionScore: ACTION_SCORE_NOTHING }));
  const takeHomeAt = function (position) {
    return dayAt30(Object.assign({}, character, { employment: "regular", company: null, wagePosition: position })).takeHome;
  };
  return takeHomeAt(mine.center) - takeHomeAt(nothing.center);
}


// ---------- ④ エンディングのもしも（大学の選択を1つだけ変えたら・平均どうし） ----------
// spec/SPEC-ending-whatif.md。くらべるのは「60歳までの額面年収の見込み（平均）」。運・就活のサイコロは使わない
// 元の人生も、もしもの人生も、同じ形（全部の年の配分を書き出し・簿記は合格する確率）で計算する

// 計算の土台：4年分の配分を書き出したコピー。簿記の合否は「合格する確率」（previewFromAge）
function whatIfBase(character) {
  const c = copyCharacter(character);
  c.timeByYear = [];
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    c.timeByYear[i] = Object.assign({}, timeForYear(character, UNIVERSITY_START_AGE + i));
  }
  c.previewFromAge = UNIVERSITY_START_AGE;
  return c;
}

// 60歳までの年収の見込み（平均・自動の受け方）
function whatIfLifetime(c) {
  return jobStrategyOutlook(c, AUTO_JOB_STRATEGY).lifetime;
}

// 配分の key を value にした配分を返す。ふえる時間は 遊び → バイト → 休み からもらい、へった時間は遊びにもどす（遊びをへらすときは休みに）
// もらえないときは null（その候補は出さない）
function shiftTime(time, key, value) {
  const moved = Object.assign({}, time);
  let need = value - (moved[key] || 0);
  if (need < 0) {
    moved[key === "play" ? "rest" : "play"] += -need;
  }
  for (const from of ["play", "work", "rest"]) {
    if (need <= 0) {
      break;
    }
    if (from === key) {
      continue;
    }
    const take = Math.min(moved[from], need);
    moved[from] -= take;
    need -= take;
  }
  if (need > 0) {
    return null;
  }
  moved[key] = value;
  // バイトの時間をとって「工夫する」が数えられなくなるときは、その候補は出さない
  // （2つの選択を同時に変えることになり、「1つだけ変える」にならないため）
  if ((moved.workLead || 0) > 0 && (moved.work || 0) < WORK_LEAD_MIN_POINTS) {
    return null;
  }
  return moved;
}

// 選択肢の名前（今のポイントに合う選択肢がなければ「◯ポイント」）
function optionLabelFor(card, value) {
  const o = card.options.find(function (x) { return x.points === value; });
  return o ? o.label : value + "ポイント";
}

// 候補を集めて、1つずつ変えたときの差を計算する
// 返す値：{ base（元の人生の見込み）, best（A）, perPoint（B）, glad（C）, all: [{ type（"card"／"time"／"event"）, age, grade, what, from, to, diff, points }] }
// 大学の年を自分で選んでいない人（22歳より上で始めた人）は null
function endingWhatIfs(character) {
  const base = whatIfBase(character);
  const baseLifetime = whatIfLifetime(base);
  // 因果の1行（点 → 位置 → 年収）に使う、元の人生の行動の点と位置
  const baseScore = jobHuntingScore(base).score;
  const baseOutlook = positionOutlook(base);
  const all = [];

  // 1つ変えたコピーで計算して、候補に足す
  // key：何を変えたか（時間の名前 study・jobHunt…、またはイベントの id）。「今日からできること」で使う
  // scoreDiff・fromCenter・toCenter：元の人生 → 変えた人生 の行動の点の差と、年収の位置（因果の1行に使う）
  function tryOne(type, key, age, what, from, to, points, change) {
    const c = copyCharacter(base);
    change(c);
    const outlook = positionOutlook(c);
    all.push({ type: type, key: key, age: age, grade: age - UNIVERSITY_START_AGE + 1, what: what, from: from, to: to,
      diff: whatIfLifetime(c) - baseLifetime, points: points, scoreDiff: jobHuntingScore(c).score - baseScore,
      fromCenter: baseOutlook ? baseOutlook.center : null, toCenter: outlook ? outlook.center : null });
  }

  // その年の配分を1か所だけ変える候補
  function tryTime(type, age, what, key, value, fromLabel, toLabel) {
    const i = age - UNIVERSITY_START_AGE;
    const time = base.timeByYear[i];
    const moved = shiftTime(time, key, value);
    if (!moved) {
      return;
    }
    tryOne(type, key, age, what, fromLabel, toLabel, value - (time[key] || 0), function (c) { c.timeByYear[i] = moved; });
  }

  let played = 0;
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const age = UNIVERSITY_START_AGE + i;
    // 自分で選んだ大学の年だけ（キャラクター作成の配分で進んだ年は、候補にしない）
    if (!isUniversityYear(character, age) || age < character.currentAge) {
      continue;
    }
    played++;
    const grade = i + 1;
    const time = base.timeByYear[i];

    // カード：その年の手札にあった、別の選択肢（生活のカードは年収に効かないので出さない）
    for (const id of universityHand(character, age)) {
      const card = studentCard(id);
      if (card.type === "life") {
        continue;
      }
      // バイトの「工夫する」は、バイトをしている年だけ
      if (card.id === "work" && (time.work || 0) < WORK_LEAD_MIN_POINTS) {
        continue;
      }
      const now = time[card.timeKey] || 0;
      for (const o of card.options) {
        if (o.points === now || (o.grades && o.grades.indexOf(grade) < 0)) {
          continue;
        }
        tryTime("card", age, card.label, card.timeKey, o.points, optionLabelFor(card, now), o.label);
      }
    }

    // のこりの時間の行：就活の準備（3〜4年）と休み（±1ポイント）
    if (age >= PREP_FROM_AGE) {
      const prep = studentCard("prep");
      const now = time.jobHunt || 0;
      for (const o of prep.options) {
        if (o.points !== now) {
          tryTime("time", age, prep.label, "jobHunt", o.points, optionLabelFor(prep, now), o.label);
        }
      }
    }
    for (const step of [1, -1]) {
      const to = (time.rest || 0) + step;
      if (to >= 0) {
        tryTime("time", age, "休み", "rest", to, (time.rest || 0) + "ポイント", to + "ポイント");
      }
    }

    // 大学のイベント：選んだのと逆を選んでいたら
    for (const def of GAME_EVENTS) {
      if (def.phase !== "university" || def.ages.indexOf(age) < 0) {
        continue;
      }
      const chosen = eventChoice(character, def.id, age);
      if (!chosen) {
        continue;
      }
      const choices = def.card(character, age).choices;
      const now = choices.find(function (x) { return x.value === chosen; });
      const other = choices.find(function (x) { return x.value !== chosen; });
      tryOne("event", def.id, age, def.id === "club" ? "サークル・部活" : "インターン", now ? now.label : chosen, other.label, 0, function (c) {
        setEventChoice(c, def.id, age, other.value);
        // サークルに入らなかったら、幹部の時間（clubLead）は使えないので、遊びにもどす
        if (def.id === "club" && other.value === "skip") {
          c.timeByYear = c.timeByYear.map(function (t) { return shiftTime(t, "clubLead", 0) || t; });
        }
      });
    }
  }
  if (played === 0) {
    return null;
  }

  // A：いちばん上がる1つ（なければ null ＝ どれを変えても上がらなかった）
  const ups = all.filter(function (x) { return x.diff >= WHATIF_MIN_DIFF; });
  ups.sort(function (a, b) { return b.diff - a.diff; });
  const best = ups[0] || null;
  // B：時間をふやす候補で、1ポイントあたりがいちばん大きい1つ（A とはちがうカード・行。同じものを2回見せないため）
  const perPointList = ups.filter(function (x) { return x.points > 0 && (!best || x.what !== best.what); });
  perPointList.sort(function (a, b) { return b.diff / b.points - a.diff / a.points; });
  // C：元の選択をやめていたら、いちばん下がる1つ（＝やってよかった選択）
  const downs = all.filter(function (x) { return x.diff <= -WHATIF_MIN_DIFF; });
  downs.sort(function (a, b) { return a.diff - b.diff; });
  return { base: baseLifetime, best: best, perPoint: perPointList[0] || null, glad: downs[0] || null, all: all };
}

// ---------- 今日からできること（もしもの上位を、大学生が今日できる行動の文にする） ----------
// 文はゲームの言葉（統計ではない）。効果の数字は、もしもの差（60歳までの年収・平均・仮）だけを使う
// key（もしもの候補の key）→ 今日できること。ない key の候補は出さない
const TODAY_ACTIONS = {
  study: "今週の授業で、質問を1つ用意して出てみる",
  seminar: "ゼミの説明会・募集の日を調べて、カレンダーに入れる",
  boki: "簿記2級の次の試験日を調べる（東京商工会議所の検定試験のページ）",
  clubLead: "サークルで、幹部や係など、責任のある役を1つ引き受けてみる",
  workLead: "バイトで、新人に教える役か、仕事の工夫を1つやってみる",
  jobHunt: "自己分析を1つ書く：いちばん力を入れたことと、その理由",
  rest: "今夜は、いつもより早く寝る",
  fe: "基本情報技術者試験の申しこみ方と、出る範囲を調べる（IPA のページ）",
  toeic: "TOEIC の次の公開テストの日を調べて、公式問題を1回とく",
  longIntern: "長期インターンの募集を1つ見て、仕事の中身と時間を調べる",
  internship: "インターンの募集を見て、気になるものを1つ保存する",
  club: "気になるサークル・部活の見学に行ってみる",
};
const TODAY_ACTION_MAX = 2;   // 出す行動の数（多いと動けないので2つまで）

// 返す値：[{ text, from: もしもの候補 }]（上がる順・同じ key は1回だけ）。上がる候補がなければ []
// 休みをへらす・サークルをやめる のような「やめる」方向は、今日の行動にしない（休み・つながりを削るすすめになるため）
function todayActions(whatIfs) {
  if (!whatIfs) {
    return [];
  }
  const ups = whatIfs.all.filter(function (x) {
    const stopping = (x.key === "rest" && x.points < 0) || (x.type === "event" && x.to !== "入る" && x.to !== "行く");
    // カード・時間は「ふやす」候補だけ（へらす候補に「もっとやる」の文を出さない）
    return x.diff >= WHATIF_MIN_DIFF && TODAY_ACTIONS[x.key] && !stopping && (x.type === "event" || x.points > 0);
  });
  ups.sort(function (a, b) { return b.diff - a.diff; });
  const list = [];
  for (const x of ups) {
    if (list.length < TODAY_ACTION_MAX && !list.some(function (y) { return y.from.key === x.key; })) {
      list.push({ text: TODAY_ACTIONS[x.key], from: x });
    }
  }
  return list;
}

// ---------- 2〜4年生の「ここまでの大学生活」の入力（spec/SPEC-past-input.md） ----------
// 入力を、終わった年の配分（timeByYear）・イベント・簿記の合格に直す。点のルールは今までのカードの共通ルールのまま
// input：{ study: 1〜3, boki: "none"／"studying"／"have", bokiGrade, seminar, club, clubLead, work, workFrom, workLead, internship, prep: 0〜2 }
const PAST_REST_POINTS = 2;   // 終わった年の休み（のこりは遊びでうめる・仮）

// 入力から、g 年生の1年の配分を作る（合計10）。lastGrade：入力した中でいちばん新しい学年
function pastYearTime(input, g, lastGrade) {
  const workPoints = getDefaultValue("time").work;                 // バイトをしていた年は、おすすめの配分のバイト（仮）
  const lastWork = input.work ? lastGrade : 0;                     // バイトをしていた最後の年
  // 幹部は2〜3年生のカードなので、入力した年のうち いちばん新しい 2〜3年生の年
  const leadGrade = Math.min(3, lastGrade);
  const t = { study: input.study, work: input.work && g >= input.workFrom ? workPoints : 0, play: 0, jobHunt: 0,
    rest: PAST_REST_POINTS, boki: 0, seminar: 0, clubLead: 0, workLead: 0 };
  if (g === 3) {
    t.jobHunt = input.prep || 0;
    t.seminar = input.seminar ? 1 : 0;
  }
  if (input.boki === "have" && g === input.bokiGrade) {
    t.boki = 2;
  }
  if (input.club && input.clubLead && g === leadGrade && g >= 2) {
    t.clubLead = 1;
  }
  if (input.workLead && g === lastWork && t.work >= WORK_LEAD_MIN_POINTS) {
    t.workLead = 1;
  }
  // 合計を 10 に：のこりは遊び。たりないときは バイト → 休み の順にへらす（答えた活動は残す）
  const used = BASE_TIME_KEYS.concat(cardTimeKeys()).filter(function (k) { return k !== "play"; }).reduce(function (s, k) { return s + (t[k] || 0); }, 0);
  t.play = TIME_TOTAL - used;
  for (const k of ["work", "rest"]) {
    if (t.play < 0) {
      const cut = Math.min(t[k], -t.play);
      t[k] -= cut;
      t.play += cut;
    }
    // バイトが少なくなったら「工夫」の時間は使えないので、遊びにもどす
    if (k === "work" && t.workLead > 0 && t.work < WORK_LEAD_MIN_POINTS) {
      t.play += t.workLead;
      t.workLead = 0;
    }
  }
  return t;
}

// input：1年生は「入学してから今までの過ごし方」。1年生はまだ終わった年がないので、記録だけ（このまま の人生で使う）
function applyPastInput(character, input) {
  const grade = character.currentAge - UNIVERSITY_START_AGE + 1;   // 今の学年（1〜4）
  character.pastInput = input;
  if (grade <= 1) {
    return character;
  }
  character.timeByYear = character.timeByYear || [];
  for (let g = 1; g < grade; g++) {
    character.timeByYear[g - 1] = pastYearTime(input, g, grade - 1);
  }
  setEventChoice(character, "club", CLUB_AGE, input.club ? "join" : "skip");
  if (grade === 4) {
    setEventChoice(character, "internship", INTERNSHIP_AGE, input.internship ? "go" : "skip");
  }
  character.licensePassedAge = input.boki === "have" ? { boki2: UNIVERSITY_START_AGE + input.bokiGrade - 1 } : {};
  return character;
}

// 「このまま」の1年の配分：入力したいちばん新しい年の配分を続ける。1回だけのもの（合格した資格・幹部）は遊びにもどす
function keepTimeFromInput(character) {
  const lastGrade = Math.max(1, character.currentAge - UNIVERSITY_START_AGE);
  let points = pastYearTime(character.pastInput, lastGrade, lastGrade);
  for (const key of ["boki", "clubLead"]) {
    points = shiftTime(points, key, 0) || points;
  }
  return points;
}

// 「伸ばしたら」の配分（学年ごと・合計10。check.js の「よく選んだ人」に近い・仮）
function growTimeFor(grade) {
  if (grade <= 2) {
    return { study: 3, work: 3, play: 2, jobHunt: 0, rest: 2 };
  }
  if (grade === 3) {
    return { study: 3, work: 1, play: 1, jobHunt: 2, rest: 2, seminar: 1 };
  }
  return { study: 3, work: 0, play: 1, jobHunt: 2, rest: 2, seminar: 2 };
}

// 入力のあとの見込み。character は applyPastInput したもの
// 返す値：{ keep: 今と同じすごし方を続けたときの位置, grow: 伸ばしたときの位置, weapons: 今の武器, actions: 伸ばしやすいこと }
function pastInputOutlook(character) {
  const age = character.currentAge;
  const keepPoints = keepTimeFromInput(character);
  const keepChar = previewCharacter(character, age, keepPoints);
  const growChar = previewCharacter(character, age, keepPoints);
  for (let a = age; a < UNIVERSITY_START_AGE + UNIVERSITY_YEARS; a++) {
    growChar.timeByYear[a - UNIVERSITY_START_AGE] = growTimeFor(a - UNIVERSITY_START_AGE + 1);
  }
  return {
    keep: positionOutlook(keepChar).center,
    grow: positionOutlook(growChar).center,
    weapons: weaponList(character, age),   // 終わった年だけの武器
    actions: todayActions(endingWhatIfs(keepChar)),
  };
}

// ---------- 「このまま」の人生（spec/SPEC-chapters-two-lives.md 3-1） ----------
// 入力（pastInput）の過ごし方を卒業まで続けた人のコピー。運（シード）・結婚・子ども・家・社会人のイベントはあなたと同じ
// ちがうのは、これからの大学の配分・大学のイベント（サークル・インターン）・資格だけ
// grow が true なら「よく選んだら」：これからの年は growTimeFor の配分・サークルに入る（ほかは このまま と同じ・仮）
// 返す値：キャラクターのコピー（入力がない・大学に行かない・もう卒業した人は null）
function keepLifeCharacter(character, grow) {
  const startAge = Math.max(UNIVERSITY_START_AGE, character.currentAge);
  if (!character.pastInput || educationKey(character.university) !== "university" || startAge >= UNIVERSITY_START_AGE + UNIVERSITY_YEARS) {
    return null;
  }
  const input = character.pastInput;
  const points = keepTimeFromInput(character);
  const c = copyCharacter(character);
  c.timeByYear = [];
  for (let i = 0; i < UNIVERSITY_YEARS; i++) {
    const a = UNIVERSITY_START_AGE + i;
    c.timeByYear[i] = a < startAge ? timeForYear(character, a) : grow ? growTimeFor(i + 1) : carryTimeTo(points, startAge, a);
  }
  // これからの大学のイベントは、入力どおり（サークル）か、新しく何もしない（インターンは行かない）
  c.events = (character.events || []).filter(function (e) {
    const def = gameEventDef(e.id);
    return !(def && def.phase === "university" && e.age >= startAge);
  });
  if (startAge <= CLUB_AGE) {
    setEventChoice(c, "club", CLUB_AGE, input.club || grow ? "join" : "skip");
  }
  if (startAge <= INTERNSHIP_AGE) {
    setEventChoice(c, "internship", INTERNSHIP_AGE, "skip");
  }
  // 資格：入力で「もっている」ものだけ（これからは受けない）
  const grade = startAge - UNIVERSITY_START_AGE + 1;
  c.licensePassedAge = input.boki === "have" && grade > 1 ? { boki2: UNIVERSITY_START_AGE + input.bokiGrade - 1 } : {};
  return c;
}

// 「このまま」の人生を計算する。startSavings：大学の最初の年の初めの貯金（ゲームと同じ）
// untilJob が true なら、就活の結果まで（社会人の年は計算しない）。grow は keepLifeCharacter と同じ
// 返す値：{ character, uniRows, workRows }（keepLifeCharacter が null なら null）
function keepLife(character, startSavings, untilJob, grow) {
  const c = keepLifeCharacter(character, grow);
  if (!c) {
    return null;
  }
  const startAge = Math.max(UNIVERSITY_START_AGE, character.currentAge);
  const lastUniAge = UNIVERSITY_START_AGE + UNIVERSITY_YEARS - 1;
  const uniRows = simulateYears(c, startAge, lastUniAge, startSavings);
  // 就活：ゲームと同じシード・同じ受け方（finishJobHunting と同じ。メッセージは作らない）
  applyJobResult(c, decideJob(c, createRandom(c.seed)));
  if (untilJob) {
    return { character: c, uniRows: uniRows, workRows: [] };
  }
  const workRows = simulateYears(c, gameTimeline(c).workFrom, LAST_WORK_AGE, uniRows[uniRows.length - 1].savings);
  return { character: c, uniRows: uniRows, workRows: workRows };
}

// 人生の4つの数字（⓪ 2つの人生で、あなたと「このまま」を同じ形でくらべる）
// workRows：社会人の家計簿（働きはじめ〜59歳）
// 返す値：{ lifetimeGross: 60歳までの額面の合計, position: 59歳の大卒の中の位置（フリーター・途中から非正規は null）,
//           nonRegular: 非正規の年収で計算したか, takeHome30: 30歳の手取り（1か月・今のお金の価値）, savings60: 60歳の貯金 }
function lifeSummary(character, workRows) {
  const nonRegularLater = layoffEvents(character).some(function (e) { return e.choice === "nonRegular"; }) ||
    careEvents(character).some(function (e) { return e.choice === "quit"; });
  const nonRegular = character.employment === "freeter" || nonRegularLater;
  return {
    lifetimeGross: sumRows(workRows, "gross"),
    position: !nonRegular && typeof character.wagePosition === "number" ? wagePositionAt(character, LAST_WORK_AGE) : null,
    nonRegular: nonRegular,
    takeHome30: dayAt30(character).takeHome,
    savings60: workRows[workRows.length - 1].savings,
  };
}

// 何が効いたかのリストを計算する関数
// allRows：大学から59歳までの行、workFrom：働きはじめた年齢
// 返す値：{ actual: 本当の60歳の貯金, check: 変えずに計算しなおした貯金（actual と同じになるはず）,
//           factors: [{ key, label, compare（くらべた相手）, effect（効いた額）, other（変えたときの貯金） }]（効いた額の大きい順） }
function savingsFactors(character, allRows, workFrom) {
  const first = allRows[0];
  const fromAge = first.age;
  const start = first.savings - first.change;
  // 本当の60歳の貯金（残っている住宅ローンを引いた額）
  const actual = allRows[allRows.length - 1].savings - mortgageLeftAfter(character, LAST_WORK_AGE);
  const life = lifeOf(character);
  const factors = [];

  // 1つだけ変えて計算し、リストに足す
  function tryChange(key, label, compare, change) {
    const c = copyCharacter(character);
    change(c);
    const other = savingsAt60(c, fromAge, start, workFrom);
    factors.push({ key: key, label: label, compare: compare, effect: actual - other, other: other });
  }

  // 年収の位置（大卒）→ 真ん中（下から50%）の正社員だったら
  // フリーターの人も、真ん中の正社員とくらべる
  if (typeof character.wagePosition === "number" || (character.employment === "freeter" && educationKey(character.university) === "university")) {
    const name = character.employment === "freeter" ? "フリーター（非正規）" :
      "年収の位置（大卒の中で 下から " + Math.round(character.wagePosition * 100) + "%）";
    tryChange("job", name, "真ん中（下から50%）の正社員だったら", function (c) {
      c.employment = "regular";
      c.company = null;
      c.wagePosition = 0.5;
    });
  } else if (character.employment === "freeter" || character.company) {
    // 高卒など：就職先 → 平均の会社（会社の規模を問わない平均）
    const name = character.employment === "freeter" ? "フリーター" : jobResultLabel(character.company);
    tryChange("job", "就職先（" + name + "）", "平均の会社（会社の規模を問わない）だったら", function (c) {
      c.employment = "regular";
      c.company = null;
    });
  }

  // 共働き（結婚した人だけ）→ 働く／働かないを入れかえる
  if (life.marriageAge !== null) {
    if (life.partnerWorks) {
      const partLabel = life.partnerJob === "nonRegular" ? "共働き（相手はパート・非正規）" : "共働き（相手は正社員）";
      tryChange("dual", partLabel, "相手が働かなかったら", function (c) { c.life.partnerWorks = false; });
    } else {
      tryChange("dual", "相手が働かない", "共働きだったら", function (c) { c.life.partnerWorks = true; });
    }
  }

  // 結婚費用（結婚した年の出費だけ）
  const wedding = sumRows(allRows, "wedding");
  if (wedding > 0) {
    factors.push({ key: "wedding", label: "結婚費用", compare: "結婚費用がなかったら", effect: -wedding, other: actual + wedding });
  }

  // 子ども → 子どもがいなかったら
  if (life.childBirthAges.length > 0) {
    tryChange("children", "子ども " + life.childBirthAges.length + "人", "子どもがいなかったら", function (c) {
      c.life.childBirthAges = [];
    });
    // 子どもの学校 → 全部公立だったら
    if (life.school === "private") {
      tryChange("school", "子どもの学校（私立）", "全部公立だったら", function (c) { c.life.school = "public"; });
    }
  }

  // 家 → 買わずに賃貸のままだったら
  if (life.house) {
    tryChange("house", "家（" + DATA.house.types[life.house.type].label + "）", "買わずに賃貸のままだったら", function (c) {
      c.life.house = null;
    });
  }

  // 奨学金 → 借りなかったら
  // 利子なしで計算しているので、60歳では影響はほぼ0。でも、返していた年は毎年お金がへっていた
  if ((character.scholarshipTotal || 0) > 0) {
    const sc = DATA.scholarship;
    const startAge = sc.repayStartAge.value;
    const endAge = startAge + sc.repayYears.value - 1;
    const perYear = Math.round(character.scholarshipTotal / sc.repayYears.value);
    tryChange("scholarship", "奨学金",
      "60歳では影響ほぼ0（利子なしで計算）。でも " + startAge + "〜" + endAge + "歳は 毎年 " + manYenText(perYear) + " 返していた。借りなかったら",
      function (c) { c.scholarshipTotal = 0; });
  }

  // 経済シナリオ → もう1つのシナリオだったら
  const otherScenario = character.scenario === "optimistic" ? "pessimistic" : "optimistic";
  tryChange("scenario", "経済シナリオ（" + SCENARIO_LABELS[character.scenario] + "）",
    SCENARIO_LABELS[otherScenario] + "だったら", function (c) { c.scenario = otherScenario; });

  // 病気 → 病気にならなかったら（病気になった人だけ）
  // 病気で就活スコアが下がるので、同じサイコロで就職先も決めなおす
  const wasSick = allRows.some(function (r) { return r.sick; });
  if (wasSick) {
    tryChange("illness", "病気", "病気にならなかったら", function (c) {
      c.healthyFromAge = UNIVERSITY_START_AGE;
      if (c.jobResult) {
        applyJobResult(c, decideJob(c, createRandom(c.seed)));
      }
    });
  }

  // イベント（インターンなど）→ そのイベントで「何もしなかった」ら
  for (const e of character.events || []) {
    const def = gameEventDef(e.id);
    if (!def || e.choice === def.baseline) {
      continue;
    }
    tryChange("event-" + e.id + "-" + e.age, def.factorLabel(e), def.factorCompare, function (c) {
      setEventChoice(c, e.id, e.age, def.baseline);
      // 就活スコアが変わるイベントは、同じサイコロで就職先も決めなおす
      if (def.affectsJob && c.jobResult) {
        applyJobResult(c, decideJob(c, createRandom(c.seed)));
      }
    });
  }

  // 効いた額の大きい順（プラスもマイナスも、大きさでならべる）
  factors.sort(function (a, b) { return Math.abs(b.effect) - Math.abs(a.effect); });

  return {
    actual: actual,
    check: savingsAt60(copyCharacter(character), fromAge, start, workFrom),
    factors: factors,
  };
}
