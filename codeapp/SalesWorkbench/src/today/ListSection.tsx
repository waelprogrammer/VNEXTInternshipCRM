// ===== ListSection: ONE list on the Today screen, that loads and shows itself =====
// we use it 4 times (leads, tasks, calls, deals); only the title, the question and the row change
// Rep A1: <ListSection title="Due tasks" load={...dueTasks...} row={...} /> -> "Send the lab layout..."


//            ┌──────────── ListSection (the machine) ─────────────┐
//  title ──► │ does the 4 jobs by itself:                         │
//  load  ──► │   Loading… → asks the question → Empty / Denied /  │ ──► the finished list
//  row   ──► │   Error / the rows, each drawn with "row"          │     on the screen
//            └────────────────────────────────────────────────────┘


// ReactNode = "anything React can draw" (a <li>, a text...)
import { useEffect, useState, type ReactNode } from "react";
// the state box (Loading / Empty / Denied / Error) and its 4-word type
import { StatusView, type Status } from "../components/StatusView";
// "error -> denied or error"
import { statusOf } from "../session";
// one row = "name -> value"; one page = { rows, next bookmark }
import type { Page, Row } from "./todayData";

// the 3 things we give the box
interface Props {
    // the title shown on top, e.g. "Due tasks"
    title: string;
    // the question to ask: give it a bookmark (or nothing for page 1), it gives back, later, ONE page
    // e.g. (token) => dueTasks(user.id, token)
    load: (skipToken?: string) => Promise<Page>; // a function with an optional bookmark, that gives back later (Promise) one page { rows, next }
    // how ONE row looks: a function that receives one row and gives back what to draw (a <li>)
    row: (item: Row) => ReactNode; // a function that receives one row and gives back a drawing
    // │     │            └── 3. what it GIVES BACK: something React can draw (a <li>, a text…)
    // │     │ 
    // │     └────────────────── 2. what it RECEIVES: one parameter called item, of type Row (one lead/task/deal)
    // └──────────────────────── 1. the name of the prop: row
}

export function ListSection({ title, load, row }: Props) {
    // the state of the list: "loading" first; "ready" = we have rows
    const [status, setStatus] = useState<Status | "ready">("loading"); // start with "loading"	// which state: loading / empty / denied / error / ready
    // the rows Dataverse sent back
    const [rows, setRows] = useState<Row[]>([]); // rows from dataverse ( empty )
    // the server's sentence when something failed
    const [message, setMessage] = useState<string | undefined>(undefined); // the server's sentence if something fails start with undefined
    // the bookmark of the NEXT page; undefined = no more pages -> no "Load more" button
    const [next, setNext] = useState<string | undefined>(undefined);
    // true while the next page is on its way (the button shows "Loading…" and can't be clicked twice)
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        // ask the question we were given
        load()
            // worked: keep the rows; 0 rows -> "empty", else "ready"
            .then((page) => { // it worked. page = { rows of page 1, next bookmark }. Keep them,/// then 0 → "empty", otherwise "ready".
                setRows(page.rows);
                // keep the bookmark: a value = there is a page 2 -> show "Load more"
                setNext(page.next);
                setStatus(page.rows.length === 0 ? "empty" : "ready");
            })
            // failed: "denied" or "error" + the server's sentence
            .catch((e) => {
                setStatus(statusOf(e));
                setMessage(String(e?.message ?? e));
            });
    }, [load]);

    // Load more: ask the NEXT page with the bookmark, and ADD its rows under the ones already shown
    // Rep A1 with 120 tasks: click 1 -> rows 51-100, click 2 -> rows 101-120 (then no more button)
    function loadMore() {
        // no bookmark = no next page = nothing to do
        if (!next) { return; }
        // the button shows "Loading…" and is disabled (no double click)
        setLoadingMore(true);
        load(next)
            .then((page) => {
                // keep the old rows + the new ones: [50 old] + [50 new] = 100
                // "(old) => ..." = take the CURRENT rows and give back the new list (the safe way in React)
                setRows((old) => old.concat(page.rows));
                // the new bookmark (or undefined if that was the last page -> the button disappears)
                setNext(page.next);
            })
            // failed: show Denied or Error like the first load
            .catch((e) => {
                setStatus(statusOf(e));
                setMessage(String(e?.message ?? e));
            })
            // finished (worked or failed): the button is normal again
            .finally(() => setLoadingMore(false));
    }

    return (
        // aria-label = the title, so a screen reader says "Due tasks, region"
        <section className="section" aria-label={title}>
            {/* the title */}
            <h2>{title}</h2>

            {/* not ready -> the state box */}
            {status !== "ready" && <StatusView status={status} message={message} /> /* if not ready: ⏳ / 📭 / 🔒 / ⚠ */} 

            {/* ready -> the list: call "row" once for EACH item */}
            {
            status === "ready" && (
                <>
                    <ul className="rows">
                        {
                            rows.map(row)
                        }
                    </ul>
                    {/* "Load more" ONLY if Dataverse said there is a next page (next has a value) */}
                    {/* no total like "120 tasks" (PDF 8.5: no speculative global total), just the button */}
                    {next && (
                        <button className="more" onClick={loadMore} disabled={loadingMore}>
                            {loadingMore ? "Loading…" : "Load more"}
                        </button>
                    )}
                </>
            )
            }

        </section>
    );
}
