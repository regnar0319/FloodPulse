-- Concurrency-safe sequences for citizen report and alert codes.
-- Seeded data ends at FS-014 and FS-A08, so sequences start at 15 and 9.

create sequence if not exists citizen_report_code_seq start with 15 increment by 1 minvalue 1;
create sequence if not exists alert_code_seq start with 9 increment by 1 minvalue 1;
