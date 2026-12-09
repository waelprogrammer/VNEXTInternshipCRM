using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System;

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

        public TransitionOpportunity(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(TransitionOpportunity))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;
            IOrganizationService user = localPluginContext.PluginUserService;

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

            if (deal.RowVersion != expectedRowVersion)
            {
                throw new InvalidPluginExecutionException("This deal was changed by someone else. Reload it and try again.");
            }


            int stage = deal.GetAttributeValue<OptionSetValue>("vn_stage").Value;
            int sequence = deal.GetAttributeValue<int>("vn_commandsequence");
            DateTime now = DateTime.UtcNow;

            // ===== Advance (BR11, BR12, BR13) =====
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
                if (context.InputParameters.Contains("TargetStage")
                    && (int)context.InputParameters["TargetStage"] != nextStage)
                {
                    throw new InvalidPluginExecutionException("A deal can only move to the next stage.");
                }

                // readiness (BR12): each stage needs everything of the stages before it + its own
                CheckReadyForDevelop(user, deal);
                if (nextStage >= Propose) { CheckReadyForPropose(user, deal); }
                if (nextStage == Close) { CheckReadyForClose(deal); }

                // the server moves the deal, the user never writes these fields
                Entity update = new Entity("vn_opportunity", deal.Id);
                update["vn_stage"] = new OptionSetValue(nextStage);
                update["vn_probability"] = ProbabilityOf(nextStage);   // 30 / 60 / 90 (BR13)
                update["vn_stageenteredon"] = now;                     // when this stage started
                update["vn_lastprogresson"] = now;                     // real progress -> not stale anymore (V08)
                update["vn_commandsequence"] = sequence + 1;           // one more command done on this deal
                SaveDeal(user, update, expectedRowVersion);

                SetOutput(context, nextStage, 100000000, sequence + 1); // still Open
                return;
            }
        }
    }
}