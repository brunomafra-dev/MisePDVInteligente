# Mise: reliability and scalability roadmap

## Current foundation

The product already has useful SaaS foundations: organization and unit separation, authenticated profiles, role-based navigation, server-side mutation validation, payload limits, rate limiting, modular commercial plans, domain tests and a production build pipeline.

The current access model is intentionally simple. Roles are templates for owner, manager, cashier, kitchen and stock. The server validates the role, sales channel and unit before every operational mutation. This is appropriate for the pilot, but it should evolve before onboarding many paying tenants.

## Priority 0: before relying on the system for daily revenue

1. **Atomic database operations.** Creating an order, inserting its items, reserving stock and opening a table currently use multiple database requests. Move these workflows into transactional Postgres functions so an error cannot leave half an operation persisted.
2. **Idempotency.** Add an idempotency key to orders, payments, webhooks and fiscal requests. Retries must return the first result instead of charging or creating an order twice.
3. **Database-enforced tenancy.** Keep the server checks, but add reviewed RLS policies for every tenant table. The database should reject cross-organization access even if application code regresses.
4. **Membership model.** Replace the one-profile/one-unit assumption with organization memberships and unit memberships. Store role templates separately from optional per-user permission overrides.
5. **Account lifecycle.** Add invitation, password reset, account suspension, forced sign-out and MFA for owners. Never share a cashier login between employees.
6. **Audit trail.** Record actor, unit, action, entity, previous state, new state, request ID and timestamp for cash, discounts, cancellations, stock adjustments, access changes and configuration changes.
7. **Backups and recovery drills.** Automate logical backups outside the primary project and test restoration. A backup that has never been restored is not yet a recovery plan.

## Priority 1: first paying cohort

1. Split `mise-app.tsx` and the mutation route by bounded context: orders, cash, inventory, catalog, users and reports.
2. Generate typed Supabase definitions from the database and remove generic row parsing from critical flows.
3. Introduce schema migrations with an immutable history instead of treating `schema.sql` as a file to rerun manually.
4. Add structured logs, error monitoring, request IDs, latency metrics and alerts for failed orders, failed payments and database unavailability.
5. Use an outbox/queue for WhatsApp, fiscal documents, marketplace synchronization and other external side effects.
6. Add end-to-end tests for each role and for cross-tenant access attempts. Include degraded-network and duplicate-request scenarios.
7. Separate development, staging and production projects, credentials and webhooks.

## Priority 2: growth and operational scale

1. Add per-tenant usage metering, billing state, plan limits and feature entitlements in the database.
2. Build onboarding that creates an organization, first unit, owner and starter catalog safely in one workflow.
3. Add multi-unit reporting with explicit organization-level permissions.
4. Define retention policies for fiscal data, customer data, logs and audit events.
5. Add read models or cached summaries for dashboards instead of loading the full operational dataset every few seconds.
6. Introduce service-level objectives for order creation, payment recording and kitchen updates, with incident runbooks.

## Product recommendations

- Keep the Mise brand vertical: restaurants, cafes, snack bars and small food-service operations. Avoid expanding into generic retail before the restaurant workflow is excellent.
- Sell reliability and operational clarity, not only a list of modules. Fast onboarding, predictable support and recovery from mistakes create retention.
- Prioritize cash reconciliation, audit history, stock accuracy and offline/degraded-network behavior. These are stronger trust signals than adding many integrations early.
- Validate pricing with a small paid cohort and measure activation, weekly usage, order volume, support time and churn reasons before widening the roadmap.

## Definition of production readiness

- No cross-tenant read or write succeeds in automated security tests.
- Retried order and payment requests do not duplicate records.
- Order and stock workflows commit fully or roll back fully.
- Owners can identify who changed cash, stock, discounts and permissions.
- A production backup can be restored into a clean environment within a documented recovery target.
- Alerts identify failed revenue-critical operations before the customer reports them.
