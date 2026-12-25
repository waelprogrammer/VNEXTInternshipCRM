# M4 – Deal Health panel and Sales Rep Workbench

## What was built

- **PCF01 DealHealthPanel** (`pcf/DealHealthPanel`, control `VN.DealHealthPanel` v0.0.4): a read-only panel at the top of the Opportunity Summary tab. Six bound inputs (last progress, expected close, next follow-up, stage, status, next step) and no outputs. It shows Healthy, At Risk with every reason, Closed, or Data unavailable, always in words with the dates. It recalculates once a minute and clears its timer in `destroy()`.
- **Sales Rep Workbench** (`codeapp/SalesWorkbench`): a hosted Power Apps code app (React + TypeScript) with two screens.
  - **Today:** due open leads, due or overdue tasks and calls, and deals that are at risk or closing, with the reasons. Lists come in pages of 50 with Load More, and are filtered on the server. Edit plan changes a lead's Next step and follow-up date. Each name opens the record's form in the CRM.
  - **Qualify:** shows the rep's Contacted leads and a read-only summary. The rep enters the deal name and close date and chooses one of three customer paths, then confirms. The screen calls EXT10 (`vn_QualifyLead`) as the signed-in rep, together with the lead's version, and shows the new IDs. It blocks double clicks, keeps the inputs when there is an error, and handles conflicts and leads that are already qualified.
- The app is in the solution as `vn_salesrepworkbench`. App id: `1aef9019-08ba-41e6-84fb-7af464a6a549`.

## Run and deploy

```cmd
cd codeapp\SalesWorkbench
npm install
npm run dev        & rem open the "Local Play" link, sign in as the rep
npm run build
pa app push        & rem publish to VNEXT-Development
```

```cmd
cd pcf\DealHealthPanel
npm run build
pac pcf push --solution-unique-name VNEXTInternshipCRM
```

Raise the version in the PCF manifest before each push.

## Test results (25 Dec 2026, as Rep A1 and Rep B1)

| Test | Result |
|---|---|
| Today lists show only the rep's own open items, in the right order | ✅ |
| Load More gives the next page with no repeats | ✅ |
| Edit plan saves Next step and follow-up date | ✅ |
| Qualify, new company + new person | ✅ Deal owned by Rep A1, BPF at Qualify, lead Qualified |
| Qualify, existing company + new person | ✅ Existing company not changed |
| Qualify, existing company + existing person | ✅ |
| Contact without account / contact from another account | ✅ Refused, no partial change |
| Lead changed after it was read (conflict) | ✅ Refused; after a reload, qualifying again works |
| Same lead qualified twice | ✅ WasAlreadyQualified, same IDs |
| Past date / empty name | ✅ Refused |
| Rep B1 sees only his own records; Rep A1's lead is denied for him | ✅ |

Known wording issue: when Rep B edits Rep A's lead, the save is refused (correct), but the message says "Last name is required." This message comes from the LeadLifecycle plug-in.

## Licence note

Opening the **published** link needs a Power Apps Premium licence, because code apps are premium. Development and tests used **Local Play**, which runs the same app inside the real Power Apps host with the real sign-in and real data. To discuss: a Power Apps Developer Plan, or a trial or Premium licence for the test users.

## Documents

- [M4 Review (PDF)](M4_Review.pdf)
- [M4 Demo Script (PDF)](M4_Demo_Script.pdf)
