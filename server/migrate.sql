-- Run with psql -1 and ON_ERROR_STOP so the schema and its version commit together.
CREATE TABLE IF NOT EXISTS vault_migrations (version integer PRIMARY KEY);
LOCK TABLE vault_migrations IN EXCLUSIVE MODE;

SELECT NOT EXISTS (SELECT FROM vault_migrations WHERE version = 1) AS install_runs \gset
\if :install_runs
  \ir runs.sql
  INSERT INTO vault_migrations VALUES (1);
\endif

SELECT NOT EXISTS (SELECT FROM vault_migrations WHERE version = 2) AS install_community \gset
\if :install_community
  \ir community.sql
  INSERT INTO vault_migrations VALUES (2);
\endif
