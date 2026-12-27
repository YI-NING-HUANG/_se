(function (global) {
  "use strict";

  var STORAGE_KEY = "hw11-hw02-offline-v1";
  var API_VERSION = 2;

  function create(seed) {
    if (!seed || !seed.tables) {
      throw new Error("缺少 HW02 離線展示種子資料");
    }
    var maxCredits = Number(seed.max_credits) || 25;
    var graduationCredits = Number(seed.graduation_credits) || 128;
    var tables = null;

    function clone(value) {
      return JSON.parse(JSON.stringify(value));
    }

    function text(value) {
      return value == null ? "" : String(value).trim();
    }

    function looseText(value) {
      return value == null ? "" : String(value);
    }

    function fail(message) {
      throw new Error(message);
    }

    function strictInt(value) {
      if (typeof value === "number") {
        return Number.isInteger(value) ? value : null;
      }
      var raw = text(value);
      if (!/^[+-]?\d+$/.test(raw)) return null;
      var parsed = parseInt(raw, 10);
      return Number.isSafeInteger(parsed) ? parsed : null;
    }

    function intOrFail(value, message) {
      var parsed = strictInt(value);
      if (parsed === null) fail(message);
      return parsed;
    }

    function isTrue(value) {
      if (value === true) return true;
      var raw = text(value).toLowerCase();
      return ["1", "true", "yes", "on", "approve", "approved", "核准"].indexOf(raw) >= 0;
    }

    function pad2(value) {
      return value < 10 ? "0" + value : String(value);
    }

    function nowIso() {
      var d = new Date();
      return (
        d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
        "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds())
      );
    }

    function todayStr() {
      return nowIso().slice(0, 10);
    }

    function validDate(value) {
      return /^\d{4}-\d{2}-\d{2}$/.test(text(value));
    }

    function round(value, digits) {
      var factor = Math.pow(10, digits || 0);
      return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
    }

    function table(name) {
      if (!Array.isArray(tables[name])) tables[name] = [];
      return tables[name];
    }

    function findRow(name, predicate) {
      var rows = table(name);
      for (var i = 0; i < rows.length; i += 1) {
        if (predicate(rows[i])) return rows[i];
      }
      return null;
    }

    function filterRows(name, predicate) {
      return table(name).filter(predicate);
    }

    function insertRow(name, row) {
      table(name).push(row);
      return row;
    }

    function removeRows(name, predicate) {
      var rows = table(name);
      var kept = rows.filter(function (row) { return !predicate(row); });
      var removed = rows.length - kept.length;
      tables[name] = kept;
      return removed;
    }

    function nextId(name) {
      var highest = 0;
      table(name).forEach(function (row) {
        var value = Number(row.id);
        if (isFinite(value) && value > highest) highest = value;
      });
      return highest + 1;
    }

    function loadState() {
      tables = null;
      try {
        var raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
        if (raw) {
          var saved = JSON.parse(raw);
          if (saved && saved.signature === seed.signature && saved.tables) {
            tables = saved.tables;
          }
        }
      } catch (error) {
        tables = null;
      }
      if (!tables) {
        tables = clone(seed.tables);
      }
      Object.keys(seed.tables || {}).forEach(function (name) {
        if (!Array.isArray(tables[name])) tables[name] = [];
      });
    }

    function saveState() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ signature: seed.signature, tables: tables })
          );
        }
      } catch (error) {
        return;
      }
    }

    function resetState() {
      tables = clone(seed.tables);
      saveState();
    }

    function userOf(uid) {
      return findRow("users", function (u) { return u.id === uid; });
    }

    function userOrFail(uid) {
      if (!uid) fail("缺少帳號 uid");
      var user = userOf(uid);
      if (!user) fail("查無此帳號");
      return user;
    }

    function studentOrFail(uid, message) {
      userOrFail(uid);
      var user = userOf(uid);
      if (user.role !== "student") fail(message || "此帳號不是學生");
      return user;
    }

    function teacherOrFail(uid) {
      userOrFail(uid);
      var user = userOf(uid);
      if (user.role !== "teacher") fail("此帳號不是教師");
      return user;
    }

    function courseOf(cid) {
      return findRow("courses", function (c) { return c.id === cid; });
    }

    function getProfile(uid) {
      var user = userOf(uid);
      if (!user) return null;
      var profile = findRow("user_profiles", function (p) { return p.user_id === uid; }) || {};
      return {
        id: user.id,
        name: user.name,
        role: user.role,
        email: profile.email || "",
        phone: profile.phone || "",
        address: profile.address || "",
        class_name: profile.class_name || "",
        department: profile.department || "",
        enrollment_year: profile.enrollment_year == null ? null : profile.enrollment_year,
        updated_at: profile.updated_at || "",
      };
    }

    function enrollmentRows(studentId) {
      return filterRows("enrollments", function (e) {
        return e.student_id === studentId;
      });
    }

    function conflict(a, b) {
      if (!a || !b) return false;
      if (a.charAt(0) !== b.charAt(0)) return false;
      var slots = a.slice(1).split("");
      return slots.some(function (slot) { return b.slice(1).indexOf(slot) >= 0; });
    }

    function getSchedule(studentId) {
      var ids = enrollmentRows(studentId).map(function (e) { return e.course_id; });
      return table("courses").filter(function (c) {
        return ids.indexOf(c.id) >= 0;
      }).slice().sort(function (a, b) {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      }).map(function (c) { return clone(c); });
    }

    function totalCredits(studentId) {
      return getSchedule(studentId).reduce(function (sum, c) {
        return sum + Number(c.credits || 0);
      }, 0);
    }

    function listDepts() {
      var seen = {};
      table("courses").forEach(function (c) {
        if (c.dept != null && !seen[c.dept]) seen[c.dept] = true;
      });
      return Object.keys(seen).sort();
    }

    function listCourses(keyword, dept) {
      var kw = looseText(keyword).trim().toLowerCase();
      var deptKey = looseText(dept).trim();
      return table("courses").filter(function (c) {
        if (kw) {
          var haystack = [c.id, c.name, c.teacher].join(" ").toLowerCase();
          if (haystack.indexOf(kw) < 0) return false;
        }
        if (deptKey && c.dept !== deptKey) return false;
        return true;
      }).slice().sort(function (a, b) {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      }).map(function (c) {
        var copy = clone(c);
        copy.enrolled = filterRows("enrollments", function (e) {
          return e.course_id === c.id;
        }).length;
        return copy;
      });
    }

    function teacherCourses(teacherName) {
      return table("courses").filter(function (c) {
        return c.teacher === teacherName;
      }).slice().sort(function (a, b) {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      }).map(function (c) {
        var copy = clone(c);
        copy.enrolled = filterRows("enrollments", function (e) {
          return e.course_id === c.id;
        }).length;
        return copy;
      });
    }

    function courseRoster(courseId) {
      var byStudent = {};
      table("users").forEach(function (u) { byStudent[u.id] = u; });
      return filterRows("enrollments", function (e) {
        return e.course_id === courseId;
      }).map(function (e) {
        var student = byStudent[e.student_id] || {};
        return {
          student_id: e.student_id,
          student_name: student.name || "",
          score: e.score == null ? null : e.score,
        };
      }).sort(function (a, b) {
        return a.student_id < b.student_id ? -1 : a.student_id > b.student_id ? 1 : 0;
      });
    }

    function getGrades(studentId) {
      var byId = {};
      table("courses").forEach(function (c) { byId[c.id] = c; });
      return enrollmentRows(studentId).map(function (e) {
        var c = byId[e.course_id] || {};
        return {
          id: c.id || e.course_id,
          dept: c.dept || "",
          name: c.name || "",
          credits: c.credits || 0,
          score: e.score == null ? null : e.score,
        };
      }).sort(function (a, b) {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
    }

    function scoreToPoint(score) {
      if (score == null) return null;
      if (score >= 90) return 4.0;
      if (score >= 80) return 3.0;
      if (score >= 70) return 2.0;
      if (score >= 60) return 1.0;
      return 0.0;
    }

    function calcGpa(studentId) {
      var graded = getGrades(studentId).filter(function (g) { return g.score != null; });
      if (!graded.length) return { avg: null, gpa: null, graded: 0 };
      var credits = graded.reduce(function (sum, g) { return sum + Number(g.credits); }, 0);
      if (!credits) return { avg: null, gpa: null, graded: graded.length };
      var weighted = graded.reduce(function (sum, g) {
        return sum + Number(g.score) * Number(g.credits);
      }, 0);
      var points = graded.reduce(function (sum, g) {
        return sum + scoreToPoint(Number(g.score)) * Number(g.credits);
      }, 0);
      return {
        avg: round(weighted / credits, 2),
        gpa: round(points / credits, 2),
        graded: graded.length,
      };
    }

    function getClassRank(studentId) {
      var students = table("users").filter(function (u) {
        return u.role === "student";
      }).slice().sort(function (a, b) {
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      var stats = [];
      students.forEach(function (u) {
        var grade = calcGpa(u.id);
        if (grade.graded) stats.push({ id: u.id, gpa: grade.gpa, avg: grade.avg });
      });
      stats.sort(function (a, b) {
        if (b.gpa !== a.gpa) return b.gpa - a.gpa;
        if (b.avg !== a.avg) return b.avg - a.avg;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });
      for (var i = 0; i < stats.length; i += 1) {
        if (stats[i].id === studentId) {
          return { rank: i + 1, total: students.length, gpa: stats[i].gpa, avg: stats[i].avg };
        }
      }
      return { rank: null, total: students.length, gpa: null, avg: null };
    }

    function graduationAudit(studentId) {
      var grades = getGrades(studentId);
      var passed = 0;
      var inProgress = 0;
      var failed = 0;
      grades.forEach(function (g) {
        if (g.score == null) inProgress += Number(g.credits);
        else if (Number(g.score) >= 60) passed += Number(g.credits);
        else failed += Number(g.credits);
      });
      return {
        required: graduationCredits,
        passed: passed,
        in_progress: inProgress,
        failed: failed,
        remaining: Math.max(0, graduationCredits - passed),
        rate: round((passed / graduationCredits) * 100, 1),
      };
    }

    function getSyllabus(courseId) {
      var row = findRow("syllabi", function (s) { return s.course_id === courseId; });
      if (!row) return null;
      var copy = clone(row);
      var course = courseOf(courseId);
      copy.course_name = course ? course.name : null;
      return copy;
    }

    function listEvaluations(courseId, studentId) {
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("evaluations").filter(function (e) {
        if (courseId && e.course_id !== courseId) return false;
        if (studentId && e.student_id !== studentId) return false;
        return true;
      }).map(function (e) {
        var course = courses[e.course_id] || {};
        return Object.assign({}, e, {
          student_name: (users[e.student_id] || {}).name || null,
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function listAddRequests(teacherId, studentId, status) {
      var teacher = null;
      if (teacherId) {
        teacher = userOf(teacherId);
        if (!teacher || teacher.role !== "teacher") return [];
      }
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("add_requests").filter(function (r) {
        var course = courses[r.course_id];
        if (!course) return false;
        if (teacher && course.teacher !== teacher.name) return false;
        if (studentId && r.student_id !== studentId) return false;
        if (status && r.status !== status) return false;
        return true;
      }).map(function (r) {
        var course = courses[r.course_id] || {};
        return Object.assign({}, r, {
          student_name: (users[r.student_id] || {}).name || null,
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function enrollmentBlock(studentId, courseId) {
      var course = courseOf(courseId);
      if (!course) return "查無此課程";
      if (findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return "已選過此課程";
      var mine = getSchedule(studentId);
      if (mine.some(function (c) { return conflict(c.time_slot, course.time_slot); })) {
        return "衝堂: 與已選課程時間重疊";
      }
      var total = mine.reduce(function (sum, c) { return sum + Number(c.credits); }, 0) +
        Number(course.credits);
      if (total > maxCredits) return "超過學分上限(" + maxCredits + ")";
      return "";
    }

    function selectCourse(studentId, courseId) {
      var course = courseOf(courseId);
      if (!course) return [false, "查無此課程"];
      if (findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return [false, "已選過此課程"];
      var count = filterRows("enrollments", function (e) {
        return e.course_id === courseId;
      }).length;
      if (count >= Number(course.capacity)) return [false, "人數已滿"];
      var mine = getSchedule(studentId);
      for (var i = 0; i < mine.length; i += 1) {
        if (conflict(mine[i].time_slot, course.time_slot)) {
          return [false, "衝堂: 與已選課程時間重疊"];
        }
      }
      var total = mine.reduce(function (sum, c) { return sum + Number(c.credits); }, 0) +
        Number(course.credits);
      if (total > maxCredits) return [false, "超過學分上限(" + maxCredits + ")"];
      insertRow("enrollments", { student_id: studentId, course_id: courseId, score: null });
      return [true, "選課成功"];
    }

    function dropCourse(studentId, courseId) {
      var removed = removeRows("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      });
      if (removed) return [true, "退選成功"];
      return [false, "原本就沒選此課程"];
    }

    function setScore(studentId, courseId, score) {
      var enrollment = findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      });
      if (!enrollment) return [false, "查無此學生選修此課程"];
      enrollment.score = score;
      return [true, "登分成功"];
    }

    function addCourse(cid, dept, name, teacher, credits, capacity, timeSlot) {
      if (!cid || !dept || !name || !teacher || !timeSlot) {
        return [false, "課號/科系/課名/老師/時間不可空白"];
      }
      if (credits <= 0 || capacity <= 0) return [false, "學分與上限須為正整數"];
      if (courseOf(cid)) return [false, "課號已存在"];
      insertRow("courses", {
        id: cid,
        dept: dept,
        name: name,
        teacher: teacher,
        credits: credits,
        capacity: capacity,
        time_slot: timeSlot,
      });
      return [true, "開課成功"];
    }

    function updateProfile(uid, email, phone, address) {
      var user = userOf(uid);
      if (!user) return [false, "查無此帳號"];
      var current = getProfile(uid);
      email = email == null ? current.email : text(email);
      phone = phone == null ? current.phone : text(phone);
      address = address == null ? current.address : text(address);
      if (email.length > 120 || (email && (email.indexOf("@") < 0 || email.indexOf(".") < 0))) {
        return [false, "電子郵件格式不正確"];
      }
      if (phone.length > 40 || address.length > 200) return [false, "電話或地址過長"];
      var row = findRow("user_profiles", function (p) { return p.user_id === uid; });
      var timestamp = nowIso();
      if (row) {
        row.email = email;
        row.phone = phone;
        row.address = address;
        row.updated_at = timestamp;
      } else {
        insertRow("user_profiles", {
          user_id: uid,
          email: email,
          phone: phone,
          address: address,
          class_name: current.class_name || "",
          department: current.department || "",
          enrollment_year: current.enrollment_year == null ? null : current.enrollment_year,
          updated_at: timestamp,
        });
      }
      return [true, "個人資料已更新"];
    }

    function uploadSyllabus(teacherId, courseId, description, objectives, grading, schedule, materials) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [false, "只有教師可以上傳課綱"];
      var course = courseOf(courseId);
      if (!course) return [false, "查無此課程"];
      if (course.teacher !== user.name) return [false, "只能上傳自己課程的課綱"];
      description = text(description);
      if (!description) return [false, "課程簡介不可空白"];
      if (description.length > 2000) return [false, "課程簡介過長"];
      var row = findRow("syllabi", function (s) { return s.course_id === courseId; });
      var values = {
        course_id: courseId,
        description: description,
        objectives: text(objectives),
        grading: text(grading),
        schedule: text(schedule),
        materials: text(materials),
        updated_by: user.name,
        updated_at: nowIso(),
      };
      if (row) Object.assign(row, values);
      else insertRow("syllabi", values);
      return [true, "課綱已儲存"];
    }

    function submitEvaluation(studentId, courseId, rating, comment) {
      var value = strictInt(rating);
      if (value === null || value < 1 || value > 5) return [false, "評分需為 1~5 的整數"];
      comment = text(comment);
      if (comment.length > 1000) return [false, "評語過長（最多 1000 字）"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以填寫教學評量"];
      if (!findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return [false, "未修習此課程，無法填寫評量"];
      var row = findRow("evaluations", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      });
      var values = {
        student_id: studentId,
        course_id: courseId,
        rating: value,
        comment: comment,
        submitted_at: nowIso(),
      };
      if (row) Object.assign(row, values);
      else {
        values.id = nextId("evaluations");
        insertRow("evaluations", values);
      }
      return [true, "教學評量已送出"];
    }

    function requestAddCourse(studentId, courseId, reason) {
      reason = text(reason);
      if (reason.length > 500) return [false, "加簽理由過長"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請加簽"];
      if (!courseOf(courseId)) return [false, "查無此課程"];
      if (findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return [false, "已選過此課程"];
      if (findRow("add_requests", function (r) {
        return r.student_id === studentId && r.course_id === courseId && r.status === "pending";
      })) return [false, "已有待審核的加簽申請"];
      insertRow("add_requests", {
        id: nextId("add_requests"),
        student_id: studentId,
        course_id: courseId,
        reason: reason,
        status: "pending",
        reviewed_by: "",
        review_note: "",
        created_at: nowIso(),
        reviewed_at: "",
      });
      return [true, "加簽申請已送出"];
    }

    function reviewAddRequest(teacherId, reqId, approve, note) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [false, "只有教師可以審核加簽"];
      var rid = strictInt(reqId);
      if (rid === null) return [false, "申請編號不正確"];
      var request = findRow("add_requests", function (r) { return Number(r.id) === rid; });
      if (!request) return [false, "查無此加簽申請"];
      var course = courseOf(request.course_id);
      if (!course || course.teacher !== user.name) return [false, "只能審核自己課程的加簽"];
      if (request.status !== "pending") return [false, "此申請已處理"];
      var approved = isTrue(approve);
      var message;
      if (approved) {
        var block = enrollmentBlock(request.student_id, request.course_id);
        if (block) return [false, block];
        insertRow("enrollments", {
          student_id: request.student_id,
          course_id: request.course_id,
          score: null,
        });
        request.status = "approved";
        message = "已核准加簽";
      } else {
        request.status = "rejected";
        message = "已駁回加簽";
      }
      request.reviewed_by = user.name;
      request.review_note = text(note);
      request.reviewed_at = nowIso();
      return [true, message];
    }

    function recordAttendance(teacherId, courseId, studentId, date, status, note) {
      if (!validDate(date)) return [false, "日期格式需為 YYYY-MM-DD"];
      if (["present", "absent", "late", "leave"].indexOf(status) < 0) {
        return [false, "出缺席狀態不正確"];
      }
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [false, "只有教師可以登記出缺席"];
      var course = courseOf(courseId);
      if (!course) return [false, "查無此課程"];
      if (course.teacher !== user.name) return [false, "只能登記自己課程的出缺席"];
      if (!findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return [false, "該學生未選此課程"];
      var row = findRow("attendance", function (a) {
        return a.student_id === studentId && a.course_id === courseId && a.date === date;
      });
      var values = {
        student_id: studentId,
        course_id: courseId,
        date: date,
        status: status,
        note: text(note),
        recorded_by: user.name,
      };
      if (row) Object.assign(row, values);
      else {
        values.id = nextId("attendance");
        insertRow("attendance", values);
      }
      return [true, "出缺席已登記"];
    }

    function getAttendance(studentId) {
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return filterRows("attendance", function (a) {
        return a.student_id === studentId;
      }).map(function (a) {
        var course = courses[a.course_id] || {};
        return Object.assign({}, a, {
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return Number(b.id) - Number(a.id);
      });
    }

    function attendanceSummary(studentId) {
      var rows = getAttendance(studentId);
      var counts = { present: 0, absent: 0, late: 0, leave: 0 };
      rows.forEach(function (row) {
        if (Object.prototype.hasOwnProperty.call(counts, row.status)) counts[row.status] += 1;
      });
      counts.total = rows.length;
      counts.present_rate = rows.length
        ? round(((counts.present + counts.late) / rows.length) * 100, 1)
        : null;
      return counts;
    }

    function listTeacherAttendance(teacherId) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [];
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("attendance").filter(function (a) {
        var course = courses[a.course_id];
        return course && course.teacher === user.name;
      }).map(function (a) {
        return Object.assign({}, a, {
          student_name: (users[a.student_id] || {}).name || null,
          course_name: (courses[a.course_id] || {}).name || null,
        });
      }).sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return Number(b.id) - Number(a.id);
      });
    }

    function applyLeave(studentId, courseId, date, reason) {
      if (!validDate(date)) return [false, "日期格式需為 YYYY-MM-DD"];
      reason = text(reason);
      if (!reason) return [false, "請假原因不可空白"];
      if (reason.length > 500) return [false, "請假原因過長"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請請假"];
      if (!findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === courseId;
      })) return [false, "未修習此課程，無法請假"];
      if (findRow("leave_requests", function (l) {
        return l.student_id === studentId && l.course_id === courseId &&
          l.date === date && l.status === "pending";
      })) return [false, "同一天已有待審核的請假申請"];
      insertRow("leave_requests", {
        id: nextId("leave_requests"),
        student_id: studentId,
        course_id: courseId,
        date: date,
        reason: reason,
        status: "pending",
        reviewed_by: "",
        review_note: "",
        created_at: nowIso(),
        reviewed_at: "",
      });
      return [true, "請假申請已送出"];
    }

    function reviewLeave(teacherId, leaveId, approve, note) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [false, "只有教師可以審核請假"];
      var lid = strictInt(leaveId);
      if (lid === null) return [false, "請假編號不正確"];
      var request = findRow("leave_requests", function (l) { return Number(l.id) === lid; });
      if (!request) return [false, "查無此請假申請"];
      var course = courseOf(request.course_id);
      if (!course || course.teacher !== user.name) return [false, "只能審核自己課程的請假"];
      if (request.status !== "pending") return [false, "此申請已處理"];
      var approved = isTrue(approve);
      request.status = approved ? "approved" : "rejected";
      request.reviewed_by = user.name;
      request.review_note = text(note);
      request.reviewed_at = nowIso();
      if (approved) {
        var row = findRow("attendance", function (a) {
          return a.student_id === request.student_id &&
            a.course_id === request.course_id && a.date === request.date;
        });
        var values = {
          student_id: request.student_id,
          course_id: request.course_id,
          date: request.date,
          status: "leave",
          note: text(note) || request.reason,
          recorded_by: user.name,
        };
        if (row) Object.assign(row, values);
        else {
          values.id = nextId("attendance");
          insertRow("attendance", values);
        }
      }
      return [true, approved ? "已核准請假" : "已駁回請假"];
    }

    function listLeaveRequests(teacherId, studentId, status) {
      var teacher = null;
      if (teacherId) {
        teacher = userOf(teacherId);
        if (!teacher || teacher.role !== "teacher") return [];
      }
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("leave_requests").filter(function (l) {
        var course = courses[l.course_id];
        if (!course) return false;
        if (teacher && course.teacher !== teacher.name) return false;
        if (studentId && l.student_id !== studentId) return false;
        if (status && l.status !== status) return false;
        return true;
      }).map(function (l) {
        var course = courses[l.course_id] || {};
        return Object.assign({}, l, {
          student_name: (users[l.student_id] || {}).name || null,
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function addLifeRecord(recorderId, studentId, kind, title, detail, points, date) {
      if (["reward", "penalty"].indexOf(kind) < 0) return [false, "紀錄類型需為獎勵或懲處"];
      title = text(title);
      if (!title) return [false, "紀錄標題不可空白"];
      var pointValue = strictInt(points == null || points === "" ? 0 : points);
      if (pointValue === null) return [false, "加減分需為整數"];
      if (pointValue < -100 || pointValue > 100) return [false, "加減分需在 -100~100 之間"];
      date = text(date) || todayStr();
      if (!validDate(date)) return [false, "日期格式需為 YYYY-MM-DD"];
      var recorder = userOf(recorderId);
      if (!recorder || (recorder.role !== "teacher" && recorder.role !== "admin")) {
        return [false, "只有教師或管理員可以登錄生活紀錄"];
      }
      var student = userOf(studentId);
      if (!student || student.role !== "student") return [false, "查無此學生"];
      insertRow("life_records", {
        id: nextId("life_records"),
        student_id: studentId,
        kind: kind,
        title: title,
        detail: text(detail),
        points: pointValue,
        date: date,
        recorded_by: recorder.name,
      });
      return [true, "生活紀錄已新增"];
    }

    function listLifeRecords(studentId) {
      return filterRows("life_records", function (r) {
        return r.student_id === studentId;
      }).slice().sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return Number(b.id) - Number(a.id);
      }).map(function (r) { return clone(r); });
    }

    function applyDorm(studentId, semester, building, reason) {
      semester = text(semester);
      building = text(building);
      if (!semester || !building) return [false, "學期與宿舍棟別不可空白"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請住宿"];
      if (findRow("dorm_applications", function (d) {
        return d.student_id === studentId && d.semester === semester && d.status === "pending";
      })) return [false, "此學期已有待審核的住宿申請"];
      insertRow("dorm_applications", {
        id: nextId("dorm_applications"),
        student_id: studentId,
        semester: semester,
        building: building,
        reason: text(reason),
        status: "pending",
        created_at: nowIso(),
        reviewed_by: "",
        review_note: "",
      });
      return [true, "住宿申請已送出"];
    }

    function listDormApplications(studentId) {
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      return table("dorm_applications").filter(function (d) {
        return !studentId || d.student_id === studentId;
      }).map(function (d) {
        return Object.assign({}, d, {
          student_name: (users[d.student_id] || {}).name || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function applyParking(studentId, vehicleType, plate) {
      vehicleType = text(vehicleType) || "機車";
      plate = text(plate).toUpperCase();
      if (!plate) return [false, "車牌不可空白"];
      if (plate.length > 20) return [false, "車牌過長"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請停車證"];
      if (findRow("parking_applications", function (p) {
        return p.student_id === studentId && p.plate === plate && p.status === "pending";
      })) return [false, "同一車牌已有待審核申請"];
      insertRow("parking_applications", {
        id: nextId("parking_applications"),
        student_id: studentId,
        vehicle_type: vehicleType,
        plate: plate,
        status: "pending",
        created_at: nowIso(),
        reviewed_by: "",
        review_note: "",
      });
      return [true, "停車證申請已送出"];
    }

    function listParkingApplications(studentId) {
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      return table("parking_applications").filter(function (p) {
        return !studentId || p.student_id === studentId;
      }).map(function (p) {
        return Object.assign({}, p, {
          student_name: (users[p.student_id] || {}).name || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function reviewApplication(tableName, label, okMessage, noMessage, reviewerId, appId, approve, note) {
      var reviewer = userOf(reviewerId);
      if (!reviewer || (reviewer.role !== "teacher" && reviewer.role !== "admin")) {
        return [false, "只有教師或管理員可以審核" + label];
      }
      var rid = strictInt(appId);
      if (rid === null) return [false, "申請編號不正確"];
      var row = findRow(tableName, function (item) { return Number(item.id) === rid; });
      if (!row) return [false, "查無此" + label];
      if (row.status !== "pending") return [false, "此申請已處理"];
      var approved = isTrue(approve);
      row.status = approved ? "approved" : "rejected";
      row.reviewed_by = reviewer.name;
      row.review_note = text(note);
      return [true, approved ? okMessage : noMessage];
    }

    function reviewDorm(reviewerId, appId, approve, note) {
      return reviewApplication(
        "dorm_applications", "住宿申請", "已核准住宿申請", "已駁回住宿申請",
        reviewerId, appId, approve, note
      );
    }

    function reviewParking(reviewerId, appId, approve, note) {
      return reviewApplication(
        "parking_applications", "停車證申請", "已核准停車證申請", "已駁回停車證申請",
        reviewerId, appId, approve, note
      );
    }

    function listBills(studentId) {
      return filterRows("bills", function (b) {
        return b.student_id === studentId;
      }).slice().sort(function (a, b) {
        var aRank = a.status === "unpaid" ? 0 : 1;
        var bRank = b.status === "unpaid" ? 0 : 1;
        if (aRank !== bRank) return aRank - bRank;
        if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
        return Number(a.id) - Number(b.id);
      }).map(function (b) { return clone(b); });
    }

    function payBill(studentId, billId) {
      var bid = strictInt(billId);
      if (bid === null) return [false, "繳費單編號不正確"];
      var row = findRow("bills", function (b) {
        return Number(b.id) === bid && b.student_id === studentId;
      });
      if (!row) return [false, "查無此繳費單"];
      if (row.status === "paid") return [false, "此繳費單已繳清"];
      row.status = "paid";
      row.paid_at = nowIso();
      return [true, "繳費完成"];
    }

    function applyLoan(studentId, semester, amount, note) {
      semester = text(semester);
      if (!semester) return [false, "學期不可空白"];
      var value = strictInt(amount);
      if (value === null) return [false, "貸款金額需為正整數"];
      if (value < 1 || value > 2000000) return [false, "貸款金額需在 1~2000000 元之間"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請助學貸款"];
      insertRow("loans", {
        id: nextId("loans"),
        student_id: studentId,
        semester: semester,
        amount: value,
        status: "pending",
        note: text(note),
        created_at: nowIso(),
        reviewed_by: "",
        review_note: "",
      });
      return [true, "助學貸款申請已送出"];
    }

    function listLoans(studentId) {
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      return table("loans").filter(function (l) {
        return !studentId || l.student_id === studentId;
      }).map(function (l) {
        return Object.assign({}, l, {
          student_name: (users[l.student_id] || {}).name || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function reviewLoan(reviewerId, appId, approve, note) {
      return reviewApplication(
        "loans", "助學貸款申請", "已核准助學貸款", "已駁回助學貸款",
        reviewerId, appId, approve, note
      );
    }

    function listScholarships() {
      return table("scholarships").slice().sort(function (a, b) {
        if (a.deadline !== b.deadline) return a.deadline < b.deadline ? -1 : 1;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      }).map(function (s) { return clone(s); });
    }

    function applyScholarship(studentId, scholarshipId, statement) {
      statement = text(statement);
      if (statement.length > 1000) return [false, "申請自述過長（最多 1000 字）"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以申請獎助學金"];
      var scholarship = findRow("scholarships", function (s) { return s.id === scholarshipId; });
      if (!scholarship) return [false, "查無此獎助學金"];
      if (scholarship.deadline && scholarship.deadline < todayStr()) {
        return [false, "此獎助學金已過申請期限"];
      }
      if (findRow("scholarship_apps", function (a) {
        return a.student_id === studentId && a.scholarship_id === scholarshipId &&
          (a.status === "pending" || a.status === "approved");
      })) return [false, "已申請過此獎助學金"];
      insertRow("scholarship_apps", {
        id: nextId("scholarship_apps"),
        student_id: studentId,
        scholarship_id: scholarshipId,
        statement: statement,
        status: "pending",
        reviewed_by: "",
        review_note: "",
        created_at: nowIso(),
        reviewed_at: "",
      });
      return [true, "獎助學金申請已送出"];
    }

    function listScholarshipApps(reviewerId, studentId) {
      if (reviewerId) {
        var reviewer = userOf(reviewerId);
        if (!reviewer || (reviewer.role !== "teacher" && reviewer.role !== "admin")) return [];
      }
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var scholarships = {};
      table("scholarships").forEach(function (s) { scholarships[s.id] = s; });
      return table("scholarship_apps").filter(function (a) {
        if (studentId && a.student_id !== studentId) return false;
        return Boolean(scholarships[a.scholarship_id]);
      }).map(function (a) {
        var scholarship = scholarships[a.scholarship_id] || {};
        return Object.assign({}, a, {
          student_name: (users[a.student_id] || {}).name || null,
          scholarship_name: scholarship.name || null,
          amount: scholarship.amount == null ? null : scholarship.amount,
          deadline: scholarship.deadline == null ? null : scholarship.deadline,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function reviewScholarship(reviewerId, appId, approve, note) {
      var reviewer = userOf(reviewerId);
      if (!reviewer || (reviewer.role !== "teacher" && reviewer.role !== "admin")) {
        return [false, "只有教師或管理員可以審核獎助學金"];
      }
      var aid = strictInt(appId);
      if (aid === null) return [false, "申請編號不正確"];
      var row = findRow("scholarship_apps", function (a) { return Number(a.id) === aid; });
      if (!row) return [false, "查無此獎助學金申請"];
      if (row.status !== "pending") return [false, "此申請已處理"];
      var approved = isTrue(approve);
      row.status = approved ? "approved" : "rejected";
      row.reviewed_by = reviewer.name;
      row.review_note = text(note);
      row.reviewed_at = nowIso();
      return [true, approved ? "已核准獎助學金" : "已駁回獎助學金"];
    }

    function ownedCourse(teacherId, courseId) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return { error: "只有教師可以執行此操作" };
      var course = courseOf(courseId);
      if (!course) return { error: "查無此課程" };
      if (course.teacher !== user.name) return { error: "只能操作自己課程的內容" };
      return { user: user, course: course };
    }

    function addMaterial(uploaderId, courseId, title, kind, content) {
      title = text(title);
      if (!title) return [false, "教材標題不可空白"];
      if (title.length > 120) return [false, "教材標題過長"];
      kind = (text(kind) || "文件").slice(0, 20) || "文件";
      var uploader = userOf(uploaderId);
      if (!uploader || (uploader.role !== "teacher" && uploader.role !== "admin")) {
        return [false, "只有教師或管理員可以新增教材"];
      }
      var course = courseOf(courseId);
      if (!course) return [false, "查無此課程"];
      if (uploader.role === "teacher" && course.teacher !== uploader.name) {
        return [false, "只能新增自己課程的教材"];
      }
      insertRow("lms_materials", {
        id: nextId("lms_materials"),
        course_id: courseId,
        title: title,
        kind: kind,
        content: text(content),
        uploaded_by: uploader.name,
        created_at: nowIso(),
      });
      return [true, "教材已上傳"];
    }

    function listMaterials(courseId, courseIds) {
      if (Array.isArray(courseIds) && !courseIds.length) return [];
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("lms_materials").filter(function (m) {
        if (courseId && m.course_id !== courseId) return false;
        if (Array.isArray(courseIds) && courseIds.indexOf(m.course_id) < 0) return false;
        return true;
      }).map(function (m) {
        var course = courses[m.course_id] || {};
        return Object.assign({}, m, {
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function createAssignment(creatorId, courseId, title, description, dueDate) {
      title = text(title);
      if (!title) return [false, "作業標題不可空白"];
      if (title.length > 120) return [false, "作業標題過長"];
      var creator = userOf(creatorId);
      if (!creator || (creator.role !== "teacher" && creator.role !== "admin")) {
        return [false, "只有教師或管理員可以建立作業"];
      }
      var course = courseOf(courseId);
      if (!course) return [false, "查無此課程"];
      if (creator.role === "teacher" && course.teacher !== creator.name) {
        return [false, "只能為自己課程建立作業"];
      }
      insertRow("lms_assignments", {
        id: nextId("lms_assignments"),
        course_id: courseId,
        title: title,
        description: text(description),
        due_date: text(dueDate),
        created_by: creator.name,
        created_at: nowIso(),
      });
      return [true, "作業已建立"];
    }

    function listAssignments(courseId, courseIds) {
      if (Array.isArray(courseIds) && !courseIds.length) return [];
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("lms_assignments").filter(function (a) {
        if (courseId && a.course_id !== courseId) return false;
        if (Array.isArray(courseIds) && courseIds.indexOf(a.course_id) < 0) return false;
        return true;
      }).map(function (a) {
        var course = courses[a.course_id] || {};
        var count = table("lms_submissions").filter(function (s) {
          return Number(s.assignment_id) === Number(a.id);
        }).length;
        return Object.assign({}, a, {
          course_name: course.name || null,
          teacher: course.teacher || null,
          submission_count: count,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function submitAssignment(studentId, assignmentId, content) {
      content = text(content);
      if (!content) return [false, "作業內容不可空白"];
      if (content.length > 5000) return [false, "作業內容過長（最多 5000 字）"];
      var user = userOf(studentId);
      if (!user || user.role !== "student") return [false, "只有學生可以繳交作業"];
      var aid = strictInt(assignmentId);
      if (aid === null) return [false, "作業編號不正確"];
      var assignment = findRow("lms_assignments", function (a) { return Number(a.id) === aid; });
      if (!assignment) return [false, "查無此作業"];
      if (!findRow("enrollments", function (e) {
        return e.student_id === studentId && e.course_id === assignment.course_id;
      })) return [false, "未修習此課程，無法繳交作業"];
      var row = findRow("lms_submissions", function (s) {
        return Number(s.assignment_id) === aid && s.student_id === studentId;
      });
      var values = {
        assignment_id: aid,
        student_id: studentId,
        content: content,
        submitted_at: nowIso(),
        score: null,
        feedback: "",
        graded_by: "",
      };
      if (row) Object.assign(row, values);
      else {
        values.id = nextId("lms_submissions");
        insertRow("lms_submissions", values);
      }
      return [true, "作業已繳交"];
    }

    function listSubmissions(teacherId, assignmentId) {
      var teacher = null;
      if (teacherId) {
        teacher = userOf(teacherId);
        if (!teacher || teacher.role !== "teacher") return [];
      }
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      var assignments = {};
      table("lms_assignments").forEach(function (a) { assignments[a.id] = a; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("lms_submissions").filter(function (s) {
        var assignment = assignments[s.assignment_id];
        var course = assignment ? courses[assignment.course_id] : null;
        if (!assignment || !course) return false;
        if (teacher && course.teacher !== teacher.name) return false;
        if (assignmentId && String(s.assignment_id) !== String(assignmentId)) return false;
        return true;
      }).map(function (s) {
        var assignment = assignments[s.assignment_id] || {};
        var course = courses[assignment.course_id] || {};
        return Object.assign({}, s, {
          student_name: (users[s.student_id] || {}).name || null,
          assignment_title: assignment.title || null,
          course_id: assignment.course_id || null,
          course_name: course.name || null,
          teacher: course.teacher || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function gradeSubmission(teacherId, submissionId, score, feedback) {
      var value = strictInt(score);
      if (value === null || value < 0 || value > 100) return [false, "分數須為 0~100 的整數"];
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return [false, "只有教師可以批改作業"];
      var sid = strictInt(submissionId);
      if (sid === null) return [false, "繳交編號不正確"];
      var row = findRow("lms_submissions", function (s) { return Number(s.id) === sid; });
      if (!row) return [false, "查無此作業繳交紀錄"];
      var assignment = findRow("lms_assignments", function (a) {
        return Number(a.id) === Number(row.assignment_id);
      });
      var course = assignment ? courseOf(assignment.course_id) : null;
      if (!course || course.teacher !== user.name) return [false, "只能批改自己課程的作業"];
      row.score = value;
      row.feedback = text(feedback);
      row.graded_by = user.name;
      return [true, "作業已批改"];
    }

    function studentAssignments(studentId) {
      var enrolled = enrollmentRows(studentId).map(function (e) { return e.course_id; });
      var courses = {};
      table("courses").forEach(function (c) { courses[c.id] = c; });
      return table("lms_assignments").filter(function (a) {
        return enrolled.indexOf(a.course_id) >= 0;
      }).map(function (a) {
        var submission = findRow("lms_submissions", function (s) {
          return Number(s.assignment_id) === Number(a.id) && s.student_id === studentId;
        });
        var course = courses[a.course_id] || {};
        return {
          assignment_id: a.id,
          course_id: a.course_id,
          course_name: course.name || "",
          title: a.title,
          description: a.description || "",
          due_date: a.due_date || "",
          created_by: a.created_by || "",
          submission_id: submission ? submission.id : null,
          submission_content: submission ? submission.content : null,
          submitted_at: submission ? submission.submitted_at : null,
          score: submission ? submission.score : null,
          feedback: submission ? submission.feedback : null,
          _unsubmitted: submission ? 1 : 0,
        };
      }).sort(function (a, b) {
        if (a._unsubmitted !== b._unsubmitted) return a._unsubmitted - b._unsubmitted;
        if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
        return Number(a.assignment_id) - Number(b.assignment_id);
      }).map(function (a) {
        delete a._unsubmitted;
        return a;
      });
    }

    function studentMaterials(studentId) {
      var enrolled = enrollmentRows(studentId).map(function (e) { return e.course_id; });
      return listMaterials(null, enrolled);
    }

    function addAnnouncement(authorId, title, content, audience) {
      title = text(title);
      content = text(content);
      if (!title || !content) return [false, "公告標題與內容不可空白"];
      if (title.length > 120 || content.length > 2000) return [false, "公告過長"];
      if (["all", "student", "teacher"].indexOf(audience) < 0) audience = "all";
      var author = userOf(authorId);
      if (!author || (author.role !== "teacher" && author.role !== "admin")) {
        return [false, "只有教師或管理員可以發布公告"];
      }
      insertRow("announcements", {
        id: nextId("announcements"),
        title: title,
        content: content,
        audience: audience,
        author: author.name,
        created_at: nowIso(),
      });
      return [true, "公告已發布"];
    }

    function listAnnouncements(role) {
      return table("announcements").filter(function (a) {
        if (role === "student" || role === "teacher") {
          return a.audience === "all" || a.audience === role;
        }
        return true;
      }).slice().sort(function (a, b) {
        return Number(b.id) - Number(a.id);
      }).map(function (a) { return clone(a); });
    }

    function submitServiceRequest(userId, requestType, detail) {
      requestType = text(requestType);
      if (!requestType) return [false, "申請項目不可空白"];
      if (requestType.length > 60) return [false, "申請項目過長"];
      if (looseText(detail).length > 1000) return [false, "申請說明過長"];
      var user = userOf(userId);
      if (!user) return [false, "查無此帳號"];
      insertRow("service_requests", {
        id: nextId("service_requests"),
        user_id: userId,
        role: user.role,
        request_type: requestType,
        detail: text(detail),
        status: "pending",
        reply: "",
        handled_by: "",
        created_at: nowIso(),
        handled_at: "",
      });
      return [true, "申請已送出"];
    }

    function listServiceRequests(userId, status) {
      var users = {};
      table("users").forEach(function (u) { users[u.id] = u; });
      return table("service_requests").filter(function (r) {
        if (userId && r.user_id !== userId) return false;
        if (status && r.status !== status) return false;
        return true;
      }).map(function (r) {
        return Object.assign({}, r, {
          user_name: (users[r.user_id] || {}).name || null,
        });
      }).sort(function (a, b) { return Number(b.id) - Number(a.id); });
    }

    function replyServiceRequest(handlerId, reqId, reply, status) {
      if (["pending", "in_progress", "completed", "rejected"].indexOf(status) < 0) {
        return [false, "狀態不正確"];
      }
      var handler = userOf(handlerId);
      if (!handler || (handler.role !== "teacher" && handler.role !== "admin")) {
        return [false, "只有教師或管理員可以回覆申請"];
      }
      var rid = strictInt(reqId);
      if (rid === null) return [false, "申請編號不正確"];
      var row = findRow("service_requests", function (r) { return Number(r.id) === rid; });
      if (!row) return [false, "查無此申請"];
      row.status = status;
      row.reply = text(reply);
      row.handled_by = handler.name;
      row.handled_at = nowIso();
      return [true, "申請已回覆"];
    }

    function decorateScholarships(studentId) {
      var scholarships = listScholarships();
      var apps = listScholarshipApps(null, studentId);
      var byScholarship = {};
      apps.forEach(function (app) {
        if (!Object.prototype.hasOwnProperty.call(byScholarship, app.scholarship_id)) {
          byScholarship[app.scholarship_id] = app;
        }
      });
      scholarships.forEach(function (scholarship) {
        var app = byScholarship[scholarship.id];
        scholarship.application_status = app ? app.status : null;
        scholarship.application_id = app ? app.id : null;
        scholarship.application_note = app ? app.review_note : "";
      });
      return scholarships;
    }

    function studentDashboard(studentId) {
      var user = userOf(studentId);
      if (!user || user.role !== "student") return null;
      var grade = calcGpa(studentId);
      var schedule = getSchedule(studentId);
      return {
        user: { id: user.id, name: user.name },
        profile: getProfile(studentId),
        schedule: schedule,
        syllabi: schedule.map(function (c) { return getSyllabus(c.id); }).filter(Boolean),
        credits: schedule.reduce(function (sum, c) { return sum + Number(c.credits); }, 0),
        max_credits: maxCredits,
        grades: getGrades(studentId),
        avg: grade.avg,
        gpa: grade.gpa,
        graded: grade.graded,
        rank: getClassRank(studentId),
        graduation: graduationAudit(studentId),
        attendance: getAttendance(studentId),
        attendance_summary: attendanceSummary(studentId),
        leave_requests: listLeaveRequests(null, studentId),
        life_records: listLifeRecords(studentId),
        dorm_applications: listDormApplications(studentId),
        parking_applications: listParkingApplications(studentId),
        bills: listBills(studentId),
        loans: listLoans(studentId),
        scholarships: decorateScholarships(studentId),
        scholarship_apps: listScholarshipApps(null, studentId),
        materials: studentMaterials(studentId),
        assignments: studentAssignments(studentId),
        evaluations: listEvaluations(null, studentId),
        announcements: listAnnouncements("student"),
        service_requests: listServiceRequests(studentId),
        add_requests: listAddRequests(null, studentId),
      };
    }

    function teacherDashboard(teacherId) {
      var user = userOf(teacherId);
      if (!user || user.role !== "teacher") return null;
      var courses = teacherCourses(user.name);
      var courseIds = courses.map(function (c) { return c.id; });
      var syllabi = [];
      var courseStats = [];
      var evaluations = [];
      courses.forEach(function (course) {
        var syllabus = getSyllabus(course.id);
        if (syllabus) syllabi.push(syllabus);
        var roster = courseRoster(course.id);
        var scored = roster.filter(function (r) { return r.score != null; })
          .map(function (r) { return Number(r.score); });
        var evaluationsForCourse = listEvaluations(course.id, null);
        evaluations = evaluations.concat(evaluationsForCourse);
        courseStats.push({
          course_id: course.id,
          course_name: course.name,
          roster_count: roster.length,
          graded_count: scored.length,
          avg_score: scored.length
            ? round(scored.reduce(function (sum, value) { return sum + value; }, 0) / scored.length, 2)
            : null,
          max_score: scored.length ? Math.max.apply(null, scored) : null,
          min_score: scored.length ? Math.min.apply(null, scored) : null,
          pass_count: scored.filter(function (value) { return value >= 60; }).length,
          evaluation_count: evaluationsForCourse.length,
          evaluation_avg: evaluationsForCourse.length
            ? round(evaluationsForCourse.reduce(function (sum, e) {
                return sum + Number(e.rating);
              }, 0) / evaluationsForCourse.length, 2)
            : null,
        });
      });
      return {
        user: { id: user.id, name: user.name },
        profile: getProfile(teacherId),
        courses: courses,
        syllabi: syllabi,
        course_stats: courseStats,
        add_requests: listAddRequests(teacherId),
        leave_requests: listLeaveRequests(teacherId),
        attendance_records: listTeacherAttendance(teacherId),
        evaluations: evaluations,
        scholarship_apps: listScholarshipApps(teacherId),
        loans: listLoans(),
        materials: listMaterials(null, courseIds),
        assignments: listAssignments(null, courseIds),
        submissions: listSubmissions(teacherId),
        announcements: listAnnouncements(),
        service_requests: listServiceRequests(teacherId),
      };
    }

    function adminDashboard(adminId) {
      var user = userOf(adminId);
      if (!user || user.role !== "admin") return null;
      return {
        user: { id: user.id, name: user.name },
        profile: getProfile(adminId),
        courses: listCourses(),
        service_requests: listServiceRequests(),
        scholarship_apps: listScholarshipApps(adminId),
        dorm_applications: listDormApplications(),
        parking_applications: listParkingApplications(),
        loans: listLoans(),
        announcements: listAnnouncements(),
      };
    }

    function metaGet() {
      return {
        ok: true,
        api_version: API_VERSION,
        users: table("users").map(function (u) {
          return { id: u.id, name: u.name, role: u.role };
        }),
        depts: listDepts(),
        max_credits: maxCredits,
      };
    }

    function studentGet(uid) {
      var user = studentOrFail(uid, "此帳號不是學生");
      var schedule = getSchedule(user.id);
      var grade = calcGpa(user.id);
      return {
        ok: true,
        student: { id: user.id, name: user.name },
        schedule: schedule,
        syllabi: schedule.map(function (c) { return getSyllabus(c.id); }).filter(Boolean),
        credits: schedule.reduce(function (sum, c) { return sum + Number(c.credits); }, 0),
        max_credits: maxCredits,
        grades: getGrades(user.id),
        avg: grade.avg,
        gpa: grade.gpa,
        graded: grade.graded,
      };
    }

    function coursesGet(uid, keyword, dept) {
      var kw = looseText(keyword).trim().slice(0, 60);
      var deptKey = looseText(dept).trim().slice(0, 60);
      var mine = {};
      if (uid && userOf(uid)) {
        enrollmentRows(uid).forEach(function (e) { mine[e.course_id] = true; });
      }
      var courses = listCourses(kw, deptKey).map(function (c) {
        c.mine = Boolean(mine[c.id]);
        c.full = Number(c.enrolled) >= Number(c.capacity);
        return c;
      });
      return { ok: true, courses: courses };
    }

    function teachingGet(tid) {
      var user = teacherOrFail(tid);
      return {
        ok: true,
        teacher: { id: user.id, name: user.name },
        courses: teacherCourses(user.name),
      };
    }

    function rosterGet(tid, cid) {
      teacherOrFail(tid);
      if (!cid) fail("缺少課號 cid");
      var user = userOf(tid);
      var course = findRow("courses", function (c) {
        return c.id === cid && c.teacher === user.name;
      });
      if (!course) fail("查無此教師的這門課程");
      course.enrolled = filterRows("enrollments", function (e) {
        return e.course_id === cid;
      }).length;
      return { ok: true, course: clone(course), roster: courseRoster(cid) };
    }

    function dashboardGet(uid) {
      var user = userOrFail(uid);
      var data;
      if (user.role === "student") data = studentDashboard(uid);
      else if (user.role === "teacher") data = teacherDashboard(uid);
      else if (user.role === "admin") data = adminDashboard(uid);
      else fail("不支援的角色");
      data.role = user.role;
      if (user.role === "teacher" || user.role === "admin") {
        data.service_queue = listServiceRequests();
      }
      return Object.assign({ ok: true }, data);
    }

    function selectPost(body) {
      var uid = text(body.uid);
      userOrFail(uid);
      if (userOf(uid).role !== "student") fail("只有學生可以選課");
      var cid = text(body.cid);
      if (!cid) fail("缺少課號 cid");
      return selectCourse(uid, cid);
    }

    function dropPost(body) {
      var uid = text(body.uid);
      userOrFail(uid);
      if (userOf(uid).role !== "student") fail("只有學生可以退選");
      var cid = text(body.cid);
      if (!cid) fail("缺少課號 cid");
      return dropCourse(uid, cid);
    }

    function scorePost(body) {
      var tid = text(body.tid);
      var cid = text(body.cid);
      var sid = text(body.sid);
      var teacher = teacherOrFail(tid);
      if (!cid) fail("缺少課號 cid");
      var course = findRow("courses", function (c) {
        return c.id === cid && c.teacher === teacher.name;
      });
      if (!course) fail("查無此教師的這門課程");
      if (!sid) fail("缺少學生帳號 sid");
      var raw = body.score;
      if (raw === true || raw === false || raw == null || raw === "") {
        fail("分數須為 0~100 的整數");
      }
      var score = strictInt(raw);
      if (score === null) fail("分數須為 0~100 的整數");
      return setScore(sid, cid, score);
    }

    function numField(body, key, defaultValue, low, high, label) {
      var value;
      if (!(key in body) || body[key] == null || body[key] === "") {
        value = defaultValue;
      } else {
        if (typeof body[key] === "boolean") fail(label + " 必須是數字");
        value = strictInt(body[key]);
        if (value === null) fail(label + " 必須是數字");
      }
      if (value < low || value > high) fail(label + " 需在 " + low + "–" + high + " 之間");
      return value;
    }

    function coursePost(body) {
      var uid = text(body.uid);
      var user = userOrFail(uid);
      if (user.role !== "admin") fail("只有管理員可以開課");
      var cid = text(body.cid);
      var dept = text(body.dept);
      var name = text(body.name);
      var teacher = text(body.teacher);
      var timeSlot = text(body.time_slot);
      if (!/^[A-Za-z0-9_-]{2,12}$/.test(cid)) fail("課號需為 2–12 碼英數字（可含 - _）");
      if (!dept || dept.length > 30) fail("科系不可空白（最多 30 字）");
      if (!name || name.length > 60) fail("課名不可空白（最多 60 字）");
      if (!teacher || teacher.length > 40) fail("教師不可空白（最多 40 字）");
      if (!/^[一二三四五六日][1-9][0-9]?$/.test(timeSlot)) {
        fail("時間格式需像 一34、二56（星期 + 節次）");
      }
      var credits = numField(body, "credits", 3, 1, 6, "學分");
      var capacity = numField(body, "capacity", 30, 1, 200, "人數上限");
      return addCourse(cid, dept, name, teacher, credits, capacity, timeSlot);
    }

    function actionPost(body) {
      var uid = text(body.uid);
      userOrFail(uid);
      var action = text(body.action);
      var result;
      if (action === "select") {
        if (userOf(uid).role !== "student") fail("只有學生可以選課");
        result = selectCourse(uid, text(body.cid));
      } else if (action === "drop") {
        if (userOf(uid).role !== "student") fail("只有學生可以退選");
        result = dropCourse(uid, text(body.cid));
      } else if (action === "update_profile") {
        result = updateProfile(uid, text(body.email), text(body.phone), text(body.address));
      } else if (action === "upload_syllabus") {
        result = uploadSyllabus(
          uid, text(body.course_id), text(body.description), text(body.objectives),
          text(body.grading), text(body.schedule), text(body.materials)
        );
      } else if (action === "submit_evaluation") {
        result = submitEvaluation(uid, text(body.course_id), body.rating, text(body.comment));
      } else if (action === "request_add") {
        result = requestAddCourse(uid, text(body.course_id), text(body.reason));
      } else if (action === "review_add") {
        result = reviewAddRequest(uid, body.req_id, body.approve, text(body.note));
      } else if (action === "record_attendance") {
        result = recordAttendance(
          uid, text(body.course_id), text(body.student_id), text(body.date),
          text(body.status), text(body.note)
        );
      } else if (action === "apply_leave") {
        result = applyLeave(uid, text(body.course_id), text(body.date), text(body.reason));
      } else if (action === "review_leave") {
        result = reviewLeave(uid, body.leave_id, body.approve, text(body.note));
      } else if (action === "add_life") {
        result = addLifeRecord(
          uid, text(body.student_id), text(body.kind), text(body.title),
          text(body.detail), body.points, text(body.date)
        );
      } else if (action === "apply_dorm") {
        result = applyDorm(uid, text(body.semester), text(body.building), text(body.reason));
      } else if (action === "apply_parking") {
        result = applyParking(uid, text(body.vehicle_type), text(body.plate));
      } else if (action === "pay_bill") {
        result = payBill(uid, body.bill_id);
      } else if (action === "apply_loan") {
        result = applyLoan(uid, text(body.semester), body.amount, text(body.note));
      } else if (action === "apply_scholarship") {
        result = applyScholarship(uid, text(body.scholarship_id), text(body.statement));
      } else if (action === "review_scholarship") {
        result = reviewScholarship(uid, body.app_id, body.approve, text(body.note));
      } else if (action === "add_material") {
        result = addMaterial(
          uid, text(body.course_id), text(body.title),
          text(body.kind) || "講義", text(body.content)
        );
      } else if (action === "create_assignment") {
        result = createAssignment(
          uid, text(body.course_id), text(body.title), text(body.description),
          text(body.due_date)
        );
      } else if (action === "submit_assignment") {
        result = submitAssignment(uid, body.assignment_id, text(body.content));
      } else if (action === "grade_submission") {
        result = gradeSubmission(uid, body.submission_id, body.score, text(body.feedback));
      } else if (action === "post_announcement") {
        result = addAnnouncement(
          uid, text(body.title), text(body.content), text(body.audience) || "all"
        );
      } else if (action === "service_request") {
        result = submitServiceRequest(uid, text(body.request_type), text(body.detail));
      } else if (action === "review_service") {
        result = replyServiceRequest(
          uid, body.req_id, text(body.reply), text(body.status) || "completed"
        );
      } else if (action === "review_dorm") {
        result = reviewDorm(uid, body.app_id, body.approve, text(body.note));
      } else if (action === "review_parking") {
        result = reviewParking(uid, body.app_id, body.approve, text(body.note));
      } else if (action === "review_loan") {
        result = reviewLoan(uid, body.app_id, body.approve, text(body.note));
      } else {
        fail("不支援的操作");
      }
      if (!result[0]) fail(result[1]);
      saveState();
      return { ok: true, message: result[1], action: action };
    }

    function parseQuery(raw) {
      var query = {};
      if (!raw) return query;
      raw.split("&").forEach(function (part) {
        if (!part) return;
        var at = part.indexOf("=");
        var key = at >= 0 ? part.slice(0, at) : part;
        var value = at >= 0 ? part.slice(at + 1) : "";
        function decode(valueToDecode) {
          try {
            return decodeURIComponent(valueToDecode.replace(/\+/g, " "));
          } catch (error) {
            return valueToDecode;
          }
        }
        var name = decode(key);
        if (!Object.prototype.hasOwnProperty.call(query, name)) {
          query[name] = decode(value);
        }
      });
      return query;
    }

    function routeGet(path, query) {
      if (path === "/api/hw02/meta") return metaGet();
      if (path === "/api/hw02/student") return studentGet(text(query.uid));
      if (path === "/api/hw02/courses") return coursesGet(text(query.uid), query.kw, query.dept);
      if (path === "/api/hw02/teaching") return teachingGet(text(query.tid));
      if (path === "/api/hw02/roster") return rosterGet(text(query.tid), text(query.cid));
      if (path === "/api/hw02/dashboard") return dashboardGet(text(query.uid));
      fail("不支援的 API 路徑");
    }

    function routePost(path, body) {
      var result;
      if (path === "/api/hw02/select") {
        result = selectPost(body);
      } else if (path === "/api/hw02/drop") {
        result = dropPost(body);
      } else if (path === "/api/hw02/score") {
        result = scorePost(body);
      } else if (path === "/api/hw02/course") {
        result = coursePost(body);
      } else if (path === "/api/hw02/reset") {
        resetState();
        return { ok: true, message: "已還原為種子資料" };
      } else if (path === "/api/hw02/action") {
        return actionPost(body);
      } else {
        fail("不支援的 API 路徑");
      }
      if (!result[0]) fail(result[1]);
      saveState();
      var response = { ok: true, message: result[1] };
      if (path === "/api/hw02/course") response.cid = text(body.cid);
      return response;
    }

    function request(path, options) {
      var clean = looseText(path);
      var at = clean.indexOf("?");
      var pathname = at >= 0 ? clean.slice(0, at) : clean;
      var query = parseQuery(at >= 0 ? clean.slice(at + 1) : "");
      var method = text((options && options.method) || "GET").toUpperCase();
      var body = {};
      if (options && options.body) {
        try {
          body = JSON.parse(options.body);
        } catch (error) {
          body = {};
        }
      }
      return Promise.resolve().then(function () {
        if (method === "GET") return routeGet(pathname, query);
        if (method === "POST") return routePost(pathname, body);
        fail("不支援的請求方法");
      });
    }

    loadState();

    return {
      request: request,
      reset: resetState,
      isOffline: true,
    };
  }

  global.HW02Offline = { create: create };
})(window);
