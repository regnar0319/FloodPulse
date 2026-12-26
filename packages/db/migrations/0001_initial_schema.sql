-- FloodShield Phase 0 initial schema for Supabase Postgres.
-- All tables enable RLS with no public policies; server code uses the service role.

create table if not exists wards (
  id text primary key,
  code text not null unique,
  name text not null,
  zone text not null,
  created_at timestamptz not null
);

create table if not exists localities (
  id text primary key,
  ward_id text not null references wards(id) on delete restrict,
  slug text not null unique,
  name text not null,
  lat double precision not null check (lat between 18.8 and 19.4),
  lng double precision not null check (lng between 72.7 and 73.1),
  elevation_m double precision not null check (elevation_m >= 0),
  flood_history_years integer not null check (flood_history_years >= 0),
  flood_history_total_years integer not null default 5 check (
    flood_history_total_years > 0 and flood_history_years <= flood_history_total_years
  ),
  drainage_status text not null check (
    drainage_status in ('clear', 'constrained', 'blocked', 'critical')
  ),
  risk_score integer not null check (risk_score between 0 and 100),
  risk_level text not null check (risk_level in ('low', 'moderate', 'high')),
  probability integer not null check (probability between 0 and 100),
  severity text not null check (severity in ('low', 'moderate', 'high', 'critical')),
  rain_mm_hr double precision not null check (rain_mm_hr >= 0),
  water_level_m double precision not null check (water_level_m >= 0),
  factors jsonb not null default '{}'::jsonb,
  current_status text not null check (
    current_status in ('normal', 'watch', 'waterlogged', 'flooded', 'evacuating')
  ),
  updated_at timestamptz not null,
  constraint localities_risk_level_matches_score check (
    (risk_level = 'low' and risk_score between 0 and 39)
    or (risk_level = 'moderate' and risk_score between 40 and 69)
    or (risk_level = 'high' and risk_score between 70 and 100)
  )
);

create index if not exists idx_localities_ward_id on localities(ward_id);
create index if not exists idx_localities_risk_level on localities(risk_level);
create index if not exists idx_localities_risk_score on localities(risk_score desc);

create table if not exists historical_comparisons (
  id text primary key,
  locality_id text not null references localities(id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  value integer not null check (value between 0 and 100),
  label text not null default 'illustrative',
  is_illustrative boolean not null default true check (is_illustrative = true),
  notes text,
  created_at timestamptz not null,
  unique (locality_id, year)
);

create index if not exists idx_historical_comparisons_locality_id
  on historical_comparisons(locality_id);

-- Do NOT store a 24h rainfall total here; calculate it dynamically from kind = 'observed' rows.
create table if not exists weather_readings (
  id text primary key,
  observed_at timestamptz not null unique,
  rain_mm_hr double precision not null check (rain_mm_hr >= 0),
  temperature_c double precision not null,
  humidity_pct integer not null check (humidity_pct between 0 and 100),
  wind_kmh double precision not null check (wind_kmh >= 0),
  wind_direction text not null,
  kind text not null check (kind in ('observed', 'forecast')),
  source text not null default 'simulated',
  created_at timestamptz not null
);

create index if not exists idx_weather_readings_kind_time
  on weather_readings(kind, observed_at);

create table if not exists drainage_nodes (
  id text primary key,
  code text not null unique,
  locality_id text not null references localities(id) on delete cascade,
  name text not null,
  status text not null check (status in ('clear', 'constrained', 'blocked', 'critical')),
  capacity_load_pct integer not null check (capacity_load_pct between 0 and 100),
  is_blocked boolean not null default false,
  has_silt boolean not null default false,
  last_seen timestamptz not null
);

create index if not exists idx_drainage_nodes_locality_id on drainage_nodes(locality_id);
create index if not exists idx_drainage_nodes_status on drainage_nodes(status);

create table if not exists water_level_sensors (
  id text primary key,
  code text not null unique,
  locality_id text not null references localities(id) on delete cascade,
  drainage_node_id text references drainage_nodes(id) on delete set null,
  name text not null,
  depth_m double precision not null check (depth_m >= 0),
  capacity_load_pct integer not null check (capacity_load_pct between 0 and 100),
  is_blocked boolean not null default false,
  has_silt boolean not null default false,
  last_seen timestamptz not null
);

create index if not exists idx_water_level_sensors_locality_id
  on water_level_sensors(locality_id);
create index if not exists idx_water_level_sensors_node_id
  on water_level_sensors(drainage_node_id);

create table if not exists citizen_reports (
  id text primary key,
  code text not null unique,
  locality_id text not null references localities(id) on delete restrict,
  report_type text not null,
  severity text not null check (severity in ('low', 'moderate', 'high', 'critical')),
  description text not null,
  photo_ref text,
  status text not null check (status in ('pending', 'verified', 'rejected')),
  reporter_label text,
  reported_at timestamptz not null,
  reviewed_at timestamptz
);

create index if not exists idx_citizen_reports_locality_id on citizen_reports(locality_id);
create index if not exists idx_citizen_reports_status on citizen_reports(status);
create index if not exists idx_citizen_reports_reported_at on citizen_reports(reported_at desc);

create table if not exists alerts (
  id text primary key,
  code text not null unique,
  locality_id text not null references localities(id) on delete restrict,
  severity text not null check (severity in ('low', 'moderate', 'high', 'critical')),
  target_wards text[] not null check (cardinality(target_wards) >= 1),
  title text not null,
  situation text not null,
  precautions text[] not null default '{}',
  status text not null check (status in ('active', 'resolved')),
  dispatch_status text not null check (
    dispatch_status in ('simulated', 'draft', 'dispatched', 'superseded')
  ),
  issued_at timestamptz not null,
  resolved_at timestamptz,
  constraint alerts_resolved_at_check check (
    (status = 'active' and resolved_at is null)
    or (status = 'resolved' and resolved_at is not null)
  )
);

create index if not exists idx_alerts_status on alerts(status);
create index if not exists idx_alerts_severity on alerts(severity);
create index if not exists idx_alerts_locality_id on alerts(locality_id);
create index if not exists idx_alerts_issued_at on alerts(issued_at desc);

create table if not exists response_corridors (
  id text primary key,
  code text not null unique,
  name text not null,
  origin text not null,
  destination text not null,
  via text not null,
  status text not null check (status in ('safe', 'caution', 'blocked')),
  distance_km double precision not null check (distance_km > 0),
  path jsonb not null,
  notes text,
  updated_at timestamptz not null
);

create index if not exists idx_response_corridors_status on response_corridors(status);

create table if not exists resources (
  id text primary key,
  code text not null unique,
  ward_id text not null references wards(id) on delete restrict,
  locality_id text not null references localities(id) on delete restrict,
  name text not null,
  resource_type text not null check (resource_type in ('hospital', 'shelter', 'staging')),
  lat double precision not null check (lat between 18.8 and 19.4),
  lng double precision not null check (lng between 72.7 and 73.1),
  status text not null check (status in ('available', 'standby', 'deployed', 'full')),
  capacity integer check (capacity is null or capacity >= 0),
  notes text,
  updated_at timestamptz not null
);

create index if not exists idx_resources_type on resources(resource_type);
create index if not exists idx_resources_ward_id on resources(ward_id);
create index if not exists idx_resources_locality_id on resources(locality_id);

-- Enable Row Level Security on every table with no public policies.
-- Application server routes connect with the Supabase service role.
alter table wards enable row level security;
alter table localities enable row level security;
alter table historical_comparisons enable row level security;
alter table weather_readings enable row level security;
alter table drainage_nodes enable row level security;
alter table water_level_sensors enable row level security;
alter table citizen_reports enable row level security;
alter table alerts enable row level security;
alter table response_corridors enable row level security;
alter table resources enable row level security;
