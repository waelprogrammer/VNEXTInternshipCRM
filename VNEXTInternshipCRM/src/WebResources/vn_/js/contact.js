// Contact form: warn the sales rep when this contact must not be contacted (BR09, UX04)
// runs when the form opens AND when the rep changes the Do Not Contact field
function showDncBanner(executionContext) {
    var formContext = executionContext.getFormContext();

    // true = this customer asked us not to contact him
    var dnc = formContext.getAttribute("vn_donotcontact").getValue();

    if (dnc === true) {
        // yellow bar on top of the form; "dnc" is its id so we can remove it later
        formContext.ui.setFormNotification("Do Not Contact: do not call or email this contact.", "WARNING", "dnc");
    } else {
        // DNC is off -> remove the bar if it was shown
        formContext.ui.clearFormNotification("dnc");
    }
}