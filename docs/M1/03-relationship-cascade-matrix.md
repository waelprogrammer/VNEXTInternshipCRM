# M1 — Relationship and Cascade Matrix

All custom relationships were read back from VNEXT-Development metadata on 21 November 2026.

| From → To | Lookup column | Cardinality | Delete | Assign / Share / Unshare / Reparent | Reason |
|---|---|---|---|---|---|
| vn_lead → vn_opportunity (origin) | vn_opportunity.vn_originatinglead | 1 : 0..1 (unique key) | Restrict | No cascade | One deal per Lead; history kept. |
| vn_opportunity → vn_lead (result) | vn_lead.vn_opportunity | N : 1 | Restrict | No cascade | Qualification result link. |
| account → vn_lead (result) | vn_lead.vn_account | N : 1 | Restrict | No cascade | Qualification result link. |
| contact → vn_lead (result) | vn_lead.vn_contact | N : 1 | Restrict | No cascade | Qualification result link. |
| vn_lead → vn_lead | vn_lead.vn_duplicateof | N : 1 optional | Restrict | No cascade | Duplicate reference; no merge. |
| account → vn_opportunity | vn_opportunity.vn_account | 1 : N | Restrict | No cascade | Shared customer; no owner cascade. |
| contact → vn_opportunity | vn_opportunity.vn_primarycontact | 1 : N | Restrict | No cascade | Shared customer; no owner cascade. |
| vn_opportunity → vn_opportunityline | vn_opportunityline.vn_opportunity | 1 : N | Restrict | No cascade | Lines removed only through EXT12. |
| vn_product → vn_opportunityline | vn_opportunityline.vn_product | 1 : N | Restrict | No cascade | Referenced product cannot be deleted. |
| vn_opportunity → vn_approvalrequest (history) | vn_approvalrequest.vn_opportunity | 1 : N | Restrict | No cascade | Request history protected. |
| vn_approvalrequest → vn_opportunity (pointer) | vn_opportunity.vn_currentapproval | N : 1 optional | Restrict | No cascade | Current request pointer. |
| systemuser → vn_approvalrequest | vn_dealowner | 1 : N | Restrict | No cascade | Snapshot must not be cleared. |
| systemuser → vn_approvalrequest | vn_approver | 1 : N | Restrict | No cascade | Snapshot must not be cleared. |
| systemuser → vn_approvalrequest | vn_responder | 1 : N | Restrict | No cascade | Snapshot must not be cleared. |
| account → contact (native) | contact.parentcustomerid | 1 : N | Native (unchanged) | Native | Contact belongs to one Account; immutability enforced by server (M3). |
| account → contact (native) | account.primarycontactid | N : 1 optional | Native (unchanged) | Native | Optional; must belong to the Account. |
| vn_lead / vn_opportunity / account / contact → task, phonecall | regardingobjectid | Polymorphic | Native | Native | Created by "Enable activities"; history preserved by PL03 (M3). |

## Option meanings

- **Delete: Restrict** — the parent cannot be deleted while children exist.
- **Delete: Remove link** — children stay, lookup is cleared (not used: it would erase history).
- **Delete: Cascade all** — children are deleted with the parent (not used).
- **No cascade** — changing owner or sharing on the parent does not change the children.
