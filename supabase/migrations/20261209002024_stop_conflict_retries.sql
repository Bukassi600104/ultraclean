-- "Record changed; refresh" and similar business conflicts were raised with SQLSTATE 40001
-- (serialization_failure). PostgREST treats 40001 as a transient conflict and retries the
-- request inside the API server without end, so one stale daily-report save kept retrying
-- once a second, filled the API connection pool and blocked every login and save (8 Dec).
-- These are permanent conflicts, not transient ones: raise them with a custom code P0409
-- that PostgREST returns once. The app treats P0409 exactly as it treated 40001.
-- Only function bodies change; no table or record is touched.
do $$
declare f record; def text; newdef text;
begin
  for f in
    select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prokind='f' and p.prosrc ~ 'errcode\s*=\s*''40001'''
  loop
    def := pg_get_functiondef(f.oid);
    newdef := regexp_replace(def, '(errcode\s*=\s*)''40001''', '\1''P0409''', 'g');
    if newdef is distinct from def then execute newdef; end if;
  end loop;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosrc ~ 'errcode\s*=\s*''40001'''
  ) then raise exception 'A conflict raise still uses 40001'; end if;
end $$;
