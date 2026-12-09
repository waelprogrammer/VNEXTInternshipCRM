// VNEXT Sales CRM - command bar handlers
// M2: every sales command is visible but explains which milestone or
// server API it is waiting for. M3 replaces each body with the real call.

var VN = window.VN || {};
VN.Commands = (function () {
    "use strict";

    // One place for the text shown by each command until its API exists.
    var pending = {
        qualify: {
            title: "Qualify",
            text: "Qualify will convert this Lead into an Account, a Contact and an Opportunity. " +
                  "It needs the vn_QualifyLead server API, which is built in M3."
        },
        advance: {
            title: "Advance stage",
            text: "Advance moves the deal to the next stage after the server checks the required fields. " +
                  "It needs the vn_AdvanceOpportunity server API, which is built in M3."
        },
        won: {
            title: "Close as Won",
            text: "Won closes the deal with its Total as the Closed Amount. " +
                  "It needs the vn_CloseOpportunity server API, which is built in M3."
        },
        lost: {
            title: "Close as Lost",
            text: "Lost closes the deal with a Loss Reason and comments. " +
                  "It needs the vn_CloseOpportunity server API, which is built in M3."
        },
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

    function explain(key) {
        var item = pending[key];
        return Xrm.Navigation.openAlertDialog(
            { title: item.title + " is not available yet", text: item.text, confirmButtonLabel: "OK" },
            { height: 240, width: 460 }
        );
    }

    return {
        qualify: function () { return explain("qualify"); },
        advance: function () { return explain("advance"); },
        won: function () { return explain("won"); },
        lost: function () { return explain("lost"); },
        addLine: function () { return explain("addLine"); },
        removeLine: function () { return explain("removeLine"); },
        submitApproval: function () { return explain("submitApproval"); },
        cancelApproval: function () { return explain("cancelApproval"); }
    };
}());
