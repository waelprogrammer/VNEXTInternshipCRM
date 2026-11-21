# VNEXT Internship CRM

Individual B2B sales application. Dataverse owns the sales records. A representative qualifies a Lead into one Opportunity, maintains its product lines, obtains required approval, and records Won or Lost.

## Architecture

```text
Model-driven app / code app (representative or manager)
                  |
                  v
Dataverse records and C# Custom APIs
    |-- Power Automate follows committed events and carries approval responses
    |-- Copilot Studio reads authorized records and invokes permitted actions
    +-- Power BI imports saved records and applies viewer row-level security
```

## Project and build

Solution unique name VNEXTInternshipCRM. Local publisher VNEXT, customization prefix vn. The PAC-generated source lives in VNEXTInternshipCRM/src. From the repository root, build an unmanaged development package using the following command.

```powershell
pac solution pack --folder VNEXTInternshipCRM/src --zipfile artifacts/VNEXTInternshipCRM-local.zip --packagetype Unmanaged
```

## M0 readiness as of 15 November 2026

| Check | Evidence or outstanding action |
|---|---|
| Local tools | Git 2.53.0, PAC 2.14.1, .NET SDK 10.0.400 and Node 24.11.1 returned versions. Visual Studio Community MSBuild executable located. |
| Environment and user | VNEXT-Development (https://orgf04b672d.crm.dynamics.com). Authenticated PAC profile VNEXT-CRM-M0 is active; live export and sync succeed. |
| Region, type, Managed Environment status, base currency | Base currency **USD** (only currency in the environment). Region United States (crm.dynamics.com). Type and Managed Environment status still to confirm in the admin center. |
| Identity, business unit and security roles | Await authenticated user and role inspection. Confirm test persona assignments with VNEXT. |
| Plan, license, expiry and continuity | Verify assigned entitlements, environment expiry and access through handover. If access expires, arrange continuity with the group leader and retain versioned exports. |
| Dataverse, model-driven app, plug-ins and Custom APIs | Verify Dataverse access, solution privileges and registration eligibility in the assigned environment. |
| PCF and hosted code apps | Check environment settings and rights to host/publish with the assigned identity. |
| Power Automate approvals | Verify allowed connections and real manager/worker availability. |
| Copilot Studio | Verify entitlement, environment access and publishing rights. |
| Power BI Service | Verify workspace, publishing and actual Viewer access for RLS testing. |
| Solution export | Done. Unmanaged export and `pac solution sync` into VNEXTInternshipCRM/src; tag m0-initial. |

## Synthetic data and role identities

Proposed for agreement with VNEXT. Use fictional company and contact names, example.invalid email addresses and synthetic deals. Use assigned test accounts for Rep A1, Rep A2, Rep B, managers, Sales Administrator, Worker and report viewers. Confirm identities, business-unit assignments and permitted notification recipients with the group leader before live tests. Keep credentials out of source, packages and browser code. Use company-controlled registrations only where authorized.

## M1 Dataverse foundation (21 November 2026)

Five custom tables (vn_lead, vn_opportunity, vn_product, vn_opportunityline, vn_approvalrequest) with the full BRD §4 dictionary, plus extensions on native account, contact and task. Status reasons, choice values, Restrict relationships and three Active alternate keys (originating Lead, Product SKU, Task automation key) are in place. Environment, table and column audit are on. Policy values are stored as environment variables. Base currency USD; UTC time convention.

Documentation in [docs/M1](docs/M1):

| Document | Content |
|---|---|
| [01-data-dictionary](docs/M1/01-data-dictionary.md) | Every column, type, requiredness and meaning; decimal example |
| [02-erd](docs/M1/02-erd.md) | Entity relationship diagram with annotations |
| [03-relationship-cascade-matrix](docs/M1/03-relationship-cascade-matrix.md) | Cardinality and delete/cascade behavior |
| [04-choices-status-keys](docs/M1/04-choices-status-keys.md) | Choice values, status reasons, key states, environment variables |
| [05-native-activity-inventory](docs/M1/05-native-activity-inventory.md) | Task/Phone Call Regarding and party support |
| [06-seed-specification](docs/M1/06-seed-specification.md) | Synthetic data and what is intentionally not seeded |
| [07-configuration-and-constraints](docs/M1/07-configuration-and-constraints.md) | Currency, UTC, audit, decisions and open constraints for M3 |

Server-side validation of these rules (required-at-step fields, server-set columns, contactability, pricing) is delivered in M3.
