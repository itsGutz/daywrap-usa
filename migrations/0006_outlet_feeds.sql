-- Major outlets' public RSS feeds, used as TIPS only: headline + short summary.
-- commercial_use=0 means the newsroom never fetches their article pages.
-- Stories need 2+ independent sources (or one official source) to skip human review.
INSERT INTO sources (name,kind,url,categories,license,commercial_use,attribution,trust_level,enabled) VALUES
 ('BBC News — US & Canada (RSS)','rss','https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml','united-states-news,us-politics','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit BBC News and link',4,1),
 ('BBC News — World (RSS)','rss','https://feeds.bbci.co.uk/news/world/rss.xml','world-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit BBC News and link',4,1),
 ('BBC News — Business (RSS)','rss','https://feeds.bbci.co.uk/news/business/rss.xml','business,economy','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit BBC News and link',4,1),
 ('NPR — News (RSS)','rss','https://feeds.npr.org/1001/rss.xml','united-states-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit NPR and link',4,1),
 ('CBS News — Latest (RSS)','rss','https://www.cbsnews.com/latest/rss/main','united-states-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit CBS News and link',4,1),
 ('Fox News — Latest (RSS)','rss','https://moxie.foxnews.com/google-publisher/latest.xml','united-states-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit Fox News and link',4,1),
 ('ABC News — Top stories (RSS)','rss','https://feeds.abcnews.com/abcnews/topstories','united-states-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit ABC News and link',4,1),
 ('CNN — Top stories (RSS)','rss','http://rss.cnn.com/rss/cnn_topstories.rss','united-states-news','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit CNN and link',4,1),
 ('The Guardian — US news (RSS)','rss','https://www.theguardian.com/us-news/rss','united-states-news,us-politics','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit The Guardian and link',4,1),
 ('ESPN — Top headlines (RSS)','rss','https://www.espn.com/espn/rss/news','sports','Public RSS feed; headline/summary used as tips with credit and link',0,'Credit ESPN and link',4,1);

-- Owner asked for a $10 total budget: cap spending to match the credit bought.
UPDATE settings SET value='1', updated_at=datetime('now') WHERE key='ai_daily_budget_usd';
UPDATE settings SET value='10', updated_at=datetime('now') WHERE key='ai_monthly_budget_usd';
