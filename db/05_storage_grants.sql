-- ============================================================================
-- Studio · storage schema privileges
--
-- storage-api switches the session role to anon / authenticated / service_role
-- for every request, and its own migrations only install those grants when
-- DB_INSTALL_ROLES is enabled. Without USAGE on the storage schema the tables
-- become invisible to the switched role ("relation buckets does not exist").
-- ============================================================================

grant usage on schema storage to anon, authenticated, service_role;
grant all privileges on all tables in schema storage to anon, authenticated, service_role;
grant all privileges on all sequences in schema storage to anon, authenticated, service_role;
grant execute on all functions in schema storage to anon, authenticated, service_role;

-- Keep working after a future storage-api migration adds objects.
alter default privileges for role supabase_storage_admin in schema storage
  grant all privileges on tables to anon, authenticated, service_role;
alter default privileges for role supabase_storage_admin in schema storage
  grant all privileges on sequences to anon, authenticated, service_role;
alter default privileges for role supabase_storage_admin in schema storage
  grant execute on functions to anon, authenticated, service_role;
