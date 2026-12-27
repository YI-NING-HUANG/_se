"""HW2 app3 v1.3 擴充功能單元測試：六大領域、角色權限與儀表板."""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import school


class ExtensionTest(unittest.TestCase):
    def setUp(self):
        fd, self.db = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        school.seed_db(self.db)

    def tearDown(self):
        if os.path.exists(self.db):
            os.remove(self.db)

    def test_teacher_account_and_profiles(self):
        teacher = school.verify_user(self.db, "t003", "1234")
        self.assertIsNotNone(teacher)
        self.assertEqual(teacher["role"], "teacher")
        self.assertEqual(teacher["name"], "許明哲")
        profile = school.get_profile(self.db, "t003")
        self.assertEqual(profile["email"], "t003@teacher.nqu.test")
        self.assertEqual(profile["department"], "資訊工程系")

        ok, _ = school.update_profile(
            self.db, "t003", "new@teacher.nqu.test", "082-123-456", "金門縣")
        self.assertTrue(ok)
        profile = school.get_profile(self.db, "t003")
        self.assertEqual(profile["email"], "new@teacher.nqu.test")
        self.assertEqual(profile["phone"], "082-123-456")
        self.assertEqual(profile["department"], "資訊工程系")

        ok, msg = school.update_profile(self.db, "t003", "bad-email")
        self.assertFalse(ok)
        self.assertIn("電子郵件", msg)
        self.assertFalse(school.update_profile(self.db, "u999", "a@b.c")[0])

    def test_rank_and_graduation_audit(self):
        self.assertEqual(school.get_class_rank(self.db, "s003")["rank"], 2)
        self.assertEqual(school.get_class_rank(self.db, "s003")["total"], 3)
        self.assertEqual(school.get_class_rank(self.db, "s001")["rank"], 3)

        audit = school.graduation_audit(self.db, "s001")
        self.assertEqual(audit["required"], 128)
        self.assertEqual(audit["passed"], 4)
        self.assertEqual(audit["remaining"], 124)
        self.assertEqual(audit["failed"], 0)
        self.assertEqual(audit["in_progress"], 0)

    def test_syllabus_and_evaluations(self):
        syllabus = school.get_syllabus(self.db, "CS101")
        self.assertIsNotNone(syllabus)
        self.assertEqual(syllabus["updated_by"], "高志遠")
        self.assertIn("Python", syllabus["description"])

        ok, _ = school.upload_syllabus(
            self.db, "t003", "CS302", "更新後簡介", "目標", "考試 100%",
            "每週進度", "新教材")
        self.assertTrue(ok)
        syllabus = school.get_syllabus(self.db, "CS302")
        self.assertEqual(syllabus["description"], "更新後簡介")
        self.assertEqual(syllabus["updated_by"], "許明哲")

        ok, msg = school.upload_syllabus(self.db, "t001", "CS302", "偷改")
        self.assertFalse(ok)
        self.assertIn("自己課程", msg)
        self.assertFalse(school.upload_syllabus(self.db, "s001", "CS101", "x")[0])
        self.assertFalse(school.upload_syllabus(self.db, "t003", "CS302", "  ")[0])

        ok, _ = school.submit_evaluation(self.db, "s001", "GE101", "5", "很棒")
        self.assertTrue(ok)
        ok, _ = school.submit_evaluation(self.db, "s001", "GE101", "4", "更新")
        self.assertTrue(ok)
        rows = school.list_evaluations(self.db, student_id="s001")
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["rating"], 4)
        self.assertEqual(rows[0]["comment"], "更新")

        for rating in ("0", "6", "abc", None):
            self.assertFalse(
                school.submit_evaluation(self.db, "s001", "GE101", rating)[0])
        self.assertFalse(
            school.submit_evaluation(self.db, "s001", "CS302", "5")[0])
        self.assertFalse(
            school.submit_evaluation(self.db, "t001", "CS101", "5")[0])
        summary = school.evaluation_summary(self.db, "GE101")
        self.assertEqual(summary, {"count": 1, "avg": 4.0})
        self.assertEqual(school.evaluation_summary(self.db, "CS302")["count"], 1)

    def test_add_request_review(self):
        ok, _ = school.request_add_course(self.db, "s001", "CS302", "專題需要")
        self.assertTrue(ok)
        ok, msg = school.request_add_course(self.db, "s001", "CS302", "重複")
        self.assertFalse(ok)
        self.assertIn("待審核", msg)
        reqs = school.list_add_requests(self.db, student_id="s001")
        req_id = reqs[0]["id"]

        ok, _ = school.review_add_request(self.db, "t001", req_id, "1")
        self.assertFalse(ok)
        ok, msg = school.review_add_request(self.db, "t003", req_id, "1", "同意")
        self.assertTrue(ok)
        self.assertIn("核准", msg)
        self.assertIn("CS302", [c["id"] for c in school.get_schedule(self.db, "s001")])
        self.assertFalse(school.review_add_request(self.db, "t003", req_id, "1")[0])

        ok, _ = school.request_add_course(self.db, "s002", "CS101", "想修")
        req2 = school.list_add_requests(self.db, student_id="s002")[0]["id"]
        ok, msg = school.review_add_request(self.db, "t001", req2, "0", "額滿")
        self.assertTrue(ok)
        self.assertIn("駁回", msg)
        self.assertNotIn("CS101", [c["id"] for c in school.get_schedule(self.db, "s002")])
        req2_row = school.list_add_requests(self.db, student_id="s002")[0]
        self.assertEqual(req2_row["status"], "rejected")
        self.assertEqual(req2_row["review_note"], "額滿")

        # 先選 CS101，再申請同為一34的 CS201，老師核准時應被衝堂擋下且維持待審核
        self.assertTrue(school.select_course(self.db, "s001", "CS101")[0])
        self.assertTrue(school.request_add_course(self.db, "s001", "CS201", "想修")[0])
        conflict_req = school.list_add_requests(
            self.db, student_id="s001", status="pending")[0]["id"]
        ok, msg = school.review_add_request(self.db, "t001", conflict_req, "1")
        self.assertFalse(ok)
        self.assertIn("衝堂", msg)
        pending = school.list_add_requests(
            self.db, student_id="s001", status="pending")
        self.assertEqual(pending[0]["id"], conflict_req)
        self.assertNotIn("CS201", [c["id"] for c in school.get_schedule(self.db, "s001")])

    def test_attendance_leave_life(self):
        self.assertTrue(school.select_course(self.db, "s001", "CS101")[0])
        ok, _ = school.record_attendance(
            self.db, "t001", "CS101", "s001", "2026-12-20", "present", "準時")
        self.assertTrue(ok)
        ok, _ = school.record_attendance(
            self.db, "t001", "CS101", "s001", "2026-12-20", "late", "晚到")
        self.assertTrue(ok)
        rows = [r for r in school.get_attendance(self.db, "s001")
                if r["course_id"] == "CS101"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["status"], "late")
        self.assertEqual(rows[0]["recorded_by"], "高志遠")
        summary = school.attendance_summary(self.db, "s001")
        self.assertEqual(summary["present"], 2)
        self.assertEqual(summary["late"], 1)
        self.assertEqual(summary["total"], 3)
        self.assertEqual(summary["present_rate"], 100.0)

        self.assertFalse(school.record_attendance(
            self.db, "t001", "CS101", "s001", "2026/12/20", "present")[0])
        self.assertFalse(school.record_attendance(
            self.db, "t001", "CS101", "s001", "2026-12-21", "sleeping")[0])
        self.assertFalse(school.record_attendance(
            self.db, "t003", "CS101", "s001", "2026-12-21", "present")[0])
        self.assertFalse(school.record_attendance(
            self.db, "t001", "CS101", "s003", "2026-12-21", "present")[0])
        self.assertFalse(school.record_attendance(
            self.db, "s001", "CS101", "s001", "2026-12-21", "present")[0])

        ok, _ = school.apply_leave(
            self.db, "s001", "CS101", "2026-12-22", "感冒就醫")
        self.assertTrue(ok)
        self.assertFalse(school.apply_leave(
            self.db, "s001", "CS101", "2026-12-22", "重複")[0])
        self.assertFalse(school.apply_leave(
            self.db, "s001", "CS101", "2026-12-23", "  ")[0])
        self.assertFalse(school.apply_leave(
            self.db, "s001", "CS302", "2026-12-23", "未選課")[0])
        leave_id = [r for r in school.list_leave_requests(
            self.db, student_id="s001", status="pending")
            if r["course_id"] == "CS101"][0]["id"]
        self.assertFalse(school.review_leave(
            self.db, "t003", leave_id, "1")[0])
        ok, _ = school.review_leave(self.db, "t001", leave_id, "1", "準假")
        self.assertTrue(ok)
        leave = [r for r in school.list_leave_requests(self.db, student_id="s001")
                 if r["id"] == leave_id][0]
        self.assertEqual(leave["status"], "approved")
        self.assertEqual(leave["reviewed_by"], "高志遠")
        att = [a for a in school.get_attendance(self.db, "s001")
               if a["date"] == "2026-12-22"]
        self.assertEqual(len(att), 1)
        self.assertEqual(att[0]["status"], "leave")
        self.assertFalse(school.review_leave(self.db, "t001", leave_id, "0")[0])

        ok, _ = school.add_life_record(
            self.db, "t001", "s001", "reward", "熱心助人", "協助同學", "2",
            "2026-12-20")
        self.assertTrue(ok)
        life = school.list_life_records(self.db, "s001")[0]
        self.assertEqual((life["title"], life["points"], life["recorded_by"]),
                         ("熱心助人", 2, "高志遠"))
        self.assertFalse(school.add_life_record(
            self.db, "s001", "s001", "reward", "x")[0])
        self.assertFalse(school.add_life_record(
            self.db, "t001", "s001", "other", "x")[0])
        self.assertFalse(school.add_life_record(
            self.db, "t001", "s001", "reward", "x", points=101)[0])
        self.assertFalse(school.add_life_record(
            self.db, "t001", "s001", "reward", "x", date="bad")[0])
        ok, _ = school.add_life_record(
            self.db, "admin", "s002", "penalty", "違規停車", points=-1)
        self.assertTrue(ok)

    def test_dorm_parking_bills_loans_scholarships(self):
        ok, _ = school.apply_dorm(self.db, "s001", "114-3", "男宿 A 棟", "需要")
        self.assertTrue(ok)
        self.assertFalse(school.apply_dorm(self.db, "s001", "114-3", "男宿 A 棟")[0])
        self.assertFalse(school.apply_dorm(self.db, "t001", "s003", "114-3", "A")[0])
        self.assertFalse(school.apply_dorm(self.db, "s001", "", "A")[0])
        dorm_id = school.list_dorm_applications(self.db, "s001")[0]["id"]
        self.assertFalse(school.review_dorm(self.db, "s001", dorm_id, "1")[0])
        ok, _ = school.review_dorm(self.db, "admin", dorm_id, "1", "核配")
        self.assertTrue(ok)
        self.assertEqual(school.list_dorm_applications(
            self.db, "s001")[0]["status"], "approved")
        self.assertFalse(school.review_dorm(self.db, "admin", dorm_id, "1")[0])

        ok, _ = school.apply_parking(self.db, "s002", "機車", "abc-777")
        self.assertTrue(ok)
        self.assertFalse(school.apply_parking(self.db, "s002", "機車", "ABC-777")[0])
        self.assertFalse(school.apply_parking(self.db, "t001", "機車", "XYZ-1")[0])
        self.assertFalse(school.apply_parking(self.db, "s002", "機車", "  ")[0])
        park = [r for r in school.list_parking_applications(self.db, "s002")
                if r["plate"] == "ABC-777"][0]
        self.assertEqual(school.review_parking(
            self.db, "t001", park["id"], "0", "證件不全")[0], True)
        park = [r for r in school.list_parking_applications(self.db, "s002")
                if r["plate"] == "ABC-777"][0]
        self.assertEqual((park["status"], park["review_note"]), ("rejected", "證件不全"))

        bill = [b for b in school.list_bills(self.db, "s001")
                if b["status"] == "unpaid"][0]
        self.assertFalse(school.pay_bill(self.db, "s002", bill["id"])[0])
        ok, _ = school.pay_bill(self.db, "s001", bill["id"])
        self.assertTrue(ok)
        self.assertFalse(school.pay_bill(self.db, "s001", bill["id"])[0])
        bill = [b for b in school.list_bills(self.db, "s001")
                if b["id"] == bill["id"]][0]
        self.assertEqual(bill["status"], "paid")
        self.assertTrue(bill["paid_at"])

        ok, _ = school.apply_loan(self.db, "s001", "114-2", "30000", "需要")
        self.assertTrue(ok)
        self.assertFalse(school.apply_loan(self.db, "s001", "114-2", "0")[0])
        self.assertFalse(school.apply_loan(self.db, "s001", "114-2", "abc")[0])
        self.assertFalse(school.apply_loan(self.db, "t001", "114-2", "100")[0])
        loan = [r for r in school.list_loans(self.db, "s001")
                if r["status"] == "pending"][0]
        self.assertFalse(school.review_loan(self.db, "s001", loan["id"], "1")[0])
        self.assertTrue(school.review_loan(
            self.db, "t001", loan["id"], "1", "通過")[0])
        self.assertEqual(school.list_loans(self.db, "s001")[0]["status"], "approved")
        self.assertFalse(school.review_loan(self.db, "t001", loan["id"], "1")[0])

        self.assertTrue(school.apply_scholarship(
            self.db, "s003", "SCH-1141", "需要協助")[0])
        self.assertFalse(school.apply_scholarship(
            self.db, "s003", "SCH-1141", "重複")[0])
        self.assertFalse(school.apply_scholarship(
            self.db, "s003", "SCH-9999", "不存在")[0])
        self.assertFalse(school.apply_scholarship(
            self.db, "t001", "SCH-1141", "老師")[0])
        app = [a for a in school.list_scholarship_apps(self.db, student_id="s003")
               if a["scholarship_id"] == "SCH-1141"][0]
        self.assertFalse(school.review_scholarship(
            self.db, "s001", app["id"], "1")[0])
        self.assertTrue(school.review_scholarship(
            self.db, "t001", app["id"], "1", "推薦")[0])
        app = [a for a in school.list_scholarship_apps(self.db, student_id="s003")
               if a["id"] == app["id"]][0]
        self.assertEqual(app["status"], "approved")
        self.assertFalse(school.review_scholarship(
            self.db, "t001", app["id"], "0")[0])

    def test_lms_materials_assignments(self):
        ok, _ = school.add_material(
            self.db, "t001", "CS101", "新講義", "講義", "內容")
        self.assertTrue(ok)
        self.assertFalse(school.add_material(
            self.db, "t001", "CS302", "偷放", "講義", "內容")[0])
        self.assertFalse(school.add_material(
            self.db, "s001", "CS101", "學生", "講義", "內容")[0])
        self.assertFalse(school.add_material(
            self.db, "t001", "CS101", "  ", "講義", "內容")[0])
        self.assertTrue(school.add_material(
            self.db, "admin", "CS101", "管理員公告", "公告", "內容")[0])
        mats = school.list_materials(self.db, course_id="CS101")
        self.assertTrue(any(m["title"] == "新講義" for m in mats))
        self.assertEqual(school.list_materials(self.db, course_ids=[]), [])

        ok, _ = school.create_assignment(
            self.db, "t001", "CS101", "新作業", "說明", "2027-01-10")
        self.assertTrue(ok)
        self.assertFalse(school.create_assignment(
            self.db, "t001", "CS302", "偷出", "說明")[0])
        self.assertFalse(school.create_assignment(
            self.db, "s001", "CS101", "學生出", "說明")[0])
        self.assertFalse(school.create_assignment(
            self.db, "t001", "CS101", "  ", "說明")[0])
        assignment = [a for a in school.list_assignments(self.db, course_id="CS101")
                      if a["title"] == "新作業"][0]

        self.assertFalse(school.submit_assignment(
            self.db, "s001", assignment["id"], "未選課先交")[0])
        self.assertTrue(school.select_course(self.db, "s001", "CS101")[0])
        self.assertFalse(school.submit_assignment(
            self.db, "s001", assignment["id"], "  ")[0])
        self.assertFalse(school.submit_assignment(
            self.db, "t001", assignment["id"], "老師交")[0])
        ok, _ = school.submit_assignment(
            self.db, "s001", assignment["id"], "我的作業內容")
        self.assertTrue(ok)
        mine = [a for a in school.student_assignments(self.db, "s001")
                if a["assignment_id"] == assignment["id"]][0]
        self.assertEqual(mine["submission_content"], "我的作業內容")
        self.assertIsNotNone(mine["submission_id"])
        self.assertTrue(any(m["title"] == "新講義"
                            for m in school.student_materials(self.db, "s001")))
        sub_id = mine["submission_id"]

        self.assertFalse(school.grade_submission(
            self.db, "t001", sub_id, "101")[0])
        self.assertFalse(school.grade_submission(
            self.db, "t003", sub_id, "85")[0])
        ok, _ = school.grade_submission(
            self.db, "t001", sub_id, "88", "不錯")
        self.assertTrue(ok)
        mine = [a for a in school.student_assignments(self.db, "s001")
                if a["assignment_id"] == assignment["id"]][0]
        self.assertEqual((mine["score"], mine["feedback"]), (88, "不錯"))
        self.assertTrue(any(s["id"] == sub_id
                            for s in school.list_submissions(self.db, "t001")))
        self.assertFalse(any(s["id"] == sub_id
                             for s in school.list_submissions(self.db, "t003")))

        # 重新繳交會清掉舊批改
        self.assertTrue(school.submit_assignment(
            self.db, "s001", assignment["id"], "修正版")[0])
        mine = [a for a in school.student_assignments(self.db, "s001")
                if a["assignment_id"] == assignment["id"]][0]
        self.assertIsNone(mine["score"])
        self.assertEqual(mine["submission_content"], "修正版")

    def test_announcements_and_service_requests(self):
        student_anns = school.list_announcements(self.db, role="student")
        titles = [a["title"] for a in student_anns]
        self.assertIn("期末教學評量開放中", titles)
        self.assertNotIn("期末成績登錄提醒", titles)
        teacher_titles = [a["title"] for a in school.list_announcements(
            self.db, role="teacher")]
        self.assertIn("期末成績登錄提醒", teacher_titles)
        self.assertNotIn("期末教學評量開放中", teacher_titles)
        self.assertGreaterEqual(len(school.list_announcements(self.db)), 3)

        self.assertTrue(school.add_announcement(
            self.db, "t001", "課程公告", "停課一次", "student")[0])
        self.assertFalse(school.add_announcement(
            self.db, "s001", "學生公告", "x")[0])
        self.assertFalse(school.add_announcement(
            self.db, "t001", "", "x")[0])
        self.assertTrue(school.add_announcement(
            self.db, "admin", "全體公告", "內容", "weird")[0])
        self.assertEqual(school.list_announcements(self.db)[0]["audience"], "all")

        self.assertTrue(school.submit_service_request(
            self.db, "s001", "轉系", "想轉資工系")[0])
        self.assertFalse(school.submit_service_request(
            self.db, "s001", "", "x")[0])
        self.assertFalse(school.submit_service_request(
            self.db, "s001", "在學證明", "x" * 1001)[0])
        req = school.list_service_requests(self.db, user_id="s001")[0]
        self.assertEqual(req["status"], "pending")
        self.assertFalse(school.reply_service_request(
            self.db, "s001", req["id"], "自行回覆")[0])
        self.assertFalse(school.reply_service_request(
            self.db, "admin", req["id"], "x", "unknown")[0])
        ok, _ = school.reply_service_request(
            self.db, "t001", req["id"], "請洽教務處", "completed")
        self.assertTrue(ok)
        req = [r for r in school.list_service_requests(self.db, user_id="s001")
               if r["id"] == req["id"]][0]
        self.assertEqual(req["status"], "completed")
        self.assertEqual(req["reply"], "請洽教務處")
        self.assertEqual(req["handled_by"], "高志遠")

    def test_dashboards(self):
        sd = school.student_dashboard(self.db, "s001")
        for key in ("profile", "schedule", "grades", "rank", "graduation",
                    "attendance", "attendance_summary", "leave_requests",
                    "life_records", "dorm_applications",
                    "parking_applications", "bills", "loans", "scholarships",
                    "materials", "assignments", "evaluations", "announcements",
                    "service_requests", "add_requests"):
            self.assertIn(key, sd)
        self.assertEqual(sd["rank"]["total"], 3)
        self.assertIsNone(school.student_dashboard(self.db, "t001"))
        self.assertIsNone(school.student_dashboard(self.db, "admin"))

        td = school.teacher_dashboard(self.db, "t003")
        self.assertEqual([c["id"] for c in td["courses"]], ["CS302"])
        self.assertEqual(td["profile"]["name"], "許明哲")
        self.assertTrue(any(s["evaluation_count"] == 1
                            for s in td["course_stats"]))
        self.assertIsNone(school.teacher_dashboard(self.db, "s001"))
        self.assertIsNone(school.teacher_dashboard(self.db, "admin"))

        ad = school.admin_dashboard(self.db, "admin")
        for key in ("courses", "service_requests", "scholarship_apps",
                    "dorm_applications", "parking_applications", "loans",
                    "announcements"):
            self.assertIn(key, ad)
        self.assertIsNone(school.admin_dashboard(self.db, "s001"))


if __name__ == "__main__":
    unittest.main()
