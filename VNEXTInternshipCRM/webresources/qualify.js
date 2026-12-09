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
    );
}