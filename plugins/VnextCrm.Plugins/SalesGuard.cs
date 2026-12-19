using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System;

namespace VnextCrm.Plugins
{
    // PL02 SalesGuard: protects the sales data on EVERY write path (Web API, import, list edit, bulk)
    // a write is allowed only when it comes from inside our server APIs (EXT10 / EXT11 / EXT12)
    public class SalesGuard : PluginBase
    {
        // the server APIs that may write protected data (their Custom API unique names)
        private const string QualifyApi = "vn_QualifyLead";              // EXT10
        private const string TransitionApi = "vn_TransitionOpportunity"; // EXT11
        private const string EditLineApi = "vn_EditOpportunityLine";     // EXT12

                // deal columns only EXT11 (Advance / Won / Lost) may change
        private static readonly string[] TransitionFields = {
            "vn_stage", "vn_probability", "vn_stageenteredon", "vn_lastprogresson", "vn_commandsequence",
            "statecode", "statuscode", "vn_closedamount", "vn_actualclosedate", "vn_closecomments", "vn_lossreason" };

        // deal columns only EXT12 (Add / Remove line) may change
        private static readonly string[] EditLineFields = {
            "vn_total", "vn_maxdiscount", "vn_commandsequence", "vn_currentapproval" };

        // deal columns fixed at creation (EXT10): nobody changes them after
        private static readonly string[] FixedFields = {
            "vn_account", "vn_primarycontact", "vn_originatinglead", "ownerid", "transactioncurrencyid" };

                // Lead status reason Qualified (only the Qualify button)
        private const int LeadQualified = 100000002;

        // lead columns only EXT10 (Qualify) may set: the conversion links and the result dates
        private static readonly string[] LeadResultFields = {
            "vn_account", "vn_contact", "vn_opportunity", "vn_qualifiedon", "vn_disqualifiedon" };

                // BPF "Opportunity Sales Process": its first stage (same ID as in EXT11)
        private static readonly Guid QualifyStageId = new Guid("5a01a4a0-1ca1-4632-a9e6-76b8d63cfbda");

        // bar columns only EXT11 may change: the stage, the path and the status
        private static readonly string[] BarFields = {
            "activestageid", "traversedpath", "statecode", "statuscode" };

        public SalesGuard(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(SalesGuard))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;
            // the person who did the write (to read data with his rights)
            IOrganizationService user = localPluginContext.PluginUserService;

            // the FIRST call of the chain (Dataverse builds it, the caller cannot fake it)
            IPluginExecutionContext root = GetRoot(context);

            // which table and which operation (Create / Update / Delete / Assign)
            string table = context.PrimaryEntityName;
            string message = context.MessageName;

            // ===== Lines: only EXT12 =====
            if (table == "vn_opportunityline")
            {
                CheckLine(context, root, message, user);
            }

            // ----- part 2 (deal), part 3 (approval), part 4 (lead, BPF) come here -----
                        // ===== Deal =====
            if (table == "vn_opportunity")
            {
                CheckDeal(context, root, message, user);
            }

            // ----- part 3 (approval), part 4 (lead, BPF) come here -----
                        // ===== Approval requests =====
            if (table == "vn_approvalrequest")
            {
                CheckApproval(context, root, message);
            }

            // ----- part 4 (lead, BPF) comes here -----
                   // ===== Lead =====
            if (table == "vn_lead")
            {
                CheckLead(context, root, message, user);
            }

            // ----- part 4b (BPF) comes here -----
                        // ===== BPF bar of the deal =====
            if (table == "vn_opportunitysalesprocess")
            {
                CheckBar(context, root, message);
            }
        }

        // Walk up from this call to the first one
        // Wael, Add Keyboard:  vn_EditOpportunityLine (root)  ->  Create vn_opportunityline (here)
        // Karim, Web API:      Create vn_opportunityline (here = root, no parent)
        private static IPluginExecutionContext GetRoot(IPluginExecutionContext context) // simply from where this plugin come
        {
            IPluginExecutionContext root = context;
            // go up while there is a parent
            while (root.ParentContext != null)
            {
                root = root.ParentContext;
            }
            return root;
        }

        // Lines: Create and Delete only from EXT12, on the same deal; Update and Assign never
        private static void CheckLine(IPluginExecutionContext context, IPluginExecutionContext root, string message, IOrganizationService user)
        {
            // no line Edit (Remove then Add ye3ni 2eza badak t3adel 3laya btem7iya w bte3mel we7ed jdid) and lines are never reassigned
            if (message == "Update" || message == "Assign")
            {
                throw new InvalidPluginExecutionException("A line cannot be changed. Remove it and add a new one.");
            }

            // Create / Delete: the first call must be the EXT12 API (Add Line / Remove Line buttons)
            if (root.MessageName != EditLineApi)
            {
                throw new InvalidPluginExecutionException("Lines can only be added or removed with the Add Line and Remove Line buttons.");
            }

            ////////////////////////////////////////////////
            // and on the SAME deal the API was called on (root.PrimaryEntityId = the deal, Wael)
            Guid lineDealId;
            if (message == "Create")
            {
                // the new line is in Target: read its deal from it
                Entity line = (Entity)context.InputParameters["Target"];
                lineDealId = line.GetAttributeValue<EntityReference>("vn_opportunity").Id;
            }
            else
            {
                // Delete: Target is only an ID, so read the line's deal from the database
                EntityReference lineRef = (EntityReference)context.InputParameters["Target"];
                Entity line = user.Retrieve("vn_opportunityline", lineRef.Id, new ColumnSet("vn_opportunity"));
                lineDealId = line.GetAttributeValue<EntityReference>("vn_opportunity").Id;
            }

            if (lineDealId != root.PrimaryEntityId)
            {
                throw new InvalidPluginExecutionException("Lines can only be added or removed with the Add Line and Remove Line buttons.");
            }
            //////////////////////////////////////////////
        }

                // Deal: Create only from EXT10, never Delete / Assign, protected columns only from their EXT
        private void CheckDeal(IPluginExecutionContext context, IPluginExecutionContext root, string message, IOrganizationService user)
        {
            // a new deal comes only from Qualify (EXT10), never typed by hand or imported
            if (message == "Create")
            {
                if (root.MessageName != QualifyApi)
                {
                    throw new InvalidPluginExecutionException("A deal can only be created by qualifying a lead.");
                }
                return;
            }

            // no EXT deletes or reassigns a deal: always refused
            if (message == "Delete" || message == "Assign")
            {
                throw new InvalidPluginExecutionException("A deal cannot be deleted or reassigned.");
            }

            // ===== Update =====
            // the columns this write changes (Wael: Karim saved Need -> Target has only vn_need)
            Entity changes = (Entity)context.InputParameters["Target"];

            // 1. a closed deal (Won / Lost) is history: nothing changes any more
            Entity current = user.Retrieve("vn_opportunity", changes.Id, new ColumnSet("statecode"));
            if (current.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
            {
                throw new InvalidPluginExecutionException("This deal is closed and cannot be changed.");
            }

            // EXT11 3a WAEL  ➜  Update WAEL  ➜  PL02: WAEL == WAEL ✅
            // which EXT this write comes from, and whether it is on the same deal
            bool fromTransition = root.MessageName == TransitionApi && root.PrimaryEntityId == changes.Id;
            bool fromEditLine = root.MessageName == EditLineApi && root.PrimaryEntityId == changes.Id;

            // check every changed column
            foreach (string column in changes.Attributes.Keys) // all columns name in the target 
            {
                // 2. fixed at creation: customer, contact, lead, owner, currency
                // Array.IndexOf(lista, esm) = "wen hal esm bel lista?":
                // mawjud ➜ byrja3 el makan (0, 1, 2...)
                // mesh mawjud ➜ byrja3 -1
                // >= 0 = "mawjud bel lista"
                if (Array.IndexOf(FixedFields, column) >= 0)
                {
                    throw new InvalidPluginExecutionException("The customer, contact, lead, owner and currency of a deal cannot be changed.");
                }

                // 3. server columns: only the EXT they belong to
                bool isTransitionField = Array.IndexOf(TransitionFields, column) >= 0;
                bool isEditLineField = Array.IndexOf(EditLineFields, column) >= 0;

                // a server column, and neither of its EXTs is the root (Wael: Karim sets vn_total by hand)
                if ((isTransitionField || isEditLineField) // the column belongs to the server (EXT11 or EXT12), not a normal one like vn_need
                    && !(isTransitionField && fromTransition) // field transition and not come from the transition
                    && !(isEditLineField && fromEditLine)) // filed line and not from the editline
                {
                    throw new InvalidPluginExecutionException("This field is set by the server. Use the deal buttons.");
                }
            }
        }

                // Approval requests: protected; in M3 only EXT12 may mark one Superseded
        private static void CheckApproval(IPluginExecutionContext context, IPluginExecutionContext root, string message)
        {
            // only an Update can be allowed (no Create / Delete / Assign in M3)
            if (message == "Update" && root.MessageName == EditLineApi) // just from this place he can update and also he can update just one thing result
            {
                Entity changes = (Entity)context.InputParameters["Target"];

                // EXT12 may change ONE column: vn_result (Pending / Approved -> Superseded)
                foreach (string column in changes.Attributes.Keys)
                {
                    if (column != "vn_result")
                    {
                        throw new InvalidPluginExecutionException("Approval requests can only be changed by the server.");
                    }
                }
                return;
            }

            // everything else: Karim creates an Approved request, edits the result, deletes or reassigns one
            throw new InvalidPluginExecutionException("Approval requests can only be changed by the server.");
        }


                // Lead: the conversion result (Qualified, links, dates) comes only from EXT10,
        // and a closed lead (Qualified / Disqualified) cannot be deleted (it is history)
        // the rest of the lead rules are in LeadLifecycle (closed lead locked, disqualify reason...)
        private static void CheckLead(IPluginExecutionContext context, IPluginExecutionContext root,
            string message, IOrganizationService user)
        {
            // ===== Delete =====
            if (message == "Delete")
            {
                // Delete: Target is only an ID, so read the lead's status from the database
                EntityReference leadRef = (EntityReference)context.InputParameters["Target"];
                Entity lead = user.Retrieve("vn_lead", leadRef.Id, new ColumnSet("statecode"));

                // 0 = Open (can be deleted); anything else = Qualified / Disqualified (history)
                if (lead.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
                {
                    throw new InvalidPluginExecutionException("A qualified or disqualified lead cannot be deleted.");
                }
                return;
            }

            // only Create and Update carry columns (Assign: a manager may give an open lead to another rep)
            if (message != "Create" && message != "Update")
            {
                return;
            }

            // ===== Create / Update =====
            Entity changes = (Entity)context.InputParameters["Target"];

            // this write comes from the Qualify button, on this same lead
            bool fromQualify = root.MessageName == QualifyApi && root.PrimaryEntityId == changes.Id;

            // 1. Qualified only from the Qualify button (not saved by hand, imported or sent by Web API)
            OptionSetValue status = changes.GetAttributeValue<OptionSetValue>("statuscode");
            if (status != null && status.Value == LeadQualified && !fromQualify)
            {
                throw new InvalidPluginExecutionException("Use the Qualify button to qualify a lead.");
            }

            // 2. the links and the result dates: only EXT10
            foreach (string column in changes.Attributes.Keys)
            {
                if (Array.IndexOf(LeadResultFields, column) >= 0 && !fromQualify)
                {
                    throw new InvalidPluginExecutionException("The qualification result of a lead is set by the server.");
                }
            }
        }

                // BPF bar: only EXT11 moves it; Dataverse may still create it at Qualify when the form opens
        private static void CheckBar(IPluginExecutionContext context, IPluginExecutionContext root, string message)
        {
            // nobody deletes the bar of a deal
            if (message == "Delete")
            {
                throw new InvalidPluginExecutionException("The sales process of a deal cannot be deleted.");
            }

            // only Create and Update carry columns
            if (message != "Create" && message != "Update")
            {
                return;
            }

            // EXT11 (Advance / Won / Lost) may do everything on the bar
            if (root.MessageName == TransitionApi)
            {
                return;
            }

            Entity changes = (Entity)context.InputParameters["Target"];

            // Create from the form: allowed only at the first stage (Qualify)
            if (message == "Create")
            {
                EntityReference stage = changes.GetAttributeValue<EntityReference>("activestageid");
                if (stage != null && stage.Id != QualifyStageId)
                {
                    throw new InvalidPluginExecutionException("The sales process starts at Qualify. Use Advance to move the deal.");
                }
                return;
            }

            // Update: the stage, path and status move only with Advance / Won / Lost
            foreach (string column in changes.Attributes.Keys)
            {
                if (Array.IndexOf(BarFields, column) >= 0)
                {
                    throw new InvalidPluginExecutionException("Use Advance, Won or Lost to move the deal.");
                }
            }
        }
    }
}