# Turkish Book Sources

This is a source-feasibility record for the current Preview search pass. It
does not claim complete coverage of Turkish publishing, and it does not copy
book contents or pricing data.

| Source | Type | Coverage | Structured data | ISBN | Covers | Status | Reason/notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Google Books | Public API | Broad global and Turkish editions | JSON | Yes | Yes | Integrated | Existing fallback; no API key is required for the current calls. |
| Open Library | Public API | Broad global editions and some Turkish records | JSON | Yes | Yes | Integrated | Supporting source; useful for ISBN and alternate covers. |
| Kitapyurdu | Public catalogue pages with JSON-LD/Product metadata | Large Turkish commercial catalogue | JSON-LD plus visible catalogue metadata | Often | Yes | Integrated cautiously | A small number of parallel search/detail requests; no pricing, accounts, carts, or protected endpoints are collected. |
| Deutsche Nationalbibliothek | Official SRU 1.1 | German and German-language bibliographic records | XML/MARC21 | Yes | Limited | Integrated | Free, no registration, documented SRU interface. |
| ISBN Türkiye Ajansı / KYGM | Government ISBN information and publisher administration | National ISBN administration | Public information pages found; no verified public search API used | ISBN system | Not verified | Researched, not integrated | Public pages explain the ISBN system, but no public machine-readable discovery endpoint was verified for this pass. |
| Millî Kütüphane KÂŞİF / Türkiye Bibliyografyası | Library catalogue | Turkish bibliographic records | No verified public API/SRU/OAI endpoint used | Not verified | Not verified | Researched, not integrated | No automated querying or HTML scraping was added without a documented machine-readable interface and usage terms. |
| D&R, İdefix, BKM Kitap | Retail catalogues | Turkish commercial editions | Structured metadata may be present on some pages | Varies | Varies | Researched, not integrated | No documented public API was verified; protected/internal search endpoints and brittle scraping were deliberately avoided. |
| Publisher sites | Individual catalogues | Publisher-specific | Varies: JSON-LD/sitemaps on some sites | Varies | Varies | Researched, not integrated | Querying dozens of publishers per user search would be slow and would require source-by-source terms review. |

## Implemented architecture

The server keeps one provider registry and runs approved providers in parallel:
Google Books, Open Library, Kitapyurdu, and DNB SRU. Results are normalized
to edition records, merged by ISBN when available, ranked, and then filtered
into TR/EN/DE/All buckets. Turkish commercial discovery is limited to a small
Kitapyurdu request budget rather than fanning out to the publisher list above.

ISBN enrichment is performed only for a bounded set of discovered ISBNs in
deep mode. The server cache is in-memory per deployment instance with a short
TTL; no Supabase search-cache table or user-data schema change was added.

## Limitations

This improves source diversity and query expansion, but it is not a complete
national Turkish publisher index. A durable normalized Turkish index would
require an approved data source, licensing/attribution review, and a separate
approved cache/index design.
