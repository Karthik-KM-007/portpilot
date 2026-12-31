"""
End-to-end checks of the API. They start a real server on a spare port with its own temporary
database, so the app's own records are never touched. No extra packages are needed.

    cd backend
    venv\\Scripts\\python.exe -m unittest discover tests
"""
import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT, PORT = ("agent@portpilot.ai", "agent123"), ("authority@portpilot.ai", "admin123")

REPORT = {
    "vessel_name": "Test Ship", "imo_number": "IMO9999991", "vessel_type": "Ro-Ro", "vessel_length": 211.5, "vessel_draft": 9.4,
    "flag": "Malta", "origin_port": "Lisbon", "destination_port": "Rotterdam", "eta": "2027-01-03T10:30:00Z",
    "etd": "2027-01-05T08:00:00Z", "total_containers": 1200, "import_containers": 700, "export_containers": 500,
    "reefer_containers": 40, "hazardous_containers": 12, "cargo_description": "Cars, and parts", "action": "send",
}

class ApiTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        env = {**os.environ, "DATABASE_URL": f"sqlite:///{cls.folder.name}/test.db", "JWT_SECRET": "only-for-tests", "PYTHONIOENCODING": "utf-8"}
        subprocess.run([sys.executable, "seed.py"], cwd=BACKEND, env=env, check=True, stdout=subprocess.DEVNULL)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            port = s.getsockname()[1]
        cls.url = f"http://127.0.0.1:{port}"
        cls.server = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"],
            cwd=BACKEND, env=env)
        for _ in range(120):
            try:
                urllib.request.urlopen(cls.url, timeout=1)
                break
            except OSError:
                time.sleep(0.25)
        cls.agent, cls.port = cls.sign_in(*AGENT), cls.sign_in(*PORT)

    @classmethod
    def tearDownClass(cls):
        cls.server.terminate()
        cls.server.wait(10)
        cls.folder.cleanup()

    @classmethod
    def call(cls, method, path, token=None, data=None):
        headers = {"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}
        body = None if data is None else json.dumps(data).encode()
        request = urllib.request.Request(cls.url + path, body, headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=60) as r:
                raw = r.read()
                return r.status, json.loads(raw) if "json" in r.headers["Content-Type"] else raw.decode("utf-8-sig")
        except urllib.error.HTTPError as e:
            raw = e.read()
            return e.code, json.loads(raw) if raw.startswith(b"{") else raw.decode()

    @classmethod
    def sign_in(cls, email, password):
        status, body = cls.call("POST", "/api/auth/login", data={"email": email, "password": password})
        assert status == 200, body
        return body["access_token"]

    def ok(self, method, path, token=None, data=None):
        status, body = self.call(method, path, token, data)
        self.assertLess(status, 300, body)
        return body

    def refused(self, code, method, path, token=None, data=None):
        status, body = self.call(method, path, token, data)
        self.assertEqual(status, code, body)
        return body

    def send(self, **changes):
        return self.ok("POST", "/api/reports", self.agent, {**REPORT, **changes})

    def incoming(self):
        return {r["id"]: r for r in self.ok("GET", "/api/reports/incoming", self.port)}

    # --- reports reach the port -------------------------------------------

    def test_report_arrives_with_every_detail(self):
        sent = self.send()["id"]
        received = self.incoming()[sent]
        for field, value in REPORT.items():
            if field != "action":
                self.assertEqual(str(received[field]).rstrip("Z"), str(value).rstrip("Z"), field)
        self.assertEqual(received["sender"]["email"], AGENT[0])

    def test_port_name_can_be_written_differently(self):
        for name in ("rotterdam", " Rotterdam ", "Port of Rotterdam", "ROTTERDAM", "Rotterdam, NL"):
            self.assertIn(self.send(destination_port=name)["id"], self.incoming(), name)

    def test_port_without_an_authority_is_refused(self):
        body = self.refused(422, "POST", "/api/reports", self.agent, {**REPORT, "destination_port": "Singapore"})
        self.assertIn("Rotterdam", body["detail"])

    def test_reports_sent_together_all_arrive(self):
        with ThreadPoolExecutor(8) as pool:
            sent = list(pool.map(lambda i: self.send(imo_number=f"IMO{i}"), range(8)))
        self.assertEqual(len({r["report_number"] for r in sent}), 8)
        self.assertLessEqual({r["id"] for r in sent}, set(self.incoming()))

    def test_drafts_stay_private_until_sent(self):
        draft = self.send(action="draft")["id"]
        self.assertNotIn(draft, self.incoming())
        self.ok("PUT", f"/api/reports/{draft}", self.agent, {**REPORT, "flag": "Panama"})
        self.assertEqual(self.incoming()[draft]["flag"], "Panama")

    def test_cancelled_reports(self):
        draft, sent = self.send(action="draft")["id"], self.send()["id"]
        for report in (draft, sent):
            self.assertEqual(self.ok("POST", f"/api/reports/{report}/cancel", self.agent)["status"], "CANCELLED")
        self.assertNotIn(draft, self.incoming())
        self.assertEqual(self.incoming()[sent]["status"], "CANCELLED")
        self.refused(409, "PATCH", f"/api/reports/{sent}/status", self.port, {"status": "ACCEPTED"})

    # --- decisions, berths and messages -----------------------------------

    def test_whole_port_call(self):
        report = self.send(vessel_name="Full Call")["id"]
        path = f"/api/reports/{report}"
        self.refused(409, "POST", f"{path}/assign-berth", self.port, {"berth_code": "B-03"})
        self.refused(409, "PATCH", f"{path}/status", self.port, {"status": "COMPLETED"})
        self.ok("PATCH", f"{path}/status", self.port, {"status": "ACCEPTED", "notes": "Welcome"})
        self.refused(409, "PUT", path, self.agent, REPORT)
        self.ok("POST", f"{path}/assign-berth", self.port, {"berth_code": "B-03"})
        berth = next(b for b in self.ok("GET", "/api/resources/berths", self.port) if b["berth_code"] == "B-03")
        self.assertEqual(berth["current_vessel_name"], "Full Call")

        other = self.send(vessel_name="Second Ship")["id"]
        self.ok("PATCH", f"/api/reports/{other}/status", self.port, {"status": "ACCEPTED"})
        self.refused(409, "POST", f"/api/reports/{other}/assign-berth", self.port, {"berth_code": "B-03"})

        self.ok("PATCH", f"{path}/status", self.port, {"status": "BERTHED"})
        self.ok("PATCH", f"{path}/status", self.port, {"status": "COMPLETED"})
        visit, = self.ok("GET", f"{path}/visits", self.agent)
        self.assertEqual(visit["berth_code"], "B-03")
        self.assertTrue(visit["alongside_at"] and visit["departed_at"])

        messages = [n["message"] for n in self.ok("GET", "/api/notifications?limit=100", self.agent) if n["report_id"] == report]
        self.assertEqual(messages, ["Full Call has departed", "Full Call is alongside", "Full Call has berth B-03", "The port accepted Full Call"])

    def test_port_is_told_about_a_new_report(self):
        report = self.send(vessel_name="Tell Me")["id"]
        newest = self.ok("GET", "/api/notifications", self.port)[0]
        self.assertEqual((newest["report_id"], newest["message"], newest["read_at"]), (report, "New arrival report: Tell Me", None))
        self.ok("POST", f"/api/notifications/read?up_to={newest['id']}", self.port)
        self.assertTrue(self.ok("GET", "/api/notifications", self.port)[0]["read_at"])

    def test_outdated_decision_is_refused(self):
        report = self.send()
        self.ok("PUT", f"/api/reports/{report['id']}", self.agent, {**REPORT, "vessel_draft": 10.1})
        self.refused(409, "PATCH", f"/api/reports/{report['id']}/status", self.port,
                     {"status": "ACCEPTED", "seen_updated_at": "2026-01-01T00:00:00Z"})

    # --- predictions and the planner --------------------------------------

    def test_a_report_is_predicted(self):
        report = self.send(vessel_name="Predict Me", total_containers=2500)
        self.assertGreater(report["predicted_stay_hours"], 5)
        answer = self.ok("POST", f"/api/ml/predict/{report['id']}", self.port)
        for part in ("wait", "stay"):
            got = answer["details"][part]
            self.assertLessEqual(got["low"], got["hours"])
            self.assertLessEqual(got["hours"], got["high"])
            self.assertTrue(got["reasons"])
        self.refused(403, "POST", f"/api/ml/predict/{report['id']}", self.agent)

    def test_more_containers_need_more_time(self):
        stays = [self.send(total_containers=n)["predicted_stay_hours"] for n in (300, 1500, 4500)]
        self.assertEqual(stays, sorted(stays))

    def test_try_a_ship(self):
        quiet = {"containers": 1500, "berths": 3, "busy": 0, "waiting": 0, "recent_wait": 2}
        calm = self.ok("POST", "/api/ml/try", self.port, quiet)
        crowded = self.ok("POST", "/api/ml/try", self.port, {**quiet, "busy": 3, "waiting": 6, "recent_wait": 48})
        self.assertLess(calm["wait"]["hours"], crowded["wait"]["hours"])
        self.assertLess(calm["long_wait_percent"], crowded["long_wait_percent"])
        self.refused(422, "POST", "/api/ml/try", self.port, {**quiet, "busy": 4})

    def test_example_plan_and_what_if(self):
        calm = self.ok("POST", "/api/planner/plan", self.port, {"example": True})
        self.assertEqual(len(calm["slots"]), 12)
        self.assertLessEqual(calm["totals"]["plan"]["waiting_hours"], calm["totals"]["first_come"]["waiting_hours"])
        for problem in ({"storm": {"starts_in": 6, "hours": 12}}, {"broken_crane": "QC-01"}, {"late": {"ship": "example-0", "hours": 12}}):
            result = self.ok("POST", "/api/planner/plan", self.port, {"example": True, **problem})
            self.assertTrue(result["changed"])
            self.assertEqual(len(result["slots"]), 12)
        for wrong in ({"broken_crane": "QC-99"}, {"late": {"ship": "nobody", "hours": 5}}, {"storm": {"starts_in": 0, "hours": 500}}):
            self.refused(422, "POST", "/api/planner/plan", self.port, {"example": True, **wrong})
        self.refused(403, "POST", "/api/planner/plan", self.agent, {"example": True})

    def test_using_a_plan_tells_the_agent(self):
        report = self.send(vessel_name="Plan Me", vessel_length=200, vessel_draft=9)["id"]
        self.ok("PATCH", f"/api/reports/{report}/status", self.port, {"status": "ACCEPTED"})
        self.assertIsNone(self.ok("GET", f"/api/planner/slot/{report}", self.agent))
        self.ok("POST", "/api/planner/use", self.port)
        slot = self.ok("GET", f"/api/planner/slot/{report}", self.agent)
        self.assertIn(report, [s["report_id"] for s in self.ok("GET", "/api/planner/current", self.port)])
        self.assertRegex(slot["berth_code"], r"^B-0\d$")
        self.assertLess(slot["start_at"], slot["end_at"])
        self.assertTrue(any(n["message"].startswith("Plan Me is planned for berth") for n in self.ok("GET", "/api/notifications", self.agent)))

    def test_results_are_published(self):
        results = self.ok("GET", "/api/ml/results", self.port)
        used = next(c for c in results["stay"]["compared"] if c.get("used"))
        usual = next(c for c in results["stay"]["compared"] if c["name"].startswith("The port"))
        self.assertLess(used["mae"], usual["mae"])
        self.assertIn("saved_percent", results["planning"]["total"])

    # --- accounts ----------------------------------------------------------

    def test_new_agent_account(self):
        new = {"name": "Mia Jansen", "email": "Mia@Example.com", "company_name": "Delta Shipping", "password": "harbour2027"}
        token = self.ok("POST", "/api/auth/register", data=new)["access_token"]
        self.assertEqual(self.ok("GET", "/api/auth/me", token)["role"], "SHIPPING_AGENT")
        self.refused(409, "POST", "/api/auth/register", data={**new, "email": "mia@example.com"})
        self.assertEqual(self.ok("GET", "/api/reports/sent", token), [])
        # One agent never sees another agent's reports or predictions
        self.refused(403, "GET", f"/api/reports/{self.send()['id']}", token)
        self.assertEqual(self.ok("GET", "/api/ml/predictions", token), [])
        # Nor the port's own pages
        self.refused(403, "GET", "/api/records/summary", token)

        self.refused(400, "POST", "/api/auth/password", token, {"current_password": "wrong", "password": "newer2027"})
        self.ok("POST", "/api/auth/password", token, {"current_password": "harbour2027", "password": "newer2027"})
        self.refused(401, "POST", "/api/auth/login", data={"email": "mia@example.com", "password": "harbour2027"})
        self.sign_in("mia@example.com", "newer2027")
        self.assertEqual(self.ok("PATCH", "/api/auth/me", token, {"name": "Mia J", "phone": " 123 "})["phone"], "123")

    def test_weak_password_is_refused(self):
        for password in ("short1", "onlyletters", "1234567890"):
            self.refused(422, "POST", "/api/auth/register", data={
                "name": "Weak", "email": f"{password}@example.com", "company_name": "Weak BV", "password": password})

    def test_repeated_wrong_passwords_are_stopped(self):
        for _ in range(8):
            self.refused(401, "POST", "/api/auth/login", data={"email": "nobody@example.com", "password": "x"})
        self.refused(429, "POST", "/api/auth/login", data={"email": "nobody@example.com", "password": "x"})

    def test_signed_out_requests_are_refused(self):
        for path in ("/api/reports/incoming", "/api/resources/berths", "/api/notifications", "/api/records/summary"):
            self.refused(401, "GET", path)

    # --- real port calls ---------------------------------------------------

    def test_recorded_calls(self):
        everything = self.ok("GET", "/api/records/summary", self.port)
        self.assertEqual(everything["total"]["calls"], 8739)
        self.assertEqual(sum(p["calls"] for p in everything["ports"]), 8739)
        self.assertEqual(sum(m["calls"] for m in everything["months"]), 8739)
        santos = self.ok("GET", "/api/records/calls?port=BRSSZ&sort=wait&size=5", self.port)
        self.assertEqual(santos["total"], 1807)
        waits = [c["wait_hours"] for c in santos["calls"]]
        self.assertEqual(waits, sorted(waits, reverse=True))
        self.assertEqual(self.ok("GET", "/api/records/calls.csv?port=BRSSZ", self.port).count("\n"), 1808)
        self.refused(422, "GET", "/api/records/calls?sort=nonsense", self.port)

if __name__ == "__main__":
    unittest.main()
