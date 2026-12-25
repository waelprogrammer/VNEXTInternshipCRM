// ===== LeadRow: one lead in the "Due leads" list, with the "Edit plan" button =====
// example: Wael Florist -> click "Edit plan" -> write "Send the quote" + 28 Dec -> Save

// useState = to remember things (is the editor open? what did Wael type?)
import { useState } from "react";
// the function from Part A that saves the 2 fields
import { saveLeadPlan, type Row } from "./todayData";

// builds the CRM address of one record (table + id)
import { recordLink } from "../components/recordLink";

// turn "2026-12-20" into "20 Dec 2026" (empty -> "—")
function day(value: string): string {
    if (!value) { return "—"; }
    return new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// lead = the lead to show (one row from Dataverse)
export function LeadRow({ lead }: { lead: Row }) {

    // the Next Step and follow-up we SHOW (they change after a good save)
    const [shownStep, setShownStep] = useState(String(lead.vn_nextstep ?? ""));
    const [shownFollow, setShownFollow] = useState(String(lead.vn_nextfollowupdate ?? "").slice(0, 10));

    // is the small editor open? (false = closed at the start)
    const [editing, setEditing] = useState(false);

    // what Wael is typing in the 2 boxes (starts with the current values)
    const [step, setStep] = useState(shownStep);
    const [follow, setFollow] = useState(shownFollow);

    // true while saving (so the Save button can't be clicked twice)
    const [saving, setSaving] = useState(false);

    // Dataverse's message if it refused (empty = no problem)
    const [problem, setProblem] = useState("");

    // [image-comments/image-20261224-200045-a9w8lw.png]    
    // when Wael clicks Save
    function save() {
        setSaving(true);     // lock the Save button
        setProblem("");      // clear the old red message

        saveLeadPlan(String(lead.vn_leadid), step, follow)
            // it worked: show the new values and close the editor
            .then(() => {
                setShownStep(step);
                setShownFollow(follow);
                setEditing(false);
            })
            // refused: show the red message; the boxes keep what Wael typed
            .catch((e) => setProblem(String(e?.message ?? e)))
            // in both cases: unlock the Save button
            .finally(() => setSaving(false));
    }

    // when Wael clicks Cancel: close the editor and forget what he typed
    function cancel() {
        setStep(shownStep);
        setFollow(shownFollow);
        setProblem("");
        setEditing(false);
    }

    return (
        <li className="row">
            {/* the lead name is a link -> opens the lead's CRM form
                href = the address; target="_blank" = in a NEW tab (the Workbench stays open)
                rel="noopener noreferrer" = the new tab can't touch this page (safety) */}
            <a className="record" href={recordLink("vn_lead", String(lead.vn_leadid))} target="_blank" rel="noopener noreferrer">
                <strong>{String(lead.vn_name)}</strong>
            </a>

            {/* company · next step · follow-up */}
            <span className="muted">
                {String(lead.vn_companyname ?? "—")} · Next step: {shownStep || "—"} · Follow-up: {day(shownFollow)}
            </span>

            {/* editor closed -> show the "Edit plan" button */}
            {!editing && <button className="link" onClick={() => setEditing(true)}>Edit plan</button>}

            {/* editor open -> 2 boxes + Save + Cancel */}
            {editing && (
                <div className="editor">
                    {/* box 1: Next Step (every key Wael types goes into "step") */}
                    <label>Next step
                        <input value={step} onChange={(e) => setStep(e.target.value)} />
                    </label>

                    {/* box 2: follow-up date (a date picker) */}
                    <label>Follow-up
                        <input type="date" value={follow} onChange={(e) => setFollow(e.target.value)} />
                    </label>

                    {/* Save: shows "Saving…" and is locked while saving */}
                    <button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</button>

                    {/* Cancel: close without saving */}
                    <button className="link" onClick={cancel} disabled={saving}>Cancel</button>

                    {/* the red message, only if Dataverse refused */}
                    {problem && <p className="problem">{problem}</p>}
                </div>
            )}
        </li>
    );
}