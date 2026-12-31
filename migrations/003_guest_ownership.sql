-- Legacy rows remain unowned and are intentionally invisible to guest sessions.
ALTER TABLE sources ADD COLUMN owner_session text;
CREATE INDEX sources_owner_created_idx ON sources (owner_session, created_at DESC, id);
CREATE INDEX sources_owner_id_idx ON sources (owner_session, id);
