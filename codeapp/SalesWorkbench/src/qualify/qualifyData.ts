// ===== qualifyData.ts: the questions the Qualify screen asks Dataverse =====

import { Vn_leadsService } from "../generated/services/Vn_leadsService";

// bring the generated services of the company (account) and person (contact) tables
import { AccountsService } from "../generated/services/AccountsService";
import { ContactsService } from "../generated/services/ContactsService";

// bring the generated service of EXT10 (made by "pa app add dataverse-api --api-name vn_QualifyLead")
import { Vn_QualifyLeadService } from "../generated/services/Vn_QualifyLeadService";

// bring the Row type from Today (one row = name -> value), we reuse it, no need to write it again
import type { Row } from "../today/todayData";


// ----- question 1: "which leads can I qualify?" -----
// gets: the signed-in user's id (from App.tsx)
// gives back: a list of rows, e.g. [{ vn_leadid: "8f1…", vn_name: "Wael Pharmacy - 2 PCs", vn_companyname: "Wael Pharmacy" }, …]
export async function myOpenLeads(userId: string): Promise<Row[]> {

    const result = await Vn_leadsService.getAll({
        //   statuscode eq 100000001 -> Contacted only: the server refuses New leads ("Only a Contacted lead can be qualified.")
        //   so we don't even show them -> Wael Pharmacy (Contacted) yes, Wael Bakery (New) no
        filter: `statecode eq 0 and statuscode eq 100000001 and _ownerid_value eq ${userId}`,
        orderBy: ["vn_name asc"],
        select: ["vn_leadid", "vn_name", "vn_companyname"],
        maxPageSize: 50,
    });

    if (!result.success) {
        throw result.error ?? new Error("Could not read your open leads.");
    }

    return result.data as unknown as Row[];
}


// ----- question 2: "give me everything about THIS lead" -----
export async function readLead(leadId: string): Promise<Row> {

    // get = read ONE row by its id (not a list)
    const result = await Vn_leadsService.get(leadId, {
        select: [
            "vn_leadid", "vn_name", "vn_companyname",           // the lead: id, topic, company
            "vn_firstname", "vn_lastname", "vn_email", "vn_phone", // the person
            "vn_need", "vn_budget", "vn_rating", "vn_source",      // the assessment (what he wants, how much, how hot)
            "statecode", "statuscode",                             // open or closed? (to catch "already qualified")
            "versionnumber",                                       // the version: 12345 (to catch "someone changed it")
        ],
    });

    if (!result.success) {
        throw result.error ?? new Error("Could not read this lead.");
    }

    return result.data as unknown as Row;
}



// ----- question 3: "which companies match what I typed?" -----
// gets: what the rep typed, e.g. "flor"
// gives back: e.g. [{ accountid: "a1…", name: "Wael Florist" }]
export async function findAccounts(text: string): Promise<Row[]> {

    // dataverse take the name like :
    // contains(name, 'flor')
                //    ↑    ↑
                // start   end
    // so if the name itself have ' we want to skip it so we replace this ' by two '' it be skipped
    const safe = text.replace(/'/g, "''");

    // we search here like it conatin so he can like write a part of the name of the account and get all accounts that are like this part
    const result = await AccountsService.getAll({
        filter: `statecode eq 0 and contains(name, '${safe}')`,
        orderBy: ["name asc"],
        select: ["accountid", "name"],
        maxPageSize: 20,
    });

    if (!result.success) {
        throw result.error ?? new Error("Could not search the companies.");
    }

    return result.data as unknown as Row[];
}


// ----- question 4: "who are the people of THIS company?" -----
// gets: the id of the company the rep picked, e.g. "a1…" (Wael Florist)
// gives back: e.g. [{ contactid: "c7…", fullname: "Wael Taleb", emailaddress1: "wael@florist.lb" }]
export async function contactsOf(accountId: string): Promise<Row[]> {

    const result = await ContactsService.getAll({
        filter: `statecode eq 0 and _parentcustomerid_value eq ${accountId}`, // their company is the one the rep picked
        orderBy: ["fullname asc"],
        select: ["contactid", "fullname", "emailaddress1"],
        maxPageSize: 50,
    });
    if (!result.success) {
        throw result.error ?? new Error("Could not read the people of this company.");
    }

    return result.data as unknown as Row[];
}







////////////////////////////////////////////////////////////////////

// what EXT10 gives back when it works
// e.g. { OpportunityId: "d4…", AccountId: "a1…", ContactId: "c7…", WasAlreadyQualified: false, CorrelationId: "9e2…" }
export interface QualifyResult {
    OpportunityId: string;        // the new deal
    AccountId: string;            // the company (new or reused)
    ContactId: string;            // the person (new or reused)
    WasAlreadyQualified: boolean; // true = this lead was ALREADY qualified before (used in 5f)
    CorrelationId: string;        // a reference to find this call in the logs
}

// ----- action: qualify the lead (EXT10, runs on the server as the signed-in rep) -----
// gets: the lead id, the deal name, the close date "2027-01-15", the lead version "12345",
//       and the 2 optional ids (undefined = NOT sent = "create a new one")
export async function qualifyLead( leadId: string, dealName: string, closeDate: string, version: string, accountId?: string, contactId?: string,): Promise<QualifyResult> {

    const result = await Vn_QualifyLeadService.vn_QualifyLead(
        leadId,                      // which lead (EXT10 works ON this lead)
        dealName,                    // OpportunityName: "Wael Pharmacy - 2 PCs"
        `${closeDate}T00:00:00Z`,    // ExpectedCloseDate: "2027-01-15" -> "2027-01-15T00:00:00Z" (the form the server wants)
        accountId,                   // ExistingAccountId: "a1…" or undefined (not sent)
        contactId,                   // ExistingContactId: "c7…" or undefined (not sent)
        version,                     // ExpectedRowVersion: "12345"
    );

    // the server said no (no rights, conflict, wrong person for this company…) -> pass its sentence to the screen
    if (!result.success) {
        throw result.error ?? new Error("Could not qualify the lead.");
    }

    return result.data as unknown as QualifyResult;
}

////////////////////////////////////////////////////////////////////
