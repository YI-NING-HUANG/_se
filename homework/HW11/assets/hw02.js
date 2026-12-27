(function () {
  "use strict";

  var root = document.querySelector("[data-school-app]");
  if (!root) return;

  var API_VERSION = 2;

  var state = {
    role: "student",
    users: [],
    depts: [],
    tabs: {
      student: "courses",
      teacher: "courses",
      admin: "courses",
    },
    dash: null,
    requestSeq: 0,
    rosterCourse: "",
    catalog: { kw: "", dept: "", courses: [], loaded: false },
    offline: false,
    offlineStore: null,
    offlineReason: "",
    lastDashError: "",
  };

  var ROLE_LABELS = {
    student: "學生",
    teacher: "教師",
    admin: "管理員",
  };

  var STATUS_LABELS = {
    pending: "待審核",
    approved: "已核准",
    rejected: "已駁回",
    completed: "已完成",
    in_progress: "處理中",
    unpaid: "未繳",
    paid: "已繳",
    present: "出席",
    absent: "缺席",
    late: "遲到",
    leave: "請假",
    reward: "獎勵",
    penalty: "懲處",
  };

  var ATTENDANCE_LABELS = {
    present: "出席",
    absent: "缺席",
    late: "遲到",
    leave: "請假",
  };

  function $(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function num(value, digits) {
    if (value == null || value === "") return "—";
    var n = Number(value);
    if (!isFinite(n)) return esc(value);
    return digits == null ? String(n) : n.toFixed(digits);
  }

  function list(value) {
    return Array.isArray(value) ? value : [];
  }

  function statusBadge(status) {
    var label = STATUS_LABELS[status] || status || "—";
    var kind = "";
    if (status === "approved" || status === "completed" || status === "paid" ||
        status === "present" || status === "reward") kind = "ok";
    else if (status === "pending" || status === "unpaid" || status === "late" ||
             status === "leave" || status === "in_progress") kind = "warn";
    else if (status === "rejected" || status === "absent" || status === "penalty") kind = "err";
    return '<span class="badge ' + kind + '">' + esc(label) + "</span>";
  }

  function setStatus(text, kind) {
    var node = $("school-status");
    if (!node) return;
    node.textContent = text;
    node.className = "status-dot" + (kind ? " is-" + kind : "");
  }

  function setModeBadge(offline) {
    var badge = $("school-mode-badge");
    if (!badge) return;
    badge.textContent = offline
      ? "離線展示 · 瀏覽器內建 v1.3 資料"
      : "真實後端 · Python + SQLite";
    badge.className = "badge " + (offline ? "warn" : "ok");
  }

  function showFallbackNotice(message) {
    var note = $("school-fallback-note");
    if (!note) return;
    note.textContent = message;
    note.hidden = false;
  }

  function hideFallbackNotice() {
    var note = $("school-fallback-note");
    if (note) note.hidden = true;
  }

  function notifyMode() {
    var reason = state.offline ? (state.offlineReason || "offline") : "online";
    document.documentElement.setAttribute("data-hw02-mode", reason);
    try {
      document.dispatchEvent(new CustomEvent("hw02:mode", {
        detail: { offline: state.offline, reason: reason },
      }));
    } catch (error) {
      // 若瀏覽器沒有 CustomEvent，app.js 仍可讀取 data-hw02-mode。
    }
  }

  async function api(path, options) {
    if (state.offline && state.offlineStore) {
      return state.offlineStore.request(path, options || {});
    }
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
    var select = $("school-account");
    return select ? select.value : "";
  }

  function studentUsers() {
    return state.users.filter(function (u) { return u.role === "student"; });
  }

  function userByNameOrId(id) {
    return state.users.filter(function (u) { return u.id === id; })[0];
  }

  function table(headers, rows, emptyText, compact) {
    var head = headers.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("");
    var body = rows.length
      ? rows.join("")
      : '<tr><td colspan="' + headers.length + '" class="empty-row">' + esc(emptyText || "尚無資料") + "</td></tr>";
    return (
      '<div class="school-table-wrap"><table class="school-table' + (compact ? " is-compact" : "") + '">' +
      "<thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>"
    );
  }

  function stats(items) {
    return (
      '<div class="dash-stats">' +
      items.map(function (item) {
        return (
          '<div class="dash-stat"><span>' + esc(item[0]) + "</span><strong>" +
          esc(item[1]) + "</strong>" +
          (item[2] ? "<small>" + esc(item[2]) + "</small>" : "") + "</div>"
        );
      }).join("") +
      "</div>"
    );
  }

  function btnPost(label, action, payload, cls) {
    return (
      '<button class="' + (cls || "btn-mini") + '" type="button" data-post-action="' +
      esc(action) + '" data-payload="' + esc(JSON.stringify(payload || {})) + '">' +
      esc(label) + "</button>"
    );
  }

  function courseOptions(courses, selected) {
    if (!courses.length) return '<option value="">（無課程）</option>';
    return courses.map(function (c) {
      var id = c.id || c.course_id;
      return '<option value="' + esc(id) + '"' + (id === selected ? " selected" : "") + ">" +
        esc(id + " · " + (c.name || c.course_name || "")) + "</option>";
    }).join("");
  }

  function studentOptions(selected) {
    var users = studentUsers();
    if (!users.length) return '<option value="">（無學生）</option>';
    return users.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === selected ? " selected" : "") + ">" +
        esc(u.id + " · " + u.name) + "</option>";
    }).join("");
  }

  function profileForm(profile) {
    profile = profile || {};
    return (
      '<form class="school-form" data-op="update_profile">' +
        '<div class="form-grid">' +
          '<label class="field">電子郵件 <input name="email" type="email" value="' + esc(profile.email || "") + '"></label>' +
          '<label class="field">電話 <input name="phone" value="' + esc(profile.phone || "") + '"></label>' +
          '<label class="field" style="grid-column:1/-1">地址 <input name="address" value="' + esc(profile.address || "") + '"></label>' +
        "</div>" +
        '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">更新個人資料</button></div>' +
      "</form>"
    );
  }

  function announcementFeed(items) {
    items = list(items);
    if (!items.length) return '<p class="empty-row">目前沒有公告。</p>';
    return (
      '<ul class="school-feed">' +
      items.map(function (a) {
        return (
          "<li><strong>" + esc(a.title) + "</strong>" +
          '<small>' + esc(a.author || "") + " · " + esc(a.created_at || "") +
          (a.audience ? " · " + esc(a.audience) : "") + "</small>" +
          "<p>" + esc(a.content) + "</p></li>"
        );
      }).join("") +
      "</ul>"
    );
  }

  function renderAccountOptions() {
    var select = $("school-account");
    var accounts = state.users.filter(function (u) { return u.role === state.role; });
    select.innerHTML = accounts.map(function (u) {
      return '<option value="' + esc(u.id) + '">' + esc(u.id + " · " + u.name) + "</option>";
    }).join("");
    updateBanner();
  }

  function updateBanner() {
    var user = userByNameOrId(currentUid());
    var name = $("school-name");
    var roleLabel = $("school-role-label");
    if (!name || !roleLabel) return;
    if (!user) {
      name.textContent = "—";
      roleLabel.textContent = "";
      return;
    }
    name.textContent = user.name;
    roleLabel.textContent = ROLE_LABELS[user.role] + "（" + user.id + "）";
  }

  function renderTabs() {
    root.querySelectorAll("[data-role-tab]").forEach(function (btn) {
      var active = btn.getAttribute("data-role-tab") === state.role &&
        btn.getAttribute("data-tab-key") === state.tabs[state.role];
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function showPanel(role) {
    root.querySelectorAll("[data-role-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-role-panel") !== role;
    });
    renderTabs();
  }

  function syllabusDetail(course, syllabus) {
    return (
      '<div class="school-syllabus-detail">' +
        "<strong>" + esc(course.id) + " · " + esc(course.name || syllabus.course_name || "") + " 課綱</strong>" +
        "<p><b>課程簡介：</b>" + esc(syllabus.description || "—") + "</p>" +
        "<p><b>教學目標：</b>" + esc(syllabus.objectives || "—") + "</p>" +
        "<p><b>評量方式：</b>" + esc(syllabus.grading || "—") + "</p>" +
        "<p><b>課程進度：</b>" + esc(syllabus.schedule || "—") + "</p>" +
        "<p><b>教材：</b>" + esc(syllabus.materials || "—") + "</p>" +
        '<p class="muted">更新者：' + esc(syllabus.updated_by || "—") +
        " · 更新時間：" + esc(syllabus.updated_at || "—") + "</p>" +
      "</div>"
    );
  }

  function scheduleRows(d) {
    var syllabi = {};
    list(d.syllabi).forEach(function (syllabus) {
      syllabi[syllabus.course_id] = syllabus;
    });
    var rows = [];
    list(d.schedule).forEach(function (c) {
      var syllabus = syllabi[c.id];
      var syllabusBtn = syllabus
        ? ' <button class="btn-mini" type="button" data-syllabus-toggle="' + esc(c.id) +
          '" aria-expanded="false">看課綱</button>'
        : "";
      rows.push(
        "<tr><td><code>" + esc(c.id) + "</code></td><td>" + esc(c.name) +
        '<br><small class="muted">' + esc(c.teacher || "") + " · " + esc(c.dept || "") + "</small></td>" +
        "<td>" + esc(c.time_slot || "") + "</td>" +
        '<td class="num">' + esc(c.credits) + "</td>" +
        "<td>" + btnPost("退選", "drop", { cid: c.id }, "btn-mini is-danger") + syllabusBtn + "</td></tr>"
      );
      if (syllabus) {
        rows.push(
          '<tr class="school-syllabus-row" data-syllabus-row="' + esc(c.id) + '" hidden>' +
          '<td colspan="5">' + syllabusDetail(c, syllabus) + "</td></tr>"
        );
      }
    });
    return rows;
  }

  function renderStudentCourses(d) {
    var courses = list(d.schedule);
    var evals = list(d.evaluations);
    var addReqs = list(d.add_requests);
    var cat = state.catalog;
    var deptOptions = '<option value="">全部科系</option>' + state.depts.map(function (dept) {
      return '<option value="' + esc(dept) + '"' + (dept === cat.dept ? " selected" : "") + ">" + esc(dept) + "</option>";
    }).join("");
    return (
      '<section class="school-section">' +
        "<h4>我的課表</h4>" +
        stats([
          ["目前選課", courses.length + " 門"],
          ["學分", (d.credits || 0) + " / " + (d.max_credits || 25)],
          ["加權平均", num(d.avg, 2)],
          ["GPA", num(d.gpa, 2)],
        ]) +
        table(["課號", "課程", "時間", "學分", "動作"], scheduleRows(d), "尚未選課，從下方課程目錄加選。") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>課程目錄（加選／退選與擋修）</h4>" +
        '<form class="school-toolbar" data-catalog-search>' +
          '<label class="field">關鍵字 <input id="school-catalog-kw" type="search" value="' + esc(cat.kw) + '" placeholder="課號、課名或老師"></label>' +
          '<label class="field">科系 <select id="school-catalog-dept">' + deptOptions + "</select></label>" +
          '<button class="btn btn-ghost btn-sm" type="submit">查詢課程</button>' +
        "</form>" +
        '<div id="school-catalog"><p class="loading-row">載入課程目錄中…</p></div>' +
      "</section>" +
      '<section class="school-section">' +
        "<h4>加選與加簽申請</h4>" +
        '<form class="school-form" data-op="request_add">' +
          '<div class="form-grid">' +
            '<label class="field">課程課號 <input name="course_id" placeholder="例如 CS302" list="school-add-courses"></label>' +
            '<datalist id="school-add-courses">' +
            state.catalog.courses.map(function (c) {
              return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
            }).join("") +
            "</datalist>" +
            '<label class="field">理由 <input name="reason" placeholder="專題需要、衝堂請老師加簽"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">送出加簽申請</button></div>' +
        "</form>" +
        table(["課號", "課名", "狀態", "審核備註"], addReqs.map(function (r) {
          return "<tr><td><code>" + esc(r.course_id) + "</code></td><td>" + esc(r.course_name) +
            "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.review_note || "—") + "</td></tr>";
        }), "尚無加簽申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>期末教學評量</h4>" +
        '<form class="school-form" data-op="submit_evaluation">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(courses) + "</select></label>" +
            '<label class="field">評分 <select name="rating"><option value="5">5 非常滿意</option><option value="4">4 滿意</option><option value="3">3 普通</option><option value="2">2 不滿意</option><option value="1">1 非常不滿意</option></select></label>' +
            '<label class="field" style="grid-column:1/-1">回饋 <input name="comment" placeholder="回饋意見（可留空）"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">送出評量</button></div>' +
        "</form>" +
        table(["課號", "課程", "評分", "回饋", "填寫時間"], evals.map(function (e) {
          return "<tr><td><code>" + esc(e.course_id) + "</code></td><td>" + esc(e.course_name || "") +
            "</td><td>" + esc(e.rating) + " 分</td><td>" + esc(e.comment || "—") + "</td><td>" + esc(e.submitted_at || "") + "</td></tr>";
        }), "尚未填寫評量") +
      "</section>"
    );
  }

  function renderCatalog() {
    var node = $("school-catalog");
    if (!node) return;
    var courses = state.catalog.courses;
    if (!state.catalog.loaded) {
      node.innerHTML = '<p class="loading-row">載入課程目錄中…</p>';
      return;
    }
    if (!courses.length) {
      node.innerHTML = '<p class="empty-row">找不到符合條件的課程。</p>';
      return;
    }
    var rows = courses.map(function (c) {
      var mine = Boolean(c.mine);
      var full = c.enrolled >= c.capacity;
      var action = mine
        ? btnPost("退選", "drop", { cid: c.id }, "btn-mini is-danger")
        : full
          ? '<button class="btn-mini" type="button" disabled>額滿</button>'
          : btnPost("加選", "select", { cid: c.id }, "btn-mini is-add");
      var stateBadge = mine
        ? '<span class="badge ok">已選</span>'
        : full
          ? '<span class="badge warn">額滿</span>'
          : '<span class="badge">可選</span>';
      return (
        "<tr" + (mine ? ' class="is-mine"' : "") + "><td><code>" + esc(c.id) + "</code></td><td>" +
        esc(c.name) + '<br><small class="muted">' + esc(c.teacher) + " · " + esc(c.dept) +
        "</small></td><td>" + esc(c.time_slot) + '</td><td class="num">' + esc(c.credits) +
        '</td><td class="num">' + esc(c.enrolled) + " / " + esc(c.capacity) +
        "</td><td>" + stateBadge + "</td><td>" + action + "</td></tr>"
      );
    });
    node.innerHTML = table(["課號", "課程", "時間", "學分", "人數", "狀態", "動作"], rows, "找不到課程");
  }

  async function fetchCatalog() {
    state.catalog.loaded = false;
    renderCatalog();
    try {
      var data = await api(
        "/api/hw02/courses?kw=" + encodeURIComponent(state.catalog.kw) +
        "&dept=" + encodeURIComponent(state.catalog.dept) +
        "&uid=" + encodeURIComponent(currentUid())
      );
      state.catalog.courses = list(data.courses);
      state.catalog.loaded = true;
      renderCatalog();
    } catch (error) {
      var node = $("school-catalog");
      if (node) node.innerHTML = '<p class="empty-row">課程目錄載入失敗：' + esc(error.message) + "</p>";
    }
  }

  function renderStudentGrades(d) {
    var grad = d.graduation || {};
    var rank = d.rank || {};
    var gradeRows = list(d.grades).map(function (g) {
      return "<tr><td><code>" + esc(g.id) + "</code></td><td>" + esc(g.name) +
        '</td><td class="num">' + esc(g.credits) + "</td><td>" +
        (g.score == null ? '<span class="badge">未登分</span>' : esc(g.score)) + "</td></tr>";
    });
    var serviceRows = list(d.service_requests).map(function (r) {
      return "<tr><td>" + esc(r.request_type) + "</td><td>" + esc(r.detail || "—") +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.reply || "—") +
        "</td><td>" + esc(r.created_at || "") + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>成績、排名與畢業學分</h4>" +
        stats([
          ["加權平均", num(d.avg, 2)],
          ["GPA", num(d.gpa, 2)],
          ["班排名", rank.rank ? rank.rank + " / " + rank.total : "—"],
          ["畢業學分", (grad.passed || 0) + " / " + (grad.required || 128),
            "剩 " + (grad.remaining || 0) + " 學分"],
        ]) +
        table(["課號", "課程", "學分", "分數"], gradeRows, "尚無成績紀錄") +
        '<p class="hint">修課中 ' + esc(grad.in_progress || 0) + " 學分、未及格 " +
        esc(grad.failed || 0) + " 學分、到課率 " + esc(num((d.attendance_summary || {}).present_rate, 1)) + "%。</p>" +
      "</section>" +
      '<section class="school-section">' +
        "<h4>學籍與一般行政申請</h4>" +
        '<form class="school-form" data-op="service_request">' +
          '<div class="form-grid">' +
            '<label class="field">項目 <select name="request_type"><option>在學證明</option><option>成績單</option><option>轉系</option><option>輔系</option><option>休學</option><option>復學</option><option>退學</option><option>其他</option></select></label>' +
            '<label class="field">說明 <input name="detail" placeholder="申請說明"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">送出申請</button></div>' +
        "</form>" +
        table(["項目", "說明", "狀態", "回覆", "時間"], serviceRows, "尚無行政申請") +
      "</section>"
    );
  }

  function renderStudentLife(d) {
    var att = d.attendance_summary || {};
    var attRows = list(d.attendance).map(function (a) {
      return "<tr><td>" + esc(a.date) + "</td><td>" + esc(a.course_name || a.course_id) +
        "</td><td>" + statusBadge(a.status) + "</td><td>" + esc(a.note || "—") +
        "</td><td>" + esc(a.recorded_by || "—") + "</td></tr>";
    });
    var leaveRows = list(d.leave_requests).map(function (r) {
      return "<tr><td>" + esc(r.date) + "</td><td>" + esc(r.course_name || r.course_id) +
        "</td><td>" + esc(r.reason) + "</td><td>" + statusBadge(r.status) +
        "</td><td>" + esc(r.review_note || "—") + "</td></tr>";
    });
    var lifeRows = list(d.life_records).map(function (r) {
      return "<tr><td>" + esc(r.date) + "</td><td>" + statusBadge(r.kind) + "</td><td>" +
        esc(r.title) + '</td><td class="num">' + esc(r.points) + "</td><td>" +
        esc(r.detail || "—") + "</td></tr>";
    });
    var dormRows = list(d.dorm_applications).map(function (r) {
      return "<tr><td>" + esc(r.semester) + "</td><td>" + esc(r.building) + "</td><td>" +
        statusBadge(r.status) + "</td><td>" + esc(r.review_note || "—") + "</td></tr>";
    });
    var parkRows = list(d.parking_applications).map(function (r) {
      return "<tr><td>" + esc(r.vehicle_type) + "</td><td>" + esc(r.plate) + "</td><td>" +
        statusBadge(r.status) + "</td><td>" + esc(r.review_note || "—") + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>出缺席</h4>" +
        stats([
          ["出席", att.present || 0],
          ["遲到", att.late || 0],
          ["缺席", att.absent || 0],
          ["請假", att.leave || 0],
          ["到課率", num(att.present_rate, 1) + "%"],
        ]) +
        table(["日期", "課程", "狀態", "備註", "登記老師"], attRows, "尚無出缺席紀錄") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>請假申請</h4>" +
        '<form class="school-form" data-op="apply_leave">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(list(d.schedule)) + "</select></label>" +
            '<label class="field">日期 <input name="date" type="date"></label>' +
            '<label class="field" style="grid-column:1/-1">原因 <input name="reason" placeholder="請假原因"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">送出請假</button></div>' +
        "</form>" +
        table(["日期", "課程", "原因", "狀態", "備註"], leaveRows, "尚無請假申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>生活紀錄</h4>" +
        table(["日期", "類型", "標題", "加減分", "說明"], lifeRows, "尚無生活紀錄") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>住宿與停車證</h4>" +
        '<div class="school-two-col">' +
          '<div><form class="school-form" data-op="apply_dorm">' +
            '<div class="form-grid">' +
              '<label class="field">學期 <input name="semester" placeholder="114-2"></label>' +
              '<label class="field">棟別 <input name="building" placeholder="男宿 A 棟"></label>' +
              '<label class="field">理由 <input name="reason" placeholder="可留空"></label>' +
            "</div>" +
            '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">申請住宿</button></div>' +
          "</form>" + table(["學期", "棟別", "狀態", "備註"], dormRows, "尚無住宿申請", true) + "</div>" +
          '<div><form class="school-form" data-op="apply_parking">' +
            '<div class="form-grid">' +
              '<label class="field">車種 <select name="vehicle_type"><option>機車</option><option>汽車</option><option>腳踏車</option></select></label>' +
              '<label class="field">車牌 <input name="plate" placeholder="ABC-123"></label>' +
            "</div>" +
            '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">申請停車證</button></div>' +
          "</form>" + table(["車種", "車牌", "狀態", "備註"], parkRows, "尚無停車證申請", true) + "</div>" +
        "</div>" +
      "</section>"
    );
  }

  function renderStudentFinance(d) {
    var billRows = list(d.bills).map(function (b) {
      var action = b.status === "unpaid"
        ? btnPost("繳費", "pay_bill", { bill_id: b.id }, "btn-mini is-add")
        : '<span class="muted">—</span>';
      return "<tr><td>" + esc(b.semester) + "</td><td>" + esc(b.item) +
        '</td><td class="num">' + esc(b.amount) + "</td><td>" + esc(b.due_date) +
        "</td><td>" + statusBadge(b.status) + "</td><td>" + esc(b.paid_at || "—") +
        "</td><td>" + action + "</td></tr>";
    });
    var loanRows = list(d.loans).map(function (r) {
      return "<tr><td>" + esc(r.semester) + '</td><td class="num">' + esc(r.amount) +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.review_note || "—") + "</td></tr>";
    });
    var schRows = list(d.scholarships).map(function (s) {
      var appStatus = s.application_status;
      var action = appStatus
        ? statusBadge(appStatus)
        : btnPost("申請", "apply_scholarship", { scholarship_id: s.id }, "btn-mini is-add");
      return "<tr><td><code>" + esc(s.id) + "</code></td><td>" + esc(s.name) +
        '</td><td class="num">' + esc(s.amount) + "</td><td>" + esc(s.deadline) +
        "</td><td>" + esc(s.requirement || "—") + "</td><td>" + action + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>繳費單</h4>" +
        '<p class="hint">依期限排序；未繳項目可直接繳費，後端會檢查是否為自己的繳費單。</p>' +
        table(["學期", "項目", "金額", "期限", "狀態", "繳費時間", "操作"], billRows, "尚無繳費單") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>助學貸款</h4>" +
        '<form class="school-form" data-op="apply_loan">' +
          '<div class="form-grid">' +
            '<label class="field">學期 <input name="semester" placeholder="114-2"></label>' +
            '<label class="field">金額 <input name="amount" type="number" min="1" max="2000000" value="30000"></label>' +
            '<label class="field">備註 <input name="note" placeholder="可留空"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">申請助學貸款</button></div>' +
        "</form>" +
        table(["學期", "金額", "狀態", "審核備註"], loanRows, "尚無貸款申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>獎助學金</h4>" +
        table(["代號", "名稱", "金額", "截止", "條件", "申請狀態"], schRows, "尚無獎助學金") +
      "</section>"
    );
  }

  function renderStudentLms(d) {
    var matRows = list(d.materials).map(function (m) {
      return "<tr><td><code>" + esc(m.course_id) + "</code></td><td>" + esc(m.title) +
        "</td><td>" + esc(m.kind) + "</td><td>" + esc(m.content || "—") +
        "</td><td>" + esc(m.created_at || "") + "</td></tr>";
    });
    var assignmentCards = list(d.assignments).map(function (a) {
      var submitted = a.submission_id != null;
      var status = a.score != null
        ? "已批改 " + a.score + " 分"
        : submitted ? "已繳交，待批改" : "未繳交";
      var feedback = a.feedback ? '<p class="hint">批改回饋：' + esc(a.feedback) + "</p>" : "";
      return (
        '<article class="school-card">' +
          "<div><strong>" + esc(a.title) + '</strong><span class="badge">' + esc(a.course_id) +
          "</span></div>" +
          '<p class="hint">截止 ' + esc(a.due_date || "未定") + " · " + esc(status) + "</p>" +
          feedback +
          '<form class="school-form" data-op="submit_assignment">' +
            '<input type="hidden" name="assignment_id" value="' + esc(a.assignment_id) + '">' +
            '<label class="field">作業內容 <textarea name="content" rows="2" placeholder="輸入作業內容">' +
            esc(a.submission_content || "") + "</textarea></label>" +
            '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">' +
            (submitted ? "重新繳交" : "繳交作業") + "</button></div>" +
          "</form>" +
        "</article>"
      );
    }).join("");
    return (
      '<section class="school-section">' +
        "<h4>課程教材</h4>" +
        table(["課號", "標題", "類型", "內容", "上傳時間"], matRows, "尚無教材") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>作業與繳交</h4>" +
        (assignmentCards || '<p class="empty-row">尚無作業。</p>') +
      "</section>"
    );
  }

  function renderProfileSection(d) {
    return (
      '<section class="school-section">' +
        "<h4>個人資料維護</h4>" +
        profileForm(d.profile) +
      "</section>"
    );
  }

  function renderAnnouncementSection(d) {
    return (
      '<section class="school-section">' +
        "<h4>公告</h4>" +
        announcementFeed(d.announcements) +
      "</section>"
    );
  }

  function renderStudentAdmin(d) {
    var serviceRows = list(d.service_requests).map(function (r) {
      return "<tr><td>" + esc(r.request_type) + "</td><td>" + esc(r.detail || "—") +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.reply || "—") +
        "</td><td>" + esc(r.created_at || "") + "</td></tr>";
    });
    return (
      renderAnnouncementSection(d) +
      '<section class="school-section">' +
        "<h4>我的行政申請</h4>" +
        table(["項目", "說明", "狀態", "回覆", "送出時間"], serviceRows, "尚無行政申請") +
      "</section>" +
      renderProfileSection(d)
    );
  }

  function reviewForm(op, idName, id, notePlaceholder, approveText) {
    return (
      '<form class="school-inline-form" data-op="' + esc(op) + '">' +
        '<input type="hidden" name="' + esc(idName) + '" value="' + esc(id) + '">' +
        '<input name="note" placeholder="' + esc(notePlaceholder || "備註") + '">' +
        '<button class="btn-mini is-add" type="submit" name="approve" value="1">' +
        esc(approveText || "核准") + "</button>" +
        '<button class="btn-mini is-danger" type="submit" name="approve" value="0">駁回</button>' +
      "</form>"
    );
  }

  function renderTeacherCourses(d) {
    var courses = list(d.courses);
    var courseRows = courses.map(function (c) {
      return "<tr><td><code>" + esc(c.id) + "</code></td><td>" + esc(c.name) +
        "</td><td>" + esc(c.dept) + "</td><td>" + esc(c.time_slot) +
        '</td><td class="num">' + esc(c.enrolled) + " / " + esc(c.capacity) + "</td></tr>";
    });
    var sylRows = list(d.syllabi).map(function (s) {
      return "<tr><td><code>" + esc(s.course_id) + "</code></td><td>" + esc(s.description || "—") +
        "</td><td>" + esc(s.grading || "—") + "</td><td>" + esc(s.updated_by || "") +
        "</td><td>" + esc(s.updated_at || "") + "</td></tr>";
    });
    var addRows = list(d.add_requests).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_add", "req_id", r.id, "審核備註", "核准加簽")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        '</td><td><code>' + esc(r.course_id) + "</code></td><td>" + esc(r.reason || "—") +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.review_note || "—") +
        "</td><td>" + action + "</td></tr>";
    });
    var evalRows = list(d.evaluations).map(function (e) {
      return "<tr><td><code>" + esc(e.course_id) + "</code></td><td>" + esc(e.course_name || "") +
        "</td><td>" + esc(e.student_name || e.student_id) + "</td><td>" + esc(e.rating) +
        " 分</td><td>" + esc(e.comment || "—") + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>任教課程</h4>" +
        table(["課號", "課名", "科系", "時間", "人數"], courseRows, "目前無任教課程") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>上傳／更新課綱</h4>" +
        '<form class="school-form" data-op="upload_syllabus">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(courses) + "</select></label>" +
            '<label class="field">評量方式 <input name="grading" placeholder="作業 40%、期末 60%"></label>' +
            '<label class="field" style="grid-column:1/-1">課程簡介 <textarea name="description" rows="2"></textarea></label>' +
            '<label class="field">教學目標 <textarea name="objectives" rows="2"></textarea></label>' +
            '<label class="field">課程進度 <textarea name="schedule" rows="2"></textarea></label>' +
            '<label class="field" style="grid-column:1/-1">教材 <input name="materials" placeholder="主要教材"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">儲存課綱</button></div>' +
        "</form>" +
        table(["課號", "簡介", "評量", "更新者", "更新時間"], sylRows, "尚未上傳課綱") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>加簽審核</h4>" +
        table(["學生", "課程", "理由", "狀態", "審核備註", "動作"], addRows, "尚無加簽申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>教學評量回饋</h4>" +
        table(["課號", "課程", "學生", "評分", "回饋"], evalRows, "尚無評量回饋") +
      "</section>"
    );
  }

  function renderTeacherGrades(d) {
    var statsRows = list(d.course_stats).map(function (s) {
      return "<tr><td><code>" + esc(s.course_id) + "</code></td><td>" + esc(s.course_name) +
        '</td><td class="num">' + esc(s.roster_count) + '</td><td class="num">' + esc(s.graded_count) +
        '</td><td class="num">' + esc(num(s.avg_score, 2)) + '</td><td class="num">' +
        esc(s.pass_count) + '</td><td class="num">' + esc(s.evaluation_count) +
        '</td><td class="num">' + esc(num(s.evaluation_avg, 2)) + "</td></tr>";
    });
    var courses = list(d.courses);
    var ids = courses.map(function (c) { return c.id; });
    if (!state.rosterCourse || ids.indexOf(state.rosterCourse) === -1) {
      state.rosterCourse = ids[0] || "";
    }
    return (
      '<section class="school-section">' +
        "<h4>課程學習統計</h4>" +
        table(["課號", "課程", "選課", "已登分", "平均", "及格數", "評量數", "評量平均"], statsRows, "尚無課程統計") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>課堂登分</h4>" +
        '<div class="school-toolbar"><label class="field">選擇課程 <select id="school-roster-course">' +
        courseOptions(courses, state.rosterCourse) + "</select></label></div>" +
        '<div id="school-roster"><p class="loading-row">載入名單中…</p></div>' +
      "</section>"
    );
  }

  async function loadRoster() {
    var node = $("school-roster");
    if (!node) return;
    var select = $("school-roster-course");
    if (select) state.rosterCourse = select.value;
    var cid = state.rosterCourse;
    var tid = currentUid();
    if (!cid || !tid) {
      node.innerHTML = '<p class="empty-row">此帳號目前沒有任教課程。</p>';
      return;
    }
    node.innerHTML = '<p class="loading-row">載入名單中…</p>';
    try {
      var data = await api(
        "/api/hw02/roster?tid=" + encodeURIComponent(tid) + "&cid=" + encodeURIComponent(cid)
      );
      var roster = list(data.roster);
      var rows = roster.map(function (r) {
        var value = r.score == null ? "" : String(r.score);
        return (
          "<tr><td><code>" + esc(r.student_id) + "</code></td><td>" + esc(r.student_name) +
          '</td><td><input class="score-input" type="number" min="0" max="100" step="1" value="' +
          esc(value) + '" data-score-input="' + esc(r.student_id) + '" aria-label="' +
          esc(r.student_name) + ' 的分數"></td><td>' +
          '<button class="btn-mini is-add" type="button" data-save-score="' + esc(r.student_id) +
          '">登分</button></td></tr>'
        );
      });
      node.innerHTML = table(["學號", "姓名", "分數（0–100）", "動作"], rows, "目前沒有學生選這門課。");
    } catch (error) {
      node.innerHTML = '<p class="empty-row">名單載入失敗：' + esc(error.message) + "</p>";
    }
  }

  async function saveScore(studentId) {
    var tid = currentUid();
    var cid = $("school-roster-course") ? $("school-roster-course").value : "";
    if (!cid) {
      window.hwToast("請先選擇課程", "error");
      return;
    }
    var input = document.querySelector('[data-score-input="' + studentId + '"]');
    if (!input) return;
    var raw = input.value.trim();
    if (raw === "") {
      window.hwToast("請輸入 0–100 的分數", "error");
      input.focus();
      return;
    }
    setStatus("登分中…", "busy");
    try {
      var data = await post("/api/hw02/score", {
        tid: tid,
        cid: cid,
        sid: studentId,
        score: Number(raw),
      });
      window.hwToast(data.message || "登分成功", "ok");
      await loadDash();
    } catch (error) {
      window.hwToast(error.message, "error");
      setStatus(error.message, "err");
    }
  }

  function renderTeacherLife(d) {
    var courses = list(d.courses);
    var attRows = list(d.attendance_records).map(function (a) {
      return "<tr><td>" + esc(a.date) + "</td><td><code>" + esc(a.course_id) + "</code> " +
        esc(a.student_id) + " " + esc(a.student_name || "") + "</td><td>" +
        statusBadge(a.status) + "</td><td>" + esc(a.note || "—") + "</td></tr>";
    });
    var leaveRows = list(d.leave_requests).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_leave", "leave_id", r.id, "審核備註", "核准請假")
        : '<span class="muted">已處理</span>';
      return "<tr><td>" + esc(r.date) + "</td><td><code>" + esc(r.student_id) + "</code> " +
        esc(r.student_name || "") + "</td><td>" + esc(r.course_id) + "</td><td>" +
        esc(r.reason || "—") + "</td><td>" + statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>登記出缺席</h4>" +
        '<form class="school-form" data-op="record_attendance">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(courses) + "</select></label>" +
            '<label class="field">學生 <select name="student_id">' + studentOptions() + "</select></label>" +
            '<label class="field">日期 <input name="date" type="date"></label>' +
            '<label class="field">狀態 <select name="status"><option value="present">出席</option><option value="absent">缺席</option><option value="late">遲到</option><option value="leave">請假</option></select></label>' +
            '<label class="field" style="grid-column:1/-1">備註 <input name="note" placeholder="可留空"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">登記</button></div>' +
        "</form>" +
        table(["日期", "學生", "狀態", "備註"], attRows, "尚無出缺席資料") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>請假審核</h4>" +
        table(["日期", "學生", "課程", "原因", "狀態", "動作"], leaveRows, "尚無請假申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>登錄生活紀錄</h4>" +
        '<form class="school-form" data-op="add_life">' +
          '<div class="form-grid">' +
            '<label class="field">學生 <select name="student_id">' + studentOptions() + "</select></label>" +
            '<label class="field">類型 <select name="kind"><option value="reward">獎勵</option><option value="penalty">懲處</option></select></label>' +
            '<label class="field">標題 <input name="title" placeholder="紀錄標題"></label>' +
            '<label class="field">加減分 <input name="points" type="number" min="-100" max="100" value="1"></label>' +
            '<label class="field">日期 <input name="date" type="date"></label>' +
            '<label class="field">說明 <input name="detail" placeholder="可留空"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">新增生活紀錄</button></div>' +
        "</form>" +
      "</section>"
    );
  }

  function renderTeacherFinance(d) {
    var schRows = list(d.scholarship_apps).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_scholarship", "app_id", r.id, "推薦備註", "推薦核准")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.scholarship_name) + '</td><td class="num">' + esc(r.amount) +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    var loanRows = list(d.loans).map(function (r) {
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.semester) + '</td><td class="num">' + esc(r.amount) +
        "</td><td>" + statusBadge(r.status) + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>獎助學金推薦審核</h4>" +
        table(["學生", "獎助學金", "金額", "狀態", "動作"], schRows, "尚無獎助學金申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>學生助學貸款（參考）</h4>" +
        table(["學生", "學期", "金額", "狀態"], loanRows, "尚無貸款申請") +
      "</section>"
    );
  }

  function renderTeacherLms(d) {
    var courses = list(d.courses);
    var matRows = list(d.materials).map(function (m) {
      return "<tr><td><code>" + esc(m.course_id) + "</code></td><td>" + esc(m.title) +
        "</td><td>" + esc(m.kind) + "</td><td>" + esc(m.content || "—") +
        "</td><td>" + esc(m.created_at || "") + "</td></tr>";
    });
    var assignRows = list(d.assignments).map(function (a) {
      return "<tr><td><code>" + esc(a.course_id) + "</code></td><td>" + esc(a.title) +
        "</td><td>" + esc(a.due_date || "—") + '</td><td class="num">' + esc(a.submission_count || 0) +
        "</td></tr>";
    });
    var subRows = list(d.submissions).map(function (s) {
      return (
        '<tr><td>' + esc(s.assignment_title) + '<br><small class="muted">' + esc(s.course_name || "") +
        "</small></td><td><code>" + esc(s.student_id) + "</code> " + esc(s.student_name || "") +
        "</td><td>" + esc(s.content) + "</td><td>" +
        (s.score == null ? '<span class="badge">未批改</span>' : '<span class="badge ok">' + esc(s.score) + " 分</span>") +
        '<form class="school-inline-form" data-op="grade_submission">' +
          '<input type="hidden" name="submission_id" value="' + esc(s.id) + '">' +
          '<input class="score-input" name="score" type="number" min="0" max="100" value="' +
          esc(s.score == null ? "" : s.score) + '" placeholder="分數">' +
          '<input name="feedback" value="' + esc(s.feedback || "") + '" placeholder="回饋">' +
          '<button class="btn-mini is-add" type="submit">批改</button>' +
        "</form></td></tr>"
      );
    });
    return (
      '<section class="school-section">' +
        "<h4>上傳教材</h4>" +
        '<form class="school-form" data-op="add_material">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(courses) + "</select></label>" +
            '<label class="field">類型 <input name="kind" value="講義"></label>' +
            '<label class="field">標題 <input name="title" placeholder="教材標題"></label>' +
            '<label class="field">內容 <input name="content" placeholder="教材內容或連結"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">新增教材</button></div>' +
        "</form>" +
        table(["課號", "標題", "類型", "內容", "建立時間"], matRows, "尚無教材") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>建立作業</h4>" +
        '<form class="school-form" data-op="create_assignment">' +
          '<div class="form-grid">' +
            '<label class="field">課程 <select name="course_id">' + courseOptions(courses) + "</select></label>" +
            '<label class="field">截止日 <input name="due_date" type="date"></label>' +
            '<label class="field">標題 <input name="title" placeholder="作業標題"></label>' +
            '<label class="field">說明 <input name="description" placeholder="作業說明"></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">建立作業</button></div>' +
        "</form>" +
        table(["課號", "作業", "截止", "繳交數"], assignRows, "尚無作業") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>作業批改</h4>" +
        table(["作業", "學生", "內容", "狀態與批改"], subRows, "尚無作業繳交") +
      "</section>"
    );
  }

  function renderTeacherAdmin(d) {
    var queue = list(d.service_queue || d.service_requests).map(function (r) {
      var action = r.status === "pending" || r.status === "in_progress"
        ? '<form class="school-inline-form" data-op="review_service">' +
            '<input type="hidden" name="req_id" value="' + esc(r.id) + '">' +
            '<input name="reply" placeholder="回覆內容">' +
            '<select name="status"><option value="completed">已完成</option><option value="in_progress">處理中</option><option value="rejected">駁回</option></select>' +
            '<button class="btn-mini is-add" type="submit">回覆</button>' +
          "</form>"
        : '<span class="muted">—</span>';
      return "<tr><td><code>" + esc(r.user_id) + "</code> " + esc(r.user_name || "") +
        "</td><td>" + esc(r.request_type) + "</td><td>" + esc(r.detail || "—") +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.reply || "—") +
        "</td><td>" + action + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>發布公告</h4>" +
        '<form class="school-form" data-op="post_announcement">' +
          '<div class="form-grid">' +
            '<label class="field">標題 <input name="title" placeholder="公告標題"></label>' +
            '<label class="field">對象 <select name="audience"><option value="all">全體</option><option value="student">學生</option><option value="teacher">教師</option></select></label>' +
            '<label class="field" style="grid-column:1/-1">內容 <textarea name="content" rows="2" placeholder="公告內容"></textarea></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">發布公告</button></div>' +
        "</form>" +
        announcementFeed(d.announcements) +
      "</section>" +
      '<section class="school-section">' +
        "<h4>行政申請回覆</h4>" +
        table(["申請人", "項目", "說明", "狀態", "回覆", "處理"], queue, "尚無行政申請") +
      "</section>" +
      renderProfileSection(d)
    );
  }

  function renderAdminCourses(d) {
    var rows = list(d.courses).map(function (c) {
      return "<tr><td><code>" + esc(c.id) + "</code></td><td>" + esc(c.name) +
        "</td><td>" + esc(c.teacher) + "</td><td>" + esc(c.dept) + "</td><td>" +
        esc(c.time_slot) + '</td><td class="num">' + esc(c.credits) +
        '</td><td class="num">' + esc(c.enrolled) + " / " + esc(c.capacity) + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>新增課程</h4>" +
        '<form id="admin-course-form" class="school-form" data-admin-course>' +
          '<div class="form-grid">' +
            '<label class="field">課號 <input name="cid" placeholder="CS401" required></label>' +
            '<label class="field">科系 <input name="dept" placeholder="資訊工程系" required></label>' +
            '<label class="field">課名 <input name="name" placeholder="軟體工程" required></label>' +
            '<label class="field">老師 <input name="teacher" placeholder="高志遠" required></label>' +
            '<label class="field">學分 <input name="credits" type="number" min="1" max="6" value="3" required></label>' +
            '<label class="field">人數上限 <input name="capacity" type="number" min="1" max="200" value="30" required></label>' +
            '<label class="field">時間（星期 + 節次） <input name="time_slot" placeholder="四34" required></label>' +
          "</div>" +
          '<div class="lab-actions"><button class="btn btn-primary btn-sm" type="submit">開課</button></div>' +
        "</form>" +
      "</section>" +
      '<section class="school-section">' +
        "<h4>目前課程清單</h4>" +
        table(["課號", "課名", "老師", "科系", "時間", "學分", "人數"], rows, "目前沒有任何課程") +
      "</section>"
    );
  }

  function renderAdminFinance(d) {
    var schRows = list(d.scholarship_apps).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_scholarship", "app_id", r.id, "審核備註", "核准")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.scholarship_name) + '</td><td class="num">' + esc(r.amount) +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    var loanRows = list(d.loans).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_loan", "app_id", r.id, "審核備註", "核准貸款")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.semester) + '</td><td class="num">' + esc(r.amount) +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>獎助學金審核</h4>" +
        table(["學生", "獎助學金", "金額", "狀態", "動作"], schRows, "尚無獎助學金申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>助學貸款審核</h4>" +
        table(["學生", "學期", "金額", "狀態", "動作"], loanRows, "尚無貸款申請") +
      "</section>"
    );
  }

  function renderAdminLife(d) {
    var dormRows = list(d.dorm_applications).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_dorm", "app_id", r.id, "審核備註", "核准住宿")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.semester) + "</td><td>" + esc(r.building) + "</td><td>" +
        statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    var parkRows = list(d.parking_applications).map(function (r) {
      var action = r.status === "pending"
        ? reviewForm("review_parking", "app_id", r.id, "審核備註", "核准停車證")
        : '<span class="muted">已處理</span>';
      return "<tr><td><code>" + esc(r.student_id) + "</code> " + esc(r.student_name || "") +
        "</td><td>" + esc(r.vehicle_type) + "</td><td>" + esc(r.plate) + "</td><td>" +
        statusBadge(r.status) + "</td><td>" + action + "</td></tr>";
    });
    return (
      '<section class="school-section">' +
        "<h4>住宿申請審核</h4>" +
        table(["學生", "學期", "棟別", "狀態", "動作"], dormRows, "尚無住宿申請") +
      "</section>" +
      '<section class="school-section">' +
        "<h4>停車證申請審核</h4>" +
        table(["學生", "車種", "車牌", "狀態", "動作"], parkRows, "尚無停車證申請") +
      "</section>"
    );
  }

  function renderAdminAdmin(d) {
    var requests = list(d.service_requests).map(function (r) {
      var action = r.status === "pending"
        ? '<form class="school-inline-form" data-op="review_service">' +
            '<input type="hidden" name="req_id" value="' + esc(r.id) + '">' +
            '<input name="reply" placeholder="回覆內容">' +
            '<select name="status"><option value="completed">已完成</option><option value="in_progress">處理中</option><option value="rejected">駁回</option></select>' +
            '<button class="btn-mini is-add" type="submit">回覆</button>' +
          "</form>"
        : '<span class="muted">—</span>';
      return "<tr><td><code>" + esc(r.user_id) + "</code> " + esc(r.user_name || "") +
        "</td><td>" + esc(r.request_type) + "</td><td>" + esc(r.detail || "—") +
        "</td><td>" + statusBadge(r.status) + "</td><td>" + esc(r.reply || "—") +
        "</td><td>" + action + "</td></tr>";
    });
    return (
      renderAnnouncementSection(d) +
      '<section class="school-section">' +
        "<h4>行政申請審核</h4>" +
        table(["申請人", "項目", "說明", "狀態", "回覆", "處理"], requests, "尚無行政申請") +
      "</section>" +
      renderProfileSection(d)
    );
  }

  function renderCurrent() {
    showPanel(state.role);
    var view = $(state.role + "-view");
    if (!view) return;
    var d = state.dash;
    if (!d || d.role !== state.role || !d.user || d.user.id !== currentUid()) {
      view.innerHTML = '<p class="loading-row">載入中…</p>';
      return;
    }
    var tab = state.tabs[state.role];
    var html = "";
    if (state.role === "student") {
      if (tab === "courses") html = renderStudentCourses(d);
      else if (tab === "grades") html = renderStudentGrades(d);
      else if (tab === "life") html = renderStudentLife(d);
      else if (tab === "finance") html = renderStudentFinance(d);
      else if (tab === "lms") html = renderStudentLms(d);
      else html = renderStudentAdmin(d);
    } else if (state.role === "teacher") {
      if (tab === "courses") html = renderTeacherCourses(d);
      else if (tab === "grades") html = renderTeacherGrades(d);
      else if (tab === "life") html = renderTeacherLife(d);
      else if (tab === "finance") html = renderTeacherFinance(d);
      else if (tab === "lms") html = renderTeacherLms(d);
      else html = renderTeacherAdmin(d);
    } else {
      if (tab === "courses") html = renderAdminCourses(d);
      else if (tab === "finance") html = renderAdminFinance(d);
      else if (tab === "life") html = renderAdminLife(d);
      else html = renderAdminAdmin(d);
    }
    view.innerHTML = html;
    if (state.role === "student" && tab === "courses") fetchCatalog();
    if (state.role === "teacher" && tab === "grades") loadRoster();
  }

  async function loadDash() {
    var uid = currentUid();
    if (!uid) return false;
    var seq = ++state.requestSeq;
    setStatus("載入 " + uid + " 的資料…", "busy");
    try {
      var data = await api("/api/hw02/dashboard?uid=" + encodeURIComponent(uid));
      if (seq !== state.requestSeq) return true;
      state.dash = data;
      state.lastDashError = "";
      renderCurrent();
      setStatus("已載入 " + uid + " 的資料", "ok");
      return true;
    } catch (error) {
      if (seq !== state.requestSeq) return false;
      state.dash = null;
      state.lastDashError = error.message;
      renderCurrent();
      setStatus("載入失敗：" + error.message, "err");
      return false;
    }
  }

  async function refreshAfterAction(extra) {
    window.hwToast(extra || "操作完成", "ok");
    await loadDash();
  }

  async function doAction(action, payload) {
    var uid = currentUid();
    setStatus("處理中…", "busy");
    try {
      var data = await post("/api/hw02/action", Object.assign({}, payload || {}, {
        uid: uid,
        action: action,
      }));
      await refreshAfterAction(data.message || "操作完成");
    } catch (error) {
      window.hwToast(error.message, "error");
      setStatus(error.message, "err");
    }
  }

  function collectForm(form, submitter) {
    var fd = new FormData(form);
    if (submitter && submitter.name) {
      fd.set(submitter.name, submitter.value);
    }
    var payload = {};
    fd.forEach(function (value, key) {
      payload[key] = typeof value === "string" ? value.trim() : value;
    });
    return payload;
  }

  root.addEventListener("click", function (event) {
    var roleBtn = event.target.closest(".role-btn");
    if (roleBtn) {
      state.role = roleBtn.getAttribute("data-role");
      state.dash = null;
      state.tabs[state.role] = state.tabs[state.role] || "courses";
      renderAccountOptions();
      showPanel(state.role);
      loadDash();
      return;
    }
    var tabBtn = event.target.closest("[data-role-tab]");
    if (tabBtn) {
      var role = tabBtn.getAttribute("data-role-tab");
      if (role !== state.role) return;
      state.tabs[role] = tabBtn.getAttribute("data-tab-key");
      renderCurrent();
      return;
    }
    var syllabusBtn = event.target.closest("[data-syllabus-toggle]");
    if (syllabusBtn) {
      var courseId = syllabusBtn.getAttribute("data-syllabus-toggle");
      var detailRow = null;
      root.querySelectorAll("[data-syllabus-row]").forEach(function (row) {
        if (row.getAttribute("data-syllabus-row") === courseId) detailRow = row;
      });
      if (detailRow) {
        detailRow.hidden = !detailRow.hidden;
        syllabusBtn.setAttribute("aria-expanded", detailRow.hidden ? "false" : "true");
        syllabusBtn.textContent = detailRow.hidden ? "看課綱" : "收合課綱";
      }
      return;
    }
    var postBtn = event.target.closest("[data-post-action]");
    if (postBtn) {
      var payload = {};
      try {
        payload = JSON.parse(postBtn.getAttribute("data-payload") || "{}");
      } catch (error) {
        payload = {};
      }
      doAction(postBtn.getAttribute("data-post-action"), payload);
      return;
    }
    var saveBtn = event.target.closest("[data-save-score]");
    if (saveBtn) {
      saveScore(saveBtn.getAttribute("data-save-score"));
    }
  });

  root.addEventListener("change", function (event) {
    if (event.target.id === "school-account") {
      state.dash = null;
      updateBanner();
      loadDash();
      return;
    }
    if (event.target.id === "school-roster-course") {
      state.rosterCourse = event.target.value;
      loadRoster();
      return;
    }
    if (event.target.id === "school-catalog-dept") {
      state.catalog.dept = event.target.value;
      fetchCatalog();
    }
  });

  var filterTimer = null;
  root.addEventListener("input", function (event) {
    if (event.target.id !== "school-catalog-kw") return;
    state.catalog.kw = event.target.value.trim();
    window.clearTimeout(filterTimer);
    filterTimer = window.setTimeout(fetchCatalog, 220);
  });

  root.addEventListener("submit", async function (event) {
    var form = event.target;
    if (!form) return;
    if (form.hasAttribute("data-catalog-search")) {
      event.preventDefault();
      var kw = $("school-catalog-kw");
      var dept = $("school-catalog-dept");
      state.catalog.kw = kw ? kw.value.trim() : "";
      state.catalog.dept = dept ? dept.value : "";
      fetchCatalog();
      return;
    }
    if (form.hasAttribute("data-admin-course")) {
      event.preventDefault();
      var fd = new FormData(form);
      var payload = {};
      fd.forEach(function (value, key) {
        payload[key] = typeof value === "string" ? value.trim() : value;
      });
      payload.credits = Number(payload.credits);
      payload.capacity = Number(payload.capacity);
      if (!payload.cid || !payload.name || !payload.teacher || !payload.dept) {
        window.hwToast("請完整填寫課號、課名、老師與科系", "error");
        return;
      }
      payload.uid = currentUid();
      setStatus("開課中…", "busy");
      try {
        var data = await post("/api/hw02/course", payload);
        window.hwToast(data.message || "開課成功", "ok");
        await loadDash();
      } catch (error) {
        window.hwToast(error.message, "error");
        setStatus(error.message, "err");
      }
      return;
    }
    if (form.hasAttribute("data-op")) {
      event.preventDefault();
      doAction(form.getAttribute("data-op"), collectForm(form, event.submitter));
    }
  });

  var resetBtn = $("school-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", async function () {
      if (!window.confirm("要把校務系統資料還原成種子資料嗎？（會清除剛才的選課、登分、申請與審核）")) return;
      setStatus("還原種子資料中…", "busy");
      try {
        var data = await post("/api/hw02/reset", {});
        state.rosterCourse = "";
        state.catalog = { kw: "", dept: "", courses: [], loaded: false };
        window.hwToast(data.message || "已還原為種子資料", "ok");
        await loadDash();
      } catch (error) {
        window.hwToast(error.message, "error");
        setStatus(error.message, "err");
      }
    });
  }

  function offlineError(message, reason) {
    var error = new Error(message);
    error.offlineReason = reason || "backend";
    return error;
  }

  async function bootApp(meta) {
    state.users = list(meta.users);
    state.depts = list(meta.depts);
    renderAccountOptions();
    showPanel(state.role);
    var loaded = await loadDash();
    if (!loaded) {
      throw offlineError(
        state.lastDashError || "無法載入 " + currentUid() + " 的資料",
        state.offline ? (state.offlineReason || "offline") : "backend"
      );
    }
  }

  function enableOfflineMode(reason) {
    if (!window.HW02Offline || !window.HW02_OFFLINE_SEED) return false;
    state.offlineStore = window.HW02Offline.create(window.HW02_OFFLINE_SEED);
    state.offline = true;
    state.offlineReason = reason || "static";
    return true;
  }

  function fallbackNotice(reason) {
    if (reason === "stale") {
      return "偵測到本機後端版本過舊或缺少新 API，已自動改用瀏覽器內建的 v1.3 種子資料，所有分頁仍可操作。若要使用真實 Python + SQLite，請關閉舊的伺服器程序後在 homework/HW11 重新執行 python server.py。";
    }
    if (reason === "file") {
      return "目前以 file:// 直接開啟檔案，沒有 Python 後端，已自動改用瀏覽器內建的 v1.3 種子資料；所有角色與六大領域仍可操作，變更會存在此瀏覽器的 localStorage。";
    }
    return "目前無法連線本機後端，已自動改用瀏覽器內建的 v1.3 種子資料；所有角色與六大領域仍可操作，變更會存在此瀏覽器的 localStorage。";
  }

  async function init() {
    try {
      if (location.protocol === "file:") {
        throw offlineError("本機檔案模式沒有 Python 後端", "file");
      }
      var meta;
      try {
        meta = await api("/api/hw02/meta");
      } catch (error) {
        if (/找不到|API 端點/.test(error.message || "")) {
          throw offlineError(error.message, "stale");
        }
        throw error;
      }
      if (!meta || Number(meta.api_version) !== API_VERSION) {
        throw offlineError("本機後端 API 版本過舊", "stale");
      }
      state.offline = false;
      state.offlineReason = "";
      setModeBadge(false);
      hideFallbackNotice();
      notifyMode();
      await bootApp(meta);
    } catch (error) {
      var reason = error.offlineReason || (location.protocol === "file:" ? "file" : "backend");
      if (/找不到|API 端點|版本/.test(error.message || "")) reason = "stale";
      if (enableOfflineMode(reason)) {
        try {
          var offlineMeta = await api("/api/hw02/meta");
          setModeBadge(true);
          showFallbackNotice(fallbackNotice(reason));
          notifyMode();
          await bootApp(offlineMeta);
          return;
        } catch (offlineError) {
          error = offlineError;
        }
      }
      notifyMode();
      setStatus("無法連線後端", "err");
      var view = $("student-view");
      if (view) {
        view.innerHTML =
          '<p class="empty-row">無法載入校務系統：' + esc(error.message) +
          "<br>請以 <code>python server.py</code> 啟動網站，或確認靜態展示頁的離線資料已產生。</p>";
      }
    }
  }

  init();
})();
