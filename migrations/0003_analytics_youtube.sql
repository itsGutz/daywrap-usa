-- First-party, cookie-free page view counts (aggregated per day; no personal data stored)
CREATE TABLE pageviews (
  day        TEXT NOT NULL,          -- YYYY-MM-DD in America/New_York
  path       TEXT NOT NULL,
  country    TEXT NOT NULL DEFAULT '??',
  source     TEXT NOT NULL DEFAULT 'direct',  -- referrer host or 'direct'
  views      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, country, source)
);
CREATE INDEX idx_pageviews_day ON pageviews(day);

INSERT INTO settings (key,value) VALUES ('youtube_channel_id','UC9tHavck04DgBcdXPEIHR6w');

INSERT INTO sources (name,kind,url,categories,license,commercial_use,attribution,trust_level,enabled)
VALUES ('USGS significant earthquakes (Atom)','rss','https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.atom','natural-disasters,science',
        'US federal government work — generally public domain; confirm before use',1,'Credit the U.S. Geological Survey',5,0);
