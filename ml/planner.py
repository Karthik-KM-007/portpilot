"""
Plans which berth each ship gets, and when.

A plan is a list of ships for every berth, in order. The planner starts from first come, first served,
then keeps moving and swapping ships for as long as that shortens the waiting. Past a full day, every further
hour counts for more than the one before, so a ship is never left waiting for long to suit the others.

Times are hours from now. Nothing here depends on the web server or the database.
"""
import random
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

LONG_WAIT = 24.0
LONG_WAIT_GROWTH = 12.0  # after this many hours past a full day, an hour counts three times
KEEL_CLEARANCE = 1.0
KNOWN_AHEAD = 24  # hours before arrival that a ship's report is in

@dataclass(frozen=True)
class Ship:
    id: object
    ready: float  # hours from now until it arrives
    stay: float  # expected hours alongside
    length: float = 0.0
    draft: float = 0.0

@dataclass(frozen=True)
class Berth:
    id: object
    length: float = 1e9
    depth: float = 1e9
    free_at: float = 0.0
    pace: float = 1.0  # 2 means every ship takes twice as long here

@dataclass(frozen=True)
class Slot:
    ship: object
    berth: object
    start: float
    end: float
    wait: float

Sequences = Dict[object, List[Ship]]

@dataclass
class Port:
    berths: Sequence[Berth]
    closed: Optional[Tuple[float, float]] = None  # a storm: no ship berths and no crane works

    def __post_init__(self):
        self.by_id = {b.id: b for b in self.berths}
        self._cache: Dict[tuple, float] = {}

    def fits(self, ship: Ship, berth: Berth) -> bool:
        return berth.length >= ship.length and berth.depth >= ship.draft + (KEEL_CLEARANCE if ship.draft else 0)

    def slots(self, berth_id, ships: Sequence[Ship]) -> List[Slot]:
        berth = self.by_id[berth_id]
        clock, out = berth.free_at, []
        for ship in ships:
            start = max(clock, ship.ready)
            work = ship.stay * berth.pace
            if self.closed:
                a, b = self.closed
                if a <= start < b:
                    start = b
                end = start + work
                if start < a < end:
                    end += b - a
            else:
                end = start + work
            out.append(Slot(ship.id, berth_id, start, end, start - ship.ready))
            clock = end
        return out

    def cost(self, berth_id, ships: Sequence[Ship]) -> float:
        key = (berth_id, tuple(ships))
        if key not in self._cache:
            self._cache[key] = sum(
                s.wait + max(0.0, s.wait - LONG_WAIT) ** 2 / LONG_WAIT_GROWTH for s in self.slots(berth_id, ships))
        return self._cache[key]

    def total(self, plan: Sequences) -> float:
        return sum(self.cost(b, ships) for b, ships in plan.items())

def in_order(port: Port, ships: Sequence[Ship]) -> Sequences:
    """Takes ships one by one. Each gets the berth it can start at soonest, and the snuggest if several are equal."""
    plan: Sequences = {b.id: [] for b in port.berths}
    for ship in ships:
        able = [b for b in port.berths if port.fits(ship, b)]
        if not able:
            continue
        best = min(able, key=lambda b: (port.slots(b.id, plan[b.id] + [ship])[-1].start, b.length, b.depth))
        plan[best.id].append(ship)
    return plan

def first_come(port: Port, ships: Sequence[Ship]) -> Sequences:
    return in_order(port, sorted(ships, key=lambda s: s.ready))

def improve(port: Port, plan: Sequences) -> Sequences:
    """Moves one ship, or swaps two, until no such change helps."""
    plan = {b: list(ships) for b, ships in plan.items()}
    while True:
        best, change = -1e-6, None
        cost = {b: port.cost(b, ships) for b, ships in plan.items()}
        for a in plan:
            for i, ship in enumerate(plan[a]):
                rest = plan[a][:i] + plan[a][i + 1:]
                for b in plan:
                    if not port.fits(ship, port.by_id[b]):
                        continue
                    target = rest if b == a else plan[b]
                    for j in range(len(target) + 1):
                        if b == a and j == i:
                            continue
                        new = target[:j] + [ship] + target[j:]
                        gain = (port.cost(a, new) - cost[a]) if b == a else (
                            port.cost(a, rest) + port.cost(b, new) - cost[a] - cost[b])
                        if gain < best:
                            best, change = gain, {b: new} if b == a else {a: rest, b: new}
                    for j, other in enumerate(plan[b]):
                        if b == a and j <= i or not port.fits(other, port.by_id[a]):
                            continue
                        if b == a:
                            new = list(plan[a])
                            new[i], new[j] = other, ship
                            gain, swap = port.cost(a, new) - cost[a], {a: new}
                        else:
                            swap = {a: plan[a][:i] + [other] + plan[a][i + 1:], b: plan[b][:j] + [ship] + plan[b][j + 1:]}
                            gain = port.cost(a, swap[a]) + port.cost(b, swap[b]) - cost[a] - cost[b]
                        if gain < best:
                            best, change = gain, swap
        if change is None:
            return plan
        plan.update(change)

def optimise(port: Port, ships: Sequence[Ship], tries: int = 6, seed: int = 1, start_from: Optional[Sequences] = None) -> Sequences:
    """The best plan found from several starting points. Never worse than first come, first served."""
    ordered = sorted(ships, key=lambda s: s.ready)
    starts = [ordered, sorted(ships, key=lambda s: s.ready + s.stay)]
    rng = random.Random(seed)
    for _ in range(tries - 2):
        starts.append(sorted(ships, key=lambda s: s.ready + rng.uniform(0, 36)))
    plans = [in_order(port, s) for s in starts[:max(1, tries)]]
    if start_from:
        plans.append(start_from)
    return min((improve(port, p) for p in plans), key=port.total)

def timetable(port: Port, plan: Sequences) -> List[Slot]:
    return sorted((s for b, ships in plan.items() for s in port.slots(b, ships)), key=lambda s: (s.start, str(s.berth)))

def replay(calls: list, berths: int, planned: bool, know_stay: bool = False) -> list:
    """
    Runs a terminal hour by hour. Every ship arrives and stays as long as it really did. Only the order is decided here.
    calls: (arrival hour, real stay, predicted stay). Returns the hours each ship waited.
    """
    todo = sorted(range(len(calls)), key=lambda i: calls[i][0])
    waits, busy = {}, {}  # busy: berth -> (free at, started, expected stay)
    now = 0.0
    while todo:
        busy = {b: v for b, v in busy.items() if v[0] > now + 1e-9}
        free = [b for b in range(berths) if b not in busy]
        here = [i for i in todo if calls[i][0] <= now + 1e-9]
        if free and here:
            if planned:
                near = [i for i in todo if calls[i][0] <= now + KNOWN_AHEAD]
                stay = lambda i: calls[i][1] if know_stay else calls[i][2]
                # A berth in use is expected to clear when predicted, or soon if that has already passed
                spots = [Berth(b, free_at=0.0 if b in free else max(1.0, busy[b][1] + busy[b][2] - now)) for b in range(berths)]
                port = Port(spots)
                plan = optimise(port, [Ship(i, calls[i][0] - now, stay(i)) for i in near[:14]], tries=2)
                chosen = [(b, ships[0].id) for b, ships in plan.items() if b in free and ships and ships[0].ready <= 1e-9]
            else:
                chosen = list(zip(free, here))
            for b, i in chosen:
                waits[i] = now - calls[i][0]
                busy[b] = (now + calls[i][1], now, calls[i][1] if know_stay else calls[i][2])
                todo.remove(i)
        later = [v[0] for v in busy.values() if v[0] > now + 1e-9]
        coming = [calls[i][0] for i in todo if calls[i][0] > now + 1e-9]
        if not later and not coming:
            break
        now = min(later + coming)
    return [waits[i] for i in range(len(calls))]
