// Qualify button on the Lead form: opens the Qualify dialog for this lead


// ┌─────────────── App (Lead form "Stationery for event") ───────────────┐
// │                                                                       │
// │  qualify.js  ◄── byeshte8el HON, 3al Lead form nafso                  │
// │   • Xrm mawjud direct                                                 │
// │   • bya3ref el Lead el maftu7 ➜ getPageContext()                     │
// │                                                                       │
// │     ┌──────────── popup (iframe) ──────────────┐                      │
// │     │ qualifylead.html  ◄── byeshte8el HON,    │                      │
// │     │                      bi safha MNFASLE    │                      │
// │     │  • Xrm mesh mawjud ➜ window.parent.Xrm  │                      │
// │     │  • ma bya3ref ayya Lead ➜ men el URL    │                      │
// │     └──────────────────────────────────────────┘                      │
// └───────────────────────────────────────────────────────────────────────┘

// Xrm                    ➜ el API taba3 Dataverse (mawjud direct hon)
// .Utility               ➜ adawet 3amme
// .getPageContext()      ➜ "shu el safha el maftu7a hala2?"
//    = {
//        input: {
//          pageType:   "entityrecord",       ◄ form taba3 record
//          entityName: "vn_lead",            ◄ ayya table
//          entityId:   "{8F3A...}"           ◄ ayya record
//        }
//      }
// .input.entityId        ➜ "{8F3A...}"

// ===== EXT10 version: the lead as Karim SAW it =====
// Wael: 10:00 Karim opens the lead -> we keep its version here (2825743)
//       10:02 he clicks Qualify -> the dialog sends this OLD version, so the server can see if Rami changed it at 10:01
// same idea as captureRowVersion in commands.js (EXT11 / EXT12)

// the drawer name for this lead: vn_lead_version_<id in small letters, without { }>
function leadVersionKey(id) {
    return "vn_lead_version_" + id.replace(/[{}]/g, "").toLowerCase();
}

// read the lead's version from Dataverse and keep it in the drawer
function captureLeadVersion(formContext) {
    var id = formContext.data.entity.getId();
    // a new lead not saved yet has no version
    if (!id) { return; }
    return Xrm.WebApi.retrieveRecord("vn_lead", id.replace(/[{}]/g, ""), "?$select=vn_leadid")
        .then(function (lead) {
            // the ETag looks like W/"2825743": keep only the number
            var version = lead["@odata.etag"].replace("W/", "").replace(/"/g, "");
            sessionStorage.setItem(leadVersionKey(id), version);
        });
}

// Lead form OnLoad (pass execution context): keep the version when the form opens and after each save of Karim
function onLeadLoad(executionContext) {
    var formContext = executionContext.getFormContext();
    captureLeadVersion(formContext);
    // Karim saves the lead himself -> the version changes -> keep the new one (else his own save would look like Rami's)
    formContext.data.entity.addOnPostSave(function () {
        captureLeadVersion(formContext);
    });
}

function openQualifyDialog() {
    // get the id of the lead that is currently open
    var leadId = Xrm.Utility.getPageContext().input.entityId;

    // if he click on a new lead that is generating it right now : he should save it after that qualify it
    if (!leadId) { // new lead not saved yet
        Xrm.Navigation.openAlertDialog(
            {
                title: "Qualify",
                text: "Save the lead first."
            }
        );
        return;
    }

    // Xrm.Navigation.navigateTo( ①, ② );
        //                        │   └── KIF tefta7a (popup, size, title)
        //                        └────── SHU tefta7 (ayya safha + data)
    Xrm.Navigation.navigateTo( // open a page ( take two objects)
        {
            pageType: "webresource",                              // open a web resource
            webresourceName: "vn_/html/qualifylead.html",         // the dialog you uploaded
            data: leadId.replace(/[{}]/g, "")                     // send the lead id -> ?data=... in the dialog
        },
        {
            target: 2, // 1 = new page // 2 = popup dialog (on the same page)
            position: 1, // two option : 1 : in the middle of the page (center) / 2 : side panel
            width: { value: 560, unit: "px" },
            height: { value: 680, unit: "px" },
            title: "Qualify lead"
        }
    ).then(function () {
        // the popup is closed: did Qualify work? (it left the deal id)
        var dealId = sessionStorage.getItem("vn_qualified_deal");
        // Cancel: no deal id -> stay on the lead
        if (!dealId) { return; }
        // use it once
        sessionStorage.removeItem("vn_qualified_deal");
        // open the new deal (Wael Company 3) in the SAME window
        Xrm.Navigation.openForm({ entityName: "vn_opportunity", entityId: dealId });
    });
}