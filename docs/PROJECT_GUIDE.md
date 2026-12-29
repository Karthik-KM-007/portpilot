# PortPilot AI: project guide

## 1. The problem

A container ship that arrives when no berth is free waits at anchor, burning fuel and missing its schedule. In the 2025 records used by this project, half of the ships waited more than 5.3 hours and one in four waited more than a day. Agents and ports often settle arrivals by email and phone, so neither side has one current picture.

PortPilot AI gives both sides the same live record of each arrival, matches ships to berths they fit, and estimates the wait.

## 2. How the parts fit together

```mermaid
flowchart LR
    Agent[Shipping agent] --> UI[React front end]
    Port[Port authority] --> UI
    UI -->|JSON over HTTP, signed sign-in token| API[FastAPI server]
    API --> DB[(SQLite or PostgreSQL)]
    API --> ML[XGBoost model]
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

## 6. Machine learning

### In the app now

An XGBoost model estimates the wait from the ship, the berths in use, the cranes, the yard and the wind. It was trained on 3,000 **simulated** port calls. On held-back simulated calls its average error is 0.44 hours and its R² is 0.95. Those scores show that it learned the simulation. They do not show how well it would do at a real port.

### Real data, not yet used for training

8,739 container ship calls at 20 Brazilian terminals in 2025, published by ANTAQ. They were checked before use:

- Cargo and container totals of the full source match the national figures ANTAQ announced for 2025 (1.40 billion tonnes, 15.3 million TEU).
- 2,141 calls also appear in the Port of Santos's own records, with the same wait and the same stay.

The next step is to train two models on these calls, wait for a berth and time alongside, testing on the last months of the year and comparing each with simply guessing the port's usual value.

## 7. Tests

`backend/tests/test_api.py` starts a real server on a temporary database and checks 14 things, among them:

- a report arrives at the port with every field unchanged, however the port's name is written
- eight reports sent at the same moment all arrive, each with its own number
- drafts stay private until they are sent
- a whole port call, from sent to departed, with the right messages and berth times
- one agent cannot see another agent's reports
- weak passwords, repeated wrong passwords and signed-out requests are refused

## 8. Honest limits

- The waiting time model still runs on simulated training data.
- The berths, cranes and yard are a demonstration port. They are not a live feed from Rotterdam.
- The real calls come from Brazil, so typical waits there may differ from Rotterdam's.
- A berth is matched by length and depth. Tides, pilots and tugs are not planned.
- The PostgreSQL option has not been tested on a running PostgreSQL server.

## 9. Sources

- AGÊNCIA NACIONAL DE TRANSPORTES AQUAVIÁRIOS (ANTAQ). *Estatístico Aquaviário: base de dados 2025*. Brasília: ANTAQ, 2026. https://www.gov.br/antaq/pt-br/assuntos/estatistica
- Port of Santos public terminals, 2024 to 2025. Zenodo, record 25449602, CC BY 4.0. Used to check the ANTAQ figures.
- Weather and sea level: Open-Meteo, https://open-meteo.com
