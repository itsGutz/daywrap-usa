-- whitehouse.gov/feed/ returns 404; keep it listed but disabled.
UPDATE sources SET enabled=0, license=license || ' (feed address returned 404; find the current RSS link before re-enabling)' WHERE url='https://www.whitehouse.gov/feed/';
