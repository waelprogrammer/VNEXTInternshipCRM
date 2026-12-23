// ===== todayData.ts: the 4 questions the Today screen asks Dataverse (PDF 8.5, CA01) =====
// every question is filtered ON THE SERVER, as the signed-in rep (no "get everything then filter in the browser")
// every question returns at most 50 rows + a token for the next 50 ("Load More")

import { Vn_leadsService } from "../generated/services/Vn_leadsService";
import { TasksService } from "../generated/services/TasksService";
import { PhonecallsService } from "../generated/services/PhonecallsService";
import { Vn_opportunitiesService } from "../generated/services/Vn_opportunitiesService";

// one row from Dataverse = a bag of "column name -> value"
export type Row = Record<string, unknown>;

// one page of a list: the rows + the token to get the next page (empty = no more pages)
export interface Page {
    rows: Row[];
    next?: string;
}

// PDF 8.5: "server-filtered pages of at most 50"
export const PAGE_SIZE = 50;

// ===== dates (BRD: "UTC Today") =====

// today as a calendar day in UTC: "2026-12-23"
export function todayUtc(): string {
    return new Date().toISOString().slice(0, 10);
}

// a day N days from today in UTC: addDaysUtc(14) -> "2027-01-06"
export function addDaysUtc(days: number): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

// ===== small helpers to read a row =====

// the label Dataverse sends next to a value: "Develop" for vn_stage = 100000001, "Wael Hotel" for a lookup
export function label(row: Row, column: string): string {
    return String(row[column + "@OData.Community.Display.V1.FormattedValue"] ?? row[column] ?? "");
}

// the table name of a lookup (for the "open in the CRM" link): "vn_opportunity", "vn_lead"...
export function lookupTable(row: Row, column: string): string {
    return String(row[column + "@Microsoft.Dynamics.CRM.lookuplogicalname"] ?? "");
}

// ===== one generic "ask a page" function =====

// the 4 generated services all have the same getAll(options) shape; we pass the one we need
type GetAll = (options: {
    filter: string;
    orderBy: string[];
    select: string[];
    maxPageSize: number;
    skipToken?: string;
}) => Promise<{ success: boolean; data: unknown; error?: unknown; skipToken?: string }>;

// ask ONE page; if the server says no -> throw its error (the screen turns it into Denied / Error)
// a call that never answers -> after 20 seconds we stop waiting (PDF: show the transient failure, not "Loading" forever)
async function askPage(getAll: GetAll, filter: string, orderBy: string[], select: string[], skipToken?: string): Promise<Page> {
    const call = getAll({ filter, orderBy, select, maxPageSize: PAGE_SIZE, skipToken });
    const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Dataverse did not answer in 20 seconds.")), 20000));
    // whichever finishes first wins: the answer, or the 20-second alarm
    const result = await Promise.race([call, timeout]);
    if (!result.success) {
        throw result.error ?? new Error("Dataverse refused the request.");
    }
    return { rows: result.data as Row[], next: result.skipToken };
}

// ===== the 4 lists =====

// 1. due OPEN leads of this rep: follow-up today or before (V02 "My Leads Due"), oldest first
export function dueLeads(userId: string, skipToken?: string): Promise<Page> {
    return askPage(
        (o) => Vn_leadsService.getAll(o),
        `statecode eq 0 and _ownerid_value eq ${userId} and vn_nextfollowupdate le ${todayUtc()}`,
        ["vn_nextfollowupdate asc"],
        ["vn_leadid", "vn_name", "vn_companyname", "vn_nextstep", "vn_nextfollowupdate", "statuscode"],
        skipToken);
}

// 2. unfinished tasks of this rep due today or before (overdue first, then high priority first)
export function dueTasks(userId: string, skipToken?: string): Promise<Page> {
    return askPage(
        (o) => TasksService.getAll(o),
        `statecode eq 0 and _ownerid_value eq ${userId} and scheduledend le ${todayUtc()}T23:59:59Z`,
        ["scheduledend asc", "prioritycode desc"],
        ["activityid", "subject", "scheduledend", "prioritycode", "_regardingobjectid_value"],
        skipToken);
}

// 3. unfinished phone calls of this rep due today or before (same order as tasks)
export function dueCalls(userId: string, skipToken?: string): Promise<Page> {
    return askPage(
        (o) => PhonecallsService.getAll(o),
        `statecode eq 0 and _ownerid_value eq ${userId} and scheduledend le ${todayUtc()}T23:59:59Z`,
        ["scheduledend asc", "prioritycode desc"],
        ["activityid", "subject", "scheduledend", "prioritycode", "phonenumber", "_regardingobjectid_value"],
        skipToken);
}

// 4. OPEN deals of this rep that are at risk (BR30) or closing in the next 14 days
//    at risk = close date past, OR follow-up past, OR no progress for more than 14 days
export function riskyDeals(userId: string, skipToken?: string): Promise<Page> {
    const staleBefore = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    return askPage(
        (o) => Vn_opportunitiesService.getAll(o),
        `statecode eq 0 and _ownerid_value eq ${userId} and (vn_expectedclosedate le ${addDaysUtc(14)}` +
        ` or vn_nextfollowupdate lt ${todayUtc()} or vn_lastprogresson lt ${staleBefore})`,
        ["vn_expectedclosedate asc"],
        ["vn_opportunityid", "vn_name", "vn_total", "vn_stage", "vn_expectedclosedate",
            "vn_nextfollowupdate", "vn_lastprogresson", "vn_nextstep"],
        skipToken);
}

// the reasons a deal is in the list (same rules as the Deal Health panel, BR30)
// Wael Hotel: close 20 Jan -> "Closing on 2027-01-20"; follow-up 21 Dec -> "Follow-up 2026-12-21 is past"
export function dealReasons(deal: Row): string[] {
    const reasons: string[] = [];
    const today = todayUtc();
    const close = String(deal.vn_expectedclosedate ?? "");
    const follow = String(deal.vn_nextfollowupdate ?? "");
    const last = deal.vn_lastprogresson ? new Date(String(deal.vn_lastprogresson)) : null;
    if (close && close < today) { reasons.push("Expected close " + close + " is past"); }
    else if (close && close <= addDaysUtc(14)) { reasons.push("Closing on " + close); }
    if (follow && follow < today) { reasons.push("Follow-up " + follow + " is past"); }
    if (last) {
        const days = Math.floor((Date.now() - last.getTime()) / (24 * 60 * 60 * 1000));
        if (days > 14) { reasons.push("No progress for " + days + " days"); }
    }
    return reasons;
}

// narrow lead edit (PDF: "narrow authorized Lead Next Step/follow-up editing")
// only these 2 columns; the server (LeadLifecycle) still checks the rules
export async function saveLeadPlan(leadId: string, nextStep: string, followUp: string): Promise<void> {
    const result = await Vn_leadsService.update(leadId, { vn_nextstep: nextStep, vn_nextfollowupdate: followUp });
    if (!result.success) {
        throw result.error ?? new Error("The lead could not be saved.");
    }
}
