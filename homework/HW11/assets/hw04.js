(function () {
  "use strict";

  var graph = document.getElementById("git-graph");
  if (!graph) return;

  var els = {
    graph: graph,
    steps: document.getElementById("git-steps"),
    explainer: document.getElementById("git-explainer"),
    terminal: document.getElementById("git-terminal"),
    pr: document.getElementById("git-pr"),
    progress: document.getElementById("git-progress"),
  };

  var INIT = { label: "Initial commit", code: "9f2c1ab", kind: "base" };
  var WORK = { label: "Add README explaining Git workflow", code: "004c1a0", kind: "new" };
  var MERGE = { label: "Merge pull request #1", code: "7d4e2f1", kind: "new" };

  var STEPS = [
    {
      title: "觀察母專案",
      commands: ["# 母專案：YI-NING-HUANG/se_example（只有穩定的 main）"],
      explainer:
        "母專案只保留穩定的 <code>main</code>。開發者不能直接推送，而是先 <strong>fork</strong> 一份自己的副本，所有開發都在副本裡完成。",
      upstream: [INIT],
      fork: [{ ghost: "尚未 fork" }],
      branch: [{ ghost: "尚無功能分支" }],
      pr: "none",
    },
    {
      title: "Fork 母專案",
      commands: ["# 在 GitHub 網頁按下 Fork → 建立自己的 se_example"],
      explainer:
        "Fork 會在 GitHub 上複製一份 <code>leiuyushi0401-cpu/se_example</code>，含完整歷史與 <code>main</code> 分支；母專案與 fork 彼此獨立。",
      upstream: [INIT],
      fork: [INIT],
      branch: [{ ghost: "尚無功能分支" }],
      pr: "none",
    },
    {
      title: "Clone 到本機",
      commands: [
        "git clone https://github.com/leiuyushi0401-cpu/se_example.git",
        "cd se_example",
      ],
      explainer:
        "<code>git clone</code> 把 fork 下載到本機，預設遠端 <code>origin</code> 指向自己的 fork。之後 commit 與 push 都會進到自己的副本。",
      upstream: [INIT],
      fork: [INIT],
      branch: [{ ghost: "尚無功能分支" }],
      pr: "none",
    },
    {
      title: "建立功能分支",
      commands: ["git checkout -b developGitBranch"],
      explainer:
        "用 <code>git checkout -b developGitBranch</code> 從 <code>main</code> 建立並切換到功能分支。所有修改都先放在分支上，不直接動 <code>main</code>。",
      upstream: [INIT],
      fork: [INIT],
      branch: [Object.assign({}, INIT, { kind: "new" })],
      pr: "none",
    },
    {
      title: "修改並 commit",
      commands: [
        "git add -A",
        'git commit -m "Add README explaining Git workflow"',
      ],
      explainer:
        "在 <code>developGitBranch</code> 上修改檔案、<code>git add -A</code> 加入暫存區，再 <code>git commit</code>。這次 commit 的短雜湊是 <code>004c1a0</code>，只存在分支上，<code>main</code> 還沒動。",
      upstream: [INIT],
      fork: [INIT],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "none",
    },
    {
      title: "推送功能分支",
      commands: ["git push origin developGitBranch"],
      explainer:
        "<code>git push origin developGitBranch</code> 把分支推到 fork。遠端分支 <code>origin/developGitBranch</code> 與本機都指向 <code>004c1a0</code>。",
      upstream: [INIT],
      fork: [INIT],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "none",
    },
    {
      title: "合併回 fork 的 main",
      commands: ["git checkout main", "git merge developGitBranch"],
      explainer:
        "切回 <code>main</code> 後執行 <code>git merge developGitBranch</code>。因為 <code>main</code> 沒有分岔，這次是 <strong>Fast-forward</strong>：fork 的 <code>main</code> 直接前進到 <code>004c1a0</code>，與分支指向同一個 commit。",
      upstream: [INIT],
      fork: [INIT, WORK],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "none",
    },
    {
      title: "推送 fork 的 main",
      commands: ["git push origin main"],
      explainer:
        "<code>git push origin main</code> 更新 fork 在 GitHub 上的 <code>main</code>。現在 fork 的 <code>main</code> 與 <code>developGitBranch</code> 都指向 <code>004c1a0</code>，可以發 PR 回母專案了。",
      upstream: [INIT],
      fork: [INIT, WORK],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "none",
    },
    {
      title: "建立 Pull Request #1",
      commands: [
        "# GitHub → Compare & pull request（或使用 gh pr create）",
        "gh pr create --repo YI-NING-HUANG/se_example \\",
        '  --base main --head leiuyushi0401-cpu:main \\',
        '  --title "Add README explaining Git workflow"',
      ],
      explainer:
        "在母專案開 PR #1：<code>base: YI-NING-HUANG/se_example:main</code>、<code>head: leiuyushi0401-cpu/se_example:main</code>。PR 只是請求合併，狀態為 <strong>Open</strong>，母專案還沒被改動。",
      upstream: [INIT],
      fork: [INIT, WORK],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "open",
    },
    {
      title: "維護者合併 PR",
      commands: ["# 母專案擁有者按下 Merge pull request（等待審查）"],
      explainer:
        "維護者按下 <strong>Merge pull request</strong> 後，PR 才會真正寫入母專案；因為可 fast-forward，母專案 <code>main</code> 會前進到包含 <code>004c1a0</code>。之後可刪除功能分支。",
      upstream: [INIT, WORK],
      fork: [INIT, WORK],
      branch: [Object.assign({}, INIT, { kind: "base" }), WORK],
      pr: "merged",
    },
  ];

  var index = 0;

  function nodeHtml(node) {
    if (node.ghost) {
      return '<span class="git-node is-ghost">' + node.ghost + "</span>";
    }
    var cls = "git-node" + (node.kind === "new" ? " is-new" : "") + (node.kind === "base" ? " is-base" : "");
    return (
      '<span class="' + cls + '" title="' + node.code + '"><span class="dot"></span>' +
      '<span>' + node.label + '</span> <code>' + node.code + "</code></span>"
    );
  }

  function laneHtml(label, sub, nodes) {
    return (
      '<div class="git-lane">' +
      '<div class="git-lane-label">' + label + "<small>" + sub + "</small></div>" +
      '<div class="git-track">' + nodes.map(nodeHtml).join("") + "</div>" +
      "</div>"
    );
  }

  function render() {
    var step = STEPS[index];
    els.graph.innerHTML =
      laneHtml("母專案 main", "YI-NING-HUANG/se_example", step.upstream) +
      laneHtml("Fork main", "leiuyushi0401-cpu/se_example", step.fork) +
      laneHtml("功能分支", "developGitBranch", step.branch);

    els.explainer.innerHTML =
      "<strong>步驟 " + (index + 1) + " / " + STEPS.length + "：" + step.title + "</strong><br>" +
      step.explainer;

    var commands = [];
    for (var i = 0; i <= index; i += 1) {
      STEPS[i].commands.forEach(function (command) {
        commands.push(command);
      });
    }
    els.terminal.textContent = commands.join("\n");

    if (els.progress) {
      els.progress.textContent = "步驟 " + (index + 1) + " / " + STEPS.length;
    }

    els.steps.querySelectorAll("button").forEach(function (btn, i) {
      var active = i === index;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "step" : "false");
    });

    if (step.pr === "none") {
      els.pr.hidden = true;
    } else {
      els.pr.hidden = false;
      if (step.pr === "open") {
        els.pr.innerHTML =
          '<div><strong>PR #1</strong> <span class="badge warn">Open</span><br>' +
          '<small>base <code>YI-NING-HUANG/se_example:main</code> ← head <code>leiuyushi0401-cpu/se_example:main</code></small></div>' +
          '<a class="btn btn-ghost btn-sm" href="https://github.com/YI-NING-HUANG/se_example/pull/1" target="_blank" rel="noopener">查看 PR #1 ↗</a>';
      } else {
        els.pr.innerHTML =
          '<div><strong>PR #1</strong> <span class="badge ok">Merged</span><br>' +
          "<small>母專案 <code>main</code> 已包含 <code>004c1a0</code>；功能分支可刪除。</small></div>" +
          '<a class="btn btn-ghost btn-sm" href="https://github.com/YI-NING-HUANG/se_example/pull/1" target="_blank" rel="noopener">查看 PR #1 ↗</a>';
      }
    }

    rootButtonsState();
  }

  function rootButtonsState() {
    var prev = document.querySelector('[data-git-action="prev"]');
    var next = document.querySelector('[data-git-action="next"]');
    if (prev) prev.disabled = index === 0;
    if (next) next.disabled = index === STEPS.length - 1;
  }

  els.steps.innerHTML = STEPS.map(function (step, i) {
    return (
      '<li><button type="button" data-git-step="' + i + '">' +
      '<span class="step-idx">' + String(i + 1).padStart(2, "0") + "</span>" +
      "<span>" + step.title + "</span></button></li>"
    );
  }).join("");

  document.addEventListener("click", function (event) {
    var stepBtn = event.target.closest("[data-git-step]");
    if (stepBtn) {
      index = parseInt(stepBtn.getAttribute("data-git-step"), 10) || 0;
      render();
      return;
    }
    var actionBtn = event.target.closest("[data-git-action]");
    if (actionBtn) {
      var action = actionBtn.getAttribute("data-git-action");
      if (action === "prev") index = Math.max(0, index - 1);
      if (action === "next") index = Math.min(STEPS.length - 1, index + 1);
      if (action === "reset") index = 0;
      if (action === "end") index = STEPS.length - 1;
      render();
    }
  });

  render();
})();
