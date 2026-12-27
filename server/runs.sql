CREATE TABLE ranked_runs (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seed integer NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  id uuid UNIQUE,
  initials varchar(3),
  score integer,
  elapsed_ms integer,
  collection_count integer,
  collection_percent integer,
  waves_survived integer,
  recorded_at timestamptz
);

CREATE INDEX ranked_top ON ranked_runs
  (collection_percent DESC, score DESC, elapsed_ms, recorded_at, id)
  WHERE id IS NOT NULL;

CREATE INDEX ranked_pending ON ranked_runs (issued_at) WHERE id IS NULL;
