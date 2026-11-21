# M1 — Entity Relationship Diagram

```mermaid
erDiagram
  ACCOUNT ||--o{ CONTACT : "parentcustomerid"
  ACCOUNT ||--o{ VN_OPPORTUNITY : "vn_account"
  CONTACT ||--o{ VN_OPPORTUNITY : "vn_primarycontact"
  VN_LEAD ||--o| VN_OPPORTUNITY : "vn_originatinglead (unique key)"
  VN_OPPORTUNITY |o--o{ VN_LEAD : "vn_opportunity (result)"
  ACCOUNT |o--o{ VN_LEAD : "vn_account (result)"
  CONTACT |o--o{ VN_LEAD : "vn_contact (result)"
  VN_LEAD |o--o{ VN_LEAD : "vn_duplicateof"
  VN_OPPORTUNITY ||--o{ VN_OPPORTUNITYLINE : "vn_opportunity"
  VN_PRODUCT ||--o{ VN_OPPORTUNITYLINE : "vn_product"
  VN_OPPORTUNITY ||--o{ VN_APPROVALREQUEST : "vn_opportunity (history)"
  VN_APPROVALREQUEST |o--o| VN_OPPORTUNITY : "vn_currentapproval (pointer)"
  SYSTEMUSER ||--o{ VN_APPROVALREQUEST : "vn_dealowner / vn_approver / vn_responder"
  VN_LEAD ||--o{ ACTIVITY : "regardingobjectid"
  VN_OPPORTUNITY ||--o{ ACTIVITY : "regardingobjectid"

  VN_LEAD {
    guid vn_leadid PK
    string vn_name "Topic"
    string vn_lastname
    choice vn_source
    choice vn_rating
    date vn_nextfollowupdate
    lookup vn_opportunity FK "result"
  }
  VN_OPPORTUNITY {
    guid vn_opportunityid PK
    lookup vn_originatinglead FK "unique"
    lookup vn_account FK
    lookup vn_primarycontact FK
    choice vn_stage
    money vn_total
    lookup vn_currentapproval FK
    int vn_commandsequence
  }
  VN_PRODUCT {
    guid vn_productid PK
    string vn_sku "unique"
    money4 vn_unitprice
  }
  VN_OPPORTUNITYLINE {
    guid vn_opportunitylineid PK
    lookup vn_opportunity FK
    lookup vn_product FK
    money4 vn_unitprice "snapshot"
    decimal3 vn_quantity
    decimal2 vn_discountpercent
    money vn_netamount
  }
  VN_APPROVALREQUEST {
    guid vn_approvalrequestid PK
    lookup vn_opportunity FK
    lookup vn_approver FK
    money vn_total "snapshot"
    choice vn_result
  }
  ACTIVITY {
    guid activityid PK "task / phonecall"
    lookup regardingobjectid
    string vn_automationkey "task only, unique"
  }
```

## Annotations

- **Lead → Opportunity** is recorded in both directions: `vn_opportunity.vn_originatinglead` (required, Active alternate key — at most one deal per Lead) and `vn_lead.vn_opportunity` (result link written at qualification).
- **Opportunity → Line** is a real child table, not N:N Product pricing: each Line stores its own quantity, discount and a snapshot of the Product's SKU, name and price at Add.
- **Opportunity ↔ Approval Request** has two relationships: history (`vn_approvalrequest.vn_opportunity`, 1:N) and the single current pointer (`vn_opportunity.vn_currentapproval`).
- **Account and Contact** are shared native reference data, not ownership-cascading children.
- **Activities**: Lead and Opportunity have "Enable activities" on, so Task and Phone Call can use them as Regarding.
- All custom lookups use **Delete: Restrict** and **Assign / Share / Unshare / Reparent: No cascade** (see 03-relationship-cascade-matrix.md).
