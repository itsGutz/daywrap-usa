-- Smaller, filtered NWS request (only actual Severe/Extreme alerts) so the response isn't truncated.
UPDATE sources SET url='https://api.weather.gov/alerts/active?status=actual&message_type=alert&severity=Extreme,Severe' WHERE url LIKE 'https://api.weather.gov/alerts/active%';

-- More official US government feeds (federal works are generally public domain). Enabled; disable any in Admin → Sources.
INSERT INTO sources (name,kind,url,categories,license,commercial_use,attribution,trust_level,enabled) VALUES
 ('White House news (RSS)','rss','https://www.whitehouse.gov/feed/','white-house,us-politics','US federal government work — generally public domain',1,'Credit the White House',5,1),
 ('FDA press releases (RSS)','rss','https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml','health-and-wellness,medical-research','US federal government work — generally public domain',1,'Credit the U.S. Food and Drug Administration',5,1),
 ('NASA news releases (RSS)','rss','https://www.nasa.gov/news-release/feed/','space-and-nasa,science','US federal government work — generally public domain; NASA logos excluded',1,'Credit NASA',5,1),
 ('National Hurricane Center Atlantic (RSS)','rss','https://www.nhc.noaa.gov/index-at.xml','weather,natural-disasters','US federal government work — generally public domain',1,'Credit the National Hurricane Center',5,1),
 ('U.S. Department of State press releases (RSS)','rss','https://www.state.gov/rss-feed/press-releases/feed/','world-news','US federal government work — generally public domain',1,'Credit the U.S. Department of State',5,1);
-- NASA was listed earlier as a reference-only web page; the RSS entry above replaces it.
DELETE FROM sources WHERE kind='government' AND url='https://www.nasa.gov/news/';
