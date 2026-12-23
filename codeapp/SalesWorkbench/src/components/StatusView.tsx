// ===== StatusView: ONE box that tells Wael the state of a list =====
// PDF 8.5 (Today): Empty, Loading, Access denied and Error must look DIFFERENT,
// so Wael knows if he has no work, if he must wait, ask the admin, or click Retry

// "export" = other files can use this type (App.tsx imports it)
// "type Status = ..." = a new type that can ONLY be one of these 4 words (like Health in the PCF)
export type Status = "loading" | "empty" | "denied" | "error";

// "interface Props" = the list of parameters the box receives (React calls them "props")
interface Props {
    // which of the 4 states to show, e.g. "empty"
    status: Status;
    // "?" = optional; the server's sentence, e.g. "Principal user is missing prvRead privilege (Ref: ...)"
    message?: string;
    // optional FUNCTION: what to run when Wael clicks Retry (only used in "error")
    // "() => void" = a function with no parameters that returns nothing
    onRetry?: () => void;
}

// a React COMPONENT = a function that RETURNS the HTML to draw
// "{ status, message, onRetry }: Props" = take the 3 props out of the object, with their types
// used like: <StatusView status="error" message="..." onRetry={load} />
export function StatusView({ status, message, onRetry }: Props) {
    // "return ( ... )" = the HTML this box draws (TSX: HTML written inside TypeScript)
    return (
        // the box; className = the CSS class ("status status-empty"...), like class= in HTML
        // role="status" + aria-live="polite": a screen reader reads the box when it changes (like the PCF)
        <div className={"status status-" + status} role="status" aria-live="polite">
            {/* "A && B" = if A is true, show B; else show nothing */}
            {/* Loading: we asked Dataverse and wait for the answer */}
            {status === "loading" && <p>⏳ Loading…</p>}
            {/* Empty: the call WORKED but returned 0 records (Wael has nothing due) */}
            {status === "empty" && <p>📭 Nothing due. You are up to date.</p>}
            {/* Denied: the server refused because of the security role (e.g. Rep B1 on a Sales A record) */}
            {status === "denied" && <p>🔒 Access denied. You don't have the rights to see this. Ask your administrator.</p>}
            {/* Error: anything else (network, timeout...): the data is safe, Wael can try again */}
            {status === "error" && (
                // "<> ... </>" = an empty wrapper to group several lines (adds no real HTML tag)
                <>
                    <p>⚠ Something failed. Your data is safe; try again.</p>
                    {/* the server's sentence with its (Ref: ...), only if we have one */}
                    {message && <p className="status-detail">{message}</p>}
                    {/* the Retry button, only if the screen gave us a function to run */}
                    {onRetry && <button onClick={onRetry}>Retry</button>}
                </>
            )}
        </div>
    );
}
