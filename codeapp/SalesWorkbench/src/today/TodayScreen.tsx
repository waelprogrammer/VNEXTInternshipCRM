// ===== TodayScreen.tsx: "what do I do today?" =====
// 4 lists of the signed-in rep: due leads, due tasks, due calls, deals at risk (each one = a ListSection)

// useCallback = keep the SAME function between redraws (so each list asks Dataverse only once, not forever)
import { useCallback } from "react";
// the signed-in user's type (id, name, business unit)
import type { SignedInUser } from "../session";

// the 4 questions, the deal reasons, and the Row type (one row = name -> value)
import { dueLeads, dueTasks, dueCalls, riskyDeals, dealReasons, type Row } from "./todayData";
// Piece 1 of 3c: the reusable list "machine" for the 3 new lists
import { ListSection } from "./ListSection";


// one lead row with the "Edit plan" button
import { LeadRow } from "./LeadRow";


// builds the CRM address of one record (table + id)
import { recordLink } from "../components/recordLink";



// helper

// a date for people: "2026-12-19T09:00:00Z" -> "19 Dec 2026"; empty -> "—"
function day(value: unknown): string {
    if (!value) { return "—"; }
    return new Date(String(value)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}


// {
//   subject: "Send the lab layout to Wael School",
//   _regardingobjectid_value: "af515f43-b7fe-…",                           // raw: a GUID
//   "_regardingobjectid_value@OData.Community.Display.V1.FormattedValue": "Wael School - computer lab"   // label
// }
// to get this :  "Wael School - computer lab"

// example: label(task, "phonenumber") // row is the task / the property and then i get the correct value
function label(row: Row, column: string): string {
    return String(row[column + "@OData.Community.Display.V1.FormattedValue"] ?? row[column] ?? "");
}



// the screen receives ONE prop: the user Dataverse confirmed (App.tsx gives it)
// "{ user }: { user: SignedInUser }" = take "user" out of the props, its type is SignedInUser
export function TodayScreen({ user }: { user: SignedInUser }) {
    // (the loading / rows / error memory of each list now lives INSIDE ListSection)



    // the 3 new questions, each bound to THIS user's id
    // useCallback + [user.id] = the SAME function between redraws -> ListSection asks only once
    // (token?: string) = the bookmark ListSection gives on "Load more"; empty = page 1
    // we PASS it to the question, else "Load more" would ask page 1 again (the same rows twice)
    const loadLeads = useCallback((token?: string) => dueLeads(user.id, token), [user.id]); // if the user change we call them another time
    const loadTasks = useCallback((token?: string) => dueTasks(user.id, token), [user.id]);
    const loadCalls = useCallback((token?: string) => dueCalls(user.id, token), [user.id]);
    const loadDeals = useCallback((token?: string) => riskyDeals(user.id, token), [user.id]);


    // what the screen draws
    return (
        <div className="today">

            {/* title = the text on top; load = the prepared question; row = how ONE lead looks */}
            {/* 1. due leads: each lead is a LeadRow (with the "Edit plan" button) */}
            <ListSection title="Due leads" load={loadLeads} row={(lead) => (
                // key = the lead id (React needs it); lead = the lead to show
                <LeadRow key={String(lead.vn_leadid)} lead={lead} />
            )} />


            {/* 2. due tasks: subject + the lead/deal it is about + due date + priority */}
            {/* title = the text on top; load = the prepared question; row = how ONE task looks */}
            <ListSection title="Due tasks" load={loadTasks} row={(task) => (

                <li className="row" key={String(task.activityid)}>
                    {/* the task subject is a link -> opens the task form ("task" = the native task table) */}
                    <a className="record" href={recordLink("task", String(task.activityid))} target="_blank" rel="noopener noreferrer">
                        <strong>{String(task.subject)}</strong>
                    </a>
                    {/* about what · due date · priority ("Wael School - computer lab · Due 19 Dec 2026 · High") */}
                    {
                        /*
                            label(task, "_regardingobjectid_value") = the NAME of the lead/deal, not its GUID
                            day() = "2026-12-19T09:00:00Z" -> "19 Dec 2026"
                            label(task, "prioritycode") = 2 -> "High" (the text, not the number)
                        */
                    }
                    <span className="muted">
                        {label(task, "_regardingobjectid_value")} · Due {day(task.scheduledend)} · {label(task, "prioritycode")}
                    </span>
                </li>
            )} />

            {/* 3. due calls: same as tasks + the phone number to call */}
            <ListSection title="Due calls" load={loadCalls} row={(call) => (
                <li className="row" key={String(call.activityid)}>
                    {/* the call subject is a link -> opens the phone call form ("phonecall" = the native call table) */}
                    <a className="record" href={recordLink("phonecall", String(call.activityid))} target="_blank" rel="noopener noreferrer">
                        <strong>{String(call.subject)}</strong>
                    </a>
                    <span className="muted">{label(call, "_regardingobjectid_value")} · ☎ {String(call.phonenumber ?? "—")} · Due {day(call.scheduledend)}</span>
                </li>
            )} />

            {/* 4. deals at risk or closing: name + stage · total + the reasons with ⚠ (never color alone) */}
            <ListSection title="Deals at risk or closing" load={loadDeals} row={(deal) => (
                <li className="row" key={String(deal.vn_opportunityid)}>
                    {/* the deal name is a link -> opens the deal form (with the Deal health panel + the bar) */}
                    <a className="record" href={recordLink("vn_opportunity", String(deal.vn_opportunityid))} target="_blank" rel="noopener noreferrer">
                        <strong>{String(deal.vn_name)}</strong>
                    </a>
                    <span className="muted">{label(deal, "vn_stage")} · {label(deal, "vn_total")} · Close {day(deal.vn_expectedclosedate)}</span>
                    {/* dealReasons (Part 3b) = "Expected close ... is past", "No progress for 24 days" */}
                    <ul className="reasons">
                        {
                            dealReasons(deal).map((r) => <li key={r}>⚠ {r}</li>)
                        }
                    </ul>
                </li>
            )} />
            {/* end of the 4 lists */}
        </div>
    );
}