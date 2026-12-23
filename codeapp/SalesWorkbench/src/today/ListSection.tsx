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
// one row = "name -> value"
import type { Row } from "./todayData";

// the 3 things we give the box
interface Props {
    // the title shown on top, e.g. "Due tasks"
    title: string;
    // the question to ask: a function that gives back, later, a list of rows
    // e.g. () => dueTasks(user.id)
    load: () => Promise<Row[]>;
    // how ONE row looks: a function that receives one row and gives back what to draw (a <li>)
    row: (item: Row) => ReactNode;
}

export function ListSection({ title, load, row }: Props) {
    // the state of the list: "loading" first; "ready" = we have rows
    const [status, setStatus] = useState<Status | "ready">("loading");
    // the rows Dataverse sent back
    const [rows, setRows] = useState<Row[]>([]);
    // the server's sentence when something failed
    const [message, setMessage] = useState<string | undefined>(undefined);

    useEffect(() => {
        // ask the question we were given
        load()
            // worked: keep the rows; 0 rows -> "empty", else "ready"
            .then((items) => {
                setRows(items);
                setStatus(items.length === 0 ? "empty" : "ready");
            })
            // failed: "denied" or "error" + the server's sentence
            .catch((e) => {
                setStatus(statusOf(e));
                setMessage(String(e?.message ?? e));
            });
    }, [load]);

    return (
        // aria-label = the title, so a screen reader says "Due tasks, region"
        <section className="section" aria-label={title}>
            {/* the title */}
            <h2>{title}</h2>
            {/* not ready -> the state box */}
            {status !== "ready" && <StatusView status={status} message={message} />}
            {/* ready -> the list: call "row" once for EACH item */}
            {status === "ready" && <ul className="rows">{rows.map(row)}</ul>}
        </section>
    );
}
