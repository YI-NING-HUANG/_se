(function () {
  "use strict";

  var form = document.getElementById("hw01-form");
  if (!form) return;

  var els = {
    method: document.getElementById("h01-method"),
    url: document.getElementById("h01-url"),
    headers: document.getElementById("h01-headers"),
    mode: document.getElementById("h01-mode"),
    body: document.getElementById("h01-body"),
    include: document.getElementById("h01-include"),
    verbose: document.getElementById("h01-verbose"),
    follow: document.getElementById("h01-follow"),
    fail: document.getElementById("h01-fail"),
    save: document.getElementById("h01-save"),
    output: document.getElementById("h01-output"),
    command: document.getElementById("hw01-command"),
    runBtn: document.getElementById("hw01-run"),
    copyBtn: document.getElementById("hw01-copy"),
    status: document.getElementById("hw01-status"),
    exit: document.getElementById("hw01-exit"),
    ms: document.getElementById("hw01-ms"),
    file: document.getElementById("hw01-file"),
    stdout: document.getElementById("hw01-stdout"),
    stderr: document.getElementById("hw01-stderr"),
    fileWrap: document.getElementById("hw01-file-wrap"),
    fileContent: document.getElementById("hw01-file-content"),
  };

  var PRESETS = {
    "get-echo": {
      method: "GET", url: "/api/echo", headers: "", mode: "none", body: "",
      include: false, verbose: false, follow: false, fail: false, save: false, output: "echo.html",
    },
    "post-json": {
      method: "POST", url: "/api/echo",
      headers: "Content-Type: application/json",
      mode: "json",
      body: '{\n  "student": "金小奕",\n  "week": 1,\n  "tool": "mycurl"\n}',
      include: false, verbose: false, follow: false, fail: false, save: false, output: "echo.html",
    },
    "headers-include": {
      method: "GET", url: "/api/echo?demo=headers",
      headers: "X-Token: abc123\nAccept: application/json",
      mode: "none", body: "",
      include: true, verbose: false, follow: false, fail: false, save: false, output: "echo.html",
    },
    "verbose-trace": {
      method: "GET", url: "/api/echo?trace=1", headers: "", mode: "none", body: "",
      include: false, verbose: true, follow: false, fail: false, save: false, output: "echo.html",
    },
    "post-form": {
      method: "POST", url: "/api/echo",
      headers: "Content-Type: application/x-www-form-urlencoded",
      mode: "data",
      body: "name=student&course=software-engineering",
      include: false, verbose: false, follow: false, fail: false, save: false, output: "echo.html",
    },
    "notfound-fail": {
      method: "GET", url: "/api/not-found", headers: "", mode: "none", body: "",
      include: false, verbose: false, follow: false, fail: true, save: false, output: "echo.html",
    },
    "save-file": {
      method: "GET", url: "/api/echo?format=report", headers: "", mode: "none", body: "",
      include: false, verbose: false, follow: false, fail: false, save: true, output: "echo.html",
    },
  };

  function headerLines() {
    return els.headers.value
      .split(/\r?\n/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
  }

  function collect() {
    var payload = {
      method: els.method.value,
      url: els.url.value.trim(),
      headers: headerLines(),
      mode: els.mode.value,
      body: els.body.value,
      include: els.include.checked,
      verbose: els.verbose.checked,
      follow: els.follow.checked,
      fail: els.fail.checked,
      output: els.save.checked ? (els.output.value.trim() || "output.txt") : null,
    };
    return payload;
  }

  function quote(value) {
    if (/^[A-Za-z0-9_\-.\/:?=&%]+$/.test(value)) return value;
    return "'" + value.replace(/'/g, "'\\''") + "'";
  }

  function buildCommand(p) {
    var parts = ["python", "mycurl/mycurl.py"];
    if (p.method !== "GET" || p.mode !== "none") parts.push("-X", p.method);
    p.headers.forEach(function (h) {
      parts.push("-H", quote('"' + h + '"'));
    });
    if (p.mode === "json") {
      parts.push("--json", quote("'" + p.body.replace(/\s*\n\s*/g, " ") + "'"));
    } else if (p.mode === "data" && p.body) {
      parts.push("-d", quote("'" + p.body.replace(/\s*\n\s*/g, " ") + "'"));
    }
    if (p.include) parts.push("-i");
    if (p.verbose) parts.push("-v");
    if (p.follow) parts.push("-L");
    if (p.fail) parts.push("--fail");
    if (p.output) parts.push("-o", p.output);
    parts.push(quote(p.url || ""));
    return parts.join(" ");
  }

  function refreshCommand() {
    var p = collect();
    els.command.textContent = buildCommand(p);
    var useBody = p.mode !== "none";
    els.body.disabled = !useBody;
    els.body.closest(".field").style.opacity = useBody ? "1" : "0.5";
    els.output.disabled = !p.output;
    return p;
  }

  function setStatus(text, kind) {
    els.status.textContent = text;
    els.status.className = "status-dot" + (kind ? " is-" + kind : "");
  }

  function domId(html) {
    var match = /<title>([\s\S]*?)<\/title>/i.exec(html || "");
    if (match) return match[1].trim();
    var h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html || "");
    if (h1) return h1[1].replace(/<[^>]+>/g, "").trim();
    return null;
  }

  form.addEventListener("input", refreshCommand);
  form.addEventListener("change", refreshCommand);

  form.querySelectorAll("[data-preset]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var preset = PRESETS[btn.getAttribute("data-preset")];
      if (!preset) return;
      els.method.value = preset.method;
      els.url.value = preset.url;
      els.headers.value = preset.headers;
      els.mode.value = preset.mode;
      els.body.value = preset.body;
      els.include.checked = preset.include;
      els.verbose.checked = preset.verbose;
      els.follow.checked = preset.follow;
      els.fail.checked = preset.fail;
      els.save.checked = preset.save;
      els.output.value = preset.output;
      refreshCommand();
      form.querySelectorAll("[data-preset]").forEach(function (other) {
        other.classList.toggle("is-active", other === btn);
      });
    });
  });

  els.copyBtn.addEventListener("click", function () {
    window.hwCopy(buildCommand(collect()), "已複製 mycurl 指令");
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    var payload = refreshCommand();
    if (!payload.url) {
      window.hwToast("請先輸入 URL（例如 /api/echo）", "error");
      els.url.focus();
      return;
    }
    setStatus("mycurl 執行中…", "busy");
    els.runBtn.disabled = true;
    try {
      var response = await fetch("/api/hw01/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      var data = await response.json().catch(function () { return null; });
      if (!response.ok || !data) {
        throw new Error((data && (data.error || data.message)) || "伺服器回應錯誤 HTTP " + response.status);
      }
      els.exit.textContent = String(data.exit_code);
      els.exit.className = data.exit_code === 0 ? "is-ok" : "is-err";
      els.ms.textContent = data.duration_ms + " ms";
      var fileLabel = "—";
      if (data.file) {
        fileLabel = data.file.name + "（" + data.file.bytes + " B）";
        els.fileContent.textContent = data.file.content || "";
        els.fileWrap.hidden = false;
      } else {
        els.fileWrap.hidden = true;
      }
      els.file.textContent = fileLabel;
      els.stdout.textContent = data.stdout || "";
      els.stderr.textContent = data.stderr || "";
      setStatus(data.exit_code === 0 ? "完成（結束碼 0）" : "結束碼 " + data.exit_code, data.exit_code === 0 ? "ok" : "err");
      window.hwToast(data.exit_code === 0 ? "mycurl 執行完成" : "mycurl 以結束碼 " + data.exit_code + " 結束", data.exit_code === 0 ? "ok" : "error");
    } catch (error) {
      els.exit.textContent = "—";
      els.exit.className = "is-err";
      els.ms.textContent = "—";
      els.file.textContent = "—";
      els.fileWrap.hidden = true;
      els.stdout.textContent = "";
      els.stderr.textContent = "無法執行：" + error.message + "\n請先以 python server.py 啟動本機伺服器（file:// 不支援執行後端）。";
      setStatus("執行失敗", "err");
    } finally {
      els.runBtn.disabled = false;
    }
  });

  refreshCommand();
})();
