# M1 — Choices, Status Reasons, Keys and Environment Variables

All values read back from VNEXT-Development on 21 November 2026. All choices are local (not global).

## Choices

| Table.Column | Values | Default |
|---|---|---|
| vn_lead.vn_source | Website 100000000 · Referral 100000001 · Cold Call 100000002 · Event 100000003 | Referral |
| vn_lead.vn_rating | Hot 100000000 · Warm 100000001 · Cold 100000002 | Warm |
| vn_lead.vn_disqualificationreason | No Fit 100000000 · No Budget 100000001 · No Response 100000002 · Duplicate 100000003 | — |
| vn_opportunity.vn_stage | Qualify 100000000 · Develop 100000001 · Propose 100000002 · Close 100000003 | Qualify |
| vn_opportunity.vn_lossreason | Price 100000000 · Timing 100000001 · Competitor 100000002 · No Budget 100000003 · No Decision 100000004 · Other 100000005 | — |
| vn_approvalrequest.vn_result | Pending 100000000 · Approved 100000001 · Rejected 100000002 · Superseded 100000003 · Cancelled 100000005 | Pending |
| account.vn_accounttype | Prospect 100000000 · Customer 100000001 · Partner 100000002 | Prospect |
| account.vn_industry | Manufacturing 100000000 · Services 100000001 · Retail 100000002 · Financial Services 100000003 · Other 100000004 | — |
| contact.vn_preferredmethod | Email 100000000 · Phone 100000001 | — |
| contact.vn_donotcontact | Yes / No | No |

## Status reasons

| Table | Active (statecode 0) | Inactive (statecode 1) |
|---|---|---|
| vn_lead | New 100000000 (default) · Contacted 100000001 | Qualified 100000002 · Disqualified 100000003 (default) |
| vn_opportunity | Open 100000000 (default) | Won 100000001 (default) · Lost 100000002 |
| vn_product | Active 1 | Inactive 2 |
| vn_opportunityline | Active 1 | Inactive 2 |
| vn_approvalrequest | Active 1 | Inactive 2 (business result lives in vn_result) |

## Alternate keys

| Table | Key | Column | Index state |
|---|---|---|---|
| vn_opportunity | vn_OriginatingLeadKey | vn_originatinglead | **Active** |
| vn_product | vn_SkuKey | vn_sku | **Active** |
| task | vn_AutomationKey | vn_automationkey | **Active** |

## Environment variables (policy values, §1.1)

| Schema name | Type | Default value | Meaning |
|---|---|---|---|
| vn_ApprovalAmount | Number | 50000 | Total at or above this needs manager approval. |
| vn_ApprovalDiscount | Number | 10 | Any line discount above this needs approval. |
| vn_MaxDiscount | Number | 30 | Highest discount allowed on a line. |
| vn_StaleDays | Number | 14 | Days without progress before a deal is at risk. |
| vn_EscalationDays | Number | 7 | Days overdue before escalation. |

Current values are left empty; the default value travels with the solution.

## Publisher

Unique name VNEXT · Customization prefix `vn` · Choice value prefix **10000** (changed from the generated 12744 so new choices receive 100000000-based values as listed in the BRD).
