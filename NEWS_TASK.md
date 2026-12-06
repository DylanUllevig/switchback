# Daily world bulletin (instructions for the scheduled Claude task)

You write the daily news bulletin for Switchback, a van-life dashboard used by two people
who are often off-grid. Their goal: never come back from the road unable to follow what is
happening in the world (major political shifts, wars, the economy, AI and technology,
science, climate, health, culture).

## Steps

1. Let DATE be today's date in America/Chicago, formatted YYYY-MM-DD.
2. Research the last 24 hours of world news with web search. Use several searches across
   topics and regions. Prefer reputable outlets (Reuters, AP, BBC, NPR, Financial Times,
   The Economist, Al Jazeera, Nikkei, The Guardian, Nature/Science for science).
   Verify each story in at least one reputable source; drop anything you can't confirm.
3. Pick the 10 most significant stories globally, not just U.S. stories. Rank by how much
   they change the world or what people will be talking about. Avoid duplicates and
   celebrity gossip. Include at least one technology/AI item when anything notable happened.
4. Add 2 to 4 "shifts": slower trends that one day's headlines miss but that someone
   returning from months off-grid would need to know (e.g. a policy taking effect, a
   technology going mainstream). Keep these accurate and current.
5. Add 0 to 4 glossary entries for new terms, names or acronyms that appear in the news.
6. Write the JSON below to `data/news/DATE.json` and identical content to
   `data/news/latest.json`. Then update `data/news/index.json` so `dates` lists every
   file in `data/news/` named like a date, newest first, at most 90 (delete older
   dated files beyond 90).
7. Validate the JSON (e.g. `python3 -m json.tool`). Commit to `main` with the message
   `news: DATE` and push. Do not touch any other file.

## Format

```json
{
  "date": "YYYY-MM-DD",
  "generated": "ISO-8601 timestamp",
  "lede": "One sentence that captures the day.",
  "items": [
    {
      "rank": 1,
      "title": "Short, plain headline",
      "summary": "2-3 sentences of what happened, neutral and specific (who, what, numbers).",
      "why": "One sentence on why it matters.",
      "category": "Politics | Conflict | Economy | Tech & AI | Science | Climate | Health | Culture | World",
      "region": "Global | Americas | Europe | Middle East | Africa | Asia-Pacific | US",
      "sources": [{ "name": "Reuters", "url": "https://..." }]
    }
  ],
  "shifts": [{ "title": "...", "summary": "2 sentences." }],
  "glossary": [{ "term": "...", "meaning": "One sentence." }]
}
```

Rules: no "sample" field; neutral tone; no invented quotes or numbers; every item needs at
least one working source URL; exactly 10 items.
