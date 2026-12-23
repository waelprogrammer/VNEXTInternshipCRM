// ===== useList: the memory of ONE list on the Today screen =====
// the same logic for the 4 lists: load the first 50, show the right state, "Load More" for the next 50
// Wael opens Today -> each list starts "loading", then shows its rows, or Empty / Denied / Error

import { useCallback, useEffect, useState } from "react";
import type { Status } from "../components/StatusView";
import { statusOf } from "../session";
import type { Page, Row } from "./todayData";

// what one list gives to the screen
export interface ListState {
    status: Status | "ready";   // "ready" = we have rows to show
    rows: Row[];                // the rows loaded so far (50, 100, ...)
    hasMore: boolean;           // true = the server has another page -> show "Load More"
    loadingMore: boolean;       // true = the next page is on its way (the button shows "Loading…")
    message?: string;           // the server's sentence when something failed
    reload: () => void;         // load the list again from the first page (Retry, or after a save)
    loadMore: () => void;       // add the next 50 rows
    replaceRow: (key: string, id: string, changes: Row) => void;   // update one row after a save
}

// "load" = the question to ask (e.g. (token) => dueLeads(user.id, token))
export function useList(load: (skipToken?: string) => Promise<Page>): ListState {
    const [status, setStatus] = useState<Status | "ready">("loading");
    const [rows, setRows] = useState<Row[]>([]);
    const [next, setNext] = useState<string | undefined>(undefined);
    const [loadingMore, setLoadingMore] = useState(false);
    const [message, setMessage] = useState<string | undefined>(undefined);

    // first page (when the screen opens, and on Retry)
    // useCallback = keep the SAME function between redraws (so useEffect below runs only once)
    const reload = useCallback(() => {
        setStatus("loading");
        setMessage(undefined);
        load()
            .then((page) => {
                setRows(page.rows);
                setNext(page.next);
                // 0 rows = the call WORKED but there is nothing due -> "Empty", not an error
                setStatus(page.rows.length === 0 ? "empty" : "ready");
            })
            .catch((e) => {
                setStatus(statusOf(e));                 // "denied" or "error"
                setMessage(String(e?.message ?? e));   // the server's sentence with its (Ref: ...)
            });
    }, [load]);

    // run the first page once when the list appears on the screen
    useEffect(() => { reload(); }, [reload]);

    // next 50 rows, added UNDER the ones already shown
    const loadMore = useCallback(() => {
        if (!next) { return; }
        setLoadingMore(true);
        load(next)
            .then((page) => {
                setRows((old) => old.concat(page.rows));   // keep the old rows + add the new ones
                setNext(page.next);
            })
            .catch((e) => {
                setStatus(statusOf(e));
                setMessage(String(e?.message ?? e));
            })
            .finally(() => setLoadingMore(false));
    }, [load, next]);

    // after a lead is saved: change that one row on the screen without reloading the whole list
    const replaceRow = useCallback((key: string, id: string, changes: Row) => {
        setRows((old) => old.map((r) => (r[key] === id ? { ...r, ...changes } : r)));
    }, []);

    return { status, rows, hasMore: !!next, loadingMore, message, reload, loadMore, replaceRow };
}
