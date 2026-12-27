(function () {
  "use strict";

  var THEME_KEY = "hw11-theme";
  var root = document.documentElement;

  function currentTheme() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (e) {}
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      btn.setAttribute("aria-label", theme === "dark" ? "切換為淺色主題" : "切換為深色主題");
      btn.setAttribute("title", theme === "dark" ? "切換為淺色主題" : "切換為深色主題");
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    });
  }

  applyTheme(currentTheme());

  document.addEventListener("click", function (event) {
    var toggle = event.target.closest("[data-theme-toggle]");
    if (toggle) {
      applyTheme(currentTheme() === "dark" ? "light" : "dark");
    }
  });

  var toastTimer = 0;
  window.hwToast = function (message, kind) {
    var toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle("is-error", kind === "error");
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("is-visible");
    }, 2600);
  };

  window.hwCopy = function (text, okMessage) {
    function fallback() {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (e) {}
      area.remove();
      return ok;
    }
    var done = function (ok) {
      if (ok) {
        window.hwToast(okMessage || "已複製到剪貼簿");
      } else {
        window.hwToast("複製失敗，請手動選取", "error");
      }
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        function () {
          done(true);
        },
        function () {
          done(fallback());
        }
      );
    } else {
      done(fallback());
    }
  };

  document.addEventListener("click", function (event) {
    var btn = event.target.closest("[data-copy]");
    if (btn) {
      var value = btn.getAttribute("data-copy");
      if (value === "" || value === null) {
        var selector = btn.getAttribute("data-copy-target");
        var node = selector ? document.querySelector(selector) : null;
        value = node ? node.innerText || node.textContent || "" : "";
      }
      if (value) {
        window.hwCopy(value, btn.getAttribute("data-copy-msg") || "已複製到剪貼簿");
        var original = btn.textContent;
        btn.textContent = "已複製";
        window.setTimeout(function () {
          btn.textContent = original;
        }, 1400);
      }
    }
  });

  if (location.protocol === "file:") {
    document.body.classList.add("is-file-protocol");
  }

  document.querySelectorAll("[data-year]").forEach(function (node) {
    node.textContent = String(new Date().getFullYear());
  });

  /* Landing catalog search & filter */
  var searchInput = document.querySelector("[data-catalog-search]");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-week-card]"));
  var filterButtons = Array.prototype.slice.call(document.querySelectorAll("[data-filter]"));
  var countNode = document.querySelector("[data-catalog-count]");
  var emptyNode = document.querySelector("[data-catalog-empty]");
  var activeFilter = "all";

  function applyCatalog() {
    if (!cards.length) return;
    var query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    var visible = 0;
    cards.forEach(function (card) {
      var tags = (card.getAttribute("data-tags") || "").split(/\s+/);
      var haystack = (card.textContent + " " + (card.getAttribute("data-keywords") || "")).toLowerCase();
      var matchesFilter = activeFilter === "all" || tags.indexOf(activeFilter) !== -1;
      var matchesQuery = !query || haystack.indexOf(query) !== -1;
      var show = matchesFilter && matchesQuery;
      card.classList.toggle("is-hidden", !show);
      if (show) visible += 1;
    });
    if (countNode) {
      countNode.textContent = "顯示 " + visible + " / " + cards.length + " 週";
    }
    if (emptyNode) emptyNode.hidden = visible !== 0;
  }

  if (searchInput) {
    searchInput.addEventListener("input", applyCatalog);
  }
  filterButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      activeFilter = btn.getAttribute("data-filter") || "all";
      filterButtons.forEach(function (other) {
        var isActive = other === btn;
        other.classList.toggle("is-active", isActive);
        other.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
      applyCatalog();
    });
  });

  /* Embedded demo frames */
  document.querySelectorAll("[data-demo]").forEach(function (frame) {
    var iframe = frame.querySelector("iframe");
    if (!iframe) return;
    var defaultSrc = iframe.getAttribute("data-default-src") || iframe.getAttribute("src");
    frame.addEventListener("click", function (event) {
      var action = event.target.closest("[data-demo-action]");
      if (action) {
        var kind = action.getAttribute("data-demo-action");
        if (kind === "reload") {
          iframe.src = iframe.src;
        } else if (kind === "newtab") {
          window.open(iframe.src, "_blank", "noopener");
        } else if (kind === "fullscreen") {
          if (typeof iframe.requestFullscreen === "function") {
            iframe.requestFullscreen().catch(function () {});
          } else if (iframe.webkitRequestFullscreen) {
            iframe.webkitRequestFullscreen();
          } else {
            window.open(iframe.src, "_blank", "noopener");
          }
        } else if (kind === "home") {
          iframe.src = defaultSrc;
          syncLinks(defaultSrc);
        }
        return;
      }
      var chip = event.target.closest("[data-demo-src]");
      if (chip && frame.contains(chip)) {
        var next = chip.getAttribute("data-demo-src");
        iframe.src = next;
        syncLinks(next);
      }
    });

    function syncLinks(currentSrc) {
      var path = "";
      try {
        path = new URL(currentSrc, location.href).pathname;
      } catch (e) {
        path = currentSrc;
      }
      frame.querySelectorAll("[data-demo-src]").forEach(function (chip) {
        var target = chip.getAttribute("data-demo-src");
        var targetPath = "";
        try {
          targetPath = new URL(target, location.href).pathname;
        } catch (e) {
          targetPath = target;
        }
        var isActive = targetPath === path;
        chip.classList.toggle("is-active", isActive);
        chip.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
    }

    syncLinks(iframe.getAttribute("src") || defaultSrc);
  });

  /* DINO leaderboard quick API console */
  document.querySelectorAll("[data-api-console]").forEach(function (consoleBox) {
    var output = consoleBox.querySelector("[data-api-out]");
    var status = consoleBox.querySelector("[data-api-status]");

    function setStatus(text, kind) {
      if (!status) return;
      status.textContent = text;
      status.className = "status-dot" + (kind ? " is-" + kind : "");
    }

    function show(payload) {
      if (output) output.textContent = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
    }

    async function runRequest(url, options) {
      setStatus("請求中…", "busy");
      try {
        var response = await fetch(url, options || { cache: "no-store" });
        var text = await response.text();
        var data;
        try {
          data = JSON.parse(text);
        } catch (e) {
          data = text;
        }
        show({ status: response.status, body: data });
        setStatus("HTTP " + response.status, response.ok ? "ok" : "err");
        return { response: response, data: data };
      } catch (error) {
        show("連線失敗：" + error.message + "\n請確認已用 python server.py 啟動（file:// 無法使用 API）。");
        setStatus("連線失敗", "err");
        return null;
      }
    }

    consoleBox.addEventListener("click", function (event) {
      var getBtn = event.target.closest("[data-api-get]");
      if (getBtn) {
        runRequest(getBtn.getAttribute("data-api-get"));
      }
    });

    var form = consoleBox.querySelector("[data-score-form]");
    if (form) {
      form.addEventListener("submit", async function (event) {
        event.preventDefault();
        var name = (form.querySelector('[name="name"]').value || "").trim() || "訪客";
        var score = parseInt(form.querySelector('[name="score"]').value, 10);
        if (!Number.isFinite(score)) score = 0;
        var result = await runRequest("/api/scores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name, score: score }),
        });
        if (result && result.response.ok) {
          window.hwToast("已寫入排行榜，第 " + result.data.rank + " 名");
        } else if (result && result.data && result.data.error) {
          window.hwToast(result.data.error, "error");
        }
      });
    }
  });

  /* Backend guide: report whether the local Python server is available */
  document.querySelectorAll("[data-backend-guide]").forEach(function (box) {
    var status = box.querySelector("[data-backend-status]");
    var health = box.getAttribute("data-health") || "../api/health";
    var offlineDemo = box.hasAttribute("data-offline-demo");
    var hw02Meta = box.getAttribute("data-hw02-meta");
    var liveMode = "";

    function mark(kind, text) {
      if (status) {
        status.textContent = text;
        status.className = "status-dot " + (
          kind === "ok" ? "is-ok" : kind === "stale" ? "is-warn" : "is-err"
        );
      }
      box.classList.toggle("is-online", kind === "ok");
      box.classList.toggle("is-static", kind === "static");
      box.classList.toggle("is-stale", kind === "stale");
    }

    if (offlineDemo) {
      document.addEventListener("hw02:mode", function (event) {
        if (location.protocol === "file:") {
          mark(
            "static",
            offlineDemo ? "本機檔案模式 · 已切換內建展示資料" : "本機檔案模式 · 沒有後端"
          );
          return;
        }
        var detail = event.detail || {};
        if (!detail.offline) {
          liveMode = "online";
          mark("ok", "本機後端已連線 · 真實 Python + SQLite");
        } else if (detail.reason === "stale") {
          liveMode = "stale";
          mark("stale", "本機後端版本過舊 · 已自動改用內建展示資料");
        } else {
          liveMode = "offline";
          mark("static", "離線展示模式 · 已切換內建展示資料");
        }
      });
    }

    if (location.protocol === "file:") {
      mark(
        "static",
        offlineDemo ? "本機檔案模式 · 已切換內建展示資料" : "本機檔案模式 · 沒有後端"
      );
      return;
    }

    fetch(health, { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        if (liveMode) return;
        if (data && data.ok) {
          if (offlineDemo && hw02Meta) {
            return fetch(hw02Meta, { cache: "no-store" })
              .then(function (response) {
                return response.ok ? response.json() : null;
              })
              .then(function (meta) {
                if (liveMode) return;
                if (meta && meta.ok && Number(meta.api_version) === 2) {
                  mark("ok", "本機後端已連線 · 真實 Python + SQLite");
                } else {
                  mark("stale", "本機後端版本過舊 · 已自動改用內建展示資料");
                }
              })
              .catch(function () {
                if (!liveMode) {
                  mark("static", "靜態模式 · 已切換內建展示資料");
                }
              });
          }
          mark(
            "ok",
            offlineDemo
              ? "本機後端已連線 · 真實 Python + SQLite"
              : "本機後端已連線 · 完整功能可用"
          );
        } else {
          mark(
            "static",
            offlineDemo ? "靜態模式 · 已切換內建展示資料" : "目前沒有後端（靜態託管）"
          );
        }
      })
      .catch(function () {
        if (liveMode) return;
        mark(
          "static",
          offlineDemo ? "靜態模式 · 已切換內建展示資料" : "目前沒有後端（靜態託管）"
        );
      });
  });

  /* Reveal on scroll */
  var revealNodes = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  if (revealNodes.length) {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      revealNodes.forEach(function (node) {
        node.classList.add("is-visible");
      });
    } else {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
      );
      revealNodes.forEach(function (node) {
        observer.observe(node);
      });
    }
  }
})();
