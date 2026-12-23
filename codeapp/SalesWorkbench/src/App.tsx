// ===== App.tsx: the Sales Rep Workbench (PDF 8.5, CA01/CA02) =====
// 2 screens only: Today (what to do now) and Qualify (turn a lead into a deal)
// Wael opens the app -> he sees who he is signed in as, and lands on Today

// useState = a value React REMEMBERS; useEffect = code that runs when the app opens
import { useEffect, useState } from "react";
// our state box (Loading / Empty / Denied / Error)
import { StatusView } from "./components/StatusView";
// "type Status" = only the type of the 4 words
import type { Status } from "./components/StatusView";
// who is signed in + how to turn an error into "denied" or "error"
import { getSignedInUser, statusOf, type SignedInUser } from "./session";
// the Today screen (4 lists of the signed-in rep)
import { TodayScreen } from "./today/TodayScreen";
// the styles of the app
import "./App.css";

// the 2 tabs: only these 2 words are allowed
type Tab = "today" | "qualify";

// the main component: React draws it inside <div id="root"> (see main.tsx)
function App() {
    // which tab is open now; it starts on "today"
    // tab = the value now; setTab = change it AND redraw the screen
    // "<Tab>" = the value must be "today" or "qualify"
    const [tab, setTab] = useState<Tab>("today");

    // the signed-in user: null (nobody yet) until Dataverse answers
    // "SignedInUser | null" = either a user object, or null
    const [user, setUser] = useState<SignedInUser | null>(null);

    // the state of the "who am I?" question: starts as "loading"
    const [userStatus, setUserStatus] = useState<Status>("loading");

    // useEffect(function, []) = run this ONCE when the app opens (like init in the PCF)
    // the "[]" at the end = "only once" (no value to watch for changes)
    useEffect(() => {
        // ask Dataverse who is signed in (session.ts)
        getSignedInUser()
            // it worked: keep the user -> React redraws the header with his name
            .then((u) => setUser(u))
            // it failed: show "denied" (no rights) or "error" (anything else)
            .catch((e) => setUserStatus(statusOf(e)));
    }, []);

    // what the app draws
    return (
        // the whole page
        <div className="app">
            {/* 1. header: app name + who is signed in */}
            <header className="app-header">
                <h1>Sales Rep Workbench</h1>
                {/* "user ? A : B" = if we have the user show A, else show B (short if / else) */}
                {/* A: "Signed in: Rep A1 (Sales A)"   B: the state box (Loading, Denied or Error) */}
                {user
                    ? <span className="who">Signed in: {user.name} ({user.businessUnit})</span>
                    : <StatusView status={userStatus} />}
            </header>

            {/* 2. the 2 tabs */}
            {/* role="tablist" / role="tab" / aria-selected: a screen reader says "Today, tab 1 of 2, selected" */}
            <nav className="tabs" role="tablist">
                {/* click -> setTab("today") -> tab changes -> React redraws */}
                <button role="tab" aria-selected={tab === "today"} onClick={() => setTab("today")}>
                    Today
                </button>
                {/* click -> setTab("qualify") */}
                <button role="tab" aria-selected={tab === "qualify"} onClick={() => setTab("qualify")}>
                    Qualify
                </button>
            </nav>

            {/* 3. the open tab: for now a "Loading" box; parts 4 and 5 put the real screens here */}
            <main className="screen" role="tabpanel">
                {/* Today: only once we KNOW who is signed in (the lists are filtered by his id) */}
                {/* user not confirmed yet -> the same state box as the header (Loading / Denied / Error) */}
                {tab === "today" && (user ? <TodayScreen user={user} /> : <StatusView status={userStatus} />)}
                {/* show this ONLY when the Qualify tab is open */}
                {tab === "qualify" && <StatusView status="loading" />}
            </main>
        </div>
    );
}

// main.tsx imports this App and puts it in the page
export default App;
