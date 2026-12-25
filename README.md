# VNEXT Internship CRM

My B2B sales CRM for the VNEXT Internship 2026, built on Power Platform (Dataverse).

A sales rep captures a Lead, qualifies it into one Opportunity, adds products, gets manager approval for big deals, and closes the deal as Won or Lost.

## Environment

- Environment: VNEXT-Development (https://orgf04b672d.crm.dynamics.com)
- Solution: VNEXTInternshipCRM (unmanaged)
- Publisher: VNEXT, prefix `vn`
- Base currency: USD
- Times are stored in UTC

## Project structure

- `VNEXTInternshipCRM/src` – the solution exported from the environment
- `docs/M1` – M1 documents
- `artifacts` – local solution packages

## Build

To pack the solution locally:

```powershell
pac solution pack --folder VNEXTInternshipCRM/src --zipfile artifacts/VNEXTInternshipCRM-local.zip --packagetype Unmanaged
```

To pull the latest changes from the environment:

```powershell
cd VNEXTInternshipCRM
pac solution sync --packagetype Unmanaged
```

## Progress

### M0 – Setup (done)

Tools installed (Git, PAC CLI, .NET SDK, Node), PAC connected to VNEXT-Development, solution created and exported to Git. Tag: `m0-initial`.

Still to confirm with VNEXT: environment type and expiry, test user accounts and business units.

### M1 – Dataverse tables (done)

- Created the five tables: Lead, Opportunity, Product, Opportunity Line and Approval Request
- Added the extra columns on Account, Contact and Task
- Set up choices, status reasons and relationships (delete is restricted everywhere)
- Added three alternate keys: originating lead, product SKU and task automation key
- Turned on auditing
- Added the policy values as environment variables (50000, 10, 30, 14, 7)
- Added some test data (accounts, contacts, leads, products – no opportunities)

Tag: `m1-dataverse`.

M1 documents:

- [Data dictionary](docs/M1/01-data-dictionary.md)
- [ERD](docs/M1/02-erd.md)
- [Relationships and cascade](docs/M1/03-relationship-cascade-matrix.md)
- [Choices, status reasons and keys](docs/M1/04-choices-status-keys.md)
- [Task and Phone Call check](docs/M1/05-native-activity-inventory.md)
- [Test data](docs/M1/06-seed-specification.md)
- [Settings and open points](docs/M1/07-configuration-and-constraints.md)

The business rules on top of these tables (validation, calculations, protection) come in M3.

### M4 – Deal Health panel and Sales Rep Workbench (done)

- **Deal Health panel** (`pcf/DealHealthPanel`): a read-only PCF at the top of the deal's Summary tab. It shows Healthy, At Risk with every reason, Closed or Data unavailable.
- **Sales Rep Workbench** (`codeapp/SalesWorkbench`): a hosted Power Apps code app with two screens.
  - **Today:** the rep's due leads, tasks, calls and at-risk deals, 50 per page with Load More, Edit plan, and links to each record.
  - **Qualify:** pick a Contacted lead, choose one of the 3 customer paths, confirm, then call EXT10 as the rep.
- Tested as Rep A1 (successful journey) and Rep B1 (denied journey).

Tag: `m4`. Details, test results and the licence note: [docs/m4](docs/m4/README.md).

## Test data

All test data is fake. Emails use `example.invalid`. No credentials are stored in this repository.
