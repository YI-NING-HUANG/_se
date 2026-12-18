(function () {
  "use strict";

  var diagram = document.getElementById("arch-diagram");
  if (!diagram) return;

  var els = {
    diagram: diagram,
    info: document.getElementById("arch-info"),
    request: document.getElementById("hw06-request"),
    status: document.getElementById("hw06-status"),
    out: document.getElementById("hw06-out"),
    notes: document.getElementById("hw06-notes"),
    noteContent: document.getElementById("hw06-note-content"),
    noteAuthor: document.getElementById("hw06-note-author"),
    fibN: document.getElementById("hw06-fib-n"),
    computeN: document.getElementById("hw06-compute-n"),
  };

  var NOTES_KEY = "hw11-hw06-notes";

  var NODES = {
    browser: {
      title: "Browser（前端）",
      desc: "單頁 HTML/CSS/JS 介面，所有請求都送往同一個入口 nginx :8080，因此前端不需要處理 CORS 或跨服務位址。",
      rows: [
        ["入口", "http://localhost:8080/"],
        ["角色", "顯示架構、健康狀態、留言板、Python 運算、Rust fib、服務清單"],
      ],
    },
    nginx: {
      title: "nginx（反向代理 + 入口）",
      desc: "整個系統唯一的對外入口，依路徑把請求轉給不同後端容器，並提供自己的健康檢查。",
      rows: [
        ["Port", "8080 → container 80"],
        ["/api/*", "→ backend-node:3000"],
        ["/python/*", "→ backend-python:5000（去掉 /python 前綴）"],
        ["/rust/*", "→ backend-rust:8000（去掉 /rust 前綴）"],
        ["/nginx-health", "由 nginx 直接回 200 OK"],
      ],
    },
    node: {
      title: "backend-node（Node.js + Express）",
      desc: "主 API 服務，負責 Postgres CRUD、服務狀態聚合，並透過 HTTP 呼叫 Python 與 Rust 健康檢查。",
      rows: [
        ["Port", "3000"],
        ["Endpoints", "GET /api/health、/api/status、/api/services、/api/notes、POST /api/notes、DELETE /api/notes/:id"],
        ["套件", "express、cors、pg、axios"],
      ],
    },
    python: {
      title: "backend-python（Flask）",
      desc: "運算服務：回傳 Python 版本資訊，並計算 factorial 與 fibonacci 做為跨語言呼叫示範。",
      rows: [
        ["Port", "5000"],
        ["Endpoints", "GET /api/health、/api/info、POST /api/compute"],
        ["輸入", '{ "n": 10 }，n 需介於 0–1000；factorial 上限 100（避免大整數爆炸）'],
      ],
    },
    rust: {
      title: "backend-rust（Axum）",
      desc: "高效能服務，提供 hello 與迭代版 fibonacci；n 會被限制在 90 以內，使用 wrapping_add 模擬 u64 溢位行為。",
      rows: [
        ["Port", "8000"],
        ["Endpoints", "GET /api/health、/api/hello、/api/fib?n=30"],
        ["輸入", "n 預設 20，最大 90"],
      ],
    },
    postgres: {
      title: "db（PostgreSQL）",
      desc: "持久化儲存：services 儲存服務清單、notes 儲存留言板資料，containers 啟動時以 init.sql 種下初始資料。",
      rows: [
        ["Port", "5432"],
        ["Tables", "services（id, name, language, description, port）、notes（id, content, author, created_at）"],
        ["帳密", "hw6user / hw6pass / db hw6db"],
      ],
    },
  };

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function selectNode(name) {
    var info = NODES[name];
    if (!info) return;
    els.diagram.querySelectorAll(".arch-node").forEach(function (node) {
      node.classList.toggle("is-active", node.getAttribute("data-node") === name);
    });
    els.info.innerHTML =
      "<h3>" + info.title + "</h3><p>" + info.desc + "</p>" +
      '<dl class="kv">' +
      info.rows
        .map(function (row) {
          return "<dt>" + row[0] + "</dt><dd>" + row[1] + "</dd>";
        })
        .join("") +
      "</dl>";
    pulseNode(name);
  }

  function pulseNode(name) {
    var node = els.diagram.querySelector('.arch-node[data-node="' + name + '"]');
    if (!node) return;
    node.classList.remove("is-pulse");
    void node.offsetWidth;
    node.classList.add("is-pulse");
    node.classList.add("is-active");
  }

  els.diagram.addEventListener("click", function (event) {
    var node = event.target.closest(".arch-node");
    if (node) selectNode(node.getAttribute("data-node"));
  });

  /* ---------- Notes store (localStorage) ---------- */

  function seedNotes() {
    var now = Date.now();
    return [
      { id: 1, content: "Hello from HW6 microservices!", author: "system", created_at: new Date(now - 60000).toISOString() },
      { id: 2, content: "試試新增一筆留言，資料會寫進 Postgres", author: "system", created_at: new Date(now).toISOString() },
    ];
  }

  function loadNotes() {
    try {
      var raw = localStorage.getItem(NOTES_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return seedNotes();
  }

  function saveNotes(notes) {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch (e) {}
  }

  var notes = loadNotes();

  function renderNotes() {
    if (!els.notes) return;
    if (!notes.length) {
      els.notes.innerHTML = '<p class="hint">目前沒有留言，新增一筆試試。</p>';
      return;
    }
    els.notes.innerHTML = notes
      .slice()
      .sort(function (a, b) {
        return b.id - a.id;
      })
      .map(function (note) {
        return (
          '<div class="note-item"><div><strong>' + esc(note.content) + "</strong><br>" +
          "<small>#" + note.id + " · " + esc(note.author) + " · " + esc(String(note.created_at).slice(0, 19).replace("T", " ")) +
          '</small></div><button type="button" data-delete-note="' + note.id + '" aria-label="刪除留言 ' + note.id + '">刪除</button></div>'
        );
      })
      .join("");
  }

  renderNotes();

  /* ---------- Simulated services ---------- */

  var SERVICES = [
    { id: 1, name: "nginx", language: "nginx", description: "Web server + reverse proxy, 統一入口 :8080", port: 80 },
    { id: 2, name: "backend-node", language: "Node.js", description: "主 API + Postgres CRUD + 聚合各服務狀態", port: 3000 },
    { id: 3, name: "backend-python", language: "Python", description: "Flask 運算服務: factorial / fibonacci", port: 5000 },
    { id: 4, name: "backend-rust", language: "Rust", description: "Axum 高效能服務: fib 計算", port: 8000 },
    { id: 5, name: "db", language: "PostgreSQL", description: "關聯式資料庫: services, notes", port: 5432 },
  ];

  function fibBigInt(n) {
    var a = 0n;
    var b = 1n;
    for (var i = 0; i < n; i += 1) {
      var t = (a + b) & 0xffffffffffffffffn;
      a = b;
      b = t;
    }
    return a;
  }

  function factorialBigInt(n) {
    var result = 1n;
    for (var i = 2; i <= n; i += 1) {
      result *= BigInt(i);
    }
    return result;
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function buildRequest(id) {
    var method = "GET";
    var path = "";
    var node = "nginx";
    var bodyText = null;
    var respond = null;

    if (id === "nginx-health") {
      path = "/nginx-health";
      node = "nginx";
      respond = function () {
        return { status: 200, contentType: "text/plain", body: "OK" };
      };
    } else if (id === "node-health") {
      path = "/api/health";
      node = "node";
      respond = function () {
        return { status: 200, body: { service: "node", status: "ok", time: nowIso() } };
      };
    } else if (id === "node-status") {
      path = "/api/status";
      node = "node";
      respond = function () {
        return {
          status: 200,
          body: {
            service: "node",
            status: "ok",
            time: nowIso(),
            dependencies: { postgres: "ok", python: "ok", rust: "ok" },
          },
        };
      };
    } else if (id === "services") {
      path = "/api/services";
      node = "postgres";
      respond = function () {
        return { status: 200, body: SERVICES };
      };
    } else if (id === "notes-list") {
      path = "/api/notes";
      node = "postgres";
      respond = function () {
        return { status: 200, body: notes.slice().sort(function (a, b) { return b.id - a.id; }) };
      };
    } else if (id === "notes-create") {
      method = "POST";
      path = "/api/notes";
      node = "node";
      var content = (els.noteContent.value || "").trim();
      var author = (els.noteAuthor.value || "").trim() || "web";
      bodyText = JSON.stringify({ content: content, author: author });
      respond = function () {
        if (!content) {
          return { status: 400, body: { error: "content required" } };
        }
        var nextId = notes.reduce(function (max, note) {
          return Math.max(max, note.id);
        }, 0) + 1;
        var record = { id: nextId, content: content, author: author, created_at: nowIso() };
        notes.push(record);
        saveNotes(notes);
        renderNotes();
        return { status: 201, body: record };
      };
    } else if (id === "python-compute") {
      method = "POST";
      path = "/python/api/compute";
      node = "python";
      var raw = els.computeN.value.trim();
      var n = Number(raw);
      bodyText = JSON.stringify({ n: raw === "" ? 10 : n });
      respond = function () {
        if (!Number.isInteger(n) || n < 0 || n > 1000) {
          return { status: 400, body: { error: "n must be 0..1000" } };
        }
        return {
          status: 200,
          body: {
            service: "python",
            n: n,
            factorial: factorialBigInt(Math.min(n, 100)).toString(),
            fibonacci: Number(fibBigInt(n)),
          },
        };
      };
    } else if (id === "rust-fib") {
      var rawFib = els.fibN.value.trim();
      var fibArg = rawFib === "" ? 20 : Number(rawFib);
      path = "/rust/api/fib?n=" + (Number.isFinite(fibArg) ? Math.max(0, Math.trunc(fibArg)) : 20);
      node = "rust";
      respond = function () {
        var arg = Math.min(Math.max(0, Math.trunc(fibArg) || 0), 90);
        var started = performance.now();
        var value = fibBigInt(arg);
        var ms = Math.max(0, performance.now() - started);
        return {
          status: 200,
          body: {
            service: "rust",
            n: arg,
            fibonacci: value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString(),
            time_ms: Math.round(ms * 1000) / 1000,
          },
        };
      };
    }

    return { method: method, path: path, node: node, bodyText: bodyText, respond: respond };
  }

  function methodClass(method) {
    if (method === "POST") return "method-badge is-post";
    if (method === "DELETE") return "method-badge is-delete";
    return "method-badge";
  }

  function setStatus(text, kind) {
    els.status.textContent = text;
    els.status.className = "status-dot" + (kind ? " is-" + kind : "");
  }

  async function runEndpoint(id) {
    var req = buildRequest(id);
    if (!req.respond) return;
    els.request.innerHTML =
      '<span class="' + methodClass(req.method) + '">' + req.method + "</span>" +
      "<code>" + esc(req.path) + "</code>" +
      '<span class="muted">經 nginx :8080 → ' + esc(req.node) + " 服務</span>";
    if (req.bodyText) {
      els.request.innerHTML += "<br><code>" + esc(req.bodyText) + "</code>";
    }
    setStatus("路由中…", "busy");
    pulseNode("nginx");
    pulseNode(req.node);
    els.out.textContent = "（請求送出中…）";
    await new Promise(function (resolve) {
      window.setTimeout(resolve, 180);
    });
    var result = req.respond();
    var body = result.body;
    var pretty = typeof body === "string" ? body : JSON.stringify(body, null, 2);
    els.out.textContent =
      "HTTP/1.1 " + result.status + " " + (result.status < 300 ? "OK" : result.status === 201 ? "Created" : result.status === 400 ? "Bad Request" : "Error") + "\n" +
      (result.contentType ? "Content-Type: " + result.contentType + "\n" : "Content-Type: application/json; charset=utf-8\n") +
      "\n" + pretty;
    setStatus("HTTP " + result.status, result.status < 400 ? "ok" : "err");
  }

  document.addEventListener("click", function (event) {
    var preset = event.target.closest("[data-hw06-endpoint]");
    if (preset) {
      runEndpoint(preset.getAttribute("data-hw06-endpoint"));
      return;
    }
    var del = event.target.closest("[data-delete-note]");
    if (del) {
      var noteId = Number(del.getAttribute("data-delete-note"));
      notes = notes.filter(function (note) {
        return note.id !== noteId;
      });
      saveNotes(notes);
      renderNotes();
      pulseNode("postgres");
      window.hwToast("已刪除留言 #" + noteId + "（模擬 DELETE /api/notes/" + noteId + "）");
      return;
    }
    var reset = event.target.closest("[data-notes-reset]");
    if (reset) {
      notes = seedNotes();
      saveNotes(notes);
      renderNotes();
      pulseNode("postgres");
      window.hwToast("留言板已還原為種子資料");
    }
  });

  selectNode("nginx");
})();
