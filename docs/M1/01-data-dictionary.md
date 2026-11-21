# M1 — Data Dictionary

Environment: VNEXT-Development · Solution: VNEXTInternshipCRM · Publisher prefix: `vn` · Base currency: USD

Legend for **Req**: **R** = Business required in metadata · **O** = Optional · **C** = required at a stated business step (enforced by server logic in M3) · **S** = server-set (users never write it; set by M3/M5 server logic). C and S columns are Optional in metadata on purpose.

Every custom table uses primary name `vn_name` Text(200), a GUID primary key, native created/modified metadata, `statecode`/`statuscode`, and native owner/owning business unit where User/Team owned.

---

## vn_lead — Lead (User/Team owned)

Interest that has not yet been qualified into a deal.

| Column | Type | Req | Meaning |
|---|---|---|---|
| vn_name | Text(200) | R | Topic of the interest. |
| vn_firstname | Text(80) | O | First name. |
| vn_lastname | Text(100) | R | Last name. |
| vn_companyname | Text(160) | C | Company name; needed at qualification. |
| vn_email | Email(254) | C | At least one of email / phone on an Open Lead. |
| vn_phone | Phone(50) | C | At least one of email / phone on an Open Lead. |
| vn_source | Choice | R | Website 100000000, Referral 100000001, Cold Call 100000002, Event 100000003. Default Referral. |
| vn_rating | Choice | R | Hot 100000000, Warm 100000001, Cold 100000002. Default Warm. |
| vn_need | Multiline(2000) | C | Customer need; nonblank to qualify. |
| vn_nextstep | Text(500) | C | Required on Contacted and qualification. |
| vn_budget | Currency, precision 2, min 0 | O | Unknown stays empty, never zero. |
| vn_buyingtargetdate | Date only | O | Informational. |
| vn_nextfollowupdate | Date only | C | Required while Open (server rule). |
| vn_disqualificationreason | Choice | C | No Fit 100000000, No Budget 100000001, No Response 100000002, Duplicate 100000003. |
| vn_disqualificationcomments | Multiline(2000) | C | Nonblank on Disqualified. |
| vn_duplicateof | Lookup → vn_lead | C | Only for Duplicate; never self. |
| vn_account | Lookup → account | S | Result of qualification. |
| vn_contact | Lookup → contact | S | Result of qualification. |
| vn_opportunity | Lookup → vn_opportunity | S | Result of qualification. |
| vn_qualifiedon | Date and time | S | When qualified. |
| vn_disqualifiedon | Date and time | S | When disqualified. |

Status reasons: Active — New 100000000 (default), Contacted 100000001 · Inactive — Qualified 100000002, Disqualified 100000003.

---

## vn_opportunity — Opportunity (User/Team owned)

One sale created only from a qualified Lead (EXT10, M3).

| Column | Type | Req | Meaning |
|---|---|---|---|
| vn_name | Text(200) | R | Deal name. |
| vn_originatinglead | Lookup → vn_lead | R / S | The Lead the deal came from. Active alternate key. |
| vn_account | Lookup → account | R | Customer organization; fixed after conversion. |
| vn_primarycontact | Lookup → contact | R | Customer person; must belong to the Account (server check). |
| vn_stage | Choice | S | Qualify 100000000, Develop 100000001, Propose 100000002, Close 100000003. Default Qualify. |
| vn_probability | Whole number 0–100 | S | 10 / 30 / 60 / 90 while Open; Won 100; Lost 0. |
| vn_expectedclosedate | Date only | R | Expected decision date; initial value ≥ UTC today. |
| vn_need | Multiline(2000) | C | Needed before Develop. |
| vn_decisionmaker | Text(160) | C | Needed before Develop; the one ordinary Open edit. |
| vn_proposalsummary | Multiline(2000) | C | Needed before Propose. |
| vn_budget | Currency, precision 2, min 0 | O | Customer budget if known. |
| vn_buyingtargetdate | Date only | O | Informational. |
| vn_nextstep | Text(500) | C | Required while Open and for every transition. |
| vn_nextfollowupdate | Date only | C | Required while Open; used for risk. |
| vn_total | Currency, precision 2, 0–1,000,000,000 | S | Sum of saved Line net amounts. |
| vn_maxdiscount | Decimal(2), 0–30 | S | Highest saved Line discount. |
| vn_currentapproval | Lookup → vn_approvalrequest | O / S | Pointer to the one current request. |
| vn_lastprogresson | Date and time | S | Last real business progress. |
| vn_stageenteredon | Date and time | S | When the current stage was entered. |
| vn_actualclosedate | Date only | S | Won/Lost date. |
| vn_closedamount | Currency, precision 2, 0–1,000,000,000 | S | Empty while Open; Total on Won; 0.00 on Lost. |
| vn_closecomments | Multiline(2000) | S / C | Nonblank on Won/Lost. |
| vn_lossreason | Choice | S / C | Price 100000000, Timing 100000001, Competitor 100000002, No Budget 100000003, No Decision 100000004, Other 100000005. |
| vn_commandsequence | Whole number ≥ 0 | S | Parent concurrency counter (compare-and-bump with RowVersion). |

Status reasons: Active — Open 100000000 (default) · Inactive — Won 100000001 (default), Lost 100000002.

---

## vn_product — Product (Organization owned)

| Column | Type | Req | Meaning |
|---|---|---|---|
| vn_name | Text(200) | R | Product name. |
| vn_sku | Text(50) | R | Unique uppercase code. Active alternate key. |
| vn_description | Multiline(2000) | R | Business description. |
| vn_unitprice | Currency, precision 4, 0–1,000,000 | R | Catalog price (> 0 enforced by server). |

Status: standard Active / Inactive.

---

## vn_opportunityline — Opportunity Line (User/Team owned)

| Column | Type | Req | Meaning |
|---|---|---|---|
| vn_name | Text(200) | R | Line name (server-set). |
| vn_opportunity | Lookup → vn_opportunity | R | Parent deal; immutable. |
| vn_product | Lookup → vn_product | R | Source product; immutable. |
| vn_snapshotsku | Text(50) | S | SKU captured at Add. |
| vn_snapshotname | Text(200) | S | Name captured at Add. |
| vn_unitprice | Currency, precision 4 | S | Price captured at Add. |
| vn_quantity | Decimal(3), 0–10,000 | R | Quantity (> 0 enforced by server). |
| vn_discountpercent | Decimal(2), 0–30 | R | Discount percent. |
| vn_grossamount | Currency, precision 2 | S | Round(Quantity × UnitPrice, 2). |
| vn_discountamount | Currency, precision 2 | S | Round(Gross × Discount% / 100, 2). |
| vn_netamount | Currency, precision 2 | S | Gross − DiscountAmount. |

Status: standard Active / Inactive.

### Decimal calculation example

Quantity 3 × UnitPrice 100.0050 = 300.015 → Gross **300.02** (midpoint away from zero) · Discount 10% → 30.002 → **30.00** · Net **270.02**.

---

## vn_approvalrequest — Approval Request (User/Team owned)

| Column | Type | Req | Meaning |
|---|---|---|---|
| vn_name | Text(200) | S | Display only. |
| vn_opportunity | Lookup → vn_opportunity | R / S | Parent deal (history). |
| vn_dealowner | Lookup → systemuser | R / S | Deal owner snapshot. |
| vn_approver | Lookup → systemuser | R / S | Owner's native Manager resolved at Submit. |
| vn_total | Currency, precision 2 | R / S | Total snapshot at Submit. |
| vn_maxdiscount | Decimal(2), 0–30 | R / S | Max discount snapshot at Submit. |
| vn_submittedon | Date and time | R / S | Submit time. |
| vn_result | Choice | R / S | Pending 100000000 (default), Approved 100000001, Rejected 100000002, Superseded 100000003, Cancelled 100000005. Value 100000004 unused. |
| vn_responder | Lookup → systemuser | O / S | Verified human who answered. |
| vn_respondedon | Date and time | O / S | Decision time. |
| vn_responsecomments | Multiline(2000) | O / C / S | Required for Reject. |

Not included by design: vn_revision, vn_attemptnumber, vn_requestkey, vn_expireson, vn_deliverystate, vn_recoveryevidence, vn_connectorapprovalid, vn_runid.

---

## Native table extensions

| Table | Column | Type | Req | Meaning |
|---|---|---|---|---|
| account | vn_accounttype | Choice | R | Prospect 100000000 (default), Customer 100000001, Partner 100000002. |
| account | vn_industry | Choice | O | Manufacturing 100000000, Services 100000001, Retail 100000002, Financial Services 100000003, Other 100000004. |
| contact | vn_preferredmethod | Choice | R | Email 100000000, Phone 100000001. |
| contact | vn_donotcontact | Yes/No | R | Default No. Blocks customer-addressed agent drafts. |
| task | vn_automationkey | Text(200) | O | `postqual:{LeadGUID}` on the WF01 task; empty on manual tasks. Active alternate key. |
