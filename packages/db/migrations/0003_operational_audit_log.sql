create table operational_audit_log (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('report', 'alert')),
  entity_id text not null,
  entity_code text not null,
  event_type text not null check (event_type in ('created', 'status_changed')),
  previous_status text,
  new_status text not null,
  changed_at timestamptz not null default now(),
  check (
    (event_type = 'created' and previous_status is null)
    or (event_type = 'status_changed' and previous_status is not null)
  )
);

create index operational_audit_log_changed_at_idx
  on operational_audit_log (changed_at desc, id desc);

alter table operational_audit_log enable row level security;
