
const $ = (id) => document.getElementById(id);

const expressionEl = $("expression");
const resultEl = $("result");

let expression = "";
let lastAnswer = 0;
let memory = 0;
let history = [];

let settings = {
  theme: "dark",
  accent: "violet",
  precision: 4,
  sound: true,
  animations: true,
  radians: false
};

// FORMAT NUMBERS
function formatNumber(value) {
  if (!Number.isFinite(value)) {
    throw new Error("Math error");
  }

  const p = Number(settings.precision);
  return Number(value.toFixed(p)).toString();
}

// DISPLAY
function updateDisplay() {
  expressionEl.textContent = expression || "0";

  if (!expression) {
    resultEl.textContent = "0";
    return;
  }

  try {
    resultEl.textContent =
      formatNumber(evaluateExpression(expression));
  } catch {
    resultEl.textContent = "—";
  }
}

// CALCULATOR BUTTONS
function insert(value) {
  expression += value;
  updateDisplay();
}

function clearAll() {
  expression = "";
  updateDisplay();
}

function backspace() {
  expression = expression.slice(0, -1);
  updateDisplay();
}

function toggleSign() {
  if (!expression) {
    expression = "-";
  } else if (/^-?\d*\.?\d+$/.test(expression)) {
    expression = expression.startsWith("-")
      ? expression.slice(1)
      : "-" + expression;
  } else {
    expression = `-(${expression})`;
  }

  updateDisplay();
}

// BUTTON SOUND
function playTone() {
  if (!settings.sound) return;

  try {
    const AudioCtx =
      window.AudioContext || window.webkitAudioContext;

    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 520;

    gain.gain.setValueAtTime(.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      .001,
      ctx.currentTime + .055
    );

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start();
    oscillator.stop(ctx.currentTime + .06);

    oscillator.onended = () => ctx.close();
  } catch {}
}

// NORMALIZE MATHEMATICAL SYMBOLS
function normalizeExpression(input) {
  return input
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .replaceAll("π", "pi");
}

// SCIENTIFIC CALCULATOR ENGINE
// Uses a parser instead of eval().

function evaluateExpression(raw) {
  let s = normalizeExpression(raw)
    .replace(/\bAns\b/g, String(lastAnswer))
    .replace(/\s/g, "");

  let pos = 0;

  const peek = () => s[pos];

  const eat = (ch) => {
    if (s.slice(pos, pos + ch.length) === ch) {
      pos += ch.length;
      return true;
    }
    return false;
  };

  function number() {
    const start = pos;

    while (
      /[0-9.]/.test(peek() || "") &&
      pos < s.length
    ) {
      pos++;
    }

    const n = Number(s.slice(start, pos));

    if (
      !Number.isFinite(n) ||
      s.slice(start, pos) === ""
    ) {
      throw Error("Number expected");
    }

    return n;
  }

  function identifier() {
    const start = pos;

    while (/[a-z]/i.test(peek() || "")) {
      pos++;
    }

    return s.slice(start, pos).toLowerCase();
  }

  function primary() {
    if (eat("+")) return primary();
    if (eat("-")) return -primary();

    if (eat("(")) {
      const v = addSub();

      if (!eat(")")) {
        throw Error("Missing )");
      }

      return v;
    }

    if (/[0-9.]/.test(peek() || "")) {
      return number();
    }

    if (/[a-z]/i.test(peek() || "")) {
      const name = identifier();

      if (name === "pi") return Math.PI;
      if (name === "e") return Math.E;
      if (name === "ans") return lastAnswer;

      if (!eat("(")) {
        throw Error("Function needs (");
      }

      const x = addSub();

      if (!eat(")")) {
        throw Error("Missing )");
      }

      const angle = settings.radians
        ? x
        : x * Math.PI / 180;

      const funcs = {
        sin: () => Math.sin(angle),
        cos: () => Math.cos(angle),
        tan: () => Math.tan(angle),
        sqrt: () => Math.sqrt(x),
        log: () => Math.log10(x),
        ln: () => Math.log(x),
        abs: () => Math.abs(x)
      };

      if (!funcs[name]) {
        throw Error("Unknown function");
      }

      return funcs[name]();
    }

    throw Error("Value expected");
  }

  function postfix() {
    let v = primary();

    while (true) {
      if (eat("%")) {
        v /= 100;
      } else if (eat("!")) {
        if (
          v < 0 ||
          v > 170 ||
          !Number.isInteger(v)
        ) {
          throw Error("Factorial needs an integer 0–170");
        }

        let f = 1;

        for (let i = 2; i <= v; i++) {
          f *= i;
        }

        v = f;
      } else {
        break;
      }
    }

    return v;
  }

  function power() {
    let v = postfix();

    if (eat("^")) {
      v = Math.pow(v, power());
    }

    return v;
  }

  function multiply() {
    let v = power();

    while (true) {
      if (eat("*")) {
        v *= power();
      } else if (eat("/")) {
        const d = power();

        if (d === 0) {
          throw Error("Cannot divide by zero");
        }

        v /= d;
      } else {
        break;
      }
    }

    return v;
  }

  function addSub() {
    let v = multiply();

    while (true) {
      if (eat("+")) {
        v += multiply();
      } else if (eat("-")) {
        v -= multiply();
      } else {
        break;
      }
    }

    return v;
  }

  const answer = addSub();

  if (pos !== s.length) {
    throw Error("Check expression");
  }

  return answer;
}

// CALCULATE RESULT
function calculate() {
  if (!expression) return;

  try {
    const value = evaluateExpression(expression);
    const shown = formatNumber(value);

    history.unshift({
      expression,
      answer: shown
    });

    history = history.slice(0, 100);

    lastAnswer = value;

    saveHistory();
    renderHistory();

    expression = shown;
    updateDisplay();

    resultEl.classList.add("pop");

    setTimeout(() => {
      resultEl.classList.remove("pop");
    }, 180);

  } catch (err) {
    resultEl.textContent = "Error";
    $("expressionStatus").textContent =
      err.message.toUpperCase();
  }
}

// PERMANENT CALCULATION HISTORY
function renderHistory() {
  const list = $("historyList");

  if (!history.length) {
    list.innerHTML =
      '<p class="empty-state">Your calculations will appear here.</p>';
    return;
  }

  list.innerHTML = "";

  history.forEach((item) => {
    const row = document.createElement("div");
    row.className = "history-item";

    const exp = document.createElement("div");
    exp.className = "history-expression";
    exp.textContent = item.expression;

    const ans = document.createElement("div");
    ans.className = "history-answer";
    ans.textContent = "= " + item.answer;

    row.append(exp, ans);

    row.addEventListener("click", () => {
      expression = item.answer;
      updateDisplay();
    });

    list.append(row);
  });
}

function saveHistory() {
  localStorage.setItem(
    "novacalc-history",
    JSON.stringify(history)
  );
}

function loadHistory() {
  try {
    history = JSON.parse(
      localStorage.getItem("novacalc-history") || "[]"
    );

    if (!Array.isArray(history)) {
      history = [];
    }
  } catch {
    history = [];
  }

  renderHistory();
}

// MEMORY FUNCTIONS: M+, M−, MR, MC
function updateMemoryUI() {
  $("memoryValue").textContent = formatNumber(memory);

  $("memoryIndicator").classList.toggle(
    "hidden",
    memory === 0
  );
}

function currentValue() {
  try {
    return evaluateExpression(expression || "0");
  } catch {
    return Number(resultEl.textContent) || 0;
  }
}

function memoryAction(action) {
  const v = currentValue();

  if (action === "MC") {
    memory = 0;
  }

  if (action === "MR") {
    insert(String(memory));
  }

  if (action === "M+") {
    memory += v;
  }

  if (action === "M−") {
    memory -= v;
  }

  updateMemoryUI();
}

// MODAL OPEN AND CLOSE
function openModal(id) {
  $(id).classList.remove("hidden");
}

function closeModal(modal) {
  modal.classList.add("hidden");
}

// THEME
function setTheme(theme) {
  settings.theme = theme;

  document.body.classList.toggle(
    "light",
    theme === "light"
  );

  $("themeBtn").textContent =
    theme === "light" ? "☾" : "☼";

  saveSettings();
}

// SETTINGS
function applySettings() {
  document.body.classList.remove(
    "accent-blue",
    "accent-mint",
    "accent-pink"
  );

  if (settings.accent !== "violet") {
    document.body.classList.add(
      "accent-" + settings.accent
    );
  }

  document.body.classList.toggle(
    "no-animations",
    !settings.animations
  );

  $("soundToggle").checked = settings.sound;
  $("animationToggle").checked = settings.animations;
  $("radianToggle").checked = settings.radians;

  $("precisionSelect").value =
    String(settings.precision);

  $("accentSelect").value = settings.accent;

  $("angleMode").textContent =
    settings.radians ? "RAD" : "DEG";

  $("angleBtn").textContent =
    settings.radians ? "RAD" : "DEG";

  updateDisplay();
}

function saveSettings() {
  localStorage.setItem(
    "novacalc-settings",
    JSON.stringify(settings)
  );
}

function loadSettings() {
  try {
    settings = {
      ...settings,
      ...JSON.parse(
        localStorage.getItem("novacalc-settings") || "{}"
      )
    };
  } catch {}

  setTheme(settings.theme);
  applySettings();
}

// UNIT CONVERTER
function unitOptions(category) {
  const options = {
    length: {
      Meter: 1,
      Kilometer: 1000,
      Centimeter: .01,
      Millimeter: .001,
      Mile: 1609.344,
      Yard: .9144,
      Foot: .3048,
      Inch: .0254
    },

    weight: {
      Kilogram: 1,
      Gram: .001,
      Milligram: .000001,
      Pound: .45359237,
      Ounce: .028349523125,
      Tonne: 1000
    },

    temperature: {
      Celsius: "C",
      Fahrenheit: "F",
      Kelvin: "K"
    }
  };

  return options[category];
}

function fillUnitSelects() {
  const category = $("unitCategory").value;
  const opts = unitOptions(category);

  $("unitFrom").innerHTML = "";
  $("unitTo").innerHTML = "";

  Object.keys(opts).forEach((name) => {
    for (const id of ["unitFrom", "unitTo"]) {
      const option = document.createElement("option");

      option.value = name;
      option.textContent = name;

      $(id).append(option);
    }
  });

  if (category === "length") {
    $("unitTo").value = "Kilometer";
  }

  if (category === "weight") {
    $("unitTo").value = "Gram";
  }

  if (category === "temperature") {
    $("unitTo").value = "Fahrenheit";
  }

  convertUnit();
}

function convertUnit() {
  const category = $("unitCategory").value;
  const value = Number($("unitInput").value) || 0;

  const from = $("unitFrom").value;
  const to = $("unitTo").value;

  let result = value;

  if (category === "temperature") {
    let c = value;

    if (from === "Fahrenheit") {
      c = (value - 32) * 5 / 9;
    }

    if (from === "Kelvin") {
      c = value - 273.15;
    }

    result = c;

    if (to === "Fahrenheit") {
      result = c * 9 / 5 + 32;
    }

    if (to === "Kelvin") {
      result = c + 273.15;
    }

  } else {
    const opts = unitOptions(category);
    result = value * opts[from] / opts[to];
  }

  $("unitResult").textContent =
    Number(result.toFixed(6)).toString() + " " + to;
}

// PERCENTAGE CALCULATOR
function updatePercent() {
  const rate = Number($("percentRate").value) || 0;
  const amount = Number($("percentAmount").value) || 0;

  $("percentResult").textContent =
    formatNumber(amount * rate / 100);
}

// GST CALCULATOR
function updateGST() {
  const amount = Number($("gstAmount").value) || 0;
  const rate = Number($("gstRate").value) || 0;

  const gst = amount * rate / 100;

  $("gstValue").textContent = formatNumber(gst);
  $("gstTotal").textContent = formatNumber(amount + gst);
}

// LIVE CURRENCY CONVERTER
async function convertCurrency() {
  const amount = Number($("currencyAmount").value);

  const from = $("currencyFrom").value;
  const to = $("currencyTo").value;

  const status = $("currencyStatus");
  const out = $("currencyResult");

  if (!(amount >= 0)) {
    status.textContent = "Enter a valid amount.";
    return;
  }

  out.textContent = "…";
  status.textContent = "Fetching latest available rate…";

  try {
    const response = await fetch(
      `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`
    );

    if (!response.ok) {
      throw Error("Network request failed");
    }

    const data = await response.json();

    if (
      data.result !== "success" ||
      !data.rates ||
      !data.rates[to]
    ) {
      throw Error("Rate unavailable");
    }

    const converted = amount * data.rates[to];

    out.textContent =
      new Intl.NumberFormat(undefined, {
        maximumFractionDigits: 4
      }).format(converted) + " " + to;

    status.textContent =
      `1 ${from} = ${data.rates[to]} ${to} · Updated ${data.time_last_update_utc || "recently"}`;

  } catch {
    out.textContent = "Unavailable";

    status.textContent =
      "Could not load rates. Check your internet connection and try again.";
  }
}

// CALCULATOR KEYPAD EVENTS
$("keypad").addEventListener("click", (e) => {
  const btn = e.target.closest("button");

  if (!btn) return;

  playTone();

  btn.classList.add("pressed");

  setTimeout(() => {
    btn.classList.remove("pressed");
  }, 120);

  const action = btn.dataset.action;
  const value = btn.dataset.insert;

  if (action === "clear") {
    clearAll();
  } else if (action === "backspace") {
    backspace();
  } else if (action === "sign") {
    toggleSign();
  } else if (action === "equals") {
    calculate();
  } else if (value) {
    insert(value);
  }
});

// OTHER INSERT BUTTONS
document.querySelectorAll("[data-insert]").forEach((btn) => {
  if (btn.closest("#keypad")) return;

  btn.addEventListener("click", () => {
    insert(btn.dataset.insert);
  });
});

// MEMORY BUTTON EVENTS
document.querySelectorAll("[data-memory]").forEach((btn) => {
  btn.addEventListener("click", () => {
    playTone();
    memoryAction(btn.dataset.memory);
  });
});

// ANGLE MODE
$("angleBtn").addEventListener("click", () => {
  settings.radians = !settings.radians;
  applySettings();
  saveSettings();
});

// THEME BUTTON
$("themeBtn").addEventListener("click", () => {
  setTheme(
    settings.theme === "dark" ? "light" : "dark"
  );
});

// SETTINGS BUTTON
$("settingsBtn").addEventListener("click", () => {
  openModal("settingsModal");
});

// CLEAR HISTORY
$("clearHistoryBtn").addEventListener("click", () => {
  history = [];
  saveHistory();
  renderHistory();
});

// COPY RESULT
$("copyBtn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(
      resultEl.textContent
    );

    $("copyBtn").textContent = "COPIED";

    setTimeout(() => {
      $("copyBtn").textContent = "COPY";
    }, 1000);

  } catch {
    $("copyBtn").textContent = "FAILED";
  }
});

// OPEN TOOL WINDOWS
document.querySelectorAll("[data-open]").forEach((btn) => {
  btn.addEventListener("click", () => {
    openModal(btn.dataset.open);
  });
});

// CLOSE TOOL WINDOWS
document.querySelectorAll("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    closeModal(btn.closest(".modal-backdrop"));
  });
});

document.querySelectorAll(".modal-backdrop").forEach((modal) => {
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeModal(modal);
    }
  });
});

// KEYBOARD SUPPORT
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".modal-backdrop")
      .forEach(closeModal);
  }

  if (e.target.matches("input,select")) return;

  if (/^[0-9.]$/.test(e.key)) {
    insert(e.key);
  } else if (e.key === "+") {
    insert("+");
  } else if (e.key === "-") {
    insert("−");
  } else if (e.key === "*") {
    insert("×");
  } else if (e.key === "/") {
    e.preventDefault();
    insert("÷");
  } else if (e.key === "Enter" || e.key === "=") {
    e.preventDefault();
    calculate();
  } else if (e.key === "Backspace") {
    backspace();
  } else if (e.key === "Escape") {
    clearAll();
  }
});

// UNIT CONVERTER EVENTS
$("unitCategory").addEventListener("change", fillUnitSelects);

["unitFrom", "unitTo", "unitInput"].forEach((id) => {
  $(id).addEventListener("input", convertUnit);
});

// PERCENTAGE EVENTS
["percentRate", "percentAmount"].forEach((id) => {
  $(id).addEventListener("input", updatePercent);
});

// GST EVENTS
["gstAmount", "gstRate"].forEach((id) => {
  $(id).addEventListener("input", updateGST);
});

// PERCENTAGE / GST TABS
document.querySelectorAll("[data-percent-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("[data-percent-tab]")
      .forEach((t) => {
        t.classList.toggle("active", t === tab);
      });

    $("percentFields").classList.toggle(
      "hidden",
      tab.dataset.percentTab !== "percent"
    );

    $("gstFields").classList.toggle(
      "hidden",
      tab.dataset.percentTab !== "gst"
    );
  });
});

// CURRENCY EVENT
$("convertCurrencyBtn").addEventListener(
  "click",
  convertCurrency
);

// ACCENT COLOR SETTING
$("accentSelect").addEventListener("change", (e) => {
  settings.accent = e.target.value;
  applySettings();
  saveSettings();
});

// NUMBER PRECISION SETTING
$("precisionSelect").addEventListener("change", (e) => {
  settings.precision = Number(e.target.value);
  applySettings();
  saveSettings();
});

// SOUND SETTING
$("soundToggle").addEventListener("change", (e) => {
  settings.sound = e.target.checked;
  saveSettings();
});

// ANIMATION SETTING
$("animationToggle").addEventListener("change", (e) => {
  settings.animations = e.target.checked;
  applySettings();
  saveSettings();
});

// DEGREE / RADIAN SETTING
$("radianToggle").addEventListener("change", (e) => {
  settings.radians = e.target.checked;
  applySettings();
  saveSettings();
});

// RESET SETTINGS
$("resetSettingsBtn").addEventListener("click", () => {
  settings = {
    theme: "dark",
    accent: "violet",
    precision: 4,
    sound: true,
    animations: true,
    radians: false
  };

  saveSettings();
  loadSettings();
});

// INITIALIZE APP
loadHistory();
loadSettings();
fillUnitSelects();
updatePercent();
updateGST();
updateMemoryUI();
updateDisplay();
