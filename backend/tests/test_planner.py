"""Checks the planner by itself, without a server."""
import itertools
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ml"))

from planner import Berth, Port, Ship, first_come, optimise, replay, timetable

def random_day(rng, ships, berths):
    port = Port([Berth(b, rng.choice([250, 320, 400]), 16, rng.uniform(0, 10)) for b in range(berths)] + [Berth("big", 450, 18)])
    return port, [Ship(i, rng.uniform(0, 20), rng.uniform(5, 40), rng.uniform(150, 390), 12) for i in range(ships)]

class PlannerTest(unittest.TestCase):
    def test_finds_the_best_plan_of_all(self):
        """On small days every possible plan can be tried, so the answer can be checked."""
        rng, exact = random.Random(3), 0
        for _ in range(15):
            port, ships = random_day(rng, 5, 1)
            best = float("inf")
            for order in itertools.permutations(ships):
                for where in itertools.product([b.id for b in port.berths], repeat=len(ships)):
                    if all(port.fits(s, port.by_id[b]) for s, b in zip(order, where)):
                        best = min(best, port.total({b.id: [s for s, w in zip(order, where) if w == b.id] for b in port.berths}))
            found = port.total(optimise(port, ships))
            self.assertLessEqual(found, best * 1.05 + 1e-6)
            exact += found <= best + 1e-6
        self.assertGreaterEqual(exact, 13)

    def test_plans_are_possible_and_never_worse(self):
        rng = random.Random(7)
        for _ in range(15):
            port, ships = random_day(rng, 12, 3)
            plan = optimise(port, ships)
            self.assertLessEqual(port.total(plan), port.total(first_come(port, ships)) + 1e-6)
            slots = timetable(port, plan)
            self.assertEqual({s.ship for s in slots}, {s.id for s in ships})
            for s in slots:
                ship, berth = ships[s.ship], port.by_id[s.berth]
                self.assertTrue(port.fits(ship, berth))
                self.assertGreaterEqual(s.start, max(ship.ready, berth.free_at))
            for b in port.berths:
                row = [s for s in slots if s.berth == b.id]
                self.assertTrue(all(a.end <= c.start + 1e-6 for a, c in zip(row, row[1:])))

    def test_no_work_during_a_storm(self):
        port = Port([Berth("A")], closed=(5, 15))
        slots = timetable(port, {"A": [Ship(1, 0, 8), Ship(2, 6, 4)]})
        self.assertEqual([(s.start, s.end) for s in slots], [(0, 18), (18, 22)])
        waiting = timetable(port, {"A": [Ship(1, 7, 4)]})
        self.assertEqual((waiting[0].start, waiting[0].end), (15, 19))

    def test_long_ships_are_not_left_behind(self):
        """Short ships fill the only berth for 400 hours. The long ship must still get in, not wait for the end."""
        calls = [(1.0, 40.0, 40.0)] + [(i * 5.0, 5.0, 5.0) for i in range(80)]
        self.assertLess(replay(calls, 1, planned=True)[0], 120)

    def test_a_ship_that_fits_nowhere_is_left_out(self):
        port = Port([Berth("A", 200, 10)])
        self.assertEqual(timetable(port, optimise(port, [Ship(1, 0, 5, 300, 9), Ship(2, 0, 5, 150, 8)]))[0].ship, 2)

if __name__ == "__main__":
    unittest.main()
