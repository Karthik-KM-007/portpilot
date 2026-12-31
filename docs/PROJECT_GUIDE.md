# PortPilot AI: project guide

## 1. The problem

A container ship that arrives when no berth is free waits at anchor, burning fuel and missing its schedule. In the 2025 records used by this project, half of the ships waited more than 5.3 hours and one in four waited more than a day. Agents and ports often settle arrivals by email and phone, so neither side has one current picture.

PortPilot AI plans the port's day. It **predicts** how long each ship will wait and how long it needs at the berth, **plans** a berth and a time for every ship, **rebuilds the plan** when something goes wrong, and **measures** how much waiting that saves on real ships. Agents and the port share one live record of every arrival.

## 2. How the parts fit together

```mermaid
flowchart LR
    Agent[Shipping agent] --> UI[React front end]
    Port[Port authority] --> UI
    UI -->|JSON over HTTP, signed sign-in token| API[FastAPI server]
    API --> DB[(SQLite or PostgreSQL)]
    API --> ML[Two XGBoost models and a long wait model]
    ML -->|time at the berth| Plan[Berth planner]
    Plan --> API
    UI -->|live wind, waves, tide| Meteo[Open-Meteo]
    ANTAQ[ANTAQ public records 2025] -->|loaded once| DB
```

The pages ask the server for changes every 10 seconds, and at once when a tab is looked at again. That is how a report sent by an agent appears on the port's screen.

## 3. Life of a report

```mermaid
stateDiagram-v2
    [*] --> Draft
    [*] --> Sent
    Draft --> Sent
    Draft --> Cancelled
    Sent --> UnderReview
    Sent --> ChangesRequested
    Sent --> Accepted
    Sent --> Rejected
    Sent --> Cancelled
    UnderReview --> Accepted
    UnderReview --> ChangesRequested
    UnderReview --> Rejected
    ChangesRequested --> Sent: agent corrects it
    ChangesRequested --> Accepted
    ChangesRequested --> Rejected
    UnderReview --> Cancelled
    ChangesRequested --> Cancelled
    Accepted --> Alongside: berth given, ship arrives
    Alongside --> Departed
    Rejected --> [*]
    Cancelled --> [*]
    Departed --> [*]
```

The server refuses any other step. It also refuses a decision made on an outdated version of a report, a berth that already has a ship, and a report to a port that has no authority on PortPilot.

## 4. Database

```mermaid
erDiagram
    users ||--o| shipping_agents : "has details in"
    users ||--o{ vessel_arrival_reports : sends
    users ||--o{ notifications : receives
    users ||--o{ vessels : registers
    vessel_arrival_reports ||--o{ report_status_history : "has steps"
    vessel_arrival_reports ||--o{ berth_visits : "is given"
    vessel_arrival_reports ||--o{ ml_prediction_logs : "is scored in"
    vessel_arrival_reports ||--o{ notifications : "is about"
    port_berths ||--o{ berth_visits : hosts
    berth_plans ||--o{ berth_plan_slots : contains
    vessel_arrival_reports ||--o{ berth_plan_slots : "is planned in"
    port_berths ||--o{ berth_plan_slots : "is planned for"
    recorded_ports ||--o{ recorded_calls : handled

    vessel_arrival_reports {
        int id PK
        string report_number UK
        int sender_id FK
        string receiver_port
        enum status
        datetime eta
        float predicted_wait_hours
    }
    berth_visits {
        int id PK
        int report_id FK
        int berth_id FK
        datetime allocated_at
        datetime alongside_at
        datetime departed_at
        datetime withdrawn_at
    }
    notifications {
        int id PK
        int user_id FK
        int report_id FK
        string message
        datetime read_at
    }
    recorded_calls {
        int id PK
        string port_code FK
        date departed_on
        float wait_hours
        float stay_hours
        float teu
    }
```

`port_cranes`, `port_yard_blocks` and `schema_version` stand on their own. The full definition is in [backend/schema.sql](../backend/schema.sql).

Choices worth explaining:

- **Numbered steps** (`migrate.py`). Each change to the database is a step that runs once and is recorded in `schema_version`. A SQLite file is copied before it is changed.
- **Foreign keys are enforced.** SQLite ignores them unless each connection turns them on, so the app does.
- **Checks in the database itself.** A recorded call cannot have a negative wait or no cargo.
- **Indexes match the questions asked**: reports by port and status, calls by port and date, unread messages by user.
- **Berth visits keep real times**, so a predicted wait can be compared with what happened.

## 5. Security

- Passwords are stored as bcrypt hashes. New ones need 8 characters with a letter and a number.
- Sign-in tokens are signed with a private key that each installation makes for itself.
- Eight wrong passwords for one account from one computer stop further tries for five minutes.
- The server checks the role on every request. Agents see only their own reports and predictions.
- Anyone can open an agent account. Port authority accounts cannot be made from the website.

## 6. The AI

### Data

8,739 container ship calls at 20 Brazilian terminals in 2025, published by ANTAQ. They were checked before use:

- Cargo and container totals of the full source match the national figures ANTAQ announced for 2025 (1.40 billion tonnes, 15.3 million TEU).
- 2,141 calls also appear in the Port of Santos's own records, with the same wait and the same stay.

### Predictions

Each prediction uses 18 facts known when the ship arrives (`ml/features.py`): its containers, the berths in use, the queue and how long it has waited, the work ahead, how the last week and month went, this ship's own earlier visits, and which ships come next. At Santos and Rio de Janeiro several companies run separate terminals, so each is treated as a port of its own.

The facts and settings were chosen on June to September, before the test months were looked at. Wind, waves and rain at each port were tried as well and did not help, so they are not used.

- **Wait for a berth** and **time at the berth**: XGBoost, trained to give a low, a middle and a high answer. The range shown is the low to the high one.
- **Chance of waiting over a day**: an XGBoost classifier.
- **Reasons**: SHAP values, worked out by XGBoost itself. They say how many hours each fact added or took away.

The models learned from 5,815 calls from February to September 2025 and were tested on the 2,157 calls from October to December 2025, so they never saw the test ships. Average miss:

| Method | Wait | Time at the berth |
| :--- | ---: | ---: |
| Same guess for every ship | 20.4 h | 10.3 h |
| The port's usual value | 18.0 h | 8.9 h |
| Linear regression | 18.6 h | 6.7 h |
| Random forest | 18.0 h | 6.2 h |
| XGBoost (used) | 16.1 h | 6.0 h |

Time at the berth is predicted well enough to plan with. The wait is much harder, because it depends on booked time slots and tides that are not in the records. The range is meant to hold for 8 ships in 10, and held for 82% of waits and 82% of stays. For a wait over a day, the AUC is 0.80, against 0.70 for the port's usual rate.

After testing, the models the app uses are trained once more on the whole year.

### The planner

`ml/planner.py` solves the berth allocation problem. It starts from several simple orders, first come first served among them, then keeps moving and swapping ships for as long as that lowers the waiting. After a full day each further hour counts for more, so no ship is left behind. A ship only goes to a berth that is long and deep enough. The result is never worse than first come, first served by the same measure, and on small days it was checked against every possible plan.

**What if:** a storm stops berthing and crane work, a broken crane slows its berth, and a late ship arrives later. The planner starts again from the old plan, and only moves ships when that clearly helps.

### Does it help?

1,876 real calls from October to December 2025 at 13 terminals were replayed twice: berthed in order of arrival, and berthed by the planner using predicted stays. Every ship arrives and stays as long as it really did. The same ships were also made to arrive faster, to see what happens when ports fill up.

| Traffic | First come, first served | AI plan | Waiting saved |
| :--- | ---: | ---: | ---: |
| As it was | 4.8 h | 4.6 h | 3.3% |
| 10% busier | 7.5 h | 7.2 h | 4.1% |
| 20% busier | 18.4 h | 17.7 h | 3.6% |
| 30% busier | 39.8 h | 37.9 h | 5.0% |

The saving is small on this data, and it differs by terminal: 1 of the 13 did slightly worse. In very heavy traffic the average falls, but the longest single wait can be longer than with first come, first served. If stays were known exactly it would be 9.2%, so better predictions would help. The example day in the app is deliberately crowded, and saves far more than an average day.

Terminals with one berth, or fewer than 60 ships in the test months, were left out. The records give the day a ship left but not the hour, so the hour is drawn at random and the replay is run 3 times.

Charts of these results, ready for a report, are the `result_` files in `docs/figures`. `docs/make_charts.py` draws them from `ml/models/report.json`. The older pictures there are not measurements.

To train and test again: `cd ml`, then `..\backend\venv\Scripts\python.exe train.py`. It takes a few minutes. The first version of the model, trained on simulated calls, is kept in `ml/old` and is not used.

## 7. Tests

`backend/tests/test_api.py` starts a real server on a temporary database and checks 20 things, among them:

- a report arrives at the port with every field unchanged, however the port's name is written
- eight reports sent at the same moment all arrive, each with its own number
- drafts stay private until they are sent
- a whole port call, from sent to departed, with the right messages and berth times
- one agent cannot see another agent's reports
- predictions have a range and reasons, a crowded port means a longer wait, and more containers mean a longer stay
- a plan, each what-if, and the message an agent gets when a plan is used
- weak passwords, repeated wrong passwords and signed-out requests are refused

`backend/tests/test_planner.py` checks the planner alone: against every possible plan on small days, that no two ships share a berth, that nothing happens during a storm, and that a long ship is not left behind.

## 8. Honest limits

- The wait is hard to predict, and its likely range is wide.
- The planning result comes from replaying records, not from a port that used the plan.
- How much a broken crane slows a berth is an assumption.
- Reports do not say whether a voyage is international, so the app assumes it is. Until the port has history of its own, typical values stand in for some facts.
- The berths, cranes and yard are a demonstration port. They are not a live feed from Rotterdam.
- The real calls come from Brazil, so typical waits there may differ from Rotterdam's.
- A berth is matched by length and depth. Tides, pilots and tugs are not planned.
- The PostgreSQL option has not been tested on a running PostgreSQL server.

## 9. Sources

- AGÊNCIA NACIONAL DE TRANSPORTES AQUAVIÁRIOS (ANTAQ). *Estatístico Aquaviário: base de dados 2025*. Brasília: ANTAQ, 2026. https://www.gov.br/antaq/pt-br/assuntos/estatistica
- Port of Santos public terminals, 2024 to 2025. Zenodo, record 25449602, CC BY 4.0. Used to check the ANTAQ figures.
- Weather and sea level: Open-Meteo, https://open-meteo.com
