/* ============================================================
 * app.js —— 交互逻辑、计分、雷达图、结果卡、数据提交
 * ============================================================ */
(function () {
  "use strict";

  var CFG   = window.QUIZ_CONFIG || {};
  var PAIRS = window.PAIRS || [];
  var ITEMS = window.ORDERED_ITEMS || [];

  var SIN_KEYS = PAIRS.map(function (p) { return p.sin.key; });
  var VIR_KEYS = PAIRS.map(function (p) { return p.virtue.key; });
  var ALL_KEYS = SIN_KEYS.concat(VIR_KEYS);

  var PER_PAGE = 7;
  var TOTAL_PAGES = Math.ceil(ITEMS.length / PER_PAGE);

  var FINGERS = [
    ["L1", "左手 · 拇指"], ["L2", "左手 · 食指"], ["L3", "左手 · 中指"],
    ["L4", "左手 · 无名指"], ["L5", "左手 · 小指"],
    ["R1", "右手 · 拇指"], ["R2", "右手 · 食指"], ["R3", "右手 · 中指"],
    ["R4", "右手 · 无名指"], ["R5", "右手 · 小指"]
  ];
  var FP_TYPES = [["A", "弓形"], ["L", "箕形"], ["W", "斗形"], ["U", "看不清"]];
  var FP_LABEL = { A: "弓形纹", L: "箕形纹", W: "斗形纹", U: "不确定" };

  var state = {
    page: 0,
    demo: { sex: "", age: "", hand: "" },
    answers: {},
    fp: {},
    scores: {},
    topSin: "",
    topVirtue: "",
    startedAt: 0,
    lastRecord: null
  };

  /* ---------------- 小工具 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  function show(name) {
    $$(".screen").forEach(function (s) {
      s.classList.toggle("active", s.id === "screen-" + name);
    });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /* ---------------- 计分 ---------------- */
  function computeScores() {
    var acc = {};
    ALL_KEYS.forEach(function (k) { acc[k] = { sum: 0, n: 0 }; });
    ITEMS.forEach(function (it) {
      var raw = state.answers[it.id];
      if (raw == null) return;
      var v = it.reverse ? (6 - raw) : raw;
      acc[it.dim].sum += v;
      acc[it.dim].n += 1;
    });
    var scores = {};
    ALL_KEYS.forEach(function (k) {
      scores[k] = acc[k].n ? Math.round((acc[k].sum / acc[k].n) * 100) / 100 : 3;
    });
    return scores;
  }

  function pickMax(keys) {
    var best = keys[0], bv = -1;
    keys.forEach(function (k) {
      if (state.scores[k] > bv) { bv = state.scores[k]; best = k; }
    });
    return best;
  }

  /* ---------------- 雷达图 ---------------- */
  function radarSVG(sinVals, virVals) {
    var n = 7, cx = 200, cy = 178, R = 104;
    function ang(i) { return -Math.PI / 2 + i * 2 * Math.PI / n; }
    function pt(i, v) {
      var r = R * (v / 5);
      return [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))];
    }
    function pts(list) {
      return list.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
    }
    function ring(v) {
      return pts(Array.apply(null, { length: n }).map(function (_, i) { return pt(i, v); }));
    }
    function poly(vals) {
      return pts(vals.map(function (v, i) { return pt(i, v); }));
    }

    var s = '<svg viewBox="0 0 400 366" role="img" aria-label="罪与德雷达图">';
    for (var v = 1; v <= 5; v++) {
      s += '<polygon points="' + ring(v) + '" fill="none" stroke="rgba(217,178,106,' +
        (v === 5 ? 0.42 : 0.14) + ')" stroke-width="1"/>';
    }
    for (var i = 0; i < n; i++) {
      var a = pt(i, 5);
      s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + a[0].toFixed(1) + '" y2="' + a[1].toFixed(1) +
        '" stroke="rgba(217,178,106,.14)" stroke-width="1"/>';
      var lx = cx + (a[0] - cx) * 1.26;
      var ly = cy + (a[1] - cy) * 1.26;
      var anchor = Math.abs(lx - cx) < 14 ? "middle" : (lx > cx ? "start" : "end");
      var p = PAIRS[i];
      s += '<text x="' + lx.toFixed(1) + '" y="' + (ly + 4).toFixed(1) + '" text-anchor="' + anchor +
        '" class="radar-label">' + esc(p.sin.name) + "·" + esc(p.virtue.name) + "</text>";
    }
    s += '<polygon points="' + poly(sinVals) + '" fill="rgba(224,82,107,.20)" stroke="#e0526b" stroke-width="2" stroke-linejoin="round"/>';
    s += '<polygon points="' + poly(virVals) + '" fill="rgba(84,200,164,.17)" stroke="#54c8a4" stroke-width="2" stroke-linejoin="round"/>';
    sinVals.forEach(function (v, i) {
      var p = pt(i, v);
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2" fill="#e0526b"/>';
    });
    virVals.forEach(function (v, i) {
      var p = pt(i, v);
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2" fill="#54c8a4"/>';
    });
    s += "</svg>";
    return s;
  }

  /* ---------------- 皮纹类型判定 ---------------- */
  function countFp() {
    var c = { A: 0, L: 0, W: 0, U: 0 };
    FINGERS.forEach(function (f) {
      var t = state.fp[f[0]];
      if (c[t] != null) c[t] += 1;
    });
    return c;
  }

  function classifyPattern(c) {
    var sure = c.A + c.L + c.W;
    if (sure < 6) return window.PATTERN_INFO.blur;
    var max = Math.max(c.W, c.L, c.A);
    if (max === c.W && c.W >= 4) return window.PATTERN_INFO.whorl;
    if (max === c.L && c.L >= 5) return window.PATTERN_INFO.loop;
    if (max === c.A && c.A >= 2) return window.PATTERN_INFO.arch;
    if (c.W >= 6) return window.PATTERN_INFO.whorl;
    if (c.L >= 7) return window.PATTERN_INFO.loop;
    return window.PATTERN_INFO.mixed;
  }

  /* ---------------- 封面 / 基本信息 ---------------- */
  function bindCover() {
    $("#btn-start").addEventListener("click", function () {
      state.startedAt = Date.now();
      show("demo");
    });
  }

  function bindDemo() {
    $$(".seg").forEach(function (seg) {
      seg.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        $$("button", seg).forEach(function (x) { x.classList.toggle("on", x === b); });
        state.demo[seg.dataset.name] = b.dataset.v;
      });
    });

    $("#btn-demo-next").addEventListener("click", function () {
      var d = state.demo;
      if (!d.sex || !d.age || !d.hand) {
        toast("还有选项没选哦");
        return;
      }
      state.demo.nickname = ($("#nickname").value || "").trim().slice(0, 12);
      if (!state.startedAt) state.startedAt = Date.now();
      state.page = 0;
      renderQuiz();
      show("quiz");
    });
  }

  /* ---------------- 答题 ---------------- */
  function renderQuiz() {
    var slice = ITEMS.slice(state.page * PER_PAGE, (state.page + 1) * PER_PAGE);
    var list = $("#quiz-list");

    list.innerHTML = slice.map(function (it, i) {
      var abs = state.page * PER_PAGE + i + 1;
      var cur = state.answers[it.id];
      var opts = [1, 2, 3, 4, 5].map(function (v) {
        return '<button type="button" class="opt' + (cur === v ? " on" : "") + '" data-v="' + v +
          '" role="radio" aria-checked="' + (cur === v) + '">' + v + "</button>";
      }).join("");
      return '<div class="q" data-id="' + it.id + '">' +
        '<div class="q-h"><span class="q-num">' + pad2(abs) + '</span>' +
        '<span class="q-text">' + esc(it.text) + "</span></div>" +
        '<div class="opts" role="radiogroup">' + opts + "</div>" +
        '<div class="opts-label"><span>这就不是我！</span><span>天呐，这就是我！</span></div>' +
        "</div>";
    }).join("");

    $$(".q", list).forEach(function (q) {
      q.addEventListener("click", function (e) {
        var b = e.target.closest(".opt");
        if (!b) return;
        state.answers[q.dataset.id] = Number(b.dataset.v);
        $$(".opt", q).forEach(function (o) {
          o.classList.toggle("on", o === b);
          o.setAttribute("aria-checked", o === b ? "true" : "false");
        });
        updateProgress();
      });
    });

    $("#quiz-step").textContent = "第 " + (state.page + 1) + " / " + TOTAL_PAGES + " 页";
    $("#btn-quiz-prev").disabled = state.page === 0;
    $("#btn-quiz-next").textContent = state.page === TOTAL_PAGES - 1 ? "看看结果" : "下一页";
    updateProgress();
  }

  function updateProgress() {
    var done = ITEMS.filter(function (it) { return state.answers[it.id] != null; }).length;
    var total = ITEMS.length;
    $("#quiz-fill").style.width = (done / total * 100).toFixed(1) + "%";
    $("#quiz-count").textContent = done + " / " + total;

    var slice = ITEMS.slice(state.page * PER_PAGE, (state.page + 1) * PER_PAGE);
    var allDone = slice.every(function (it) { return state.answers[it.id] != null; });
    $("#btn-quiz-next").disabled = !allDone;
  }

  function bindQuizNav() {
    $("#btn-quiz-prev").addEventListener("click", function () {
      if (state.page > 0) {
        state.page -= 1;
        renderQuiz();
        window.scrollTo({ top: 0 });
      }
    });
    $("#btn-quiz-next").addEventListener("click", function () {
      if (state.page < TOTAL_PAGES - 1) {
        state.page += 1;
        renderQuiz();
        window.scrollTo({ top: 0 });
      } else {
        goResult();
      }
    });
  }

  /* ---------------- 结果 ---------------- */
  function goResult() {
    state.scores = computeScores();
    state.topSin = pickMax(SIN_KEYS);
    state.topVirtue = pickMax(VIR_KEYS);

    var sinVals = SIN_KEYS.map(function (k) { return state.scores[k]; });
    var virVals = VIR_KEYS.map(function (k) { return state.scores[k]; });
    $("#result-radar").innerHTML = radarSVG(sinVals, virVals);

    var sinName = window.DIMS[state.topSin].name;
    var virName = window.DIMS[state.topVirtue].name;

    var combo = "很少有人在七个维度上是均匀的：你的「" + sinName + "」和「" + virName +
      "」都排在队伍最前面。这不是自相矛盾——人本来就是「想要」和「应该」同时活着的生物，" +
      "你只是比别人更清楚这两种力各自的分量。";

    $("#result-verdict").innerHTML =
      '<div class="verdict-text">' +
        '<div class="vt"><span class="vt-label sin">主罪 · ' + esc(sinName) + "</span>" +
          "<p>" + esc(window.SIN_LINE[state.topSin]) + "</p></div>" +
        '<div class="vt"><span class="vt-label virtue">主德 · ' + esc(virName) + "</span>" +
          "<p>" + esc(window.VIRTUE_LINE[state.topVirtue]) + "</p></div>" +
        '<div class="vt"><span class="vt-label gold">综合判词</span>' +
          "<p>" + esc(combo) + "</p></div>" +
        '<p class="fineprint" style="margin-top:16px">数值为 1–5 分的维度均值，不是道德评判，也不代表「你有多坏」。</p>' +
      "</div>";

    $("#result-bars").innerHTML = PAIRS.map(function (p) {
      return dimBlock(p.sin.key) + dimBlock(p.virtue.key);
    }).join("");

    show("result");
  }

  function dimBlock(key) {
    var d = window.DIMS[key];
    var v = state.scores[key];
    var pct = Math.round(v / 5 * 100);
    var level = v >= 3.5 ? "high" : (v >= 2.5 ? "mid" : "low");
    var levelName = { high: "偏高", mid: "中等", low: "偏低" }[level];
    var texts = window.DIM_ANALYSIS[key] || {};
    return '<div class="dim">' +
      '<div class="dim-head"><span class="dim-name">' + d.emoji + " " + esc(d.name) + "</span>" +
        '<span class="dim-score ' + d.type + '">' + v.toFixed(1) +
          '<em class="dim-level">' + levelName + "</em></span></div>" +
      '<div class="dim-track"><i class="' + d.type + '" style="width:' + pct + '%"></i></div>' +
      '<p class="dim-text">' + esc(texts[level] || "") + "</p>" +
      "</div>";
  }

  /* ---------------- 皮纹录入 ---------------- */
  function renderFp() {
    var grid = $("#fp-grid");
    grid.innerHTML = FINGERS.map(function (f) {
      var key = f[0], label = f[1];
      var cur = state.fp[key];
      var opts = FP_TYPES.map(function (t) {
        return '<button type="button" class="fp-opt' + (cur === t[0] ? " on" : "") +
          '" data-v="' + t[0] + '">' + t[1] + "</button>";
      }).join("");
      return '<div class="fp-row" data-key="' + key + '">' +
        '<span class="fp-name">' + esc(label) + "</span>" +
        '<div class="fp-opts">' + opts + "</div>" +
        "</div>";
    }).join("");
  }

  function bindFp() {
    $("#fp-grid").addEventListener("click", function (e) {
      var b = e.target.closest(".fp-opt");
      if (!b) return;
      var row = b.closest(".fp-row");
      state.fp[row.dataset.key] = b.dataset.v;
      $$(".fp-opt", row).forEach(function (o) { o.classList.toggle("on", o === b); });
    });

    $("#btn-to-fp").addEventListener("click", function () {
      renderFp();
      show("fp");
    });
    $("#btn-fp-back").addEventListener("click", function () { show("result"); });
    $("#btn-fp-submit").addEventListener("click", submitAll);

    $("#btn-tutorial").addEventListener("click", openTutorial);
  }

  function openTutorial() {
    var body = $("#modal-body");
    body.innerHTML =
      "<h3>30 秒学会看自己的指纹</h3>" +
      "<div class='fp-demo'>" +
        fpFigure("arch", "a. 弓形纹", "像一道拱，纹线从一边走向另一边，中间没有回旋，通常看不到三叉点。") +
        fpFigure("loop", "b. 箕形纹", "纹线从一侧进来、绕个弯又回到同一侧出去，像簸箕，开口处有 1 个三叉点。") +
        fpFigure("whorl", "c. 斗形纹", "纹线一圈圈围成中心，像漩涡，通常左右各 1 个三叉点。") +
      "</div>" +
      "<ol>" +
        "<li>手机手电筒<b>从侧面斜照</b>指腹；或者把手指贴近窗户、灯下。</li>" +
        "<li>先看<b>中心</b>：指腹正中央的花纹长什么样。</li>" +
        "<li>再找<b>三叉点</b>：三条纹线交汇成 Y 字的地方，有几个、在哪边。</li>" +
      "</ol>" +
      "<ul>" +
        "<li><b>弓形</b>：中心既没有圆圈、也没有回头弯，只有一道道<b>拱起来</b>的线——选弓形。</li>" +
        "<li><b>箕形</b>：中心像水流，<b>向一侧弯回来</b>并留下一个开口——选箕形。</li>" +
        "<li><b>斗形</b>：中心是<b>闭合的圆圈 / 螺旋 / 双圈</b>——选斗形。</li>" +
      "</ul>" +
      "<p class='fineprint' style='text-align:left'>实在看不清就选「看不清」，统计时我们会单独处理，不影响提交。</p>" +
      "<button class='btn btn-primary' id='btn-modal-ok'>知道了</button>";

    $("#modal").hidden = false;
    $("#btn-modal-ok").addEventListener("click", closeModal);
  }

  function fpFigure(file, title, desc) {
    return "<figure><img src='assets/fp-" + file + ".png' alt='" + title + "示例图'>" +
      "<figcaption><b>" + title + "</b><br>" + desc + "</figcaption></figure>";
  }

  function closeModal() { $("#modal").hidden = true; }

  function bindModal() {
    $("#btn-modal-close").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", function (e) {
      if (e.target === this) closeModal();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });
  }

  /* ---------------- 提交 ---------------- */
  function buildRecord() {
    var fpCounts = countFp();
    var pattern = classifyPattern(fpCounts);
    var vals = Object.keys(state.answers).map(function (k) { return state.answers[k]; });
    var straight = vals.length > 0 && vals.every(function (v) { return v === vals[0]; });

    return {
      id: "sf_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      ts: new Date().toISOString(),
      nickname: state.demo.nickname || "",
      sex: state.demo.sex,
      age: state.demo.age,
      hand: state.demo.hand,
      answers: state.answers,
      scores: state.scores,
      topSin: state.topSin,
      topVirtue: state.topVirtue,
      fp: state.fp,
      fpCounts: fpCounts,
      fpUnsure: fpCounts.U,
      patternType: pattern.key,
      patternName: pattern.name,
      durationSec: Math.round((Date.now() - state.startedAt) / 1000),
      straightLine: straight,
      ua: navigator.userAgent
    };
  }

  function saveLocal(rec) {
    try {
      var list = JSON.parse(localStorage.getItem("sf_records") || "[]");
      list.push(rec);
      localStorage.setItem("sf_records", JSON.stringify(list));
    } catch (e) { /* 隐私模式等，忽略 */ }
  }

  function readLocal() {
    try { return JSON.parse(localStorage.getItem("sf_records") || "[]"); }
    catch (e) { return []; }
  }

  function submitAll() {
    var missing = FINGERS.filter(function (f) { return !state.fp[f[0]]; });
    if (missing.length) {
      toast("还有 " + missing.length + " 根手指没有选择");
      return;
    }

    var rec = buildRecord();
    var btn = $("#btn-fp-submit");
    btn.disabled = true;
    btn.textContent = "提交中…";

    function done(ok, err) {
      state.lastRecord = rec;
      saveLocal(rec);
      renderDone(rec, ok, err);
      show("done");
      btn.disabled = false;
      btn.textContent = "提交鉴定";
    }

    if (!CFG.submitUrl) {
      done(true, "");
      return;
    }

    var opt = {
      method: CFG.submitMethod || "POST",
      headers: CFG.submitHeaders || { "Content-Type": "application/json" },
      body: JSON.stringify(CFG.submitWrap ? { id: rec.id, payload: rec } : rec)
    };
    fetch(CFG.submitUrl, opt)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        done(true, "");
      })
      .catch(function (e) { done(false, e.message || String(e)); });
  }

  function renderDone(rec, ok, err) {
    var info = window.PATTERN_INFO[rec.patternType] || window.PATTERN_INFO.mixed;
    var hand = window.HAND_INFO[rec.topSin] || { name: "无名之手", line: "" };
    var sinName = window.DIMS[rec.topSin].name;
    var virName = window.DIMS[rec.topVirtue].name;
    var handTitle = sinName + "/" + virName + "之手";
    var c = rec.fpCounts;

    $("#done-card").innerHTML =
      '<div class="hand-title">' + esc(handTitle) + "</div>" +
      '<div class="hand-sub">' + info.emoji + " " + esc(info.name) +
        " · 斗 " + c.W + " 箕 " + c.L + " 弓 " + c.A +
        (c.U ? " 看不清 " + c.U : "") + "</div>" +
      "<div class='verdict-text'>" +
        "<p>" + esc(info.line) + "</p>" +
        "<p>" + esc(hand.line) + "</p>" +
        "<p>「" + esc(sinName) + "」和「" + esc(virName) +
          "」同时长在这只手上：一个总想往前冲，一个总想往后退半步。你大概每天都在它们中间做裁判。</p>" +
      "</div>" +
      '<p class="fineprint" style="margin-top:16px">编号：' + esc(rec.id) + "<br>" +
        (ok ? "数据已记录，感谢参与。" : "网络提交失败（" + esc(err) + "），已暂存在本机，可稍后重试或联系研究者。") +
      "</p>";
  }

  /* ---------------- 结果卡（canvas 导出 PNG） ---------------- */
  function roundedRect(g, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function hLine(g, x1, y, x2) {
    g.strokeStyle = "rgba(217,178,106,.22)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x1, y);
    g.lineTo(x2, y);
    g.stroke();
  }

  function wrapText(g, text, x, y, maxWidth, lineHeight) {
    var line = "";
    for (var i = 0; i < text.length; i++) {
      var test = line + text[i];
      if (g.measureText(test).width > maxWidth && line) {
        g.fillText(line, x, y);
        line = text[i];
        y += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) g.fillText(line, x, y);
  }

  function drawCard(rec) {
    var W = 900, H = 1420;
    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var g = cv.getContext("2d");

    var bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0b0912");
    bg.addColorStop(0.5, "#151024");
    bg.addColorStop(1, "#0b0912");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    g.fillStyle = "rgba(255,255,255,.05)";
    for (var i = 0; i < 140; i++) {
      var sx = (i * 137.3) % W, sy = (i * 293.7) % H;
      g.beginPath();
      g.arc(sx, sy, (i % 3) * 0.6 + 0.5, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = "rgba(217,178,106,.45)";
    g.lineWidth = 3;
    g.strokeRect(26, 26, W - 52, H - 52);
    g.strokeStyle = "rgba(217,178,106,.14)";
    g.lineWidth = 1;
    g.strokeRect(34, 34, W - 68, H - 68);

    g.textAlign = "center";
    g.fillStyle = "#d9b26a";
    g.font = 'bold 50px "Songti SC","Noto Serif SC",serif';
    g.fillText("灵 魂 鉴 定 报 告", W / 2, 130);
    g.fillStyle = "rgba(155,148,168,.9)";
    g.font = "19px sans-serif";
    g.fillText("SOUL FINGERPRINT REPORT", W / 2, 168);

    g.textAlign = "left";
    g.fillStyle = "#efe9dd";
    g.font = '28px "Songti SC",serif';
    g.fillText(rec.nickname || "无名氏", 70, 248);

    g.textAlign = "right";
    g.fillStyle = "rgba(155,148,168,.9)";
    g.font = "18px sans-serif";
    g.fillText(new Date(rec.ts).toLocaleDateString("zh-CN"), W - 70, 248);
    g.textAlign = "left";

    hLine(g, 70, 282, W - 70);

    g.fillStyle = "#f2dcaa";
    g.font = "bold 22px sans-serif";
    g.fillText("七宗罪 × 七美德", 70, 332);

    var y0 = 376, rowH = 96;
    PAIRS.forEach(function (p, idx) {
      var y = y0 + idx * rowH;
      var s = rec.scores[p.sin.key] || 0;
      var v = rec.scores[p.virtue.key] || 0;

      g.fillStyle = "rgba(239,233,221,.92)";
      g.font = "20px sans-serif";
      g.fillText(p.sin.name + " / " + p.virtue.name, 70, y + 6);

      g.fillStyle = "rgba(255,255,255,.07)";
      roundedRect(g, 70, y + 18, 640, 13, 6.5);
      g.fill();

      g.save();
      g.fillStyle = "#e0526b";
      roundedRect(g, 70, y + 18, Math.max(14, 640 * (s / 5)), 13, 6.5);
      g.fill();
      g.fillStyle = "#54c8a4";
      roundedRect(g, 70, y + 40, Math.max(14, 640 * (v / 5)), 13, 6.5);
      g.fill();
      g.restore();

      g.fillStyle = "rgba(155,148,168,.95)";
      g.font = "15px sans-serif";
      g.fillText(s.toFixed(1), 726, y + 31);
      g.fillText(v.toFixed(1), 726, y + 53);
    });

    var py = 1036;
    hLine(g, 70, py - 40, W - 70);

    g.fillStyle = "#f2dcaa";
    g.font = "bold 22px sans-serif";
    g.fillText("皮纹档案", 70, py);

    var info = window.PATTERN_INFO[rec.patternType] || window.PATTERN_INFO.mixed;
    var hand = window.HAND_INFO[rec.topSin] || { name: "无名之手", line: "" };
    var handTitle = window.DIMS[rec.topSin].name + "/" + window.DIMS[rec.topVirtue].name + "之手";
    g.fillStyle = "#d9b26a";
    g.font = 'bold 36px "Songti SC",serif';
    g.fillText(info.emoji + " " + info.name + " · " + handTitle, 70, py + 58);

    g.fillStyle = "rgba(155,148,168,.95)";
    g.font = "18px sans-serif";
    g.fillText("斗 " + rec.fpCounts.W + " · 箕 " + rec.fpCounts.L + " · 弓 " + rec.fpCounts.A +
      " · 看不清 " + rec.fpCounts.U, 70, py + 96);

    g.fillStyle = "rgba(220,213,200,.9)";
    g.font = "19px sans-serif";
    wrapText(g, hand.line, 70, py + 142, W - 140, 31);

    g.textAlign = "center";
    g.fillStyle = "rgba(155,148,168,.55)";
    g.font = "15px sans-serif";
    g.fillText("本报告由自评量表生成，仅供娱乐，不构成任何科学、医学或心理判断", W / 2, H - 86);
    g.fillText("SOUL SCAN · " + rec.id, W / 2, H - 54);

    return cv;
  }

  function bindDone() {
    $("#btn-save-card").addEventListener("click", function () {
      if (!state.lastRecord) { toast("还没有可保存的结果"); return; }
      var cv = drawCard(state.lastRecord);
      var a = document.createElement("a");
      a.href = cv.toDataURL("image/png");
      a.download = "soul-report-" + state.lastRecord.id + ".png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast("结果卡已生成，请查看下载");
    });

    $("#btn-restart").addEventListener("click", function () {
      state.page = 0;
      state.answers = {};
      state.fp = {};
      state.scores = {};
      state.lastRecord = null;
      state.startedAt = Date.now();
      show("cover");
    });
  }

  /* ---------------- 本地后台 ---------------- */
  function renderAdmin() {
    var list = readLocal();
    $("#admin-count").textContent = "共 " + list.length + " 条记录（本机浏览器）";
    if (!list.length) {
      $("#admin-table").innerHTML = "<p class='hint'>还没有记录。内测时跑一遍流程，数据会出现在这里。</p>";
      return;
    }
    var head = "<tr><th>时间</th><th>昵称</th><th>性别</th><th>主罪</th><th>主德</th><th>纹型</th><th>斗/箕/弓/?</th><th>时长</th></tr>";
    var rows = list.map(function (r) {
      var c = r.fpCounts || { A: 0, L: 0, W: 0, U: 0 };
      return "<tr>" +
        "<td>" + esc((r.ts || "").replace("T", " ").slice(0, 19)) + "</td>" +
        "<td>" + esc(r.nickname || "-") + "</td>" +
        "<td>" + esc(r.sex || "-") + "</td>" +
        "<td>" + esc((window.DIMS[r.topSin] || {}).name || "-") + "</td>" +
        "<td>" + esc((window.DIMS[r.topVirtue] || {}).name || "-") + "</td>" +
        "<td>" + esc(r.patternName || "-") + "</td>" +
        "<td>" + c.W + "/" + c.L + "/" + c.A + "/" + c.U + "</td>" +
        "<td>" + (r.durationSec || 0) + "s</td>" +
        "</tr>";
    }).join("");
    $("#admin-table").innerHTML = "<table>" + head + rows + "</table>";
  }

  function csvEscape(v) {
    var s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function bindAdmin() {
    $("#btn-csv").addEventListener("click", function () {
      var list = readLocal();
      if (!list.length) { toast("没有可导出的记录"); return; }
      var head = ["id", "ts", "nickname", "sex", "age", "hand",
        "topSin", "topVirtue", "patternType", "patternName", "W", "L", "A", "U",
        "durationSec", "straightLine"];
      ALL_KEYS.forEach(function (k) { head.push("score_" + k); });
      ITEMS.forEach(function (it) { head.push("q_" + it.id); });

      var lines = [head.join(",")];
      list.forEach(function (r) {
        var c = r.fpCounts || {};
        var row = [r.id, r.ts, r.nickname, r.sex, r.age, r.hand,
          r.topSin, r.topVirtue, r.patternType, r.patternName,
          c.W, c.L, c.A, c.U, r.durationSec, r.straightLine];
        ALL_KEYS.forEach(function (k) { row.push((r.scores || {})[k]); });
        ITEMS.forEach(function (it) { row.push((r.answers || {})[it.id]); });
        lines.push(row.map(csvEscape).join(","));
      });

      var blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "soul-fingerprint-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });

    $("#btn-clear").addEventListener("click", function () {
      if (confirm("确定清空本机所有记录？（已提交到服务器的不会受影响）")) {
        try { localStorage.removeItem("sf_records"); } catch (e) {}
        renderAdmin();
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    if (!ITEMS.length) {
      document.body.innerHTML =
        "<p style='padding:40px;color:#efe9dd;font-family:sans-serif'>题库加载失败：请确认 data.js 与 index.html 在同一目录。</p>";
      return;
    }
    bindCover();
    bindDemo();
    bindQuizNav();
    bindFp();
    bindDone();
    bindModal();
    bindAdmin();

    if (new URLSearchParams(location.search).get("admin") === "1") {
      renderAdmin();
      show("admin");
    }
  }

  /* 调试钩子：仅当页面显式设置 window.__SOUL_DEBUG__ 时暴露内部函数（自动化测试 / 排查用） */
  if (window.__SOUL_DEBUG__) {
    window.__SOUL_DEBUG__({
      state: state,
      computeScores: computeScores,
      radarSVG: radarSVG,
      classifyPattern: classifyPattern,
      countFp: countFp,
      FINGERS: FINGERS
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
