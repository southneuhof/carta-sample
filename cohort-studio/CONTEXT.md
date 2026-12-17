# Cohort Studio context

| Term | Meaning |
|---|---|
| Module | One application responsibility and the implementation that owns it. |
| Table | A module-owned Drizzle definition of storage, constraints, defaults, indexes, and foreign keys. |
| Schema | An executable parser or converter at one boundary. A module's `schema.ts` owns table-derived and operation schemas. |
| Entity | Sprindle configuration that binds a table, its create, update, and select schemas, and persistence behavior. |
| Resource | A Loom declaration of record identity, shared fields, and operations. |
| Course | A workshop or course definition with category, level, tuition, duration, cover tone, tags, and published flag. |
| Syllabus Module | An ordered lesson unit owned by a course with sequence order, duration in minutes, and optional summary. |
| Cohort | A scheduled run of a course led by an instructor with start/end dates, schedule summary, seat capacity, and status. |
| Enrollment | A student application for a cohort tracked by unique reference code (`ENR-...`), review status, and attendance percent. |
| Cohort Session | A scheduled live class meeting for a cohort with date, start/end times, topic, room, and status. |
| Wire Protocol | The [Carta HTTP contract](docs/architecture/carta-wire-protocol.md) between the web app and API. OpenAPI 3.1 supplies client types and permissions. |
