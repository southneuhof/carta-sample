# Cohort Studio

Cohort Studio is a Carta demo application for managing workshops, courses, scheduled cohorts, live sessions, and student enrollments.

## Modules

- **Dashboard**: Permission-gated KPI summary, pending applications review queue, upcoming sessions, and active cohort seat occupancy.
- **Courses**: Table and Cards views with geometric cover banners, inline filters, tag and switch forms, and routed detail tabs (`Overview`, `Syllabus` with transactional drag-and-drop module reordering, and `Cohorts`).
- **Cohorts**: Scheduled course runs with instructor assignment, seat capacity tracking, and routed detail tabs (`Overview`, `Enrollments`, `Sessions`).
- **Enrollments**: Admissions review queue with transactional seat-capacity enforcement (`Confirm`, `Waitlist`, `Mark Completed`, `Withdraw`), filtered CSV export, and a link to the public application form.
- **Sessions**: Live session schedule with date and time inputs and quick completion or cancellation actions.
- **Public Application Form (`/apply`)**: Unauthenticated application flow listing open cohorts and returning an `ENR-...` tracking receipt.

## Demo personas

| Name | Role | Email |
|---|---|---|
| Carta Administrator | Administrator | `admin@example.com` |
| Claire Bennett | Program Coordinator | `claire.bennett@cohort.local` |
| Tomas Silva | Lead Instructor | `tomas.silva@cohort.local` |
| Nadia Farouk | Admissions Reviewer | `nadia.farouk@cohort.local` |

## Commands

```sh
pnpm --filter @southneuhof/api type-check
pnpm --filter @southneuhof/api lint
pnpm --filter @southneuhof/framework-web type-check
pnpm --filter @southneuhof/framework-web lint
pnpm --filter @southneuhof/framework-web build
pnpm --filter @southneuhof/framework-web build:demo
```
