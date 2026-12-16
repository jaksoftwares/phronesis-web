# Live journeys

End-to-end checks against a running stack: web app, API and an email catcher (Mailpit). Unlike
`tests/e2e`, nothing is answered by route handlers. They are the phase exit checks, run locally and
against staging before a release.

## Running locally

1. Start Postgres and Mailpit, migrate and seed, and start the API with the web origin allowed
   (see the platform repository's `docs/runbooks/local-setup.md`).
2. Build and start the web app on port 3318: `npm run build`, then `npx next start -p 3318` with
   `API_ORIGIN=http://localhost:5145`.
3. Publish the terms of use and the privacy notice (Staff Console → Legal documents). For the Phase 3
   check, publishing the teacher agreement is optional: without it the run stops at "Complete your
   onboarding"; with it the teacher also accepts the agreement. The run never publishes legal text itself.
4. Run:

   ```bash
   LIVE_OWNER_EMAIL=owner@phronesis.local LIVE_OWNER_PASSWORD='…' \
   LIVE_OWNER_TOTP_SECRET='…' npx playwright test -c playwright.live.config.ts
   ```

| Variable | Meaning |
|---|---|
| `LIVE_OWNER_EMAIL`, `LIVE_OWNER_PASSWORD` | A Super Admin. The journeys use it to invite staff and open sign-up for the run. |
| `LIVE_OWNER_TOTP_SECRET` | That account's authenticator key. If the account has no two-step yet, the first run sets it up and writes the key to `.live/owner-totp.txt` (git-ignored). |
| `LIVE_DB_CONTAINER` | Phases 8, 9 and 10 only: the Docker container of a **throwaway** stack's PostgreSQL. Without it those checks are skipped. |
| `LIVE_WEB_URL`, `LIVE_API_URL`, `LIVE_MAILPIT_URL` | Defaults: `http://localhost:3318`, `http://localhost:5145`, `http://localhost:8040`. |

If sign-up or teacher applications are closed, the run opens them and closes them again at the end.
The Phase 3 check signs the owner in to the Staff Console with a fresh two-step code, so it waits up to
30 seconds for an unused code window.
The Phase 4 check imports a small spreadsheet into its own subject, `live_check` (Grade 7), edits it,
and archives the subject again at the end, so learners never see it. Each run records a curriculum
version named as approved by "Live check (Phronesis academic lead)"; on staging, expect those in the
version history. It opens the `subjects` module for the run and closes it again. Each run creates a learner
and a member of staff with unique addresses. The run takes about two minutes, because it waits out
the per-minute sign-in limit between journeys. Runs straight after one another share that limit
(10 a minute per address); for repeated local runs, start the API with `RateLimits__AuthPerMinute=60`.
The Phase 5 check opens `registration` and `library` for the run and closes them again. The owner writes a
resource (teachers contribute only once their onboarding fee is paid, D-030), an Academic Reviewer invited for
the run reviews it and schedules it two minutes ahead, and the run waits for the scheduler to publish it
(about three minutes). The resource is withdrawn at the end; on staging, expect withdrawn "Live check notes"
resources in Staff Console › Content.
The Phase 6 check opens `registration`, `library`, `learning` and `assessments` for the run and closes them
again. The owner builds a timed test through the API (one multiple-choice question, one written answer) and
sends it for review; an Academic Reviewer invited for the run approves and publishes it, and the owner makes
it a free sample. A guardian and a learner register and link; the learner, on a 360 × 740 screen, takes the
test, and the reviewer marks the written answer in Staff Console › Marking (D-032: reviewers mark until
teachers do). The learner then sees 4 of 5 with the marker's feedback, and the guardian sees 80% in the
learner's progress. The test and its two questions are withdrawn at the end; on staging, expect withdrawn
"Live check test" resources and archived questions.

The Phase 8 and 9 checks need a throwaway stack, not staging or a database you want to keep: an active teacher and a
class that is about to start can't be made through the API, so `people.ts` writes those two things to the database
named by `LIVE_DB_CONTAINER`. Sign-up, email confirmation, guardian links, credits and staff invitations all go
through the API. Start the API with `RateLimits__AuthPerMinute=300`, because each run signs in about fifteen times.
The Phase 8 check books a one-to-one class, confirms it, adds a Meet link, waits for the reminder email, joins from
both sides (Google Meet itself is answered by the run), marks attendance, rates the class, and checks the credit and
the earning. It sets the earnings rates to KES 1,000 an hour with a 20% fee.
The Phase 9 check takes a help request from "Get help" to its rating, asks, answers and hides a class question,
publishes an announcement to someone who turned its emails off and someone who didn't, and writes a resource with a
co-author. Together they take about four minutes.

The Phase 10 check also needs a throwaway stack, because it closes the platform for maintenance and deletes an account
it made. A learner reports a teacher, a Safeguarding Lead works the concern to its close, and the audit trail is read
back. It opens every new Staff Console page, with an accessibility check and at phone width, then takes a data copy and
an account deletion from request to finish. Last, it changes settings, notice wording and features, and closes and
opens the platform. Set `LIVE_OWNER_TOTP_SECRET` first, as for Phase 8. It takes about six minutes.
