-- PortPilot AI database, PostgreSQL form. For reading only: migrate.py creates the real one.
-- Made from models.py.

CREATE TYPE roleenum AS ENUM ('SHIPPING_AGENT', 'PORT_AUTHORITY', 'ADMIN');

CREATE TYPE vesselstatusenum AS ENUM ('INCOMING', 'AT_ANCHOR', 'AT_BERTH', 'DEPARTED');

CREATE TYPE resourcestatusenum AS ENUM ('AVAILABLE', 'INCOMING', 'IN_USE', 'OPTIMAL', 'NORMAL', 'WARNING', 'MAINTENANCE', 'CRITICAL');

CREATE TYPE reportstatusenum AS ENUM ('DRAFT', 'SENT', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'CHANGES_REQUESTED', 'BERTHED', 'COMPLETED', 'CANCELLED');

CREATE TABLE users (
	id SERIAL NOT NULL,
	name VARCHAR(120) NOT NULL,
	email VARCHAR(180) NOT NULL,
	password_hash VARCHAR(255) NOT NULL,
	role roleenum NOT NULL,
	company_name VARCHAR(160),
	phone VARCHAR(40),
	port_name VARCHAR(100),
	is_active BOOLEAN,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id)
);

CREATE INDEX ix_users_id ON users (id);

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE port_cranes (
	id SERIAL NOT NULL,
	crane_code VARCHAR(30) NOT NULL,
	name VARCHAR(160) NOT NULL,
	port_name VARCHAR(100) NOT NULL,
	crane_type VARCHAR(80) NOT NULL,
	status resourcestatusenum NOT NULL,
	moves_per_hour INTEGER NOT NULL,
	max_reach_rows VARCHAR(40) NOT NULL,
	safe_working_load_tons VARCHAR(40) NOT NULL,
	assigned_berth_code VARCHAR(30),
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id)
);

CREATE INDEX ix_port_cranes_id ON port_cranes (id);

CREATE UNIQUE INDEX ix_port_cranes_crane_code ON port_cranes (crane_code);

CREATE TABLE port_yard_blocks (
	id SERIAL NOT NULL,
	block_code VARCHAR(30) NOT NULL,
	port_name VARCHAR(100) NOT NULL,
	cargo_type VARCHAR(80) NOT NULL,
	capacity_teu INTEGER NOT NULL,
	current_occupancy_teu INTEGER NOT NULL,
	density_percent FLOAT NOT NULL,
	status resourcestatusenum NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id)
);

CREATE UNIQUE INDEX ix_port_yard_blocks_block_code ON port_yard_blocks (block_code);

CREATE INDEX ix_port_yard_blocks_id ON port_yard_blocks (id);

CREATE TABLE recorded_ports (
	code VARCHAR(20) NOT NULL,
	name VARCHAR(160) NOT NULL,
	city VARCHAR(120),
	state VARCHAR(4),
	latitude FLOAT,
	longitude FLOAT,
	PRIMARY KEY (code)
);

CREATE TABLE schema_version (
	version INTEGER NOT NULL,
	description VARCHAR(200) NOT NULL,
	applied_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (version)
);

CREATE TABLE shipping_agents (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	agency_name VARCHAR(160) NOT NULL,
	license_number VARCHAR(80),
	contact_person VARCHAR(120),
	phone VARCHAR(40),
	email VARCHAR(180),
	headquarters_country VARCHAR(80),
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	UNIQUE (license_number)
);

CREATE INDEX ix_shipping_agents_id ON shipping_agents (id);

CREATE TABLE vessels (
	id SERIAL NOT NULL,
	vessel_name VARCHAR(160) NOT NULL,
	imo_number VARCHAR(20) NOT NULL,
	call_sign VARCHAR(20),
	mmsi VARCHAR(20),
	vessel_type VARCHAR(80) NOT NULL,
	flag VARCHAR(60),
	built_year INTEGER,
	deadweight_tonnage INTEGER,
	gross_tonnage INTEGER,
	vessel_length FLOAT NOT NULL,
	vessel_draft FLOAT NOT NULL,
	container_count INTEGER NOT NULL,
	status vesselstatusenum,
	origin VARCHAR(120),
	destination VARCHAR(120),
	eta TIMESTAMP WITH TIME ZONE,
	submitted_by INTEGER,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(submitted_by) REFERENCES users (id)
);

CREATE INDEX ix_vessels_id ON vessels (id);

CREATE INDEX ix_vessels_vessel_name ON vessels (vessel_name);

CREATE UNIQUE INDEX ix_vessels_imo_number ON vessels (imo_number);

CREATE TABLE recorded_calls (
	id INTEGER NOT NULL,
	port_code VARCHAR(20) NOT NULL,
	berth_code VARCHAR(30),
	berth_name VARCHAR(80),
	imo_number VARCHAR(20),
	trade VARCHAR(20) NOT NULL,
	departed_on DATE NOT NULL,
	wait_hours FLOAT NOT NULL,
	stay_hours FLOAT NOT NULL,
	teu FLOAT NOT NULL,
	cargo_tonnes FLOAT,
	PRIMARY KEY (id),
	CONSTRAINT ck_recorded_calls_wait CHECK (wait_hours >= 0),
	CONSTRAINT ck_recorded_calls_stay CHECK (stay_hours > 0),
	CONSTRAINT ck_recorded_calls_teu CHECK (teu > 0),
	CONSTRAINT ck_recorded_calls_trade CHECK (trade IN ('INTERNATIONAL', 'COASTAL')),
	FOREIGN KEY(port_code) REFERENCES recorded_ports (code)
);

CREATE INDEX ix_recorded_calls_imo_number ON recorded_calls (imo_number);

CREATE INDEX ix_recorded_calls_port_date ON recorded_calls (port_code, departed_on);

CREATE INDEX ix_recorded_calls_departed_on ON recorded_calls (departed_on);

CREATE TABLE berth_plans (
	id SERIAL NOT NULL,
	port_name VARCHAR(100) NOT NULL,
	created_by_id INTEGER,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	waiting_hours FLOAT NOT NULL,
	first_come_hours FLOAT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(created_by_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_berth_plans_port_name ON berth_plans (port_name);

CREATE TABLE port_berths (
	id SERIAL NOT NULL,
	berth_code VARCHAR(30) NOT NULL,
	name VARCHAR(160) NOT NULL,
	port_name VARCHAR(100) NOT NULL,
	status resourcestatusenum NOT NULL,
	depth_meters FLOAT NOT NULL,
	length_meters FLOAT NOT NULL,
	bollards INTEGER NOT NULL,
	cranes_allocated INTEGER NOT NULL,
	current_vessel_name VARCHAR(160),
	current_vessel_id INTEGER,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(current_vessel_id) REFERENCES vessels (id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX ix_port_berths_berth_code ON port_berths (berth_code);

CREATE INDEX ix_port_berths_id ON port_berths (id);

CREATE TABLE vessel_arrival_reports (
	id SERIAL NOT NULL,
	report_number VARCHAR(30) NOT NULL,
	sender_id INTEGER NOT NULL,
	receiver_port VARCHAR(100) NOT NULL,
	status reportstatusenum NOT NULL,
	vessel_id INTEGER,
	vessel_name VARCHAR(160) NOT NULL,
	imo_number VARCHAR(20) NOT NULL,
	vessel_type VARCHAR(80) NOT NULL,
	vessel_length FLOAT,
	vessel_draft FLOAT,
	flag VARCHAR(60),
	origin_port VARCHAR(120) NOT NULL,
	destination_port VARCHAR(120) NOT NULL,
	eta TIMESTAMP WITH TIME ZONE NOT NULL,
	etd TIMESTAMP WITH TIME ZONE,
	actual_arrival TIMESTAMP WITH TIME ZONE,
	actual_departure TIMESTAMP WITH TIME ZONE,
	total_containers INTEGER,
	import_containers INTEGER,
	export_containers INTEGER,
	reefer_containers INTEGER,
	hazardous_containers INTEGER,
	cargo_description TEXT,
	assigned_berth_code VARCHAR(30),
	predicted_wait_hours FLOAT,
	predicted_stay_hours FLOAT,
	congestion_level VARCHAR(40),
	confidence_score FLOAT,
	remarks TEXT,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	sent_at TIMESTAMP WITH TIME ZONE,
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(sender_id) REFERENCES users (id),
	FOREIGN KEY(vessel_id) REFERENCES vessels (id) ON DELETE SET NULL
);

CREATE INDEX ix_vessel_arrival_reports_id ON vessel_arrival_reports (id);

CREATE UNIQUE INDEX ix_vessel_arrival_reports_report_number ON vessel_arrival_reports (report_number);

CREATE TABLE ml_prediction_logs (
	id SERIAL NOT NULL,
	report_id INTEGER,
	vessel_name VARCHAR(160) NOT NULL,
	imo_number VARCHAR(20),
	vessel_type VARCHAR(80) NOT NULL,
	model_name VARCHAR(100) NOT NULL,
	model_version VARCHAR(50) NOT NULL,
	predicted_waiting_time_hours FLOAT NOT NULL,
	confidence_score_percent FLOAT NOT NULL,
	wait_low_hours FLOAT,
	wait_high_hours FLOAT,
	predicted_stay_hours FLOAT,
	stay_low_hours FLOAT,
	stay_high_hours FLOAT,
	long_wait_percent FLOAT,
	congestion_level VARCHAR(30) NOT NULL,
	recommended_berth VARCHAR(80),
	recommended_cranes INTEGER,
	features_json TEXT,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(report_id) REFERENCES vessel_arrival_reports (id) ON DELETE SET NULL
);

CREATE INDEX ix_ml_prediction_logs_id ON ml_prediction_logs (id);

CREATE TABLE report_status_history (
	id SERIAL NOT NULL,
	report_id INTEGER NOT NULL,
	previous_status VARCHAR(50),
	new_status VARCHAR(50) NOT NULL,
	changed_by_id INTEGER,
	notes TEXT,
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(report_id) REFERENCES vessel_arrival_reports (id) ON DELETE CASCADE,
	FOREIGN KEY(changed_by_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_report_status_history_id ON report_status_history (id);

CREATE TABLE berth_visits (
	id SERIAL NOT NULL,
	report_id INTEGER NOT NULL,
	berth_id INTEGER NOT NULL,
	allocated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	alongside_at TIMESTAMP WITH TIME ZONE,
	departed_at TIMESTAMP WITH TIME ZONE,
	withdrawn_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(report_id) REFERENCES vessel_arrival_reports (id) ON DELETE CASCADE,
	FOREIGN KEY(berth_id) REFERENCES port_berths (id) ON DELETE RESTRICT
);

CREATE INDEX ix_berth_visits_report ON berth_visits (report_id, allocated_at);

CREATE INDEX ix_berth_visits_berth_id ON berth_visits (berth_id);

CREATE TABLE notifications (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	report_id INTEGER NOT NULL,
	message VARCHAR(300) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	read_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(report_id) REFERENCES vessel_arrival_reports (id) ON DELETE CASCADE
);

CREATE INDEX ix_notifications_user_unread ON notifications (user_id, read_at);

CREATE TABLE berth_plan_slots (
	plan_id INTEGER NOT NULL,
	report_id INTEGER NOT NULL,
	berth_id INTEGER NOT NULL,
	start_at TIMESTAMP WITH TIME ZONE NOT NULL,
	end_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (plan_id, report_id),
	CONSTRAINT ck_berth_plan_slots_order CHECK (end_at > start_at),
	FOREIGN KEY(plan_id) REFERENCES berth_plans (id) ON DELETE CASCADE,
	FOREIGN KEY(report_id) REFERENCES vessel_arrival_reports (id) ON DELETE CASCADE,
	FOREIGN KEY(berth_id) REFERENCES port_berths (id) ON DELETE RESTRICT
);

CREATE INDEX ix_berth_plan_slots_report ON berth_plan_slots (report_id);
