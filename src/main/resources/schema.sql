create table if not exists rounds (
    id varchar(60) primary key,
    name varchar(90) not null,
    created_at varchar(32) not null,
    published_at varchar(32)
);
create table if not exists approval (
    id integer primary key,
    salt varchar(128) not null,
    verifier varchar(128) not null
);
create table if not exists inspections (
    id varchar(60) primary key,
    round_id varchar(60) not null references rounds(id),
    original text not null,
    received_at varchar(32) not null,
    accepted_version integer not null check (accepted_version in (1, 2)),
    resolved_unit varchar(8),
    resolved_at varchar(32)
);
create index if not exists round_inspections on inspections(round_id);
create table if not exists evidence (
    record_id varchar(60) primary key references inspections(id),
    upload_id varchar(60) unique not null,
    selected_at varchar(32) not null,
    received_at varchar(32) not null,
    jpeg bytea not null
);

-- Additive upgrade. Existing records belong to the original workspace owner.
alter table rounds add column if not exists kind varchar(24) default 'Desk' not null;
alter table inspections add column if not exists inspector varchar(40) default 'supervisor' not null;
alter table inspections add column if not exists repair_note varchar(600);
alter table inspections add column if not exists repaired_at varchar(32);
alter table evidence add column if not exists origin varchar(10) default 'upload' not null;
create table if not exists staff (
    username varchar(40) primary key,
    round_id varchar(60) not null references rounds(id),
    salt varchar(128) not null,
    verifier varchar(128) not null,
    enabled boolean not null
);
create table if not exists logins (
    digest varchar(64) primary key,
    username varchar(40) not null,
    expires_at bigint not null
);
create index if not exists staff_logins on logins(username);
create index if not exists inspector_records on inspections(inspector, round_id);
