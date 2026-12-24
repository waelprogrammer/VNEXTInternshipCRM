// ===== todayData.ts: "which of MY leads must I call today?"

// bring the GENERATED service for the lead table (made by "pa app add data-source --table vn_lead")
// it has the ready functions getAll / get / update; we only use getAll here
import { Vn_leadsService } from "../generated/services/Vn_leadsService";



// bring the generated services of the task and phone call tables
import { TasksService } from "../generated/services/TasksService";
import { PhonecallsService } from "../generated/services/PhonecallsService";


// bring the generated service of the deal table
import { Vn_opportunitiesService } from "../generated/services/Vn_opportunitiesService";


////////////////////////////////

// From Dataverse
// {
//   vn_leadid: "4c7e1cdc-…",
//   vn_name: "Wael Florist - 1 laptop",
//   vn_companyname: "Wael Florist",
//   vn_nextfollowupdate: "2026-12-20"
// }

// Record<  string ,  unknown  >
        //   │          │
        //   │          └── the VALUE can be anything (text, number, date, empty…)
        //   └───────────── the NAME (the key) is always text: "vn_name", "vn_leadid"…

//////////////////////////////////

// one row from Dataverse = a bag of "column name -> value"
// example: { vn_name: "Wael Florist - 1 laptop", vn_nextfollowupdate: "2026-12-20", ... }
export type Row = Record<string, unknown>;



//////////////
// ONE page of a list = the rows of this page + the bookmark to get the next page
// Rep A1 with 120 tasks, 1st page: { rows: [50 tasks], next: "…page2…" }
//                         last page: { rows: [20 tasks], next: undefined }  -> no more pages
export interface Page {
    // the rows of THIS page (at most 50)
    rows: Row[];
    // the skipToken Dataverse gave: there IS a next page; undefined = this was the last page
    // "?" = it can be missing
    next?: string;
}
//////////////



// today as a calendar day in UTC (the PDF says "UTC Today"), e.g. "2026-12-23"
export function todayUtc(): string {
    // new Date()          -> now:                 23 Dec 2026, 21:50 Beirut
    // .toISOString()      -> the same moment in UTC as text: "2026-12-23T19:50:00.000Z"
    // .slice(0, 10)       -> keep only the first 10 letters: "2026-12-23" (the day, no hour)
    return new Date().toISOString().slice(0, 10);
}

// my OPEN leads with follow-up today or before, the oldest first
// userId = the ID of the signed-in rep (the one Dataverse confirmed in session.ts with eq-userid)
// skipToken? = the bookmark of the page to get; empty = the FIRST page
// Promise<Page> = it gives back, later, the rows + the next bookmark
export async function dueLeads(userId: string, skipToken?: string): Promise<Page> {

    const result = await Vn_leadsService.getAll({
        // WHICH leads (Dataverse filters them on the server, not the browser):
        //   statecode eq 0                      -> open (New or Contacted); Qualified/Disqualified are out
        //   _ownerid_value eq ${userId}         -> mine; ${userId} puts Rep A1's ID inside the text
        //   vn_nextfollowupdate le ${today}     -> follow-up today or before ("le" = less or equal)
        // Rep A1: Wael Florist (20 Dec) yes, Wael Pharmacy (28 Dec) no, Wael Garage (closed) no
        filter: `statecode eq 0 and _ownerid_value eq ${userId} and vn_nextfollowupdate le ${todayUtc()}`,
        // in WHICH ORDER: the oldest follow-up first (asc = small to big): Florist 20 -> Tailor 22 -> Butcher 23
        orderBy: ["vn_nextfollowupdate asc"],
        // WHICH COLUMNS: only the 5 the screen shows (less data = faster)
        select: ["vn_leadid", "vn_name", "vn_companyname", "vn_nextstep", "vn_nextfollowupdate"],
        // HOW MANY: at most 50 rows in one answer (PDF 8.5: "pages of at most 50")
        maxPageSize: 50,
        // which page: empty = page 1; the token Dataverse gave last time = the next page
        skipToken: skipToken,
    });

    // success = false -> Dataverse said no (no rights, network...)
    // "throw" = stop here and pass the error to the screen (the screen shows Denied or Error)
    // "??" = if result.error is empty, use our own sentence instead
    if (!result.success) {
        throw result.error ?? new Error("Could not read the due leads.");
    }

    // the rows of this page + Dataverse's bookmark for the next page (undefined = no more)
    return { rows: result.data as unknown as Row[], next: result.skipToken };
}








/////////////////////////////////////////////////////

// my UNFINISHED tasks due today or before
// Rep A1 -> "Send the lab layout to Wael School" (19 Dec), "Send the phone prices to Wael Bakery" (20 Dec)
// skipToken? = the bookmark of the page to get; empty = the FIRST page
export async function dueTasks(userId: string, skipToken?: string): Promise<Page> {
    // ask Dataverse ONE question and wait for the answer
    const result = await TasksService.getAll({
        // scheduledend le ${today}T23:59:59Z -> due before the end of today (a task has a date AND an hour)
        filter: `statecode eq 0 and _ownerid_value eq ${userId} and scheduledend le ${todayUtc()}T23:59:59Z`,
        // the oldest due date first; same date -> High before Normal ("desc" = big to small)
        orderBy: ["scheduledend asc", "prioritycode desc"],
        select: ["activityid", "subject", "scheduledend", "prioritycode", "_regardingobjectid_value"],
        maxPageSize: 50,
        // which page: empty = page 1; the token Dataverse gave last time = the next page
        skipToken: skipToken,
    });
    // refused or failed -> stop and pass the error to the screen (Denied or Error)
    if (!result.success) {
        throw result.error ?? new Error("Could not read the due tasks.");
    }
    // the rows of this page + Dataverse's bookmark for the next page (undefined = no more)
    return { rows: result.data as unknown as Row[], next: result.skipToken };
}

// my UNFINISHED phone calls due today or before (same rules as tasks + the phone number)
// Rep A1 -> "Call Wael Florist" (20 Dec, +961 70 100 007)
// skipToken? = the bookmark of the page to get; empty = the FIRST page
export async function dueCalls(userId: string, skipToken?: string): Promise<Page> {
    // the same question, on the phone call table
    const result = await PhonecallsService.getAll({
        // the same 3 conditions as dueTasks: open, mine, due before the end of today
        filter: `statecode eq 0 and _ownerid_value eq ${userId} and scheduledend le ${todayUtc()}T23:59:59Z`,
        // the same order as dueTasks
        orderBy: ["scheduledend asc", "prioritycode desc"],
        select: ["activityid", "subject", "scheduledend", "prioritycode", "phonenumber", "_regardingobjectid_value"],
        maxPageSize: 50,
        // which page: empty = page 1; the token Dataverse gave last time = the next page
        skipToken: skipToken,
    });
    if (!result.success) {
        throw result.error ?? new Error("Could not read the due calls.");
    }
    // the rows of this page + Dataverse's bookmark for the next page (undefined = no more)
    return { rows: result.data as unknown as Row[], next: result.skipToken };
}

/////////////////////////////////////////////////////////




/////////////////////////////////////////////


// a day N days from today, in UTC: addDaysUtc(14) on 23 Dec -> "2027-01-06"
export function addDaysUtc(days: number): string {
    // start from now
    const d = new Date();
    // move the day forward; setUTCDate handles the end of the month/year by itself (31 Dec + 1 -> 1 Jan)
    d.setUTCDate(d.getUTCDate() + days);
    // keep only "YYYY-MM-DD"
    return d.toISOString().slice(0, 10);
}

// my OPEN deals that are at risk (BR30) OR closing in the next 14 days
// skipToken? = the bookmark of the page to get; empty = the FIRST page
export async function riskyDeals(userId: string, skipToken?: string): Promise<Page> {
    // the moment "14 days ago" as full date + time text, e.g. "2026-12-09T20:31:00.000Z"
    // 14 * 24 * 60 * 60 * 1000 = 14 days in milliseconds; Date.now() - that = 14 days ago
    const staleBefore = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    // Date.now()  →  1798058220000
    // 2026-12-09T20:37:00.000Z

    // ask Dataverse ONE question and wait
    const result = await Vn_opportunitiesService.getAll({
        // open AND mine AND ( reason 1 OR reason 2 OR reason 3 )
        //   vn_expectedclosedate le +14 days -> close date past OR in the next 14 days
        //   vn_nextfollowupdate lt today     -> follow-up past ("lt" = strictly before)
        //   vn_lastprogresson lt staleBefore -> last real progress more than 14 days ago
        // the ( ) around the 3 "or" = ANY ONE reason is enough, but "open and mine" are ALWAYS needed
        filter: `statecode eq 0 and _ownerid_value eq ${userId} and (vn_expectedclosedate le ${addDaysUtc(14)} or vn_nextfollowupdate lt ${todayUtc()} or vn_lastprogresson lt ${staleBefore})`,
        // the deal that closes first, first
        orderBy: ["vn_expectedclosedate asc"],
        // what the screen shows (name, total, stage, next step) + the 3 dates we need for the reasons
        select: ["vn_opportunityid", "vn_name", "vn_total", "vn_stage", "vn_expectedclosedate",
            "vn_nextfollowupdate", "vn_lastprogresson", "vn_nextstep"],
        maxPageSize: 50,
        // which page: empty = page 1; the token Dataverse gave last time = the next page
        skipToken: skipToken,
    });
    if (!result.success) {
        throw result.error ?? new Error("Could not read the deals.");
    }
    // the rows of this page + Dataverse's bookmark for the next page (undefined = no more)
    return { rows: result.data as unknown as Row[], next: result.skipToken };
}





// WHY a deal is in the list, as sentences ("source risk reasons")
// SECURITY TEST: close 2026-12-12 -> ["Expected close 2026-12-12 is past"]
export function dealReasons(deal: Row): string[] {
    // the sentences we build, empty at first
    const reasons: string[] = [];
    // today "YYYY-MM-DD"
    const today = todayUtc();
    // the 2 date-only fields as text ("" if empty)
    // "YYYY-MM-DD" texts compare like dates: "2026-12-12" < "2026-12-23" is true
    const close = String(deal.vn_expectedclosedate ?? "");
    const follow = String(deal.vn_nextfollowupdate ?? "");

    // reason 1: close date past -> late; else close date in the next 14 days -> closing soon
    if (close && close < today) {
        reasons.push("Expected close " + close + " is past");
    } else if (close && close <= addDaysUtc(14)) {
        reasons.push("Closing on " + close);
    }

    // reason 2: follow-up past
    if (follow && follow < today) {
        reasons.push("Follow-up " + follow + " is past");
    }

    // reason 3: no progress for more than 14 days (same math as the PCF)
    if (deal.vn_lastprogresson) {
        // now - last progress, in milliseconds -> divide by one day in ms -> Math.floor = whole days (21.4 -> 21)
        const days = Math.floor((Date.now() - new Date(String(deal.vn_lastprogresson)).getTime()) / (24 * 60 * 60 * 1000));
        if (days > 14) {
            reasons.push("No progress for " + days + " days");
        }
    }

    // give back the list of sentences
    return reasons;
}
////////////////////////////////////////////////////////









// ===== save the "plan" of one lead =====
// the plan = 2 things only: the Next Step and the follow-up date
// example: Wael calls Wael Florist, then he writes:
//   Next Step = "Send the quote"
//   Follow-up = 28 Dec 2026
// and this function saves these 2 things in Dataverse

// leadId   = which lead we change (its id)
// nextStep = the new Next Step text, example "Send the quote"
// followUp = the new follow-up date, example "2026-12-28"
export async function saveLeadPlan(leadId: string, nextStep: string, followUp: string): Promise<void> {

    // update = change a lead that already exists
    // we send only the 2 fields; all the other fields of the lead stay as they are
    const result = await Vn_leadsService.update(leadId, {
        vn_nextstep: nextStep,           // the new Next Step
        vn_nextfollowupdate: followUp,   // the new follow-up date
    });

    // if Dataverse refused (example: the date is empty)
    // we stop and send its message to the screen, so Wael can read it
    if (!result.success) {
        throw result.error ?? new Error("The lead could not be saved.");
    }

    // if it worked we give back nothing (Promise<void> = "nothing to give back")
}