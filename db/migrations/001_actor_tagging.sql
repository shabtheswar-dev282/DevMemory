-- R1: tag every event with the agent and session that wrote it.
--
-- Events written before this migration keep NULLs: the log is append-only,
-- so old rows are never back-filled.
ALTER TABLE memory_events
  ADD COLUMN client_name    TEXT,
  ADD COLUMN client_version TEXT,
  ADD COLUMN session_id     UUID;

-- Mandatory for new events. NOT VALID means "do not check existing rows";
-- every INSERT from now on is checked.
ALTER TABLE memory_events
  ADD CONSTRAINT memory_events_provenance_required CHECK (
    actor IS NOT NULL
    AND client_name IS NOT NULL
    AND client_version IS NOT NULL
    AND session_id IS NOT NULL
  ) NOT VALID;
