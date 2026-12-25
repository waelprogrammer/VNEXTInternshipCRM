// ===== session.ts: WHO is really signed in =====
// SR03: a name, email or GUID coming from the browser NEVER proves who you are,
// so we ASK DATAVERSE, and Dataverse decides from the real Microsoft sign-in
// Wael opens the app as Rep A1 -> Dataverse answers "Rep A1, Sales A"

// the generated service for the systemuser table (made by "pa app add data-source --table systemuser")
import { SystemusersService } from "./generated/services/SystemusersService";
// "import type" = we only need the TYPE Status
import type { Status } from "./components/StatusView";

// the ID of our fixed view "VN Signed-in User" in VNEXT-Development
// the view = systemuser WHERE systemuserid eq-userid ("the user who is calling right now")

// I want a specific user that is signed in i have a view that list all users and i use eq-userid to get the user that now logged in
// so i take the id of the view to call it 
const SIGNED_IN_VIEW = "17f5e81e-f8fe-f111-a2d0-6045bd0660c6";

// what the app keeps about the user (the shape of the object)
export interface SignedInUser {
    // his systemuserid (GUID), e.g. "3243b09b-..."
    id: string;
    // his full name, e.g. "Rep A1"
    name: string;
    // his business unit (team), e.g. "Sales A"
    businessUnit: string;
}

// ask Dataverse "who am I?"
// "async" = this function WAITS for the server without freezing the page
// "Promise<SignedInUser>" = it gives a SignedInUser LATER, when Dataverse answers
export async function getSignedInUser(): Promise<SignedInUser> {
    // run the fixed view as the signed-in user; "await" = wait here for the answer
    const result = await SystemusersService.getSavedQuery(SIGNED_IN_VIEW);

    // success = false -> the call failed (no rights, network...): stop and pass the server's error up
    // "throw" = stop this function with an error; the caller catches it (.catch in App.tsx)
    // "??" = if result.error is empty, use the second value instead
    if (!result.success) {
        throw result.error ?? new Error("Could not read the signed-in user.");
    }

    // Dataverse sends the team name under a special key that the generated type doesn't know,
    //  so this line tells TypeScript to treat the rows as simple key/value objects, so we're allowed to read that key.
    // From dataverse : 
    // result.data = [
    //   {
    //     systemuserid: "3243b09b-…",
    //     fullname: "Rep A1",
    //     _businessunitid_value: "d2182f93-…",                                     // the team's GUID
    //     "_businessunitid_value@OData.Community.Display.V1.FormattedValue": "Sales A"   // the team's NAME
    //   }
    // ]
    // the rows of the view, read as a list of simple objects (column name -> value)
    // "as unknown as ..." = TypeScript knows them as "Systemusers"; we tell it to treat them as plain objects
    // (needed to read the "...@FormattedValue" column, which is not in the generated type)
    // as unknown	"forget what type you think this is"
    // as Array<…>	"it's a list…"
    // Record<string, unknown>	"…of objects where any text key → any value", like a dictionary: "fullname" → "Rep A1"
    const rows = result.data as unknown as Array<Record<string, unknown>>;

    // eq-userid returns EXACTLY one row (you are one person);
    // 0 or 2 rows = we are not sure who he is -> stop (never guess an identity)
    // there is also another things can happen so we check it 
    if (rows.length !== 1) {
        throw new Error("Could not confirm who is signed in.");
    }

    // the only row = the signed-in user
    const user = rows[0];

    // build our small object from the row
    // String(...) = turn the value into text
    // "_businessunitid_value@...FormattedValue" = the business unit NAME ("Sales A"), not its GUID
    return {
        id: String(user.systemuserid),
        name: String(user.fullname),
        businessUnit: String(user["_businessunitid_value@OData.Community.Display.V1.FormattedValue"] ?? ""),
    };
}


// When a call fails, Dataverse sends back an error object. Two very different things can be behind it:
// What happened	Example	What Wael should do
// No rights	Rep B1 tries to read a Sales A record	nothing to retry; ask the admin → 🔒
// Something else	Wi-Fi dropped, timeout, server busy	try again → ⚠ + Retry
// So this function looks at the error and returns one word: "denied" or "error". StatusView then shows the right box.

// a failed call -> which box to show: "denied" (no rights) or "error" (anything else, with Retry)
// "unknown" = we don't know the error's type yet, so we check it carefully
export function statusOf(error: unknown): Status {
    // read the error as an object that MAY have a status number and a message
    // Two message
    // js
    // {
    //   status: 403,
    //   message: "Principal user (Id=17c3…) is missing prvReadvn_opportunity privilege …"
    // }

    // Wi-Fi dropped:

    // js
    // {
    //   message: "Failed to fetch"        // no status at all
    // }
    // The ? means "maybe it's not there", like the Wi-Fi error that has no status.
    const e = error as { status?: number; message?: string };

    // 403 = "Forbidden", or Dataverse's sentence "... is missing prvRead... privilege" -> access denied
    // "e?.status" = read status only if e exists (no crash if e is null)
    // /prv|privilege/i: a search pattern. | means OR, and i means ignore upper/lower case.
    // also Dataverse's other sentence: "user with id 17c3… does not have ReadAccess right(s) for record …"
    if (e?.status === 403 || /prv|privilege|does not have \w+ ?access right/i.test(e?.message ?? "")) {
        return "denied";
    }

    // anything else (network, timeout, server error) -> "error" with a Retry button
    return "error";
}
