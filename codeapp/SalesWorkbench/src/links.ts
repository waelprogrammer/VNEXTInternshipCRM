// ===== links.ts: open a record in the full CRM (the model-driven app) =====
// PDF 8.5: "A selected record may open its model-driven form"
// Wael clicks "Wael Hotel - phones for the rooms" -> the deal form opens in a new tab

// our environment and our model-driven app "VNEXT Sales CRM" (dev only, like the view ID)
const ORG_URL = "https://orgf04b672d.crm.dynamics.com";
const CRM_APP_ID = "0f7b6ec1-dce5-f111-84e9-6045bd0660c6";

// the address of one record's form: table + id
// recordUrl("vn_lead", "4c7e1cdc-...") -> "https://orgf04b672d.crm.dynamics.com/main.aspx?...etn=vn_lead&id=4c7e..."
export function recordUrl(table: string, id: string): string {
    return `${ORG_URL}/main.aspx?appid=${CRM_APP_ID}&pagetype=entityrecord&etn=${table}&id=${id}`;
}
