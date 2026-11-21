# M1 — Synthetic Seed Specification

Purpose: give the M2 forms, views and charts realistic rows. All data is fictional. Emails use the reserved `example.invalid` domain so nothing can reach a real person.

Created in VNEXT-Development on 21 November 2026 for UI layout.

## Records

| Table | Record | Key values |
|---|---|---|
| account | Ali Stationery | Prospect · Retail |
| account | Nour Printing | Prospect · Services |
| contact | Ali Haddad (Ali Stationery) | Email ali@alistationery.example.invalid · Preferred Email · Do Not Contact No |
| contact | Nour Khoury (Nour Printing) | Phone only · Preferred Phone · Do Not Contact No |
| contact | Rami Saad (Nour Printing) | Email · Preferred Email · **Do Not Contact Yes** |
| vn_lead | Notebooks for new school year | New · Website · Warm · email |
| vn_lead | Printer paper supply | New · Cold Call · Cold · phone only |
| vn_lead | Office licenses for 20 staff | **Contacted** · Referral · Hot · Need + Next Step · budget 5,000 |
| vn_lead | Stationery for event | **Contacted** · Event · Warm · Need + Next Step |
| vn_product | NB-001 Notebook A5 | 2.5000 · Active |
| vn_product | LIC-001 CRM User License | **100.0050** · Active (decimal example) |
| vn_product | OLD-001 Old Notebook A4 | 3.0000 · **Inactive** |

## Intentionally not seeded

- **vn_opportunity, vn_opportunityline, vn_approvalrequest** — a business Opportunity is created only by qualifying an eligible Lead through EXT10 (M3). No unguarded Create fixture is used.

## Why each record exists

- Phone-only contact and Do Not Contact contact → later tests of contactability and agent draft refusal.
- Contacted Leads with Need and Next Step → ready for qualification tests in M3.
- 100.0050 product → the four-decimal price and rounding example.
- Inactive product → test that only Active products can be added to a Line.
