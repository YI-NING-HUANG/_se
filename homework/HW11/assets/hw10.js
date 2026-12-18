(function () {
  "use strict";

  var runBtn = document.getElementById("sim-run");
  if (!runBtn) return;

  var DEFAULTS = {
    "sim-arrival": 120,
    "sim-windows": 3,
    "sim-order-mean": 75,
    "sim-pickup-servers": 2,
    "sim-pickup-mean": 45,
    "sim-duration": 60,
    "sim-warmup": 5,
    "sim-seed": 42,
  };

  var UNITS = {
    "sim-arrival": " 人/時",
    "sim-windows": " 個",
    "sim-order-mean": " 秒",
    "sim-pickup-servers": " 個",
    "sim-pickup-mean": " 秒",
    "sim-duration": " 分鐘",
    "sim-warmup": " 分鐘",
    "sim-seed": "",
  };

  var els = {
    form: document.getElementById("hw10-sim-form"),
    reset: document.getElementById("sim-reset"),
    status: document.getElementById("sim-status"),
    cli: document.getElementById("sim-cli"),
    canvas: document.getElementById("sim-canvas"),
    hover: document.getElementById("sim-hover"),
    play: document.getElementById("sim-play"),
    speed: document.getElementById("sim-speed"),
    scrub: document.getElementById("sim-scrub"),
    timeLabel: document.getElementById("sim-time-label"),
    extra: document.getElementById("sim-extra"),
    compareBtn: document.getElementById("sim-compare-run"),
    compareChart: document.getElementById("sim-compare-chart"),
    compareNote: document.getElementById("sim-compare-note"),
    compareStatus: document.getElementById("sim-compare-status"),
    optForm: document.getElementById("sim-optimize-form"),
    optPlan: document.getElementById("opt-plan"),
    optTable: document.getElementById("opt-table"),
    optStatus: document.getElementById("opt-status"),
  };

  var state = {
    result: null,
    time: 0,
    playing: false,
    raf: 0,
    lastFrame: 0,
    rows: [],
    durationS: 3600,
    hoverRow: -1,
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function setStatus(node, text, kind) {
    if (!node) return;
    node.textContent = text;
    node.className = "status-dot" + (kind ? " is-" + kind : "");
  }

  function input(id) {
    return document.getElementById(id);
  }

  function num(id) {
    return Number(input(id).value);
  }

  function refreshOutputs() {
    Object.keys(UNITS).forEach(function (id) {
      var node = input(id);
      var out = document.querySelector('output[for="' + id + '"]');
      if (node && out) out.textContent = node.value + UNITS[id];
    });
    var payload = collectConfig();
    if (els.cli) {
      els.cli.textContent =
        "cafeteria-sim run" +
        " --arrival-rate " + payload.arrival_rate_per_hour +
        " --duration " + payload.duration_minutes +
        " --warmup " + payload.warmup_minutes +
        " --order-windows " + payload.order_windows +
        " --order-mean " + payload.order_mean_s +
        " --pickup-servers " + payload.pickup_servers +
        " --pickup-mean " + payload.pickup_mean_s +
        " --seed " + payload.seed +
        " --json";
    }
  }

  function collectConfig() {
    return {
      arrival_rate_per_hour: num("sim-arrival"),
      order_windows: Math.round(num("sim-windows")),
      order_mean_s: num("sim-order-mean"),
      pickup_servers: Math.round(num("sim-pickup-servers")),
      pickup_mean_s: num("sim-pickup-mean"),
      duration_minutes: num("sim-duration"),
      warmup_minutes: num("sim-warmup"),
      seed: Math.max(0, Math.round(num("sim-seed"))),
    };
  }

  function fmtSec(value, digits) {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    var n = Number(value);
    return n.toFixed(digits == null ? 1 : digits) + " s";
  }

  function fmtPct(value) {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    return (Number(value) * 100).toFixed(1) + "%";
  }

  function metricCards() {
    return Array.prototype.slice.call(document.querySelectorAll("[data-metric]"));
  }

  function renderMetrics(metrics) {
    var formatters = {
      total_wait_mean_s: function (v) { return fmtSec(v); },
      total_wait_p95_s: function (v) { return fmtSec(v); },
      completion_rate: function (v) { return fmtPct(v); },
      throughput_per_hour: function (v) { return Number(v).toFixed(1) + " 人/時"; },
      order_utilization: function (v) { return fmtPct(v); },
      pickup_utilization: function (v) { return fmtPct(v); },
    };
    metricCards().forEach(function (card) {
      var key = card.getAttribute("data-metric");
      var strong = card.querySelector("strong");
      if (!strong || !formatters[key]) return;
      var value = metrics[key];
      strong.textContent = value == null ? "—" : formatters[key](value);
    });
    if (els.extra) {
      var items = [
        ["arrivals", "抵達", function (v) { return v; }],
        ["served", "完成", function (v) { return v; }],
        ["abandoned", "放棄", function (v) { return v; }],
        ["avg_order_queue", "平均點餐佇列", function (v) { return Number(v).toFixed(2); }],
        ["max_order_queue", "最大點餐佇列", function (v) { return v; }],
        ["avg_pickup_queue", "平均取餐佇列", function (v) { return Number(v).toFixed(2); }],
        ["max_pickup_queue", "最大取餐佇列", function (v) { return v; }],
        ["order_wait_mean_s", "點餐等待平均", function (v) { return fmtSec(v); }],
        ["pickup_wait_mean_s", "取餐等待平均", function (v) { return fmtSec(v); }],
        ["system_time_mean_s", "系統停留平均", function (v) { return fmtSec(v); }],
      ];
      els.extra.innerHTML = items
        .map(function (item) {
          var value = metrics[item[0]];
          return "<span>" + item[1] + "：<b>" + (value == null ? "—" : item[2](value)) + "</b></span>";
        })
        .join("");
    }
  }

  /* ---------- Canvas playback ---------- */

  function cssColor(name, fallback) {
    var value = getComputedStyle(document.documentElement).getPropertyValue(name);
    return (value && value.trim()) || fallback;
  }

  function visibleRows() {
    if (!state.result) return [];
    var customers = state.result.customers || [];
    var warmup = state.result.config.warmup_minutes * 60;
    var limit = state.result.config.duration_minutes * 60;
    return customers.filter(function (c) {
      return c.arrival_time < limit && c.departure_time != null;
    });
  }

  function resizeCanvas() {
    var canvas = els.canvas;
    if (!canvas) return;
    var cssWidth = canvas.parentElement.clientWidth - 16;
    cssWidth = Math.max(280, cssWidth);
    var rows = state.rows;
    var rowH = rows.length ? Math.max(3, Math.min(9, 360 / rows.length)) : 8;
    var cssHeight = Math.max(220, rows.length * rowH + 46);
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.height = cssHeight + "px";
    state.rowH = rowH;
    state.padTop = 22;
    state.padBottom = 24;
    state.padLeft = 40;
    state.padRight = 12;
    state.cssW = cssWidth;
    state.dpr = dpr;
  }

  function timeToX(t) {
    var usable = state.cssW - state.padLeft - state.padRight;
    return state.padLeft + (t / state.durationS) * usable;
  }

  function draw() {
    var canvas = els.canvas;
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var w = state.cssW;
    var h = canvas.height / state.dpr;
    var dpr = state.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!state.result) {
      ctx.fillStyle = cssColor("--muted", "#64748b");
      ctx.font = "13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("按下「執行模擬」後，這裡會顯示顧客在時間軸上的動線。", w / 2, h / 2);
      return;
    }

    var textColor = cssColor("--muted", "#64748b");
    var gridColor = cssColor("--line", "#e2e8f0");
    var accent = cssColor("--accent", "#0d9488");
    var rows = state.rows;
    var plotTop = state.padTop;
    var plotBottom = h - state.padBottom;
    var rowH = state.rowH;
    var warmup = state.result.config.warmup_minutes * 60;
    var t = state.time;

    ctx.font = "10px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    var tickCount = 6;
    for (var i = 0; i <= tickCount; i += 1) {
      var tickT = (state.durationS * i) / tickCount;
      var x = timeToX(tickT);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, plotTop - 4);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
      ctx.fillStyle = textColor;
      var mins = Math.round(tickT / 60);
      ctx.fillText(mins + " 分", x, plotBottom + 6);
    }

    if (warmup > 0) {
      var wx = timeToX(warmup);
      ctx.fillStyle = "rgba(100, 116, 139, 0.28)";
      ctx.fillRect(state.padLeft, plotTop - 4, Math.max(0, wx - state.padLeft), plotBottom - plotTop + 4);
      ctx.fillStyle = textColor;
      ctx.textAlign = "left";
      ctx.fillText("warm-up（不列入統計）", state.padLeft + 4, 6);
    }

    var colors = {
      wait: "#f59e0b",
      order: "#3b82f6",
      pickup: "#8b5cf6",
      done: "#10b981",
    };

    rows.forEach(function (c, rowIndex) {
      var y = plotTop + rowIndex * rowH;
      var barH = Math.max(2, rowH - 1);
      if (c.arrival_time > t) return;

      function seg(start, end, color) {
        if (start == null || end == null) return;
        var s = Math.max(0, start);
        var e = Math.min(end, t, state.durationS);
        if (e <= s) return;
        var x1 = timeToX(s);
        var x2 = timeToX(e);
        ctx.fillStyle = color;
        ctx.fillRect(x1, y, Math.max(1, x2 - x1), barH);
      }

      seg(c.arrival_time, c.order_start, colors.wait);
      seg(c.order_start, c.order_end, colors.order);
      seg(c.order_end, c.pickup_start, colors.wait);
      seg(c.pickup_start, c.pickup_end, colors.pickup);

      if (c.departure_time != null && c.departure_time <= t) {
        var dx = timeToX(c.departure_time);
        ctx.fillStyle = colors.done;
        ctx.beginPath();
        ctx.arc(dx, y + barH / 2, Math.max(1.4, Math.min(3, barH / 2)), 0, Math.PI * 2);
        ctx.fill();
      }
    });

    if (state.hoverRow >= 0 && state.hoverRow < rows.length) {
      var hy = plotTop + state.hoverRow * rowH;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, hy - 0.5, w - 1, rowH + 1);
    }

    var cx = timeToX(Math.min(t, state.durationS));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, plotTop - 4);
    ctx.lineTo(cx, plotBottom);
    ctx.stroke();
  }

  function describeCustomer(c) {
    var mins = function (v) {
      return v == null ? "—" : (v / 60).toFixed(1) + " 分";
    };
    return (
      "#" + c.customer_id +
      " · 抵達 " + mins(c.arrival_time) +
      " · 窗口 " + (c.window == null ? "—" : c.window) +
      " · 點餐等待 " + (c.order_start == null ? "—" : fmtSec(c.order_start - c.arrival_time)) +
      " · 取餐等待 " + (c.pickup_start == null || c.order_end == null ? "—" : fmtSec(c.pickup_start - c.order_end)) +
      " · 離開 " + mins(c.departure_time) +
      (c.balked ? " · 放棄" : c.reneged_order || c.reneged_pickup ? " · 中途離開" : "")
    );
  }

  function setTime(t, fromScrub) {
    state.time = Math.max(0, Math.min(state.durationS, t));
    if (els.scrub && !fromScrub) els.scrub.value = String(state.time);
    if (els.timeLabel) {
      var mins = Math.floor(state.time / 60);
      var secs = Math.floor(state.time % 60);
      els.timeLabel.textContent = String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
    }
    draw();
  }

  function stopPlayback() {
    state.playing = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (els.play) els.play.textContent = "▶ 播放";
  }

  function tick(now) {
    if (!state.playing) return;
    var dt = Math.min(0.1, (now - state.lastFrame) / 1000);
    state.lastFrame = now;
    var speed = els.speed ? Number(els.speed.value) : 4;
    var next = state.time + dt * 60 * speed;
    if (next >= state.durationS) {
      setTime(state.durationS);
      stopPlayback();
      return;
    }
    setTime(next, false);
    state.raf = requestAnimationFrame(tick);
  }

  function togglePlayback() {
    if (!state.result) {
      window.hwToast("先執行一次模擬，才能播放顧客動線", "error");
      return;
    }
    if (state.playing) {
      stopPlayback();
      return;
    }
    if (state.time >= state.durationS) state.time = 0;
    state.playing = true;
    state.lastFrame = performance.now();
    if (els.play) els.play.textContent = "⏸ 暫停";
    state.raf = requestAnimationFrame(tick);
  }

  function setupResult(result) {
    stopPlayback();
    state.result = result;
    state.rows = visibleRows();
    state.durationS = result.config.duration_minutes * 60;
    if (els.scrub) {
      els.scrub.max = String(state.durationS);
      els.scrub.step = "10";
      els.scrub.value = String(state.durationS);
    }
    resizeCanvas();
    setTime(state.durationS);
  }

  if (els.canvas) {
    els.canvas.addEventListener("mousemove", function (event) {
      if (!state.rows.length) return;
      var rect = els.canvas.getBoundingClientRect();
      var y = event.clientY - rect.top;
      var rowIndex = Math.floor((y - state.padTop) / state.rowH);
      if (rowIndex < 0 || rowIndex >= state.rows.length) {
        rowIndex = -1;
      }
      if (rowIndex !== state.hoverRow) {
        state.hoverRow = rowIndex;
        draw();
      }
      if (els.hover) {
        els.hover.textContent = rowIndex === -1 ? "將滑鼠移到顧客的長條上可查看等待時間；每一列代表一位顧客。" : describeCustomer(state.rows[rowIndex]);
      }
    });
    els.canvas.addEventListener("mouseleave", function () {
      if (state.hoverRow !== -1) {
        state.hoverRow = -1;
        draw();
      }
    });
    els.canvas.addEventListener("click", function (event) {
      if (!state.rows.length) return;
      var rect = els.canvas.getBoundingClientRect();
      var y = event.clientY - rect.top;
      var rowIndex = Math.floor((y - state.padTop) / state.rowH);
      if (rowIndex < 0 || rowIndex >= state.rows.length) return;
      var c = state.rows[rowIndex];
      stopPlayback();
      setTime(Math.min(state.durationS, c.departure_time + 30));
      window.hwToast("跳到顧客 #" + c.customer_id + " 離開的時間");
    });
  }

  if (els.play) els.play.addEventListener("click", togglePlayback);
  if (els.scrub) {
    els.scrub.addEventListener("input", function () {
      stopPlayback();
      setTime(Number(els.scrub.value), true);
    });
  }

  if (window.ResizeObserver && els.canvas) {
    var ro = new ResizeObserver(function () {
      if (!state.result) return;
      resizeCanvas();
      draw();
    });
    ro.observe(els.canvas.parentElement);
  }
  if (window.MutationObserver) {
    new MutationObserver(function () {
      if (state.result) draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  /* ---------- API calls ---------- */

  async function postJson(url, payload) {
    var response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    var data = await response.json().catch(function () { return null; });
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && (data.error || data.message)) || "HTTP " + response.status);
    }
    return data;
  }

  els.form.addEventListener("input", refreshOutputs);
  els.form.addEventListener("change", refreshOutputs);
  els.form.addEventListener("submit", async function (event) {
    event.preventDefault();
    var payload = collectConfig();
    if (payload.warmup_minutes >= payload.duration_minutes) {
      window.hwToast("暖身時間必須小於模擬時間", "error");
      return;
    }
    setStatus(els.status, "模擬執行中…", "busy");
    runBtn.disabled = true;
    try {
      var data = await postJson("/api/hw10/run", payload);
      renderMetrics(data.metrics);
      setupResult(data);
      setStatus(els.status, "完成（耗時 " + data.duration_ms + " ms）", "ok");
      window.hwToast("模擬完成：" + data.customers.length + " 位顧客");
    } catch (error) {
      setStatus(els.status, "執行失敗", "err");
      window.hwToast(error.message, "error");
    } finally {
      runBtn.disabled = false;
    }
  });

  if (els.reset) {
    els.reset.addEventListener("click", function () {
      Object.keys(DEFAULTS).forEach(function (id) {
        input(id).value = String(DEFAULTS[id]);
      });
      refreshOutputs();
      window.hwToast("已還原預設參數");
    });
  }

  function compareBar(label, value, max, rowLabel) {
    var width = max > 0 ? Math.max(2, (value / max) * 100) : 0;
    return (
      '<div class="compare-row' + (rowLabel ? " is-current" : "") + '">' +
      '<span class="compare-label">' + esc(label) + "</span>" +
      '<div class="compare-bar-track"><div class="compare-bar" style="width:' + width.toFixed(1) + '%"></div></div>' +
      '<span class="compare-val">' + esc(value.toFixed(1)) + " s</span></div>"
    );
  }

  if (els.compareBtn) {
    els.compareBtn.addEventListener("click", async function () {
      var payload = collectConfig();
      payload.replications = 3;
      setStatus(els.compareStatus, "比較中…", "busy");
      els.compareBtn.disabled = true;
      try {
        var data = await postJson("/api/hw10/compare", payload);
        var scenarios = data.scenarios || [];
        var max = scenarios.reduce(function (m, s) {
          return Math.max(m, s.metrics.total_wait_mean_s || 0);
        }, 0);
        els.compareChart.innerHTML = scenarios
          .map(function (s) {
            var current = s.order_windows === payload.order_windows;
            return compareBar(s.order_windows + " 窗口", s.metrics.total_wait_mean_s || 0, max, current);
          })
          .join("");
        if (els.compareNote) {
          els.compareNote.textContent =
            "長條為平均總等待時間（3 次重現彙總，60 分鐘；越高越差）。目前表單設定為 " +
            payload.order_windows + " 個窗口，已用外框標示。";
        }
        setStatus(els.compareStatus, "完成", "ok");
      } catch (error) {
        if (els.compareNote) els.compareNote.textContent = "比較失敗：" + error.message;
        setStatus(els.compareStatus, "失敗", "err");
      } finally {
        els.compareBtn.disabled = false;
      }
    });
  }

  function fmtCost(value) {
    return "$" + Number(value).toLocaleString("en-US", { maximumFractionDigits: 0 });
  }

  function renderOptimize(data) {
    var best = data.best;
    if (best) {
      els.optPlan.hidden = false;
      els.optPlan.innerHTML =
        '<div class="plan-title">最佳方案：' + best.order_windows + " 個點餐窗口 + " +
        best.pickup_servers + " 個取餐台 · " + fmtCost(best.hourly_cost) + " / 小時</div>" +
        '<div class="plan-stats">' +
        "<span>平均總等待 <b>" + fmtSec(best.metrics.total_wait_mean_s) + "</b></span>" +
        "<span>P95 總等待 <b>" + fmtSec(best.metrics.total_wait_p95_s) + "</b></span>" +
        "<span>完成率 <b>" + fmtPct(best.metrics.completion_rate) + "</b></span>" +
        "<span>點餐窗口使用率 <b>" + fmtPct(best.metrics.order_utilization) + "</b></span>" +
        "<span>取餐台使用率 <b>" + fmtPct(best.metrics.pickup_utilization) + "</b></span>" +
        "</div>";
    } else {
      els.optPlan.hidden = false;
      els.optPlan.innerHTML =
        '<div class="plan-title">找不到同時滿足目標的方案</div>' +
        '<p class="hint" style="margin:0">目前的上限與等待目標組合下沒有可行方案；試著放寬平均或 P95 等待目標，或增加最大窗口數。</p>';
    }

    var candidates = (data.candidates || []).slice().sort(function (a, b) {
      if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
      if (a.hourly_cost !== b.hourly_cost) return a.hourly_cost - b.hourly_cost;
      return a.metrics.total_wait_mean_s - b.metrics.total_wait_mean_s;
    });
    var shown = candidates.slice(0, 6);
    if (!shown.length) {
      els.optTable.innerHTML = '<tr><td colspan="6" class="empty-row">沒有可顯示的方案。</td></tr>';
      return;
    }
    els.optTable.innerHTML = shown
      .map(function (c, i) {
        return (
          "<tr" + (best && best.order_windows === c.order_windows && best.pickup_servers === c.pickup_servers ? ' class="is-mine"' : "") + ">" +
          "<td>#" + (i + 1) + "</td>" +
          "<td>" + c.order_windows + " 窗 / " + c.pickup_servers + " 台</td>" +
          "<td class=\"num\">" + fmtCost(c.hourly_cost) + "</td>" +
          "<td class=\"num\">" + fmtSec(c.metrics.total_wait_mean_s) + "</td>" +
          "<td class=\"num\">" + fmtSec(c.metrics.total_wait_p95_s) + "</td>" +
          "<td>" + (c.feasible ? '<span class="badge ok">達標</span>' : '<span class="badge warn">未達標</span>') + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  if (els.optForm) {
    els.optForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var payload = collectConfig();
      var targetMean = input("opt-target-mean").value.trim();
      var targetP95 = input("opt-target-p95").value.trim();
      if (targetMean === "" && targetP95 === "") {
        window.hwToast("至少填寫一項等待目標（平均或 P95）", "error");
        return;
      }
      if (targetMean !== "") payload.target_mean_wait_s = Number(targetMean);
      if (targetP95 !== "") payload.target_p95_wait_s = Number(targetP95);
      payload.max_order_windows = Math.round(num("opt-max-windows"));
      payload.max_pickup_servers = Math.round(num("opt-max-servers"));
      payload.replications = Math.round(num("opt-reps"));
      setStatus(els.optStatus, "窮舉方案中…", "busy");
      els.optForm.querySelector("button[type=submit]").disabled = true;
      try {
        var data = await postJson("/api/hw10/optimize", payload);
        renderOptimize(data);
        setStatus(els.optStatus, "完成（評估 " + (data.candidates || []).length + " 個方案，耗時 " + data.duration_ms + " ms）", "ok");
      } catch (error) {
        setStatus(els.optStatus, "失敗", "err");
        window.hwToast(error.message, "error");
      } finally {
        els.optForm.querySelector("button[type=submit]").disabled = false;
      }
    });
  }

  refreshOutputs();
  resizeCanvas();
  draw();

  window.setTimeout(function () {
    if (els.form && els.form.requestSubmit) {
      els.form.requestSubmit();
    }
  }, 60);
})();
