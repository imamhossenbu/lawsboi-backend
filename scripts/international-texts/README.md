# International texts (November 2026 list)

How `data/international/instruments-2026-11.json` and the full texts in `data/international/texts-2026-11/` were made.
Python 3, run from this folder:

    python3 -m venv venv && ./venv/bin/pip install pdfminer.six pypdfium2 beautifulsoup4 requests
    # share/items.json: the 123 numbered items parsed from the shared list (number, section, name, source label, url)
    ./venv/bin/python build_items.py        # → data/international/instruments-2026-11.json (121 rows, 2 duplicates merged)
    ./venv/bin/python build_core.py         # → data/international/instruments-core-2026-11.json (core instruments, 201+)
    ./venv/bin/python fetch_fulltext.py     # → bodies.json + data/international/fulltext-report-2026-11.json (both lists)
    ./venv/bin/python write_texts.py        # → data/international/texts-2026-11/<number>.txt
    cd ../.. && npx tsx --env-file=.env scripts/import-international-core-2026-11.ts   # core instruments + the 351 cases
    npx tsx --env-file=.env scripts/import-international-2026-11.ts                    # the November list
    npx tsx --env-file=.env scripts/check-international-duplicates.ts                  # [--merge]

`fetch_fulltext.py 12 34` refetches only those numbers. Downloads are cached in `cache/` (not committed), one
request at a time with a pause between requests to the same site. Each text is checked before it is kept: long
enough, has an Article 1, not a landing or consent page, and (for scanned UN Treaty Series volumes) its articles in
order with little of the other languages left. Sites that turn automated downloads away (Cloudflare 403) were not
worked around; those instruments are listed as failed in the report, with the reason.
