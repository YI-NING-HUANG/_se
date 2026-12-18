(function () {
  "use strict";

  var root = document.querySelector("[data-school-app]");
  if (!root) return;

  var state = {
    role: "student",
    accounts: [],
    users: [],
    depts: [],
    teacherCourse: "",
  };

  function $(id) {
    return document.getElementById(id);
  }

  var els = {
    account: $("school-account"),
    name: $("school-name"),
    roleLabel: $("school-role-label"),
    status: $("school-status"),
    kw: $("school-kw"),
    dept: $("school-dept"),
    courses: $("school-courses"),
    schedule: $("school-schedule"),
    grades: $("school-grades"),
    credits: $("school-credits"),
    gpa: $("school-gpa"),
    avg: $("school-avg"),
    graded: $("school-graded"),
    teacherCourse: $("teacher-course"),
    roster: $("teacher-roster"),
    teacherMeta: $("teacher-meta"),
    adminForm: $("admin-form"),
    adminList: $("admin-list"),
  };

  var ROLE_LABELS = {
    student: "學生",
    teacher: "教師",
    admin: "管理員",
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

  async function api(path, options) {
    var response = await fetch(path, options || { cache: "no-store" });
    var data = await response.json().catch(function () { return null; });
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && (data.error || data.message)) || "HTTP " + response.status);
    }
    return data;
  }

  function post(path, body) {
    return api(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  function currentUid() {
    return els.account.value;
  }

  function renderAccountOptions() {
    var accounts = state.users.filter(function (u) {
      return u.role === state.role;
    });
    state.accounts = accounts;
    els.account.innerHTML = accounts
      .map(function (u) {
        return '<option value="' + esc(u.id) + '">' + esc(u.id + " · " + u.name) + "</option>";
      })
      .join("");
    var active = accounts[0];
    if (active) {
      els.name.textContent = active.name;
      els.roleLabel.textContent = ROLE_LABELS[active.role] + "（" + active.id + "）";
    }
  }

  function showPanel(role) {
    root.querySelectorAll("[data-role-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-role-panel") !== role;
    });
  }

  function badgeFor(course, mine) {
    if (course.enrolled >= course.capacity) return '<span class="badge warn">額滿</span>';
    if (mine) return '<span class="badge ok">已選</span>';
    return '<span class="badge">' + course.enrolled + " / " + course.capacity + "</span>";
  }

  async function loadStudent() {
    var uid = currentUid();
    if (!uid) return;
    var kw = els.kw.value.trim();
    var dept = els.dept.value;
    var query = "?uid=" + encodeURIComponent(uid) + "&kw=" + encodeURIComponent(kw) + "&dept=" + encodeURIComponent(dept);

    els.courses.innerHTML = '<tr><td colspan="7" class="loading-row">載入課程中…</td></tr>';
    try {
      var results = await Promise.all([
        api("/api/hw02/student?uid=" + encodeURIComponent(uid)),
        api("/api/hw02/courses" + query),
      ]);
      var student = results[0];
      var catalog = results[1];
      renderStudent(student);
      renderCatalog(catalog.courses || []);
      setStatus(els.status, "已載入 " + uid + " 的資料", "ok");
    } catch (error) {
      els.courses.innerHTML = '<tr><td colspan="7" class="empty-row">載入失敗：' + esc(error.message) + "</td></tr>";
      setStatus(els.status, "載入失敗", "err");
    }
  }

  function renderStudent(data) {
    var schedule = data.schedule || [];
    var totalCredits = data.credits || 0;
    els.credits.textContent = totalCredits + " / " + (data.max_credits || 25) + " 學分";
    els.gpa.textContent = data.gpa == null ? "—" : Number(data.gpa).toFixed(2);
    els.avg.textContent = data.avg == null ? "—" : Number(data.avg).toFixed(2);
    els.graded.textContent = "已登分 " + (data.graded || 0) + " 門課程（只計已登分課程）";

    if (!schedule.length) {
      els.schedule.innerHTML = '<li class="empty-row">尚未選課，從右側課程目錄開始加選。</li>';
    } else {
      els.schedule.innerHTML = schedule
        .map(function (c) {
          return (
            "<li><span><strong>" + esc(c.id) + "</strong> " + esc(c.name) +
            ' <small>' + esc(c.time_slot) + " · " + esc(c.credits) + " 學分</small></span>" +
            '<button class="btn-mini is-danger" data-drop="' + esc(c.id) + '">退選</button></li>'
          );
        })
        .join("");
    }

    var grades = data.grades || [];
    if (!grades.length) {
      els.grades.innerHTML = '<tr><td colspan="5" class="empty-row">尚無選課紀錄。</td></tr>';
    } else {
      els.grades.innerHTML = grades
        .map(function (g) {
          return (
            "<tr><td><code>" + esc(g.id) + "</code></td><td>" + esc(g.name) + "</td><td>" +
            esc(g.credits) + "</td><td>" +
            (g.score == null ? '<span class="badge">未登分</span>' : '<span class="badge ok">' + esc(g.score) + "</span>") +
            "</td></tr>"
          );
        })
        .join("");
    }
  }

  function renderCatalog(courses) {
    if (!courses.length) {
      els.courses.innerHTML = '<tr><td colspan="7" class="empty-row">找不到符合條件的課程。</td></tr>';
      return;
    }
    els.courses.innerHTML = courses
      .map(function (c) {
        var mine = Boolean(c.mine);
        var full = c.enrolled >= c.capacity;
        var action = mine
          ? '<button class="btn-mini is-danger" data-drop="' + esc(c.id) + '">退選</button>'
          : full
            ? '<button class="btn-mini" disabled>額滿</button>'
            : '<button class="btn-mini is-add" data-select="' + esc(c.id) + '">加選</button>';
        return (
          "<tr" + (mine ? ' class="is-mine"' : "") + ">" +
          "<td><code>" + esc(c.id) + "</code></td>" +
          "<td>" + esc(c.name) + "<br><small class=\"muted\">" + esc(c.teacher) + " · " + esc(c.dept) + "</small></td>" +
          "<td>" + esc(c.time_slot) + "</td>" +
          '<td class="num">' + esc(c.credits) + "</td>" +
          '<td class="num">' + esc(c.enrolled) + " / " + esc(c.capacity) + "</td>" +
          "<td>" + badgeFor(c, mine) + "</td>" +
          "<td>" + action + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  async function handleStudentAction(kind, cid) {
    var uid = currentUid();
    var path = kind === "select" ? "/api/hw02/select" : "/api/hw02/drop";
    setStatus(els.status, (kind === "select" ? "加選 " : "退選 ") + cid + "…", "busy");
    try {
      var data = await post(path, { uid: uid, cid: cid });
      window.hwToast(data.message || (kind === "select" ? "選課成功" : "退選成功"), "ok");
      await loadStudent();
    } catch (error) {
      window.hwToast(error.message, "error");
      setStatus(els.status, error.message, "err");
    }
  }

  async function loadTeaching() {
    var tid = currentUid();
    if (!tid) return;
    try {
      var data = await api("/api/hw02/teaching?tid=" + encodeURIComponent(tid));
      var courses = data.courses || [];
      if (!courses.length) {
        els.teacherCourse.innerHTML = '<option value="">（無任教課程）</option>';
        els.roster.innerHTML = '<tr><td colspan="4" class="empty-row">此教師目前沒有任教課程。</td></tr>';
        return;
      }
      var keep = state.teacherCourse;
      els.teacherCourse.innerHTML = courses
        .map(function (c) {
          return '<option value="' + esc(c.id) + '">' + esc(c.id + " · " + c.name) + "</option>";
        })
        .join("");
      if (keep && courses.some(function (c) { return c.id === keep; })) {
        els.teacherCourse.value = keep;
      }
      state.teacherCourse = els.teacherCourse.value;
      await loadRoster();
      setStatus(els.status, "已載入 " + tid + " 的教學資料", "ok");
    } catch (error) {
      els.roster.innerHTML = '<tr><td colspan="4" class="empty-row">載入失敗：' + esc(error.message) + "</td></tr>";
      setStatus(els.status, "載入失敗", "err");
    }
  }

  async function loadRoster() {
    var tid = currentUid();
    var cid = els.teacherCourse.value;
    state.teacherCourse = cid;
    if (!tid || !cid) return;
    els.roster.innerHTML = '<tr><td colspan="4" class="loading-row">載入名單中…</td></tr>';
    try {
      var data = await api(
        "/api/hw02/roster?tid=" + encodeURIComponent(tid) + "&cid=" + encodeURIComponent(cid)
      );
      var roster = data.roster || [];
      els.teacherMeta.textContent = cid + " · " + roster.length + " 位學生";
      if (!roster.length) {
        els.roster.innerHTML = '<tr><td colspan="4" class="empty-row">目前沒有學生選這門課。</td></tr>';
        return;
      }
      els.roster.innerHTML = roster
        .map(function (r) {
          var value = r.score == null ? "" : String(r.score);
          return (
            "<tr><td><code>" + esc(r.student_id) + "</code></td><td>" + esc(r.student_name) + "</td>" +
            '<td><input class="score-input" type="number" min="0" max="100" step="1" value="' + esc(value) +
            '" data-score-input="' + esc(r.student_id) + '" aria-label="' + esc(r.student_name) + ' 的分數"></td>' +
            '<td><button class="btn-mini is-add" data-save-score="' + esc(r.student_id) + '">登分</button></td></tr>'
          );
        })
        .join("");
    } catch (error) {
      els.roster.innerHTML = '<tr><td colspan="4" class="empty-row">載入失敗：' + esc(error.message) + "</td></tr>";
    }
  }

  async function saveScore(studentId) {
    var cid = els.teacherCourse.value;
    var input = els.roster.querySelector('[data-score-input="' + studentId + '"]');
    if (!input) return;
    var score = input.value.trim();
    if (score === "") {
      window.hwToast("請輸入 0–100 的分數", "error");
      input.focus();
      return;
    }
    try {
      var data = await post("/api/hw02/score", {
        tid: currentUid(),
        cid: cid,
        sid: studentId,
        score: Number(score),
      });
      window.hwToast(data.message || "登分成功", "ok");
      await loadRoster();
    } catch (error) {
      window.hwToast(error.message, "error");
    }
  }

  async function loadAdmin() {
    try {
      var data = await api("/api/hw02/courses");
      var courses = data.courses || [];
      if (!courses.length) {
        els.adminList.innerHTML = '<tr><td colspan="6" class="empty-row">目前沒有任何課程。</td></tr>';
        return;
      }
      els.adminList.innerHTML = courses
        .map(function (c) {
          return (
            "<tr><td><code>" + esc(c.id) + "</code></td><td>" + esc(c.name) + "</td><td>" +
            esc(c.teacher) + "</td><td>" + esc(c.time_slot) + '</td><td class="num">' + esc(c.credits) +
            '</td><td class="num">' + esc(c.enrolled) + " / " + esc(c.capacity) + "</td></tr>"
          );
        })
        .join("");
      setStatus(els.status, "已載入課程清單", "ok");
    } catch (error) {
      els.adminList.innerHTML = '<tr><td colspan="6" class="empty-row">載入失敗：' + esc(error.message) + "</td></tr>";
      setStatus(els.status, "載入失敗", "err");
    }
  }

  function loadView() {
    showPanel(state.role);
    root.querySelectorAll(".role-btn").forEach(function (btn) {
      var active = btn.getAttribute("data-role") === state.role;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (state.role === "student") {
      loadStudent();
    } else if (state.role === "teacher") {
      state.teacherCourse = "";
      loadTeaching();
    } else {
      loadAdmin();
    }
  }

  root.addEventListener("click", function (event) {
    var roleBtn = event.target.closest(".role-btn");
    if (roleBtn) {
      state.role = roleBtn.getAttribute("data-role");
      renderAccountOptions();
      loadView();
      return;
    }
    var selectBtn = event.target.closest("[data-select]");
    if (selectBtn) {
      handleStudentAction("select", selectBtn.getAttribute("data-select"));
      return;
    }
    var dropBtn = event.target.closest("[data-drop]");
    if (dropBtn) {
      handleStudentAction("drop", dropBtn.getAttribute("data-drop"));
      return;
    }
    var saveBtn = event.target.closest("[data-save-score]");
    if (saveBtn) {
      saveScore(saveBtn.getAttribute("data-save-score"));
    }
  });

  els.account.addEventListener("change", function () {
    var user = state.users.filter(function (u) {
      return u.id === currentUid();
    })[0];
    if (user) {
      els.name.textContent = user.name;
      els.roleLabel.textContent = ROLE_LABELS[user.role] + "（" + user.id + "）";
    }
    loadView();
  });

  var filterTimer = null;
  function debouncedSearch() {
    window.clearTimeout(filterTimer);
    filterTimer = window.setTimeout(loadStudent, 180);
  }
  els.kw.addEventListener("input", debouncedSearch);
  els.dept.addEventListener("change", loadStudent);
  var clearBtn = $("school-clear");
  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      els.kw.value = "";
      els.dept.value = "";
      loadStudent();
    });
  }

  els.teacherCourse.addEventListener("change", loadRoster);

  els.adminForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    var fd = new FormData(els.adminForm);
    var payload = {};
    fd.forEach(function (value, key) {
      payload[key] = typeof value === "string" ? value.trim() : value;
    });
    if (!payload.cid || !payload.name || !payload.teacher || !payload.dept) {
      window.hwToast("請完整填寫課號、課名、老師與科系", "error");
      return;
    }
    payload.credits = Number(payload.credits);
    payload.capacity = Number(payload.capacity);
    try {
      var data = await post("/api/hw02/course", payload);
      window.hwToast(data.message || "開課成功", "ok");
      els.adminForm.reset();
      await loadAdmin();
    } catch (error) {
      window.hwToast(error.message, "error");
    }
  });

  var resetBtn = $("school-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", async function () {
      if (!window.confirm("要把校務系統資料還原成種子資料嗎？（會清除剛才的選課、登分與開課）")) return;
      try {
        await post("/api/hw02/reset", {});
        window.hwToast("已還原為種子資料", "ok");
        state.teacherCourse = "";
        loadView();
      } catch (error) {
        window.hwToast(error.message, "error");
      }
    });
  }

  async function init() {
    try {
      var meta = await api("/api/hw02/meta");
      state.users = meta.users || [];
      els.dept.innerHTML =
        '<option value="">全部科系</option>' +
        (meta.depts || [])
          .map(function (d) {
            return '<option value="' + esc(d) + '">' + esc(d) + "</option>";
          })
          .join("");
      renderAccountOptions();
      loadView();
    } catch (error) {
      setStatus(els.status, "無法連線後端", "err");
      els.courses.innerHTML =
        '<tr><td colspan="7" class="empty-row">無法連線：' + esc(error.message) +
        "<br>請以 <code>python server.py</code> 啟動網站。</td></tr>";
    }
  }

  init();
})();
