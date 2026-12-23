import { IInputs, IOutputs } from "./generated/ManifestTypes";
// IInputs  : the 6 properties of the manifest (lastProgressOn, expectedCloseDate, ...), what we READ
// IOutputs : what we could WRITE back to the form; here nothing (read-only panel, BRD 8.5)


// check: the status + every reason (when At Risk or Data unavailable)
interface Health {
    status: "Healthy" | "At Risk" | "Closed" | "Data unavailable";
    reasons: string[];
}



// the control; its name must be the same as constructor="DealHealthPanel" in the manifest
// implements StandardControl: TypeScript checks that the 4 functions below exist
export class DealHealthPanel implements ComponentFramework.StandardControl<IInputs, IOutputs> {

    // In typescript you can't create a variable and dont give him a value or put it in the constructor
    // so we add ! to tell her that we give him a value later in the init
    // statuscode (Status Reason) of the deal: 100000000 = Open (Won = 100000001, Lost = 100000002)
    // the form designer can't bind Status (statecode), so we read Status Reason
    private static readonly OPEN = 100000000;
    // BR30: no real progress for MORE than 14 days -> at risk
    private static readonly STALE_DAYS = 14;

    // the empty div the form gives us (from init)
    private container!: HTMLDivElement;
    // our panel inside that div: we draw the result here
    private panel!: HTMLDivElement;
    // the last values the form sent (the timer reuses them every minute)
    private context!: ComponentFramework.Context<IInputs>;
    // the 1-minute clock, kept so destroy can stop it
    private timer: number | undefined;


    // 1. runs when Power Apps creates the control (before init)
    //    empty: the real start is in init, where we get the form's values and box
    constructor() {
        // empty on purpose: the real start is in init
    }

    // 2. ONCE, when the deal form opens
    //    context             : the 6 deal fields (context.parameters.lastProgressOn ...) + helper tools
    //    notifyOutputChanged : a function to tell the form "I have a new value to save" (not used: we never write)
    //    state               : small data kept between openings for this user (not used)
    //    container           : the EMPTY div the form gives us; we draw the panel inside it

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        state: ComponentFramework.Dictionary,
        container: HTMLDivElement // container = el box fadi yalli 3atana yeh Power Apps bel form.
    ): void {
        // keep what the form gave us (render and the timer use them)
        this.context = context;
        this.container = container;

        // our panel inside the form's empty div
        this.panel = document.createElement("div");
        this.panel.className = "vn-health";
        // screen reader: reads the panel again when the result changes
        this.panel.setAttribute("role", "status");
        this.panel.setAttribute("aria-live", "polite");
        // <div class="vn-health" role="status" aria-live="polite"></div>
        // role="status"	"Hayda status: ma3lume mhemme 3an el wade3"
        // aria-live="polite"	"Iza tghayyar el text jowwa, 2ra el jdid… bas bi tahzib: stanna la tkhalles shu 3am te2ra"
        this.container.appendChild(this.panel); //container = el box fadi yalli 3atana yeh Power Apps bel form.

        // every 60 seconds: check again with the new time (BRD: at most once per minute)
        // Wael's form is open at 23:59 on 28 Dec; at 00:00 the follow-up date is past,
        // no field changed so updateView is not called: the timer catches it
        this.timer = window.setInterval(() => this.render(), 60 * 1000);

        // finaly:
        // <div class="vn-health" role="status" aria-live="polite">
        //     <!-- render() bi7ott hon: ⚠ At Risk, el asbab, el dates... (w bi3id kel da2i2a) -->
        // </div>
    }

    // 3. EVERY time one of the 6 fields changes (Wael changes the follow-up date and the form updates)
    //    context : the same bag as in init, with the NEW values
    public updateView(context: ComponentFramework.Context<IInputs>): void {
        // keep the NEW values (the timer will use them too)
        this.context = context;

        // check the rules again and draw the result
        this.render();
    }

    // 4. the form asks "do you have values to write back?"
    //    {} = nothing: the panel only reads (BRD 8.5: "getOutputs must not update a saved field")
    public getOutputs(): IOutputs { return {}; }

    // 5. when the form closes (or the control is removed)
    //    clean up what we started: here, stop the 1-minute timer
    public destroy(): void {
        // the form is closing: stop the 1-minute clock (BRD: release timers in destroy)
        // without this, the timer keeps running in the browser after the deal is closed
        if (this.timer !== undefined) { // 	Iza fi timer shaghal
            window.clearInterval(this.timer); // Wa22fo (3aks setInterval)
            this.timer = undefined; // Ma 3ad fi timer
        }

    }

        // BR30: decide the health of the deal from its fields
    // Wael Company deal, today 22 Dec: close 31 Jan, follow-up 28 Dec, last progress 20 Dec -> Healthy
    private evaluate(): Health {
        const fields = this.context.parameters; // take properties 

        // 1. a Won / Lost deal is history: no risk at all
        const state = fields.stateCode.raw;
        // fields.stateCode
        //  ├─ .raw         → 100000000               ← el ra2em (el value el ma7fuz bel database)
        //  ├─ .formatted   → "Open"                  ← el text (el label yalli bitla3 3al shashe)
        //  └─ .attributes.Options
        //         → [ {Value: 100000000, Label: "Open"},   ← kel el choices el mumkine
        //             {Value: 100000001, Label: "Won"},
        //             {Value: 100000002, Label: "Lost"} ]

        if (state !== null && state !== DealHealthPanel.OPEN)  // the constant in the begining of the class is Open = 100000000
        {
            return { status: "Closed", reasons: [] };// Object of type Health(Interface) we fill them and return them
        }

        // 2. a missing fact can hide a risk: never call it Healthy
        const last = fields.lastProgressOn.raw;
        const close = fields.expectedCloseDate.raw;
        const follow = fields.nextFollowupDate.raw;
        const missing: string[] = [];
        if (state === null) 
        { 
            missing.push("Status is not available"); 
        }
        if (!last)
        { 
            missing.push("Last Progress On is empty"); 
        }
        if (!close)
        { 
            missing.push("Expected Close Date is empty"); 
        }
        if (!follow)
        {
            missing.push("Next Follow-up Date is empty");
        }
        if (missing.length > 0 || !last || !close || !follow) // we recheck them here to tell typescript if these values are null we return
        {
            return { status: "Data unavailable", reasons: missing };
        }

        // 3. the 3 rules (each true rule adds its reason)
        const now = new Date(); // day with time
        // today as a calendar day in UTC ("before UTC Today")
        const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()); // get just the date 
        const reasons: string[] = [];

        // Wael: close 31 Jan -> OK; if it was 15 Dec -> "Expected close date 15 Dec 2026 is past"
        if (DealHealthPanel.dayOf(close) < today) 
        {
            reasons.push("Expected close date " + DealHealthPanel.show(close) + " is past");
        }

        // Wael: last progress (from 14 days?)
        // 20 Dec -> 2 days -> OK;
        // 1 Dec -> 21 days -> at risk
        // we get the time in seconds and get the diffrence and get how many days
        const daysSince = (now.getTime() - last.getTime()) / (24 * 60 * 60 * 1000);
        if (daysSince > DealHealthPanel.STALE_DAYS) // STALE_DAYS = 14
        { // Math.floor : remove the decimal part and get the correct number of days : 21,4 = > 21
            reasons.push("No progress for " + Math.floor(daysSince) + " days (since " + DealHealthPanel.show(last) + ")");
        }

        // Wael: follow-up 
        // 28 Dec -> OK;
        //  on 29 Dec -> "Next follow-up 28 Dec 2026 is past"
        if (DealHealthPanel.dayOf(follow) < today) 
        {
            reasons.push("Next follow-up " + DealHealthPanel.show(follow) + " is past");
        }

        // 4. no reason -> Healthy
        return reasons.length > 0
            ? { status: "At Risk", reasons: reasons }
            : { status: "Healthy", reasons: [] };
    }


        // draw the result in the panel
    // only textContent is used: a value from the deal never becomes HTML
    private render(): void {
        const health = this.evaluate();
        const fields = this.context.parameters;

//         ┌──────────────── El deal form (Power Apps) ────────────────┐
        // │                                                            │
        // │   ┌──────── container (div men Power Apps) ────────┐       │
        // │   │                                                │       │
        // │   │   ┌────── this.panel (div men 3enna) ──────┐   │       │
        // │   │   │  ⚠ At Risk                  ← div       │  │       │
        // │   │   │  • Next follow-up … past    ← ul/li     │  │       │
        // │   │   │  Last progress  20 Dec      ← dl        │  │       │
        // │   │   │  Checked at 19:40           ← div       │  │       │
        // │   │   └─────────────────────────────────────────┘  │       │
        // │   └────────────────────────────────────────────────┘       │
        // └────────────────────────────────────────────────────────────┘

        // keyboard users can reach the panel with Tab, then a screen reader reads it
        this.panel.tabIndex = 0; // 7ott el panel bel tarteeb taba3 el Tab, metel ay button" to see the div to not bypass it 
        // remove the old drawing before drawing again
        this.panel.replaceChildren();



        // 1. the status: a symbol AND a word (never color alone)
        // "At Risk" -> CSS class "vn-at-risk" (the color comes from the CSS file)
        const symbols = { "Healthy": "✓", "At Risk": "⚠", "Closed": "■", "Data unavailable": "?" };

        // status class create : // / /g, "-" : any space replace with - to not get two class because space between two word give two class (at risk -> at-risk)
        const statusName = health.status.toLowerCase().replace(/ /g, "-");
        const statusClass = "vn-status vn-" + statusName;

        // the whole card gets a colored left border by status: "At Risk" -> "vn-health vn-card-at-risk"
        this.panel.className = "vn-health vn-card-" + statusName;

        // the top line of the card: title + status on the left, "Checked at" on the right
        // <div class="vn-header"> <div class="vn-title">Deal health</div> <div class="vn-status ...">⚠ At Risk</div> <div class="vn-time">Checked at 15:44</div> </div>
        const header = this.add(this.panel, "div", "vn-header");
        this.add(header, "div", "vn-title", "Deal health");
        this.add(header, "div", statusClass, symbols[health.status] + " " + health.status);
        // when we checked (the timer redraws every minute)
        this.add(header, "div", "vn-time", "Checked at " + new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }));
        // example of what we get : <div class="vn-status vn-at-risk">⚠ At Risk</div>

        // 2. every reason (At Risk: why; Data unavailable: what is missing)
        if (health.reasons.length > 0) {
            const list = this.add(this.panel, "ul", "vn-reasons");// it know in order 1,2,3,4 
            for (const reason of health.reasons) {
                this.add(list, "li", "", reason);
            }
        }

        // example output
        // ⚠ At Risk
        // Next follow-up 15 Dec 2026 is past
        // Last progress
        //        20 Dec 2026, 18:29
        // Expected close
        //        31 Jan 2027
        // Next follow-up
        //        15 Dec 2026
        // Stage
        //        Qualify
        // Next step
        //        Send the price offer
        // Checked at 20:24

        // 3. the source values the decision used (BRD: visible source dates)
        const table = this.add(this.panel, "dl", "vn-facts");
        this.fact(table, "Last progress", fields.lastProgressOn.raw ? DealHealthPanel.showWithTime(fields.lastProgressOn.raw) : "—");
        this.fact(table, "Expected close", fields.expectedCloseDate.raw ? DealHealthPanel.show(fields.expectedCloseDate.raw) : "—");
        this.fact(table, "Next follow-up", fields.nextFollowupDate.raw ? DealHealthPanel.show(fields.nextFollowupDate.raw) : "—");
        this.fact(table, "Stage", fields.stage.formatted || "—");
        this.fact(table, "Next step", fields.nextStep.raw || "—");
    }

    // make one HTML element with a class and a text, and put it inside parent
    private add(parent: HTMLElement, tag: string, className: string, text?: string): HTMLElement {
        const element = document.createElement(tag);
        if (className) { element.className = className; }
        if (text !== undefined) { element.textContent = text; }
        parent.appendChild(element);
        return element;
    }

    // one line of the facts: "Expected close   31 Jan 2027"
    private fact(table: HTMLElement, label: string, value: string): void {
        // one small box per fact, so the boxes can sit side by side on a wide form
        // <div class="vn-fact"> <dt>Expected close</dt> <dd>Jan 31, 2027</dd> </div>
        const box = this.add(table, "div", "vn-fact");
        this.add(box, "dt", "", label);
        this.add(box, "dd", "", value);
    }

    // a date with its time, for Last progress: "20 Dec 2026, 18:29"
    private static showWithTime(date: Date): string {
        return date.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    }


    // a date-only field as a day number (the day you see on the form: 28 Dec, no time) // date with time to just date
    private static dayOf(date: Date): number 
    {
        return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    }

    // a date as text for the reasons: "28 Dec 2026"
    private static show(date: Date): string  // transform the utc date to string to display it
    {
        return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    }
}