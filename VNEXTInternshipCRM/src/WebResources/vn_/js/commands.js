// VNEXT Sales CRM - command bar handlers
// M2: every sales command is visible but explains which milestone or
// server API it is waiting for. M3 replaces each body with the real call.

var VN = window.VN || {};
VN.Commands = (function () {
    "use strict";



       // ---------- RowVersion: the version the rep saw ----------
    // The server refuses Advance / Won / Lost if the deal changed
    // after the rep opened it, so we keep the version from form load.

    // sessionStorage belongs to the browser: key = value, empty until we fill it
    // Two different times: we take the version when the rep OPENS the deal,
    // and we send it when he CLICKS a button (maybe minutes later),
    // so we keep it in sessionStorage between the two
    // If we read it at click time, we get the newest version, it always matches,
    // and the plugin can never see that someone changed the deal
    // On form load we ask the server for the deal's version and store it
    // key = vn_rv_ + the deal id (taken from the form), value = the version
    // The rep can open several deals, so each deal has its own key
    // When the rep clicks a button, we read the version with the deal id
    // and send it to the plugin as ExpectedRowVersion
    // The plugin compares it with the deal's current RowVersion
    function key(id) {
        // Remove the { } around the id and use lower case, so the key is always the same
        return "vn_rv_" + id.replace(/[{}]/g, "").toLowerCase();
    }

    // Read the deal's current version from the server and keep it
    function captureRowVersion(formContext) {
        // The id of the deal open on the form
        var id = formContext.data.entity.getId();

        // Ask the server for the deal; we only need its id, the etag comes with it
        return Xrm.WebApi.retrieveRecord("vn_opportunity", id, "?$select=vn_opportunityid")
            .then(function (deal) {
                // response : {
                //   "vn_opportunityid": "9f2f313c-...",
                //   "@odata.etag": "W/\"2633619\""     ← hayda el version
                // }
                // The etag looks like W/"2633619"; the server wants 2633619
                var version = deal["@odata.etag"].replace(/^W\//, "").replace(/"/g, "");
                // Keep it in the browser session under this deal's key
                sessionStorage.setItem(key(id), version);
            });
    }

    // Form OnLoad (registered with "Pass execution context")
    function onLoad(executionContext) {
        // The form the rep opened
        var formContext = executionContext.getFormContext();
        // Keep the version the rep sees now
        captureRowVersion(formContext);

        // After the rep saves, the version changes ( after each click on save)
        formContext.data.entity.addOnPostSave(function () {
            // Keep the new version, because the rep saw what he saved
            captureRowVersion(formContext);
        });
    }






        // ---------- Call the server: vn_TransitionOpportunity ----------
    // One function for the three buttons: only Command and the extra inputs change

    // Build the request for the Custom API
    function buildRequest(id, command, version, extra) {
        // The request: the deal + the inputs the plugin reads
        var request = {

            ///////Commun inout from all buttons/////
            // Bound API: the deal it runs on (arrives in the plugin as "Target")
            entity: { entityType: "vn_opportunity", id: id },
            // Advance, Won or Lost
            Command: command,
            // The version the rep saw when he opened the form
            ExpectedRowVersion: version,
            ///////////////////////////////////////////

            /////// all input typessssssssss//////////
            // Tells Xrm.WebApi how to send this request
            getMetadata: function () {
                return {
                    // The deal is passed in "entity"
                    boundParameter: "entity",
                    // 0 = Action (changes data), 1 = Function (read only)
                    operationType: 0,
                    // The Custom API unique name
                    operationName: "vn_TransitionOpportunity",
                    // The type of each input
                    parameterTypes: {
                        // 5 = entity type
                        entity: { typeName: "mscrm.vn_opportunity", structuralProperty: 5 },
                        // 1 = simple value (text, number, date)
                        Command: { typeName: "Edm.String", structuralProperty: 1 },
                        ExpectedRowVersion: { typeName: "Edm.String", structuralProperty: 1 },
                        TargetStage: { typeName: "Edm.Int32", structuralProperty: 1 },
                        Comments: { typeName: "Edm.String", structuralProperty: 1 },
                        ActualCloseDate: { typeName: "Edm.DateTimeOffset", structuralProperty: 1 },
                        LossReason: { typeName: "Edm.Int32", structuralProperty: 1 }
                    }
                };
            }
        };

        ////// remaining diffrent inputs for each button/////////
        // Copy the optional inputs only when the button gives them
        // (Advance: TargetStage, Won: Comments + ActualCloseDate, Lost: + LossReason)
        for (var name in extra) {
            // Skip empty values: the plugin treats a missing input as "not given"
            if (extra[name] !== null && extra[name] !== undefined) {
                request[name] = extra[name];
            }
        }
        ///////////////////////////

        // The finished request, ready to send
        return request;
    }




    // Send one command to the server, then refresh the form
    function callTransition(formContext, command, extra) {
        // Unsaved changes: the server would not see them and the refresh would lose them
        if (formContext.data.entity.getIsDirty()) { // this to check if he type something and not saved yet and he click advance for example(like fill need but not save)
            // Ask the rep to save first
            return Xrm.Navigation.openAlertDialog({ text: "Please save the deal first, then try again." });
        }

        // The deal id without { }
        var id = formContext.data.entity.getId().replace(/[{}]/g, "");
        // get the saved version that save when he open the form
        var version = sessionStorage.getItem(key(id));

        // No version kept (for example the browser storage was cleared)
        if (!version) {
            // Ask for a refresh, which runs onLoad again and keeps the version
            return Xrm.Navigation.openAlertDialog({ text: "Please refresh the form and try again." });
        }

        // Show "please wait" while the server works to let the rep know that we are processing your request and not to click again
        // indicator is a small spinning circle in the top right corner of the screen
        // write in it what command is being processed (Advance, Won, Lost) with three ...
        Xrm.Utility.showProgressIndicator(command + "...");

        // Build the request and send it to the Custom API
        return Xrm.WebApi.online.execute(buildRequest(id, command, version, extra || {}))
            .then(function (response) {
                // Read the outputs (Stage, StatusReason, CommandSequence, CorrelationId)
                return response.json();
            })
            .then(function () {
                // Reload the deal so the rep sees the new stage, status and bar (false = don't save first)
                return formContext.data.refresh(false); // refresh without saving
            })
            .then(function () {
                // The deal changed on the server: keep its new version for the next click
                return captureRowVersion(formContext);
            })
            .then(function () {
                // Done: hide "please wait"
                Xrm.Utility.closeProgressIndicator();
            }, function (error) {
                // Any step failed: hide "please wait"
                Xrm.Utility.closeProgressIndicator();
                // Show the server's message (for example "Fill Need before Develop")
                return Xrm.Navigation.openErrorDialog({ message: error.message });
            });
    }






        // ---------- Buttons ----------

    // Advance: move the deal to the next stage
    function advance(primaryControl) {
        // The form: the button passes it as PrimaryControl
        var formContext = primaryControl;
        // The stage the rep sees now (100000000 Qualify ... 100000003 Close)
        var stage = formContext.getAttribute("vn_stage").getValue();
        // Send the stage the rep expects next, so a double click
        // or an old form cannot jump two stages
        return callTransition(formContext, "Advance", { TargetStage: stage + 1 });
    }









        // Open the Won / Lost dialog and read what the rep typed
    function openCloseDialog(mode) {
        // The dialog puts the rep's answer in this drawer before it closes
        var answerKey = "vn_close_answer";
        // Empty the drawer first, so an old answer is never reused
        sessionStorage.removeItem(answerKey);

        // Open the dialog as a popup on the same page
        return Xrm.Navigation.navigateTo(
            {
                // Open a web resource
                pageType: "webresource",
                // The dialog page
                webresourceName: "vn_/html/closedialog.html",
                // Tell the dialog which fields to show: "won" or "lost"
                data: mode
            },
            {
                // 2 = popup dialog
                target: 2,
                // 1 = in the middle of the page
                position: 1,
                width: { value: 480, unit: "px" },
                height: { value: 520, unit: "px" },
                // The title on top of the dialog
                title: mode === "won" ? "Close as Won" : "Close as Lost"
            }
        ).then(function () {
            // The dialog is closed: read the answer from the drawer
            var text = sessionStorage.getItem(answerKey);
            // Empty the drawer again
            sessionStorage.removeItem(answerKey);
            // the answer from the dialog it was sended as Json string so  we convert it to js object
            return text ? JSON.parse(text) : null;
        });
    }

    // Won: ask for comments and the close date, then close the deal as Won
    function won(primaryControl) {
        // Open the dialog with the Won fields
        return openCloseDialog("won").then(function (answer) {
            // The rep pressed Cancel: do nothing
            if (!answer) { return; }
            // Send Won with the comments and the date (the plugin checks them)
            return callTransition(primaryControl, "Won", {
                Comments: answer.comments,
                ActualCloseDate: new Date(answer.closeDate)
            });
        });
    }



        // Lost: ask for the reason, comments and the close date, then close the deal as Lost
    function lost(primaryControl) {
        // Open the dialog with the Lost fields (the reason list is shown)
        return openCloseDialog("lost").then(function (answer) {
            // The rep pressed Cancel: do nothing
            if (!answer) { return; }
            // Send Lost with the reason, the comments and the date (the plugin checks them)
            return callTransition(primaryControl, "Lost", {
                LossReason: answer.lossReason,
                Comments: answer.comments,
                ActualCloseDate: new Date(answer.closeDate)
            });
        });
    }








    // One place for the text shown by each command until its API exists.
    var pending = {
        addLine: {
            title: "Add Line",
            text: "Add Line adds a product to the deal and the server recalculates the Total. " +
                  "It needs the vn_AddOpportunityLine server API, which is built in M3."
        },
        removeLine: {
            title: "Remove Line",
            text: "Remove Line removes a product from the deal and the server recalculates the Total. " +
                  "It needs the vn_RemoveOpportunityLine server API, which is built in M3."
        },
        submitApproval: {
            title: "Submit for Approval",
            text: "Submit sends the deal to your manager when the Total or the discount is above the limit. " +
                  "It needs the vn_SubmitApproval server API (M3) and the approval flow (M5)."
        },
        cancelApproval: {
            title: "Cancel Approval",
            text: "Cancel withdraws the pending approval request. " +
                  "It needs the vn_CancelApproval server API, which is built in M3."
        }
    };

    function explain(name) {
        var item = pending[name]; // the pending object get the information 
        return Xrm.Navigation.openAlertDialog(
            { 
                title: item.title + " is not available yet",
                text: item.text,
                confirmButtonLabel: "OK" 
            },
            { height: 240, width: 460 }
        );
    }

        // What the form and the buttons can call (VN.Commands.xxx)
    return {
        // Form OnLoad: keeps the RowVersion
        onLoad: onLoad,
        // Real commands: call vn_TransitionOpportunity
        advance: advance,
        won: won,
        lost: lost,
        // Not built yet: show the "not available" message
        addLine: function () { return explain("addLine"); },
        removeLine: function () { return explain("removeLine"); },
        submitApproval: function () { return explain("submitApproval"); },
        cancelApproval: function () { return explain("cancelApproval"); }
    };
}());
