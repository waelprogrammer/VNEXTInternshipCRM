// ===== TodayScreen: "what do I do today?" (PDF 8.5, CA01) =====
// 4 lists of the signed-in rep, each one with its own state and "Load More":
//   1. due leads  2. due / overdue tasks  3. due / overdue calls  4. at-risk / closing deals
// Rep A1 opens Today -> Wael Florist (follow-up 20 Dec), "Send the lab layout" (overdue), Wael Hotel (closing)...

import { useCallback, useState, type ReactNode } from "react";
import { StatusView } from "../components/StatusView";
import type { SignedInUser } from "../session";
import { recordUrl } from "../links";
import { useList, type ListState } from "./useList";
import {
    dueLeads, dueTasks, dueCalls, riskyDeals, dealReasons, saveLeadPlan,
    label, lookupTable, todayUtc, type Row,
} from "./todayData";

// ===== one section: title + state box OR the rows + "Load More" =====
function Section({ title, list, children }: { title: string; list: ListState; children: (row: Row) => ReactNode }) {
    return (
        // aria-label: a screen reader announces "Due leads, region"
        <section className="section" aria-label={title}>
            <h2>{title}</h2>
            {/* not ready yet -> one of the 4 state boxes (Loading, Empty, Denied, Error + Retry) */}
            {list.status !== "ready" && (
                <StatusView status={list.status} message={list.message} onRetry={list.reload} />
            )}
            {/* ready -> the rows; "children(row)" = the section's owner decides how ONE row looks */}
            {list.status === "ready" && (
                <>
                    <ul className="rows">{list.rows.map(children)}</ul>
                    {/* another page on the server -> "Load More" (no fake global total, PDF 8.5) */}
                    {list.hasMore && (
                        <button className="more" onClick={list.loadMore} disabled={list.loadingMore}>
                            {list.loadingMore ? "Loading…" : "Load more"}
                        </button>
                    )}
                </>
            )}
        </section>
    );
}

// ===== a date for people: "2026-12-21T09:00:00Z" -> "21 Dec 2026" =====
function day(value: unknown): string {
    if (!value) { return "—"; }
    return new Date(String(value)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// true if a date is before today (to show "Overdue")
function isPast(value: unknown): boolean {
    return !!value && String(value).slice(0, 10) < todayUtc();
}

// ===== one lead row, with the small editor (Next Step + follow-up only) =====
function LeadRow({ lead, onSaved }: { lead: Row; onSaved: (changes: Row) => void }) {
    const [editing, setEditing] = useState(false);                         // is the editor open?
    const [step, setStep] = useState(String(lead.vn_nextstep ?? ""));      // the text in the Next Step box
    const [follow, setFollow] = useState(String(lead.vn_nextfollowupdate ?? "").slice(0, 10)); // the date box
    const [saving, setSaving] = useState(false);                           // true while the save is on its way
    const [problem, setProblem] = useState<string | undefined>(undefined); // the server's refusal (validation)

    // Save: send ONLY the 2 columns; the server (LeadLifecycle) decides if it is valid
    function save() {
        setSaving(true);                 // disable the button: no double save
        setProblem(undefined);
        saveLeadPlan(String(lead.vn_leadid), step, follow)
            .then(() => {
                onSaved({ vn_nextstep: step, vn_nextfollowupdate: follow });   // update the row on the screen
                setEditing(false);
            })
            // refused (e.g. "An open lead needs a next follow-up date.") -> show it, KEEP what he typed
            .catch((e) => setProblem(String(e?.message ?? e)))
            .finally(() => setSaving(false));
    }

    return (
        <li className="row">
            <div className="row-main">
                {/* the name opens the lead in the CRM, in a new tab */}
                <a href={recordUrl("vn_lead", String(lead.vn_leadid))} target="_blank" rel="noreferrer">
                    {String(lead.vn_name)}
                </a>
                <span className="muted">{String(lead.vn_companyname ?? "")} · {label(lead, "statuscode")}</span>
                <span className="muted">Next step: {String(lead.vn_nextstep ?? "—")}</span>
            </div>
            <div className="row-side">
                <span className={isPast(lead.vn_nextfollowupdate) ? "tag tag-late" : "tag"}>
                    {isPast(lead.vn_nextfollowupdate) ? "Overdue " : "Today "}{day(lead.vn_nextfollowupdate)}
                </span>
                {!editing && <button className="link" onClick={() => setEditing(true)}>Edit plan</button>}
            </div>

            {/* the small editor: 2 boxes + Save / Cancel */}
            {editing && (
                <div className="editor">
                    <label>Next step
                        <input value={step} onChange={(e) => setStep(e.target.value)} />
                    </label>
                    <label>Next follow-up
                        <input type="date" value={follow} onChange={(e) => setFollow(e.target.value)} />
                    </label>
                    <button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>
                    <button className="link" onClick={() => { setEditing(false); setProblem(undefined); }} disabled={saving}>Cancel</button>
                    {/* validation: the server's sentence, in its own box (not the same as "error") */}
                    {problem && <p className="validation" role="alert">{problem}</p>}
                </div>
            )}
        </li>
    );
}

// ===== one task or call row =====
function ActivityRow({ item, kind }: { item: Row; kind: "task" | "phonecall" }) {
    const regTable = lookupTable(item, "_regardingobjectid_value");   // "vn_opportunity" / "vn_lead"
    const regId = String(item._regardingobjectid_value ?? "");
    return (
        <li className="row">
            <div className="row-main">
                <a href={recordUrl(kind, String(item.activityid))} target="_blank" rel="noreferrer">
                    {String(item.subject)}
                </a>
                {/* the lead or deal it is about, also a link */}
                {regId && (
                    <a className="muted" href={recordUrl(regTable, regId)} target="_blank" rel="noreferrer">
                        {label(item, "_regardingobjectid_value")}
                    </a>
                )}
                {kind === "phonecall" && item.phonenumber ? <span className="muted">☎ {String(item.phonenumber)}</span> : null}
            </div>
            <div className="row-side">
                <span className={isPast(item.scheduledend) ? "tag tag-late" : "tag"}>
                    {isPast(item.scheduledend) ? "Overdue " : "Due "}{day(item.scheduledend)}
                </span>
                <span className="muted">{label(item, "prioritycode")}</span>
            </div>
        </li>
    );
}

// ===== one deal row with its risk reasons =====
function DealRow({ deal }: { deal: Row }) {
    return (
        <li className="row">
            <div className="row-main">
                <a href={recordUrl("vn_opportunity", String(deal.vn_opportunityid))} target="_blank" rel="noreferrer">
                    {String(deal.vn_name)}
                </a>
                <span className="muted">{label(deal, "vn_stage")} · {label(deal, "vn_total")} · Next step: {String(deal.vn_nextstep ?? "—")}</span>
                {/* the source reasons (PDF 8.5: "source risk reasons"), written, not only colored */}
                <ul className="reasons">
                    {dealReasons(deal).map((r) => <li key={r}>⚠ {r}</li>)}
                </ul>
            </div>
            <div className="row-side">
                <span className="tag">Close {day(deal.vn_expectedclosedate)}</span>
            </div>
        </li>
    );
}

// ===== the screen =====
export function TodayScreen({ user }: { user: SignedInUser }) {
    // the 4 questions, each bound to THIS user's id (the one Dataverse confirmed with eq-userid)
    // useCallback: the same function between redraws, so each list loads only once
    const leads = useList(useCallback((t?: string) => dueLeads(user.id, t), [user.id]));
    const tasks = useList(useCallback((t?: string) => dueTasks(user.id, t), [user.id]));
    const calls = useList(useCallback((t?: string) => dueCalls(user.id, t), [user.id]));
    const deals = useList(useCallback((t?: string) => riskyDeals(user.id, t), [user.id]));

    return (
        <div className="today">
            <Section title="Due leads" list={leads}>
                {(lead) => (
                    <LeadRow key={String(lead.vn_leadid)} lead={lead}
                        onSaved={(changes) => leads.replaceRow("vn_leadid", String(lead.vn_leadid), changes)} />
                )}
            </Section>
            <Section title="Due tasks" list={tasks}>
                {(t) => <ActivityRow key={String(t.activityid)} item={t} kind="task" />}
            </Section>
            <Section title="Due calls" list={calls}>
                {(c) => <ActivityRow key={String(c.activityid)} item={c} kind="phonecall" />}
            </Section>
            <Section title="Deals at risk or closing" list={deals}>
                {(d) => <DealRow key={String(d.vn_opportunityid)} deal={d} />}
            </Section>
        </div>
    );
}
