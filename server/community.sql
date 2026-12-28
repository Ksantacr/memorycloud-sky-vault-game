-- Each row is one counted rescue. Retries use the same primary key.
CREATE TABLE IF NOT EXISTS community_rescues (
  receipt uuid PRIMARY KEY
);
