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
}
COLUMNS = list(FEATURES)
