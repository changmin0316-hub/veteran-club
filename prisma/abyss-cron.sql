CREATE TABLE IF NOT EXISTS public."AbyssCronRun" (
  day date PRIMARY KEY,
  started timestamptz NOT NULL DEFAULT now(),
  finished timestamptz,
  status text NOT NULL,
  changes integer
);
