using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using Microsoft.Xrm.Sdk.Messages;
using System.Linq;
using System;
using System.Globalization;

namespace VnextCrm.Plugins
{
    // EXT11: Advance / Won / Lost buttons on the Opportunity
    // the deal moves only through here, never by editing the stage by hand
    public class TransitionOpportunity : PluginBase
    {
        // deal stages (vn_stage)
        private const int Qualify = 100000000;
        private const int Develop = 100000001;
        private const int Propose = 100000002;
        private const int Close = 100000003;

        // closed status reasons (statuscode)
        private const int Won = 100000001;
        private const int Lost = 100000002;

        // approval policy - same values as the environment variables vn_ApprovalAmount / vn_ApprovalDiscount
        private const decimal ApprovalAmount = 50000m;
        private const decimal ApprovalDiscount = 10m;

        // vn_approvalrequest.vn_result
        private const int Approved = 100000001;

        // the internal writer (application user) that may move the BPF bar for the rep
        // its ID is in the environment variable vn_InternalWriterUserId (set per environment by the admin)
        // a Custom API has no step, so there is no "Unsecure Configuration" box for it
        private const string WriterVariable = "vn_InternalWriterUserId";

        // BPF "Opportunity Sales Process" and its stages (IDs created when the BPF was built in M2)
        private static readonly Guid BpfProcessId = new Guid("7abd63b9-42e8-f111-84e9-6045bd0660c6");
        private static readonly Guid QualifyStageId = new Guid("5a01a4a0-1ca1-4632-a9e6-76b8d63cfbda");
        private static readonly Guid DevelopStageId = new Guid("9f2f313c-c688-41bd-9790-f82b3fcb2b54");
        private static readonly Guid ProposeStageId = new Guid("3e3a0bec-01f8-4e4b-9ab3-09576810141f");
        private static readonly Guid CloseStageId = new Guid("b5b3bcc5-1c10-4cee-80d6-5bd838d12a72");

        // BPF instance status (statuscode)
        private const int BpfActive = 1;
        private const int BpfFinished = 2;
        private const int BpfAborted = 3;


        public TransitionOpportunity(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(TransitionOpportunity))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;
            IOrganizationService user = localPluginContext.PluginUserService;

            // safe failure if the internal writer is not configured (PDF SR03)
            Guid writerUserId = GetWriterUserId(user);
            if (writerUserId == Guid.Empty)
            {
                throw new InvalidPluginExecutionException("The internal writer is not configured. Contact the administrator.");
            }

            // a second connection: same plug-in, but acting as the internal writer (only for the BPF bar)
            IOrganizationService writer = localPluginContext.OrgSvcFactory.CreateOrganizationService(writerUserId);

            // ===== Inputs from the button =====
            EntityReference dealRef = (EntityReference)context.InputParameters["Target"];

            // one API for the 3 buttons: Advance, Won or Lost (the PDF asks one API, not 3)
            string command = (string)context.InputParameters["Command"];

            // the version of the deal the rep SAW when he opened it
            string expectedRowVersion = (string)context.InputParameters["ExpectedRowVersion"];

            // ===== Read the deal =====
            // only the columns the checks of Advance / Won / Lost need
            Entity deal = user.Retrieve("vn_opportunity", dealRef.Id, new ColumnSet(
                "statecode", "createdon", "vn_stage",
                "vn_need", "vn_decisionmaker", "vn_account", "vn_primarycontact", "vn_nextstep",
                "vn_proposalsummary", "vn_total", "vn_maxdiscount", "vn_expectedclosedate",
                "vn_currentapproval", "vn_commandsequence"));

            // ===== Checks for every command =====
            // the PDF has no Back / Skip, so anything else is refused
            if (command != "Advance" && command != "Won" && command != "Lost")
            {
                throw new InvalidPluginExecutionException("Command must be Advance, Won or Lost.");
            }

            // a Won / Lost deal is history: no more moves
            if (deal.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
            {
                throw new InvalidPluginExecutionException("This deal is closed and cannot be changed.");
            }

            // Deal "Cedar Logistics" (Rep A)  ·  Total = 70,000  ·  nuskha 1001

            // 10:00  Rep A fata7 el deal ➜ byshuf Total 70,000
            // 10:01  Manager A shal Line "10 laptops" ➜ Total = 5,000 ➜ nuskha 1002
            // 10:02  Rep A (3al shasha el 2adime) kabbas Won

            // Bala RowVersion:  deal ➜ Won, ClosedAmount = 5,000
            //                   Rep A fakkar enno ba3 b 70,000 ✗ (el report kello ghalat)

            // Ma3 RowVersion:   1002 ≠ 1001 ➜ ✗ "changed by someone else, reload"
            //                   Rep A byshuf Total 5,000, bi2arrer men jdid ✓

            // From where RowVersion comes :
            // Kel record bel Dataverse 3ando ra2em version (versionnumber) byekbar 
            // kel ma 7ada ysayyev el record. Lamma ta3mel Retrieve, Dataverse dayman 
            // byeb3at hal ra2em ma3 el record, shu ma kenet el columns li talabta. 
            // El SDK bi7otto automatic bi deal.RowVersion.
            // user.Retrieve("vn_opportunity", id, new ColumnSet("vn_stage", ...))
            //         │
            //         ▼
            // Entity deal
            //  ├── deal["vn_stage"]   ➜ li talabto bel ColumnSet
            //  ├── deal["vn_total"]   ➜ li talabto
            //  └── deal.RowVersion    ➜ "2649172"   ← byeje la wa7do ma3 kel Retrieve
            // and the expectedRowVersion that the js send it he get it by webapi to the dataverse so also it take 
            // a value for it like the retreive here
            if (deal.RowVersion != expectedRowVersion)
            {
                throw new InvalidPluginExecutionException("This deal was changed by someone else. Reload it and try again.");
            }


            // wich stage
            int stage = deal.GetAttributeValue<OptionSetValue>("vn_stage").Value;

            // here the sequence number is important 
            // because with rowversion we check the edit on just this deal 
            // but for example the creation of lines is diffrent than the deal 
            // so we need also to check the lines or anything not related from the deal 
            // so we use the sequence number to check also for conflict
            int sequence = deal.GetAttributeValue<int>("vn_commandsequence");

            // the current time is used for stageenteredon and lastprogresson
            DateTime now = DateTime.UtcNow;

            //                           Advance      Advance      Advance
            // Qualify  ──────────▶ Develop ──────▶ Propose ──────▶ Close
            //                                                         │
            //                                               ┌─────────┴─────────┐
            //                                             Won                  Lost
            //                                          (button Won)            (button Lost)
            // Advance
            if (command == "Advance")
            {
                // Close is the last stage: after it the deal can only be Won or Lost
                if (stage == Close)
                {
                    throw new InvalidPluginExecutionException("The deal is already at Close. Use Won or Lost.");
                }

                // the 4 stage values follow each other, so the next stage is always +1
                int nextStage = stage + 1;

                // TargetStage is optional; if the button sends it, it must be exactly the next one
                // this blocks a skip (Qualify -> Propose) or a going back (Propose -> Develop)

                // el rep yfakker 7alo rayi7 3a mahal, w el deal yrou7 3a mahal tene.

                // example:
                // Rep A fata7 el deal, shayfo bel Develop
                // Rep A2 (aw el manager) 3amal Advance ➜ sar Propose
                // Rep A (3al shashe el 2adime) bikabbes Advance, w fakir rayi7 3a Propose
                // Bala check: el deal byrou7 3a Close ✘ (mesh li baddo)
                // Ma3 TargetStage = Propose: el server bi2ul "la2, el jeye Close mesh Propose" ✘ refuse ✔
                if (context.InputParameters.Contains("TargetStage")
                    && (int)context.InputParameters["TargetStage"] != nextStage)
                {
                    throw new InvalidPluginExecutionException("A deal can only move to the next stage.");
                }

                // readiness (BR12): each stage needs everything of the stages before it + its own
                CheckReadyForDevelop(user, deal);
                if (nextStage >= Propose) { CheckReadyForPropose(user, deal, "To enter Propose"); }
                if (nextStage == Close) { CheckReadyForClose(deal); }

                // the server moves the deal, the user never writes these fields
                Entity update = new Entity("vn_opportunity", deal.Id);
                update["vn_stage"] = new OptionSetValue(nextStage);
                update["vn_probability"] = ProbabilityOf(nextStage);   // 30 / 60 / 90 (BR13)
                update["vn_stageenteredon"] = now;                     // when this stage started
                update["vn_lastprogresson"] = now;                     // real progress -> not stale anymore (V08)
                update["vn_commandsequence"] = sequence + 1;           // one more command done on this deal
                SaveDeal(user, update, expectedRowVersion);
                SyncBpf(writer, deal.Id, nextStage, BpfActive);     // move the bar to the new stage

                SetOutput(context, nextStage, 100000000, sequence + 1); // still Open
                return;
            }

            // ===== Won (BR20, BR22) =====
            if (command == "Won")
            {
                // the customer decides only at the end of the pipeline
                if (stage != Close)
                {
                    throw new InvalidPluginExecutionException("A deal can be Won only from the Close stage.");
                }

                // a won deal must still have a real priced offer (positive Total + positive line)
                CheckReadyForPropose(user, deal, "To win the deal");

                string comments = GetCloseComments(context);
                DateTime closeDate = GetCloseDate(context, deal, now);
                CheckApprovalForWon(user, deal);

                // close the deal: Inactive / Won, and freeze the sale amount
                Money total = deal.GetAttributeValue<Money>("vn_total");
                Entity update = new Entity("vn_opportunity", deal.Id);
                update["statecode"] = new OptionSetValue(1);            // 1 = Inactive (closed)
                update["statuscode"] = new OptionSetValue(Won);
                update["vn_probability"] = 100;
                update["vn_closedamount"] = new Money(total.Value);     // the amount we sold for
                update["vn_actualclosedate"] = closeDate;
                update["vn_closecomments"] = comments;
                update["vn_lastprogresson"] = now;
                update["vn_commandsequence"] = sequence + 1;
                SaveDeal(user, update, expectedRowVersion);
                SyncBpf(writer, deal.Id, stage, BpfFinished);       // close the bar: Finished

                // a note on the deal timeline, so everyone sees the result and the comment in the history
                // Wael Company 3: "Deal won: 3,585.00" / "Won on 23 Dec 2026 ... Comment: Wael confirmed the order"
                AddCloseNote(user, deal.Id,
                    "Deal won: " + total.Value.ToString("N2", CultureInfo.InvariantCulture),
                    "Won on " + closeDate.ToString("d MMM yyyy", CultureInfo.InvariantCulture) + " at the Close stage.\n" +
                    "Closed amount: " + total.Value.ToString("N2", CultureInfo.InvariantCulture) + "\n" +
                    "Comment: " + comments);

                SetOutput(context, stage, Won, sequence + 1);
                return;
            }

            // ===== Lost (BR23) =====
            // from ANY open stage: the customer can say no at any time
            if (command == "Lost")
            {
                // one of the 6 loss reasons: Price, Timing, Competitor, No Budget, No Decision, Other
                int lossReason = context.InputParameters.Contains("LossReason")
                    ? (int)context.InputParameters["LossReason"]
                    : 0;
                if (lossReason < 100000000 || lossReason > 100000005)
                {
                    throw new InvalidPluginExecutionException("Choose a valid loss reason.");
                }

                // reason of the close
                string comments = GetCloseComments(context);
                DateTime closeDate = GetCloseDate(context, deal, now);

                // close the deal: Inactive / Lost; no money was made, but the proposed Total stays for history
                Entity update = new Entity("vn_opportunity", deal.Id);
                update["statecode"] = new OptionSetValue(1); // 1 = Inactive (closed)
                update["statuscode"] = new OptionSetValue(Lost);
                update["vn_probability"] = 0;
                update["vn_closedamount"] = new Money(0);
                update["vn_lossreason"] = new OptionSetValue(lossReason);
                update["vn_actualclosedate"] = closeDate;
                update["vn_closecomments"] = comments;
                update["vn_commandsequence"] = sequence + 1;
                SaveDeal(user, update, expectedRowVersion);
                SyncBpf(writer, deal.Id, stage, BpfAborted);        // close the bar: Aborted

                // a note on the deal timeline: the reason and the comment stay visible in the history
                // Wael Restaurant: "Deal lost: Price" / "Lost on 23 Dec 2026 at the Qualify stage ... Comment: found a cheaper laptop"
                Money proposed = deal.GetAttributeValue<Money>("vn_total");
                AddCloseNote(user, deal.Id,
                    "Deal lost: " + LossReasonName(lossReason),
                    "Lost on " + closeDate.ToString("d MMM yyyy", CultureInfo.InvariantCulture) + " at the " + StageName(stage) + " stage.\n" +
                    "Proposed total: " + (proposed == null ? "0.00" : proposed.Value.ToString("N2", CultureInfo.InvariantCulture)) + "\n" +
                    "Reason: " + LossReasonName(lossReason) + "\n" +
                    "Comment: " + comments);

                SetOutput(context, stage, Lost, sequence + 1);
                return;
            }
        }

        // ===== Close entry on the timeline =====

        // one COMPLETED task linked to the deal: the deal timeline shows it with the rep's name
        // (the deal table has no Notes, and turning Notes on is permanent, so we use a task)
        // completed = ActivityGuard (PL03) refuses any edit, reopen or delete later: the history stays true
        // made as the rep (user), inside the same transaction: if the close fails, the task is undone too
        private static void AddCloseNote(IOrganizationService user, Guid dealId, string title, string text)
        {
            DateTime now = DateTime.UtcNow;
            Entity task = new Entity("task");
            task["regardingobjectid"] = new EntityReference("vn_opportunity", dealId);   // which deal
            task["subject"] = title;                                                   // the bold title on the timeline
            task["description"] = text;                                                // the lines under the title
            task["scheduledend"] = now;                                                // due = the moment of the close
            task["actualend"] = now;
            Guid taskId = user.Create(task);

            // mark it Completed (statecode 1 = Completed, statuscode 5 = Completed)
            Entity done = new Entity("task", taskId);
            done["statecode"] = new OptionSetValue(1);
            done["statuscode"] = new OptionSetValue(5);
            user.Update(done);
        }

        // stage number -> the word the rep sees on the bar
        private static string StageName(int stage)
        {
            switch (stage)
            {
                case 100000000: return "Qualify";
                case 100000001: return "Develop";
                case 100000002: return "Propose";
                case 100000003: return "Close";
                default: return "current";
            }
        }

        // loss reason number -> its label (same 6 values as the Loss Reason choice)
        private static string LossReasonName(int reason)
        {
            switch (reason)
            {
                case 100000000: return "Price";
                case 100000001: return "Timing";
                case 100000002: return "Competitor";
                case 100000003: return "No Budget";
                case 100000004: return "No Decision";
                default: return "Other";
            }
        }

        // ===== Readiness checks (BR12) =====

        // Develop: the rep knows WHO decides, WHAT they need and the NEXT step
        private static void CheckReadyForDevelop(IOrganizationService user, Entity deal)
        {
            // empty or only spaces = not filled
            if (string.IsNullOrWhiteSpace(deal.GetAttributeValue<string>("vn_need"))
                || string.IsNullOrWhiteSpace(deal.GetAttributeValue<string>("vn_decisionmaker"))
                || string.IsNullOrWhiteSpace(deal.GetAttributeValue<string>("vn_nextstep")))
            {
                throw new InvalidPluginExecutionException("To enter Develop, fill Need, Decision-Maker and Next Step.");
            }

            // we check now the contact info about this deal 
            EntityReference contactRef = deal.GetAttributeValue<EntityReference>("vn_primarycontact"); // get the contact
            EntityReference accountRef = deal.GetAttributeValue<EntityReference>("vn_account"); // get the account
            // now retreive information about this contact
            Entity contact = user.Retrieve("contact", contactRef.Id, new ColumnSet("statecode", "parentcustomerid"));
            // account of the contact
            EntityReference contactCompany = contact.GetAttributeValue<EntityReference>("parentcustomerid");

            // the deal is related to an account 
            // and also the contact in this deal is related to an account (parentcustomerid)
            // so bothe must be the same 
            // the contact must still be active AND still work for the deal's account
            if (contact.GetAttributeValue<OptionSetValue>("statecode").Value != 0
                || contactCompany == null || contactCompany.Id != accountRef.Id)
            {
                throw new InvalidPluginExecutionException("The Primary Contact must be active and belong to the deal's account.");
            }
        }
        // Propose: there is a real priced offer to send
        // goal = the start of the message: "To enter Propose" (Advance) or "To win the deal" (Won)
        private static void CheckReadyForPropose(IOrganizationService user, Entity deal, string goal)
        {
            // Total is money, so we read it as Money and check its Value
            Money total = deal.GetAttributeValue<Money>("vn_total");
            if (total == null || total.Value <= 0) // have .value because Money is a class
            {
                throw new InvalidPluginExecutionException(goal + ", the deal Total must be greater than zero.");
            }

            // look for ONE active line of this deal with a positive net amount
            // TopCount = 1: we only need to know it exists, not read all lines
            QueryExpression query = new QueryExpression("vn_opportunityline"); // table opportunityline
            query.ColumnSet = new ColumnSet("vn_opportunitylineid"); // the id column
            query.Criteria.AddCondition("vn_opportunity", ConditionOperator.Equal, deal.Id);// only lines of this deal
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0); // only active lines
            query.Criteria.AddCondition("vn_netamount", ConditionOperator.GreaterThan, 0m);
            query.TopCount = 1;

            if (user.RetrieveMultiple(query).Entities.Count == 0)
            {
                throw new InvalidPluginExecutionException(goal + ", add at least one product line with a positive amount.");
            }

            // the text of the offer
            if (string.IsNullOrWhiteSpace(deal.GetAttributeValue<string>("vn_proposalsummary")))
            {
                throw new InvalidPluginExecutionException(goal + ", fill the Proposal Summary.");
            }
        }
        // Close: we know when the customer will decide
        private static void CheckReadyForClose(Entity deal)
        {
            // Date only column -> DateTime? (? = can be empty)
            if (deal.GetAttributeValue<DateTime?>("vn_expectedclosedate") == null)
            {
                throw new InvalidPluginExecutionException("To enter Close, fill the Expected Close Date.");
            }
        }

        // ===== Probability from stage (BR13) =====
        // the server sets it, the rep never types it
        private static int ProbabilityOf(int stage)
        {
            if (stage == Develop) return 30;
            if (stage == Propose) return 60;
            if (stage == Close) return 90;
            return 10; // Qualify
        }

        // ===== Inputs of Won / Lost =====

        // comments are required to close: why we won or lost
        private static string GetCloseComments(IPluginExecutionContext context)
        {
            string comments = context.InputParameters.Contains("Comments")
                ? (string)context.InputParameters["Comments"]
                : null;

            if (string.IsNullOrWhiteSpace(comments))
            {
                throw new InvalidPluginExecutionException("Write a comment to close the deal.");
            }
            return comments.Trim();
        }

        // the real close day: not before the deal was created, not in the future
        private static DateTime GetCloseDate(IPluginExecutionContext context, Entity deal, DateTime now)
        {
            if (!context.InputParameters.Contains("ActualCloseDate"))
            {
                throw new InvalidPluginExecutionException("Choose the actual close date.");
            }

            // the close date that the deal be closed 
            DateTime closeDate = ((DateTime)context.InputParameters["ActualCloseDate"]).Date;
            // the day the deal was created 
            DateTime createdDay = deal.GetAttributeValue<DateTime>("createdon").Date;

            // choose the date and i compare it with the date of creation it must be greater 
            // than it and also before today yes
            if (closeDate < createdDay || closeDate > now.Date)
            {
                throw new InvalidPluginExecutionException("The close date must be between the deal creation date and today.");
            }
            return closeDate;
        }

        // ===== Approval for Won =====
        // big deal or big discount -> a manager must have approved the CURRENT request
        private static void CheckApprovalForWon(IOrganizationService user, Entity deal)
        {
            decimal total = deal.GetAttributeValue<Money>("vn_total").Value;
            decimal maxDiscount = deal.GetAttributeValue<decimal>("vn_maxdiscount");

            // if the deal need approval or not
            bool needsApproval = total >= ApprovalAmount || maxDiscount > ApprovalDiscount;
            if (!needsApproval)
            {
                return; // small deal: no approval needed
            }

            // the deal points to its current approval request (vn_currentapproval)
            EntityReference current = deal.GetAttributeValue<EntityReference>("vn_currentapproval");
            if (current == null)
            {
                throw new InvalidPluginExecutionException("This deal needs a manager approval before it can be Won.");
            }

            // get the information about this approval the result of it to check it
            Entity request = user.Retrieve("vn_approvalrequest", current.Id, new ColumnSet("vn_result"));
            OptionSetValue result = request.GetAttributeValue<OptionSetValue>("vn_result");
            if (result == null || result.Value != Approved)
            {
                throw new InvalidPluginExecutionException("The current approval request is not Approved yet.");
            }
        }

        // ===== Save with concurrency =====
        // the server checks the version AGAIN at save time:
        // if someone saved the deal between our check and this save -> Dataverse refuses it
        private static void SaveDeal(IOrganizationService user, Entity update, string expectedRowVersion)
        {
            update.RowVersion = expectedRowVersion;// the version the rep saw
            UpdateRequest request = new UpdateRequest
            {
                Target = update,  // what to save
                ConcurrencyBehavior = ConcurrencyBehavior.IfRowVersionMatches   // only if the version is still the same
            };
            user.Execute(request);

            // DEMO ONLY: if vn_DemoFault = EXT11, fail here -> the deal save above is undone, the bar is not moved
            DemoFault.Check(user, "EXT11");
        }

        // ===== Internal writer ID (environment variable) =====
        // current value first, else the default value; empty or not a GUID -> Guid.Empty
                // internal: EXT12 uses it too (same internal writer)
        internal static Guid GetWriterUserId(IOrganizationService user) // to internal to let another plugin use this to get the application user
        {
            QueryExpression query = new QueryExpression("environmentvariabledefinition");
            query.ColumnSet = new ColumnSet("defaultvalue");
            query.Criteria.AddCondition("schemaname", ConditionOperator.Equal, WriterVariable);
            LinkEntity value = query.AddLink("environmentvariablevalue", "environmentvariabledefinitionid",
                "environmentvariabledefinitionid", JoinOperator.LeftOuter);
            value.Columns = new ColumnSet("value");
            value.EntityAlias = "v";

            Entity definition = user.RetrieveMultiple(query).Entities.FirstOrDefault();
            if (definition == null)
            {
                return Guid.Empty;
            }

            AliasedValue current = definition.GetAttributeValue<AliasedValue>("v.value");
            string text = current != null ? (string)current.Value : definition.GetAttributeValue<string>("defaultvalue");

            Guid id;
            return Guid.TryParse(text, out id) ? id : Guid.Empty;
        }

        // ===== BPF sync =====
        // the bar on top of the form must show the same stage as vn_stage (no divergence)
        // internal: EXT10 (QualifyLead) uses it too, to create the bar at Qualify when the deal is born
        internal static void SyncBpf(IOrganizationService writer, Guid dealId, int stage, int bpfStatus)
        {
            // the stage the bar must show (the ID of that stage in the BPF)
            Guid activeStage;
            if (stage == Qualify) { activeStage = QualifyStageId; }
            else if (stage == Develop) { activeStage = DevelopStageId; }
            else if (stage == Propose) { activeStage = ProposeStageId; }
            else { activeStage = CloseStageId; }

            // path = every stage from Qualify up to the current one, separated by commas
            string path = QualifyStageId.ToString();
            if (stage >= Develop) { path = path + "," + DevelopStageId; }
            if (stage >= Propose) { path = path + "," + ProposeStageId; }
            if (stage >= Close) { path = path + "," + CloseStageId; }

            // get the record of this deal in the BPF table (vn_opportunitysalesprocess) if it exists
            QueryExpression query = new QueryExpression("vn_opportunitysalesprocess");
            query.ColumnSet = new ColumnSet("businessprocessflowinstanceid");
            query.Criteria.AddCondition("bpf_vn_opportunityid", ConditionOperator.Equal, dealId);
            query.TopCount = 1;
            Entity found = writer.RetrieveMultiple(query).Entities.FirstOrDefault();// FirstOrDefault: if no record found, return null instead of throwing an exception

            // create or update the record 
            Entity bar = new Entity("vn_opportunitysalesprocess");
            bar["activestageid"] = new EntityReference("processstage", activeStage);// wich stage we are fill it
            bar["traversedpath"] = path;// the path of this deal stage

            // if we dont find it we create it
            if (found == null)
            {
                bar["bpf_vn_opportunityid"] = new EntityReference("vn_opportunity", dealId);
                // processid howwe el lookup men el nuskha lal template(BPF). Ya3ne 2ul la el shrit: 
                // "enta nuskha men Opportunity Sales Process
                bar["processid"] = new EntityReference("workflow", BpfProcessId);
                bar.Id = writer.Create(bar);
            }
            else
            {
                bar.Id = found.Id;
                writer.Update(bar);
            }

            // Won -> Finished, Lost -> Aborted
            // Advance: the bar stays Active, so skip this
            if (bpfStatus != BpfActive)
            {
                // Empty record pointing to the same bar we created/updated above
                Entity close = new Entity("vn_opportunitysalesprocess", bar.Id);

                // 1 = Inactive: the deal is closed, so the bar must not look active
                close["statecode"] = new OptionSetValue(1);

                // 2 = Finished (Won), 3 = Aborted (Lost)
                close["statuscode"] = new OptionSetValue(bpfStatus);

                // Writer, because the rep has no write access on the bar table
                writer.Update(close);
            }
        }
        // ===== Answer to the button =====
        private static void SetOutput(IPluginExecutionContext context, int stage, int statusReason, int sequence)
        {
            context.OutputParameters["Stage"] = stage;
            context.OutputParameters["StatusReason"] = statusReason;     // Open / Won / Lost
            context.OutputParameters["CommandSequence"] = sequence;
            context.OutputParameters["CorrelationId"] = context.CorrelationId.ToString();  // to find this call in the logs
        }
    }
}
