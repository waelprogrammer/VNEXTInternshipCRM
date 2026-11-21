# M1 — Native Activity Capability Inventory

Inspected in VNEXT-Development metadata on 21 November 2026 (read only).

## Tables enabled for activities

| Table | Enable activities (HasActivities) | Is itself an activity |
|---|---|---|
| vn_lead | Yes | No |
| vn_opportunity | Yes | No |
| account | Yes (native) | No |
| contact | Yes (native) | No |

Enabling activities on vn_lead created these relationships automatically (all through `regardingobjectid`): vn_lead_Tasks, vn_lead_PhoneCalls, vn_lead_Emails, vn_lead_Appointments, vn_lead_Letters, vn_lead_Faxes, vn_lead_SocialActivities, vn_lead_RecurringAppointmentMasters, vn_lead_ActivityPointers. The same set exists for vn_opportunity.

## Regarding targets

| Activity | vn_lead | vn_opportunity | account | contact |
|---|---|---|---|---|
| task.regardingobjectid | ✓ | ✓ | ✓ | ✓ |
| phonecall.regardingobjectid | ✓ | ✓ | ✓ | ✓ |

## Phone Call parties (From / To)

| Party list | Allowed targets |
|---|---|
| phonecall.from | account, contact, systemuser |
| phonecall.to | account, contact, systemuser |

**Finding:** vn_lead is a supported Regarding target but **not** a Phone Call party. For a prospect without a Contact, the call uses Regarding = the Lead, From = the user, and To = an unresolved party (the phone number as text). No custom Lead party target is invented.

## Columns used

| Table | Columns |
|---|---|
| task | subject (R), ownerid, prioritycode, description, scheduledstart (optional, start ≤ end), scheduledend, regardingobjectid, statecode, statuscode, actualend, vn_automationkey |
| phonecall | subject (R), ownerid, prioritycode, description, scheduledend, from (R), to (R), directioncode, phonenumber, regardingobjectid, statecode, statuscode, actualend |

Native state/status values are used as provided by the platform (Open / Completed / Canceled); no custom values are invented. Appointment is optional and not used.

## Pending for M3

- PL03: protect completed/cancelled activity history (no reopen, delete or edit).
- Post-close Tasks/Calls must not change the closed deal or vn_lastprogresson.
- Runtime test of party mappings with real users.
