// ===== QualifyScreen.tsx: "turn MY lead into a deal" =====

import { useEffect, useState } from "react";
// the signed-in user's type (id, name, business unit) + statusOf (an error -> "denied" or "error")
import { statusOf, type SignedInUser } from "../session";
// the 4-state box (Loading / Empty / Denied / Error + Retry) and its type
import { StatusView, type Status } from "../components/StatusView";

// questions 1-4 + the EXT10 action from Part 5a/5e
import { myOpenLeads, readLead, findAccounts, contactsOf, qualifyLead, type QualifyResult } from "./qualifyData";
// one row = name -> value
import type { Row } from "../today/todayData";


// today in UTC, e.g. "2026-12-24" (we wrote it for Today; the close date can't be before it)
import { todayUtc } from "../today/todayData";


// builds the CRM address of one record (table + id)
import { recordLink } from "../components/recordLink";



/////////////

// show a value for people: the label Dataverse wrote if there is one, else the raw value, else "—"
// example: shown(lead, "vn_budget") -> "$1,500.00"   shown(lead, "vn_rating") -> "Hot"   empty -> "—"
// simply get the really value because dtaverse have this before it .................value
function shown(row: Row, column: string): string {
    return String(row[column + "@OData.Community.Display.V1.FormattedValue"] ?? row[column] ?? "—");
}

////////////

// the screen receives ONE prop: the user Dataverse confirmed (App.tsx gives it)
export function QualifyScreen({ user }: { user: SignedInUser }) {

    // the leads of the dropdown; starts empty [], e.g. later [{ vn_leadid: "8f1…", vn_name: "Wael Pharmacy - 2 PCs", … }]
    const [leads, setLeads] = useState<Row[]>([]);
    // where we are: "loading" at the start, "ready" when the list came, or "empty" / "denied" / "error"
    const [status, setStatus] = useState<Status | "ready">("loading");
    // the server's sentence if something fails, e.g. "Principal user is missing prvReadvn_lead"
    const [message, setMessage] = useState<string | undefined>(undefined);
    // the id of the lead the rep picked; "" = nothing picked yet
    const [leadId, setLeadId] = useState("");



    /////

    // box 1: the new deal's name, e.g. "Wael Pharmacy - 2 PCs" (pre-filled when the lead arrives)
    const [dealName, setDealName] = useState("");
    // box 2: the expected close date as "2027-01-15"; "" = not picked yet
    const [closeDate, setCloseDate] = useState("");

    /////

    ///////////////////////////////////////

    // which of the 3 customer paths the rep chose; "" = not chosen yet (must be a real choice)
    //   "reuse-both"    = existing company + existing person
    //   "reuse-account" = existing company + NEW person (made from the lead)
    //   "create-both"   = NEW company + NEW person (both made from the lead)
    const [path, setPath] = useState<"" | "reuse-both" | "reuse-account" | "create-both">("");
    // what the rep typed in the search box, e.g. "flor"
    const [search, setSearch] = useState("");
    // the search answer; null = not searched yet, [] = searched but nothing found
    const [accounts, setAccounts] = useState<Row[] | null>(null);
    // the company the rep clicked, e.g. { accountid: "a1…", name: "Wael Florist" }; null = none yet
    const [account, setAccount] = useState<Row | null>(null);
    // true while the search is running (the button shows "Searching…" and is locked)
    const [searching, setSearching] = useState(false);
    // the server's sentence if the search fails
    const [searchProblem, setSearchProblem] = useState("");

    ///////////////////////////////////////


    //////////////////////////////////////

    // the people of the picked company; null = not read yet
    const [contacts, setContacts] = useState<Row[] | null>(null);
    // the person the rep clicked, e.g. { contactid: "c7…", fullname: "Wael Haddad" }; null = none yet
    const [contact, setContact] = useState<Row | null>(null);
    // the server's sentence if reading the people fails
    const [contactsProblem, setContactsProblem] = useState("");
    // true = the confirm box is open ("This will create: …")
    const [confirming, setConfirming] = useState(false);

    //////////////////////////////////////

    /////////////////////////////////////
    // true while EXT10 is running (the button says "Qualifying…" and is locked)
    const [sending, setSending] = useState(false);
    // the server's sentence if EXT10 refused, e.g. "This lead changed since you opened it."; "" = no problem
    const [sendProblem, setSendProblem] = useState("");
    // the 5 IDs EXT10 gave back when it worked; null = not done yet
    const [done, setDone] = useState<QualifyResult | null>(null);

    ////////////////////////////////////



    // the picked lead's full row (summary + version); null = not read yet
    const [lead, setLead] = useState<Row | null>(null);
    // the summary's own state: "loading" while reading, "ready" when it came, or "denied" / "error"
    const [leadStatus, setLeadStatus] = useState<Status | "ready">("loading");
    // the server's sentence if reading the lead fails
    const [leadMessage, setLeadMessage] = useState<string | undefined>(undefined);

    // every time the rep picks another lead -> read that lead
    useEffect(() => {
        // forget the old summary
        setLead(null);
        // nothing picked ("— Pick a lead —") -> stop here
        if (!leadId) { return; }

        // true = we still want this answer
        let stillWanted = true;
        setLeadStatus("loading");
        readLead(leadId)
            // success: keep the row (only if the rep didn't pick another lead meanwhile)
            .then((row) => {
                if (stillWanted) {
                    setLead(row);
                    setLeadStatus("ready");
                    // pre-fill box 1 with the lead's topic; box 2 starts empty (the rep must choose)
                    setDealName(String(row.vn_name ?? ""));
                    setCloseDate("");

                    ///////////
                    // a new lead -> forget the old customer choice (no leaking from the last lead)
                    setPath("");
                    setSearch("");
                    setAccounts(null);
                    setAccount(null);
                    // a new lead -> close an old confirm box and forget an old red sentence
                    setConfirming(false);
                    setSendProblem("");
                }
            })
            // failure: "denied" / "error" + the server's sentence
            .catch((e) => {
                if (stillWanted) {
                    setLeadStatus(statusOf(e));
                    setLeadMessage(String(e?.message ?? e));
                }
            });

        // React runs this when leadId changes again -> the old answer is not wanted anymore
        // (pick Pharmacy then Bakery quickly -> Pharmacy's late answer is ignored)
        // simply this is a function that useEffect run it the second time we call the useEffect 
        // so if we are calling this one for a second time while the use effect running it dont use the old one to prevent show 
        // something diffrent than the selected one 
        // example of what can happen :
        // time   the rep                      Dataverse
        // 0.0s   picks Wael Pharmacy  ───►    (reading Pharmacy… slow)
        // 0.3s   picks Wael Bakery    ───►    (reading Bakery… fast)
        // 0.6s                         ◄───   Bakery arrives    -> screen shows Bakery ✅
        // 1.5s                         ◄───   Pharmacy arrives  -> screen shows Pharmacy ❌
        // we get selected item with information about another item
        return () => { stillWanted = false; };
    }, [leadId]);




    // ask Dataverse for my open leads (used when the screen opens AND by the Retry button)
    function load() {
        // show Loading while we wait
        setStatus("loading");
        myOpenLeads(user.id)
            // success: keep the rows; 0 rows -> "empty", else "ready"
            .then((rows) => {
                setLeads(rows);
                setStatus(rows.length === 0 ? "empty" : "ready");
            })
            // failure: "denied" (no rights) or "error" (anything else) + the server's sentence
            .catch((e) => {
                setStatus(statusOf(e));
                setMessage(String(e?.message ?? e));
            });
    }

    // when the screen opens (or the user changes) -> ask once
    useEffect(() => { load(); }, [user.id]);



    ////////////////////
    // click "Search" -> ask question 3 with what the rep typed
    function searchAccounts() {

        setSearching(true); // lock the button
        setSearchProblem(""); // clear the old error
        setAccount(null); // clear the old pick

        findAccounts(search)
            // success: show the list (maybe empty [])
            .then((rows) => setAccounts(rows))
            // failure: no list + the server's sentence in red
            .catch((e) => {
                setAccounts(null);
                setSearchProblem(String(e?.message ?? e));
            })
            // in both cases: unlock the button
            .finally(() => setSearching(false));
    }
    ///////////////////



    /////////////////////////////////////

    // the id of the picked company, e.g. "a1…"; "" = none (a plain text is easy for useEffect to watch)
    const accountId = account ? String(account.accountid) : "";

    // every time the company or the path changes -> read that company's people (only for "existing person")
    useEffect(() => {

        setContacts(null); // forget old people
        setContact(null); // forget old picked person
        setContactsProblem("");

        // not the "existing person" path, or no company yet -> nothing to read
        if (path !== "reuse-both" || !accountId) { return; }

        // the same trick as the lead: ignore a late answer for a company the rep left
        let stillWanted = true;
        contactsOf(accountId)
            .then((rows) => {
                if (stillWanted) {
                    setContacts(rows);
                }
            })
            .catch((e) => {
                if (stillWanted) {
                    setContactsProblem(String(e?.message ?? e));
                }
            });
        return () => { stillWanted = false; };
    }, [accountId, path]);

    ////////////////////////////////////



    // click "Yes, qualify" -> call EXT10 once
    function qualify() {
        // already sending (a fast 2nd click) or no lead -> do nothing (no double submit)
        if (sending || !lead) { return; }
        // lock the button + clear the old red sentence
        setSending(true);
        setSendProblem("");

        // which company id to send:
        //   "create-both" -> undefined = not sent = "make a NEW company"
        //   the 2 other paths -> the picked company's id, e.g. "a1…"
        const accountToSend = path === "create-both" ? undefined : accountId;

        // which person id to send:
        //   "reuse-both" -> the picked person's id, e.g. "c7…"
        //   the 2 other paths -> undefined = not sent = "make a NEW person"
        const contactToSend = path === "reuse-both" ? String(contact?.contactid) : undefined;

        // call EXT10 through your function
        qualifyLead(leadId, dealName.trim(), closeDate, String(lead.versionnumber), accountToSend, contactToSend)
            // worked -> keep the 5 IDs (the green box replaces the form) + close the confirm box
            .then((result) => {
                setDone(result);
                setConfirming(false);
            })
            // refused -> the red sentence; ALL inputs stay as they are (we clear nothing)
            .catch((e) => setSendProblem(String(e?.message ?? e)))
            // in both cases -> unlock the button
            .finally(() => setSending(false));
    }

    // click "Qualify another lead" -> empty form + a fresh list (the qualified lead is not open anymore, so it is gone)
    function startAgain() {
        setDone(null);   // hide the green box
        setLeadId("");   // "— Pick a lead —" again (this also clears the summary and the boxes)
        load();          // ask Dataverse for my open leads again
    }

    // the server said "This lead was changed by someone else. Reload it and try again."
    // -> read the lead again = the NEW version (12345 -> 12350) + the new summary
    // the rep's inputs (name, date, path, company, person) are NOT cleared -> he only clicks "Yes, qualify" again
    function reloadLead() {
        setSendProblem("");
        readLead(leadId)
            .then((row) => setLead(row))                            // keep the fresh row (new version)
            .catch((e) => setSendProblem(String(e?.message ?? e))); // reading failed -> red sentence
    }

    // true = the red sentence is the "someone changed it" one -> show the "Reload the lead" button
    // /…/i.test(text) = does the text contain these words? (i = big or small letters, same)
    // "This lead was changed by someone else. Reload it…" -> true ; "The selected account is not active." -> false
    const isConflict = /changed by someone else|reload/i.test(sendProblem);





    ///////////////////////////////////

    // the browser's checks (the server checks again): "" = OK, else the red sentence
    const nameProblem = dealName.trim() === "" ? "Give the deal a name." : "";

    // dates as "YYYY-MM-DD" text can be compared directly: "2026-12-20" < "2026-12-24" = true (past)
    const dateProblem =
        closeDate === "" ? "Pick the expected close date." :
            closeDate < todayUtc() ? "The close date can't be before today." : "";


    /////////////////////

    // what is still missing in the customer part; "" = nothing missing
    let pathProblem = "";
    if (path === "") {
        // no path chosen yet
        pathProblem = "Choose how to handle the customer.";
    } else if (path !== "create-both" && !account) {
        // "existing company" paths (reuse-both or reuse-account) but no company clicked yet
        pathProblem = "Pick the company.";
    } else if (path === "reuse-both" && !contact) {
        // "existing person" path, company picked, but no person clicked yet
        pathProblem = "Pick the person.";
    } else {
        // everything the chosen path needs is there
        pathProblem = "";
    }

    // true = no problem at all -> the Qualify… button can be clicked
    const canQualify = nameProblem === "" && dateProblem === "" && pathProblem === "";

    ///////////////////






    // not ready yet -> show the 4-state box (Retry = ask again)
    if (status !== "ready") {
        return <StatusView status={status} message={message} onRetry={load} />;
    }

    // EXT10 worked (done is not null) -> draw the green box INSTEAD of the form, and stop here
    if (done) {
        return (
            <div className="qualify">
                {/* role="status" = the screen reader announces "Lead qualified" when it appears */}
                <section className="done" role="status">
                    {/* WasAlreadyQualified true = someone (or another tab) qualified this lead BEFORE
                        -> nothing new was created, the server gives back the EXISTING deal's IDs */}
                    <p><strong>{done.WasAlreadyQualified
                        ? "This lead was already qualified before ✓ Here is its existing deal."
                        : "Lead qualified ✓"}</strong></p>
                    {/* the IDs from EXT10, e.g. Deal: d4e1… */}
                    <dl>
                        {/* the new deal: its id + a link to open it in the CRM (new tab) */}
                        <div><dt>Deal</dt><dd>{done.OpportunityId}{" "}
                            <a href={recordLink("vn_opportunity", done.OpportunityId)} target="_blank" rel="noopener noreferrer">Open the deal</a>
                        </dd></div>
                        <div><dt>Company</dt><dd>{done.AccountId}</dd></div>
                        <div><dt>Person</dt><dd>{done.ContactId}</dd></div>
                        <div><dt>Reference</dt><dd>{done.CorrelationId}</dd></div>
                    </dl>
                    {/* back to an empty form with a fresh list */}
                    <button type="button" className="primary" onClick={startAgain}>Qualify another lead</button>
                </section>
            </div>
        );
    }

    // ready -> the dropdown
    return (
        <div className="qualify">
            <label className="field">Lead to qualify
                {/* value = what is picked now; onChange = the rep picked another one -> remember its id */}
                <select value={leadId} onChange={(e) => setLeadId(e.target.value)}>

                    <option value="">— Pick a lead —</option>
                    {/* one line per lead: "Wael Pharmacy - 2 PCs (Wael Pharmacy)"; value = its id */}
                    {
                        leads.map((lead) => (
                            <option key={String(lead.vn_leadid)} value={String(lead.vn_leadid)}>
                                {String(lead.vn_name)} ({String(lead.vn_companyname ?? "—")})
                            </option>
                        ))
                    }
                </select>
            </label>

            {/* a lead is picked but not read yet -> Loading / Denied / Error */}
            {leadId && !lead && leadStatus !== "ready" && <StatusView status={leadStatus} message={leadMessage} />}

            {/* the lead came -> the read-only summary card */}
            {lead && (<>
                <section className="summary" aria-label="Lead summary">
                    {/* the topic on top, e.g. "Wael Pharmacy - 2 PCs" */}
                    <h2>{String(lead.vn_name)}</h2>
                    {/* dl = a list of "name: value" pairs; dt = the name, dd = the value */}
                    <dl>
                        <div><dt>Company</dt><dd>{shown(lead, "vn_companyname")}</dd></div>
                        {/* first + last name, e.g. "Wael Taleb" ("?? ''" = empty instead of "undefined") */}
                        <div><dt>Person</dt><dd>{String(lead.vn_firstname ?? "")} {String(lead.vn_lastname ?? "")}</dd></div>
                        <div><dt>Email</dt><dd>{shown(lead, "vn_email")}</dd></div>
                        <div><dt>Phone</dt><dd>{shown(lead, "vn_phone")}</dd></div>
                        <div><dt>Need</dt><dd>{shown(lead, "vn_need")}</dd></div>
                        <div><dt>Budget</dt><dd>{shown(lead, "vn_budget")}</dd></div>
                        <div><dt>Rating</dt><dd>{shown(lead, "vn_rating")}</dd></div>
                        <div><dt>Source</dt><dd>{shown(lead, "vn_source")}</dd></div>
                        {/* the lead status, e.g. "Contacted" (statuscode 100000001 -> its label) */}
                        <div><dt>Status</dt><dd>{shown(lead, "statuscode")}</dd></div>
                    </dl>
                </section>


                {/* box 1: the deal name; aria-describedby = the screen reader also reads the red sentence */}
                <label className="field">Deal name
                    {/*
                        aria-invalid = tells the screen reader (for blind users) "this box is wrong"
                          nameProblem !== "" -> is there a red sentence?
                          name empty   -> nameProblem = "Give the deal a name." -> !== "" = true  -> "invalid"
                          name "Wael…" -> nameProblem = ""                      -> !== "" = false -> OK
                        aria-describedby = "name-problem" -> the screen reader also reads the text of the
                          element with id="name-problem" (the red span under the box)
                          -> it says: "Deal name, invalid, Give the deal a name."
                    */}
                    <input value={dealName} onChange={(e) => setDealName(e.target.value)}
                        aria-invalid={nameProblem !== ""} aria-describedby="name-problem" />
                    {/* the red sentence, only if there is a problem */}
                    <span id="name-problem" className="problem">{nameProblem}</span>
                </label>

                {/* box 2: the close date; min = the date picker greys out the days before today */}
                <label className="field">Expected close date

                    {/*
                        min = the first day the date picker lets you click
                        todayUtc() = "2026-12-24" -> 23 Dec and before are grey (can't click)
                        (the rep can still TYPE an old date -> dateProblem shows the red sentence)
                        aria-invalid / aria-describedby = same as the name box, with id="date-problem"
                    */}
                    <input type="date" value={closeDate} min={todayUtc()} onChange={(e) => setCloseDate(e.target.value)}
                        aria-invalid={dateProblem !== ""} aria-describedby="date-problem" />
                    <span id="date-problem" className="problem">{dateProblem}</span>
                </label>



                {/*////////////////////////////////////////////////////////*/}
                {/* the 3 paths; fieldset + legend = the screen reader says "Customer" before the 3 choices */}
                <fieldset className="paths">
                    <legend>Customer</legend>
                    {/* type="radio" + the same name="path" = only ONE of the 3 can be selected */}
                    {/* checked = is this the chosen one?; onChange = the rep clicked it -> remember it */}
                    <label className="choice">
                        <input type="radio" name="path" checked={path === "reuse-both"} onChange={() => setPath("reuse-both")} />
                        Existing company + existing person
                    </label>
                    <label className="choice">
                        <input type="radio" name="path" checked={path === "reuse-account"} onChange={() => setPath("reuse-account")} />
                        Existing company + new person (made from the lead)
                    </label>
                    <label className="choice">
                        <input type="radio" name="path" checked={path === "create-both"} onChange={() => setPath("create-both")} />
                        New company + new person (both made from the lead)
                    </label>
                </fieldset>

                {/* the company search: only for the 2 "existing company" paths */}
                {(path === "reuse-both" || path === "reuse-account") && (
                    <div className="picker">

                        {/* the search box, e.g. "flor" */}
                        <label className="field">Find the company
                            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. flor" />
                        </label>

                        {/* locked while searching */}
                        <button type="button" onClick={searchAccounts} disabled={searching}>
                            {searching ? "Searching…" : "Search"}
                        </button>

                        {/* the search failed -> the red sentence */}
                        {searchProblem && <p className="problem">{searchProblem}</p>}

                        {/* searched but nothing -> a grey hint */}
                        {accounts && accounts.length === 0 && <p className="muted">No company found. Try other letters.</p>}

                        {/* the results: one radio per company (name="account" = only one can be picked) */}
                        {accounts && accounts.length > 0 && (
                            <ul className="pick-list">
                                {
                                    accounts.map((a) => (
                                        <li key={String(a.accountid)}>
                                            <label className="choice">
                                                {/* checked = is THIS company the picked one? (compare the ids) */}
                                                <input type="radio" name="account"
                                                    checked={account?.accountid === a.accountid}
                                                    onChange={() => setAccount(a)} />
                                                {String(a.name)}
                                            </label>
                                        </li>
                                    ))
                                }
                            </ul>
                        )}
                    </div>
                )}

                {/*////////////////////////////////////////////*/}
                {/* the people of the picked company: only for "existing company + existing person" */}
                {path === "reuse-both" && account && (
                    <div className="field">People of {String(account.name)}

                        {/* reading failed -> red; still reading -> grey "Loading…"; none -> grey hint */}
                        {contactsProblem && <p className="problem">{contactsProblem}</p>}

                        {!contacts && !contactsProblem && <p className="muted">Loading…</p>}

                        {contacts && contacts.length === 0 && <p className="muted">This company has no active people. Choose "Existing company + new person".</p>}

                        {/* one radio per person, same as the companies (name="contact" = only one) */}
                        {contacts && contacts.length > 0 && (
                            <ul className="pick-list">
                                {contacts.map((c) => (
                                    <li key={String(c.contactid)}>
                                        <label className="choice">
                                            <input type="radio" name="contact"
                                                checked={contact?.contactid === c.contactid}
                                                onChange={() => setContact(c)} />
                                            {/* "Wael Haddad (wael@florist.lb)" */}
                                            {String(c.fullname)} ({String(c.emailaddress1 ?? "no email")})
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                {/* what is still missing in the customer part (red) */}
                {pathProblem && <p className="problem">{pathProblem}</p>}

                {/* closed -> the Qualify… button (locked while something is wrong) */}
                {!confirming && (
                    <button type="button" className="primary" disabled={!canQualify} onClick={() => setConfirming(true)}>
                        Qualify…
                    </button>
                )}

                {/* open -> the confirm box: say EXACTLY what will be created before anything is sent */}
                {confirming && (
                    <section className="confirm" aria-label="Confirm qualification">
                        <p><strong>This will create:</strong></p>
                        <ul>
                            {/* day() is not here, so we show the date as the rep picked it: 2027-01-15 */}
                            <li>New deal "{dealName.trim()}", closing {closeDate}</li>

                            {/* create-both -> a NEW company from the lead; else the picked one */}
                            <li>Company: {path === "create-both"
                                ? `NEW from the lead: ${String(lead.vn_companyname ?? "—")}`
                                : `existing "${String(account?.name)}"`}</li>

                            {/* reuse-both -> the picked person; else a NEW person from the lead */}
                            <li>Person: {path === "reuse-both"
                                ? `existing "${String(contact?.fullname)}"`
                                : `NEW from the lead: ${String(lead.vn_firstname ?? "")} ${String(lead.vn_lastname ?? "")}`}</li>
                        </ul>

                        {/* the server refused -> its sentence in red; role="alert" = the screen reader says it at once */}
                        {sendProblem && <p className="problem" role="alert">{sendProblem}</p>}

                        {/* only when the red sentence is a conflict; locked while sending */}
                        {isConflict && (
                            <button type="button" className="link" onClick={reloadLead} disabled={sending}>
                                Reload the lead (keep my inputs)
                            </button>
                        )}

                        {/* click -> qualify() calls EXT10
                            disabled={sending} = locked while waiting (no double submit)
                            sending true -> "Qualifying…", false -> "Yes, qualify" */}
                        <button type="button" className="primary" onClick={qualify} disabled={sending}>
                            {sending ? "Qualifying…" : "Yes, qualify"}
                        </button>

                        {/* Back = close the box, nothing is sent, all inputs stay (also locked while sending) */}
                        <button type="button" className="link" onClick={() => setConfirming(false)} disabled={sending}>Back</button>
                    </section>
                )}
            </>)}
        </div>
    );
}