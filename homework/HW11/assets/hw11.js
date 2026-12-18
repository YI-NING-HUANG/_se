(function () {
  "use strict";

  /* ---------- Prompt generator ---------- */

  var promptForm = document.getElementById("prompt-form");
  var promptOut = document.getElementById("prompt-output");
  var promptStatus = document.getElementById("prompt-status");
  var promptLength = document.getElementById("prompt-length");
  var promptCopy = document.getElementById("prompt-copy");

  var RULES = {
    role: "請以資深軟體工程師的角色，先整理需求、限制與風險，再提出做法。",
    scope: "只修改完成任務所需的檔案；不要順手重構或改動無關的程式碼。",
    tests: "先說明要如何驗證（測試或手動步驟），完成後實際執行並貼出結果。",
    security: "不確定 API、套件版本或行為時先查證或明確標示假設，不要憑空捏造。",
    explain: "用繁體中文說明設計取捨、替代方案與已知限制。",
    incremental: "分成可獨立驗證的小步驟實作，每一步都先確認再繼續。",
    git: "最後提供建議的 commit 訊息與重現流程的指令。",
    docs: "同步更新 README 或使用範例，讓别人能重現你的結果。",
  };

  var SCENARIOS = {
    feature: {
      label: "新增功能",
      intro: "請幫我完成以下功能，並確保它符合現有專案的風格與慣例：",
      done: "功能可正常運作，且有對應的測試或驗證步驟。",
    },
    bugfix: {
      label: "修 bug",
      intro: "請幫我重現、定位並修正以下問題；先說明根因，再提出修改：",
      done: "原本失敗的案例已修正，並補上防止回歸的測試。",
    },
    refactor: {
      label: "重構",
      intro: "請在行為不變的前提下重構以下部分，讓程式更容易閱讀與測試：",
      done: "重構前後行為一致，所有既有測試仍通過。",
    },
    test: {
      label: "補測試",
      intro: "請幫我為以下程式補上測試，優先涵蓋邊界條件與錯誤情境：",
      done: "新測試能實際抓到至少一個錯誤實作，且全部通過。",
    },
    review: {
      label: "程式碼審查",
      intro: "請以 review 的角度檢查以下變更，找出正確性、安全性與可維護性問題：",
      done: "每個問題都有具體位置、風險說明與修正建議。",
    },
    release: {
      label: "發佈套件",
      intro: "請幫我完成以下套件的打包、檢查與發佈流程：",
      done: "套件成功上傳，且在乾淨環境安裝後可以執行。",
    },
  };

  var presetPrompts = {
    feature: "校園二手書交換系統：學生可以刊登書本（書名、價格、聯絡方式）、用關鍵字搜尋，並把想要的書標記為「已預約」。用 Flask + SQLite 實作，需要基本的表單驗證與分頁。",
    bugfix: "HW02 校務系統的加選功能沒有擋下「衝堂」的課程：帳號 s001 已選 CS101（一34），加選 CS201（一34）卻回傳選課成功。請找出原因並修正，補上測試。",
    refactor: "HW01 的 mycurl/mycurl.py 把參數解析、HTTP 請求與輸出全部放在 main 裡，請拆分為可測試的函式，維持 CLI 行為與所有測試不變。",
    test: "HW10 的 cafeteria-sim 有 `compare_windows` 與 `optimize_staffing`，請替它們補上單元測試：涵蓋 pickup_mode = shared / per_window / none、沒有可行解，以及目標值為負數的錯誤。",
    review: "請審查 HW06 的 Express 後端（homework/HW06/backend-node/server.js）與 Python Flask 後端，重點看輸入驗證、錯誤處理與跨服務逾時設定。",
    release: "cafeteria-sim 已完成 0.1.1 的修改，請列出從測試、build、twine check 到上傳 PyPI 的完整指令，並說明每一步如何驗證成功。",
  };

  function collectRules() {
    return Array.prototype.slice
      .call(document.querySelectorAll("[data-prompt-rule]:checked"))
      .map(function (box) {
        return box.getAttribute("data-prompt-rule");
      });
  }

  function buildPrompt() {
    var scenarioKey = document.getElementById("prompt-scenario").value;
    var scenario = SCENARIOS[scenarioKey] || SCENARIOS.feature;
    var problem = (document.getElementById("prompt-problem").value || "").trim();
    var context = (document.getElementById("prompt-context").value || "").trim();
    var style = document.getElementById("prompt-style").value;
    var rules = collectRules();

    if (!problem) {
      return { error: "請先描述你要解決的問題或需求。" };
    }

    var lines = [];
    lines.push("你是我的軟體工程搭檔。");
    lines.push("");
    lines.push("## 任務（" + scenario.label + "）");
    lines.push(scenario.intro);
    lines.push(problem);
    if (context) {
      lines.push("");
      lines.push("## 背景與限制");
      lines.push(context);
    }
    lines.push("");
    lines.push("## 完成標準");
    lines.push("- " + scenario.done);
    if (rules.length) {
      lines.push("");
      lines.push("## 合作方式");
      if (style === "bullets") {
        rules.forEach(function (key) {
          lines.push("- " + RULES[key]);
        });
      } else {
        rules.forEach(function (key, i) {
          lines.push(i + 1 + ". " + RULES[key]);
        });
      }
    }
    lines.push("");
    lines.push("## 回覆格式");
    if (style === "bullets") {
      lines.push("- 先列出你理解的目標與假設（最多 5 點）。");
      lines.push("- 再列出實作步驟與預計修改的檔案。");
      lines.push("- 最後提供驗證方式與實際結果。");
    } else {
      lines.push("請依照「理解 → 計畫 → 實作 → 驗證 → 限制」的段落順序回覆，每段保持精簡、可直接執行。");
    }
    return { text: lines.join("\n") };
  }

  function refreshPrompt(showEmpty) {
    if (!promptForm || !promptOut) return null;
    var built = buildPrompt();
    if (built.error) {
      if (showEmpty) {
        promptOut.textContent = "（填寫上面的問題描述後，這裡會即時產生提示詞。）";
        if (promptLength) promptLength.textContent = "0 字";
      }
      return built;
    }
    promptOut.textContent = built.text;
    if (promptLength) promptLength.textContent = built.text.length + " 字";
    return built;
  }

  if (promptForm) {
    promptForm.addEventListener("input", function () {
      refreshPrompt(false);
    });
    promptForm.addEventListener("change", function () {
      refreshPrompt(false);
    });

    var presetButtons = document.querySelectorAll("[data-prompt-preset]");
    presetButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-prompt-preset");
        document.getElementById("prompt-scenario").value = key;
        document.getElementById("prompt-problem").value = presetPrompts[key] || "";
        presetButtons.forEach(function (other) {
          other.classList.toggle("is-active", other === btn);
        });
        refreshPrompt(false);
      });
    });

    promptForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var built = refreshPrompt(false);
      if (built && built.error) {
        window.hwToast(built.error, "error");
        if (promptStatus) {
          promptStatus.textContent = "缺問題描述";
          promptStatus.className = "status-dot is-err";
        }
        return;
      }
      if (promptStatus) {
        promptStatus.textContent = "已產生";
        promptStatus.className = "status-dot is-ok";
      }
      window.hwToast("提示詞已產生，可複製到你的 AI 助手");
    });
  }

  if (promptCopy) {
    promptCopy.addEventListener("click", function () {
      var built = refreshPrompt(false);
      if (!built || built.error) {
        window.hwToast((built && built.error) || "尚未產生提示詞", "error");
        return;
      }
      window.hwCopy(built.text, "已複製提示詞");
    });
  }

  var starter = document.getElementById("prompt-problem");
  if (starter && !starter.value) {
    starter.value = presetPrompts.feature;
    var firstPreset = document.querySelector('[data-prompt-preset="feature"]');
    if (firstPreset) firstPreset.classList.add("is-active");
  }
  refreshPrompt(false);

  /* ---------- Release stepper ---------- */

  var releaseSteps = document.getElementById("release-steps");
  if (!releaseSteps) return;

  var RELEASE = [
    {
      title: "跑完整測試",
      commands: [
        "bash test.sh",
        "python -m unittest discover -s tests -v",
      ],
      detail:
        "先確認 <code>test.sh</code> 與 <code>python -m unittest discover -s tests -v</code> 都通過（HW10 紀錄：<code>PASS=14 FAIL=0</code>、35 個 unittest 全數通過）。",
    },
    {
      title: "更新版本與說明",
      commands: [
        '# pyproject.toml',
        'version = "0.1.1"',
        "# README 加入 AI 使用說明（同步到 PyPI 專案頁）",
      ],
      detail:
        "版本號遵循 SemVer，這次由 0.1.0 升到 <code>0.1.1</code>；確認 README 的安裝、CLI、Python API 與 AI 使用說明都和程式一致。",
    },
    {
      title: "建置 sdist 與 wheel",
      commands: ["python -m build"],
      detail:
        "在 <code>dist/</code> 產生 <code>cafeteria_sim-0.1.1.tar.gz</code>（原始碼）與 <code>cafeteria_sim-0.1.1-py3-none-any.whl</code>（安裝檔）。",
    },
    {
      title: "檢查套件描述",
      commands: ["twine check dist/*"],
      detail:
        "<code>twine check</code> 驗證 README 與中繼資料能否正確呈現在 PyPI；結果需為 <code>PASSED</code>，否則 PyPI 頁面會顯示錯誤或空白。",
    },
    {
      title: "上傳 TestPyPI 驗證",
      commands: [
        "twine upload --repository testpypi dist/*",
        "python -m venv /tmp/verify && source /tmp/verify/bin/activate",
        "pip install -i https://test.pypi.org/simple/ cafeteria-sim",
        "cafeteria-sim demo",
      ],
      detail:
        "先在 TestPyPI 試裝，確認從乾淨環境安裝後 CLI 可以執行；<code>twine</code> 的帳密建議放在 <code>~/.pypirc</code> 或環境變數，不要寫進 repo。",
    },
    {
      title: "上傳正式 PyPI",
      commands: [
        "twine upload dist/*",
        "# → https://pypi.org/project/cafeteria-sim/0.1.1/",
      ],
      detail:
        "TestPyPI 驗證通過後上傳到正式 PyPI。同一個版本號不能重複上傳，若內容要改必須再把版本升到 <code>0.1.2</code>。",
    },
    {
      title: "驗證發佈結果",
      commands: [
        "pip install --upgrade cafeteria-sim",
        "cafeteria-sim --version",
        "cafeteria-sim demo",
      ],
      detail:
        "從乾淨環境安裝正式版並執行 <code>cafeteria-sim demo</code>，最後打開 PyPI 專案頁確認 README（含 AI 使用說明）正常顯示。",
    },
  ];

  var rel = {
    steps: releaseSteps,
    terminal: document.getElementById("release-terminal"),
    detail: document.getElementById("release-detail"),
    progress: document.getElementById("release-progress"),
    index: 0,
  };

  function renderRelease() {
    var step = RELEASE[rel.index];
    rel.detail.innerHTML =
      "<strong>" + step.title + "</strong><br>" + step.detail;
    var lines = [];
    for (var i = 0; i <= rel.index; i += 1) {
      RELEASE[i].commands.forEach(function (command) {
        lines.push(command);
      });
    }
    rel.terminal.textContent = lines.join("\n");
    if (rel.progress) {
      rel.progress.textContent = "步驟 " + (rel.index + 1) + " / " + RELEASE.length;
    }
    rel.steps.querySelectorAll("button").forEach(function (btn, i) {
      var active = i === rel.index;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "step" : "false");
    });
  }

  rel.steps.innerHTML = RELEASE.map(function (step, i) {
    return (
      '<li><button type="button" data-release-step="' + i + '">' +
      '<span class="step-idx">' + (i + 1) + "</span><span>" + step.title + "</span></button></li>"
    );
  }).join("");

  document.addEventListener("click", function (event) {
    var stepBtn = event.target.closest("[data-release-step]");
    if (stepBtn) {
      rel.index = parseInt(stepBtn.getAttribute("data-release-step"), 10) || 0;
      renderRelease();
      return;
    }
    var actionBtn = event.target.closest("[data-release-action]");
    if (actionBtn) {
      var action = actionBtn.getAttribute("data-release-action");
      if (action === "prev") rel.index = Math.max(0, rel.index - 1);
      if (action === "next") rel.index = Math.min(RELEASE.length - 1, rel.index + 1);
      if (action === "reset") rel.index = 0;
      renderRelease();
    }
  });

  renderRelease();
})();
