-- Aggregator PostgreSQL initialization
-- Creates the n8n database and sets up RLS infrastructure

-- Create n8n database
CREATE DATABASE n8n_dev;

-- Connect back to main DB
\c aggregator_dev;

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Row Level Security helper ────────────────────────────────────────────
-- RLS policies are defined per-table after Prisma migrations run.
-- Each service sets: SET app.tenant_id = '<uuid>' before queries.
-- The policy: tenant_id = current_setting('app.tenant_id')::uuid

-- Create a function for RLS policy checks
CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid AS $$
BEGIN
  RETURN current_setting('app.tenant_id', true)::uuid;
EXCEPTION
  WHEN OTHERS THEN
    RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;
