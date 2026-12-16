create table if not exists pcn_versions (
  version text primary key,
  metadata jsonb not null,
  source bytea not null,
  published_at timestamptz default now()
);

create table if not exists pcn_loop_sources (
  version text primary key references pcn_versions,
  source bytea not null
);

create table if not exists pcn_plan_sources (
  version text references pcn_versions,
  dataset text,
  source bytea not null,
  primary key(version, dataset)
);

create table if not exists pcn_active (version text references pcn_versions, singleton boolean primary key default true check (singleton));

create table if not exists pcn_segments (
  version text references pcn_versions,
  id bigint,
  name text,
  path_type text,
  walking text check (walking in ('Y','N')),
  cycling text check (cycling in ('Y','N')),
  geom geometry(Geometry,4326) not null,
  check (GeometryType(geom) in ('LINESTRING','MULTILINESTRING') and ST_IsValid(geom)
         and not ST_IsEmpty(geom) and ST_CoveredBy(geom, ST_MakeEnvelope(103,1,105,2,4326))),
  primary key (version,id)
);

-- Upgrade existing Tracks-only and Loop installations once.
do $$ begin
  if exists (select from pg_attribute where attrelid='pcn_segments'::regclass
             and attname='id' and atttypid='integer'::regtype) then
    alter table pcn_segments alter column id type bigint;
  end if;
end $$;

alter table pcn_segments add column if not exists source_ids bigint[];

alter table pcn_segments add column if not exists review jsonb;

create index if not exists pcn_spatial on pcn_segments using gist (geom);

create or replace function pcn_paths(west float, south float, east float, north float,
                                     tolerance float default 0)
returns jsonb language sql stable as $$
  with viewport as (select ST_MakeEnvelope(west,south,east,north,4326) as bounds),
  publication as (
    select metadata, published_at, case
      when current_date - (metadata->>'accessed')::date >= (metadata->>'expireDays')::int then 'expired'
      when current_date - (metadata->>'accessed')::date >= (metadata->>'warnDays')::int then 'stale'
      else 'fresh' end as freshness
    from pcn_versions join pcn_active using (version)
  ), clipped as (
    select id, name, path_type, walking, cycling, source_ids, review,
           ST_SimplifyPreserveTopology(ST_ClipByBox2D(geom, bounds::box2d), tolerance) as line
    from pcn_segments join pcn_active using (version) cross join viewport
    where geom && bounds
  )
  select jsonb_build_object(
    'type', 'FeatureCollection',
    'metadata', metadata || jsonb_build_object('publishedAt', published_at, 'freshness', freshness),
    'features', coalesce((select jsonb_agg(jsonb_build_object(
      'type', 'Feature', 'id', case when id < 0 then 2147483648 - id else id end, 'geometry', ST_AsGeoJSON(line)::jsonb,
      'properties', jsonb_build_object('name', name, 'pathType', path_type,
                                       'walking', walking, 'cycling', cycling) ||
                    case when id < 0 then '{"source":"loop"}'::jsonb when id >= 4294967296 then jsonb_build_object('source',path_type)
                         else '{}'::jsonb end ||
                    case when review is null then '{}'::jsonb else jsonb_build_object('review', review) end ||
                    case when source_ids is null then '{}'::jsonb
                         else jsonb_build_object('sourceIds',source_ids) end
    ) order by (id >= 4294967296) desc, id) from clipped where freshness <> 'expired' and not ST_IsEmpty(line)), '[]'::jsonb)
  ) from publication
$$;

create table if not exists pcn_assessments (
  dataset text,
  version text,
  publication jsonb not null,
  primary key (dataset, version)
);

create table if not exists pcn_current_assessment (
  dataset text primary key,
  version text not null,
  foreign key (dataset,version) references pcn_assessments
);

-- Required topology and eligibility and any compatible attributes travel together.
create table if not exists routing_versions (
  version text primary key,
  parent text not null references pcn_versions,
  expires date not null,
  payload text not null,
  check (version = encode(sha256(convert_to(payload,'UTF8')), 'hex'))
);
create table if not exists routing_active (
  singleton boolean primary key default true check(singleton),
  version text not null references routing_versions
);
create or replace function routing_graph() returns jsonb language sql stable as $$
  select jsonb_build_object('version',version,'payload',payload)
  from routing_versions join routing_active using(version)
  where current_date < expires
$$;

-- Successful local validations do not advance upstream access or publication dates.
create table if not exists dataset_checks (
  dataset text,
  version text,
  checked timestamptz not null default clock_timestamp(),
  primary key(dataset, version)
);
alter table pcn_assessments add column if not exists published_at timestamptz;
alter table pcn_assessments alter column published_at set default now();
alter table routing_versions add column if not exists published_at timestamptz;
alter table routing_versions alter column published_at set default now();

create table if not exists recovery_audit (
  id uuid primary key, requested timestamptz not null default clock_timestamp(),
  actor text not null, action text not null, target text, outcome text not null
);

-- Only previously validated, retained display packages are candidates.
create or replace view recoverable_paths as
select v.version from pcn_versions v
where metadata->>'version'=v.version
and metadata->>'processor'='tracks_v1'
and exists(select from dataset_checks c where c.dataset='pcn_paths' and c.version=v.version)
and (select count(*) from pcn_segments s where s.version=v.version and id between 1 and 2147483647)
    = (metadata#>>'{assessment,connectors}')::int
and (metadata#>>'{assessment,connectors}')::int > 0
and (not metadata ? 'plan' or metadata->'plan' ?& array['connectors','cycling'])
and not exists (
  select from (
    select metadata doc, encode(sha256(v.source),'hex') digest, 'tracks_v1' processor
    union all
    select metadata->'supplement', (select encode(sha256(source),'hex') from pcn_loop_sources l
      where l.version=v.version), 'loop_v1' where metadata ? 'supplement'
    union all
    select value, (select encode(sha256(source),'hex') from pcn_plan_sources p
      where p.version=v.version and p.dataset=key), key || '_v1' from jsonb_each(metadata->'plan')
  ) inputs where (
    doc->>'schema'='pcn.v1' and doc->>'id'='pcn_paths' and doc->>'processor'=processor
    and doc->>'sha256'=digest and doc->>'attribution'<>''
    and doc->>'licence'='Singapore Open Data Licence 1.0'
    and doc->>'licenceUrl'='https://data.gov.sg/open-data-licence'
    and doc->'uses' @> '["retain","transform","display","redistribute"]'
    and current_date - (doc->>'accessed')::date between 0 and (doc->>'expireDays')::int-1
  ) is not true
);
