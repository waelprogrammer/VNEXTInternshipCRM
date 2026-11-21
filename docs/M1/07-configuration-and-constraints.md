# M1 — Configuration, Decisions and Open Constraints

## Environment configuration

| Item | Value |
|---|---|
| Environment | VNEXT-Development (https://orgf04b672d.crm.dynamics.com) |
| Solution | VNEXTInternshipCRM 1.0.0.0, unmanaged, publisher VNEXT (`vn`) |
| Base currency | **USD** — the only currency in the environment |
| Time convention | Server timestamps in UTC. "Today" = current UTC date. Date-only columns carry no time zone. |
| Environment audit | **On** |
| Table audit | On for vn_lead, vn_opportunity, vn_product, vn_opportunityline, vn_approvalrequest, account, contact, task, phonecall |
| Column audit | On for all custom business columns and key native columns (status, owner, regarding, parent account, primary contact, do not contact). **Off for vn_commandsequence** — routine counter increments would clutter the business history. |

## Decisions

| Decision | Reason |
|---|---|
| C and S columns are Optional in metadata | Requiredness depends on a business step or is server-owned; enforced by server logic in M3. |
| Date-only behavior for business dates (expected/actual close, follow-up, buying target) | A calendar day must not shift between time zones. |
| User-local (stored UTC) for moments (qualified on, disqualified on, last progress, stage entered, submitted, responded) | A moment keeps its exact instant; each viewer sees it in their own clock. |
| Inactive default status: Lead = Disqualified, Opportunity = Won | Implementation choice; the server always sets the explicit status. |
| Publisher choice value prefix changed 12744 → 10000 | New choices and status reasons receive the BRD's 100000000-based values automatically. |
| Opportunity status reasons inserted with exact values via metadata messages | The maker portal assigns status reason values automatically and does not allow editing them. |
| vn_commandsequence audit off | Avoid noise in the human audit trail. |

## Open constraints (completed later)

| Item | Where |
|---|---|
| vn_lead.vn_nextfollowupdate and vn_opportunity.vn_nextfollowupdate "required while Open" | Server validation, M3 |
| Email-or-phone on Lead and Contact; preferred method needs its value | PL01, M3 |
| Contact parent must be an Account (native lookup also allows Contact) and is immutable after creation | PL01, M3 |
| SKU uppercase format; unit price > 0; quantity > 0 | PL01, M3 |
| All S (server-set) columns protected from direct writes | PL02, M3 |
| Completed/cancelled activity history protected | PL03, M3 |
| Phone Call party for a prospect without a Contact uses an unresolved party | Runtime test, M3 |
| Business units, security roles and personas | M2 / SR01–SR05 |
| Opportunity BPF | M2 |
