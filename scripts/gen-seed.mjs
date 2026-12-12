// Generates migrations/0002_seed.sql from the starting catalog below.
// After launch, sections are managed in the admin dashboard, not here.
import { writeFileSync } from 'node:fs';

const DESKS = {
  'U.S.': ['Breaking News', 'United States News', 'Local US News', 'Crime and Justice', 'Immigration', 'Education', 'Weather', 'Natural Disasters'],
  'Politics': ['US Politics', 'White House', 'Congress', 'Elections', 'Opinion and Analysis'],
  'World': ['World News'],
  'Business': ['Business', 'Economy', 'Stock Market', 'Cryptocurrency', 'Real Estate', 'Jobs and Employment', 'Automotive', 'Electric Vehicles'],
  'Money': ['Personal Finance', 'Banking', 'Taxes and IRS', 'Social Security', 'Retirement', 'Insurance'],
  'Sports': ['Sports', 'NFL', 'NBA', 'MLB', 'NHL', 'UFC and MMA', 'WWE', 'Soccer', 'Cricket', 'Tennis', 'Golf'],
  'Tech': ['Technology', 'Artificial Intelligence', 'Cybersecurity', 'Gadgets', 'Gaming'],
  'Entertainment': ['Entertainment', 'Hollywood', 'Celebrity News', 'Movies and Television', 'Music'],
  'Health': ['Health and Wellness', 'Medical Research'],
  'Science': ['Science', 'Space and NASA', 'Environment', 'Climate Change'],
  'Lifestyle': ['Lifestyle', 'Fashion', 'Food and Culture', 'Travel and Tourism', 'Trending and Viral News'],
  'Daily Wrap': ['Daily Morning News Wrap', 'Daily Evening News Wrap'],
  'Video': ['News Videos'],
};

const STATES = 'Alabama AL|Alaska AK|Arizona AZ|Arkansas AR|California CA|Colorado CO|Connecticut CT|Delaware DE|Florida FL|Georgia GA|Hawaii HI|Idaho ID|Illinois IL|Indiana IN|Iowa IA|Kansas KS|Kentucky KY|Louisiana LA|Maine ME|Maryland MD|Massachusetts MA|Michigan MI|Minnesota MN|Mississippi MS|Missouri MO|Montana MT|Nebraska NE|Nevada NV|New Hampshire NH|New Jersey NJ|New Mexico NM|New York NY|North Carolina NC|North Dakota ND|Ohio OH|Oklahoma OK|Oregon OR|Pennsylvania PA|Rhode Island RI|South Carolina SC|South Dakota SD|Tennessee TN|Texas TX|Utah UT|Vermont VT|Virginia VA|Washington WA|West Virginia WV|Wisconsin WI|Wyoming WY'
  .split('|').map((s) => { const i = s.lastIndexOf(' '); return [s.slice(0, i), s.slice(i + 1)]; });

const CITIES = [['New York', 'New York'], ['Los Angeles', 'California'], ['Chicago', 'Illinois'], ['Houston', 'Texas'], ['Phoenix', 'Arizona'], ['Philadelphia', 'Pennsylvania'], ['San Antonio', 'Texas'], ['San Diego', 'California'], ['Dallas', 'Texas'], ['Austin', 'Texas'], ['Jacksonville', 'Florida'], ['San Jose', 'California'], ['Columbus', 'Ohio'], ['Charlotte', 'North Carolina'], ['Seattle', 'Washington'], ['Denver', 'Colorado'], ['Washington, D.C.', null], ['Boston', 'Massachusetts'], ['Nashville', 'Tennessee'], ['Atlanta', 'Georgia'], ['Miami', 'Florida'], ['Detroit', 'Michigan'], ['Las Vegas', 'Nevada'], ['Portland', 'Oregon'], ['Minneapolis', 'Minnesota'], ['New Orleans', 'Louisiana']];

// Official US government sources: works of the federal government are generally
// public domain (17 U.S.C. §105). Disabled until an admin reviews and enables them.
const SOURCES = [
  ['White House briefing room', 'government', 'https://www.whitehouse.gov/briefing-room/', 'white-house,us-politics'],
  ['Federal Reserve press releases (RSS)', 'rss', 'https://www.federalreserve.gov/feeds/press_all.xml', 'economy,banking'],
  ['Bureau of Labor Statistics releases (RSS)', 'rss', 'https://www.bls.gov/feed/bls_latest.rss', 'economy,jobs-and-employment'],
  ['SEC press releases (RSS)', 'rss', 'https://www.sec.gov/news/pressreleases.rss', 'stock-market,business'],
  ['IRS newsroom', 'government', 'https://www.irs.gov/newsroom', 'taxes-and-irs'],
  ['Social Security Administration news', 'government', 'https://www.ssa.gov/news/', 'social-security,retirement'],
  ['NASA news releases', 'government', 'https://www.nasa.gov/news/', 'space-and-nasa,science'],
  ['National Weather Service alerts API', 'api', 'https://api.weather.gov/alerts/active', 'weather,natural-disasters'],
  ['Congress.gov API', 'api', 'https://api.congress.gov/', 'congress'],
];

const PAGES = {
  'about-us': ['About Us', 'DayWrap USA is an independent digital news platform focused on the United States, with coverage for English-speaking readers worldwide. Our companion channel is [youtube.com/@daywrapusa](https://youtube.com/@daywrapusa).'],
  'contact-us': ['Contact Us', 'Contact details have not been published yet.'],
  'privacy-policy': ['Privacy Policy', 'This policy has not been published yet.'],
  'terms-and-conditions': ['Terms and Conditions', 'These terms have not been published yet.'],
  'cookie-policy': ['Cookie Policy', 'This policy has not been published yet.'],
  'editorial-policy': ['Editorial Policy', 'We aim for accuracy, fairness and clarity. We use authorized sources, link to original material, separate news from opinion, and clearly label sponsored content and affiliate links.'],
  'ai-content-disclosure': ['AI Content Disclosure', 'DayWrap USA uses AI systems to help find, research, draft and summarize news. AI output is checked against independent sources before publication, and stories on sensitive or disputed topics are held for human review. AI-generated illustrations are labeled and never presented as photographs of real events. We do not invent quotes, interviews, eyewitness accounts or statistics.'],
  'fact-checking-policy': ['Fact-Checking Policy', 'Every published claim must be supported by reliable sources. Names, dates, numbers, places and quotes are checked. Confirmed facts are labeled separately from allegations. If a story cannot be verified, it is not published. An internal confidence score is never treated as proof.'],
  'corrections-policy': ['Corrections Policy', 'When we get something wrong, we fix it promptly and add a dated note to the article explaining what changed.'],
  'advertising-policy': ['Advertising Policy', 'This policy has not been published yet.'],
  'affiliate-disclosure': ['Affiliate Disclosure', 'Some links may be affiliate links. They are always labeled.'],
  'copyright-policy': ['Copyright Policy', 'This policy has not been published yet.'],
  'disclaimer': ['Disclaimer', 'This disclaimer has not been published yet.'],
  'accessibility-statement': ['Accessibility Statement', 'We aim to meet WCAG 2.2 AA. This statement will be expanded before launch.'],
  'authors-and-editorial-team': ['Authors and Editorial Team', 'Stories are credited to the DayWrap USA Newsroom. Named editors will be listed here once they join.'],
};

const SETTINGS = {
  automation_master: 'off',
  publish_mode: 'manual',
  scan_interval_min: '15',
  daily_article_cap: '20',
  ai_provider_primary: 'anthropic',
  ai_daily_budget_usd: '5',
  ai_monthly_budget_usd: '100',
  agents: JSON.stringify(Object.fromEntries(['chief_editor', 'researcher', 'fact_checker', 'writer', 'image_manager', 'seo', 'publisher', 'trends', 'social', 'youtube', 'newsletter', 'growth', 'revenue', 'security'].map((a) => [a, false]))),
  ads_txt: '',
  last_scan_at: '',
};

const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

let sql = '-- Generated by scripts/gen-seed.mjs. Starting catalog; manage later in the admin dashboard.\n';
Object.keys(DESKS).forEach((d, i) => { sql += `INSERT INTO desks (slug,name,position) VALUES (${q(slug(d))},${q(d)},${i});\n`; });
let pos = 0;
for (const [d, cats] of Object.entries(DESKS)) for (const c of cats) sql += `INSERT INTO categories (slug,name,desk_slug,position) VALUES (${q(slug(c))},${q(c)},${q(slug(d))},${pos++});\n`;
for (const [n, a] of STATES) sql += `INSERT INTO states (slug,name,abbr) VALUES (${q(slug(n))},${q(n)},${q(a)});\n`;
for (const [c, s] of CITIES) sql += `INSERT INTO cities (slug,name,state_slug) VALUES (${q(slug(c))},${q(c)},${q(s && slug(s))});\n`;
for (const [n, k, u, c] of SOURCES) sql += `INSERT INTO sources (name,kind,url,categories,license,commercial_use,attribution,trust_level,enabled) VALUES (${q(n)},${q(k)},${q(u)},${q(c)},'US federal government work — generally public domain; confirm before use',1,'Credit the agency',5,0);\n`;
for (const [k, [t, b]] of Object.entries(PAGES)) sql += `INSERT INTO pages (slug,title,body_md,is_draft) VALUES (${q(k)},${q(t)},${q(b)},1);\n`;
for (const [k, v] of Object.entries(SETTINGS)) sql += `INSERT INTO settings (key,value) VALUES (${q(k)},${q(v)});\n`;
writeFileSync(new URL('../migrations/0002_seed.sql', import.meta.url), sql);
console.log(`seed: ${pos} sections, ${STATES.length} states, ${CITIES.length} cities, ${SOURCES.length} sources, ${Object.keys(PAGES).length} pages`);
