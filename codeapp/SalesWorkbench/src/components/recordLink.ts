// ===== recordLink.ts: the address that opens ONE record in the CRM (model-driven app) =====

// our CRM (the environment VNEXT-Development) — the same for every record
const CRM = "https://orgf04b672d.crm.dynamics.com";
// our model-driven app (VNEXT Internship CRM) — so the record opens INSIDE our app, with our menu and forms
const APP_ID = "0f7b6ec1-dce5-f111-84e9-6045bd0660c6";

// gets: the table's name + the row's id
// gives back: the full address, e.g.
//   recordLink("vn_lead", "8f1…") ->
//   "https://orgf04b672d.crm.dynamics.com/main.aspx?appid=0f7b6ec1-…&pagetype=entityrecord&etn=vn_lead&id=8f1…"
export function recordLink(table: string, id: string): string {
    // pagetype=entityrecord = "open ONE record's form" (not a list)
    // etn = the table (entity type name); id = which row
    return `${CRM}/main.aspx?appid=${APP_ID}&pagetype=entityrecord&etn=${table}&id=${id}`;
}