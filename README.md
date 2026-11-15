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
| Environment and user | A saved PAC profile names VNEXT-Development. Live identity check blocked by AADSTS50076 (MFA required). Confirm assignment, then verify with pac env who. |
| Region, type, Managed Environment status, base currency | Await live environment details. Record ISO currency code here. |
| Identity, business unit and security roles | Await authenticated user and role inspection. Confirm test persona assignments with VNEXT. |
| Plan, license, expiry and continuity | Verify assigned entitlements, environment expiry and access through handover. If access expires, arrange continuity with the group leader and retain versioned exports. |
| Dataverse, model-driven app, plug-ins and Custom APIs | Verify Dataverse access, solution privileges and registration eligibility in the assigned environment. |
| PCF and hosted code apps | Check environment settings and rights to host/publish with the assigned identity. |
| Power Automate approvals | Verify allowed connections and real manager/worker availability. |
| Copilot Studio | Verify entitlement, environment access and publishing rights. |
| Power BI Service | Verify workspace, publishing and actual Viewer access for RLS testing. |
| Solution export | Pending authenticated environment check, existing solution/publisher inspection and live unmanaged export. |

## Synthetic data and role identities

Proposed for agreement with VNEXT. Use fictional company and contact names, example.invalid email addresses and synthetic deals. Use assigned test accounts for Rep A1, Rep A2, Rep B, managers, Sales Administrator, Worker and report viewers. Confirm identities, business-unit assignments and permitted notification recipients with the group leader before live tests. Keep credentials out of source, packages and browser code. Use company-controlled registrations only where authorized.
