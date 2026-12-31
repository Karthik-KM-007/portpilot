"""What the models are told about a ship and its port. Training and the live app both use this list."""

FEATURES = {
    "teu": "Containers to handle",
    "international": "International voyage",
    "berths": "Berths at the port",
    "busy": "Share of berths in use",
    "queue": "Ships already waiting",
    "wait7": "Waits over the last week",
    "wait30": "Waits over the last month",
    "stay30": "Stays over the last month",
    "pace30": "Containers handled an hour lately",
    "calls7": "Ships served in the last week",
    "queue_age": "Time the waiting ships have waited",
    "queue_oldest": "Longest wait in the queue now",
    "backlog": "Work ahead of this ship",
    "last3": "Waits of the last three ships",
    "ship_wait": "This ship's earlier waits here",
    "ship_stay": "This ship's earlier stays here",
    "next24": "Ships arriving in the day after",
    "next_teu": "Containers arriving in the day after",
}
COLUMNS = list(FEATURES)
# Left empty for a ship that has not been here before. The models learned what that means
MAY_BE_EMPTY = ("ship_wait", "ship_stay")

def work_ahead(stay30: float, pace30: float, alongside: list, waiting: list, berths: int) -> float:
    """
    Hours of work for each berth before a new ship can start. A ship's stay is guessed halfway between
    the port's average stay and its containers at the port's average pace.
    alongside: (containers, hours at the berth so far) for each ship. waiting: containers of each ship.
    """
    guess = lambda teu: 0.5 * stay30 + 0.5 * teu / pace30
    return (sum(max(2.0, guess(teu) - hours) for teu, hours in alongside) + sum(guess(teu) for teu in waiting)) / berths
