using Microsoft.Xrm.Sdk;
using System;

namespace VnextCrm.Plugins
{
    public class LeadLifecycle : PluginBase
    {

        // [image-comments/image-20261202-183852-lmkyy5.png]
        // Lead status reasons (statuscode)
        private const int New = 100000000;
        private const int Contacted = 100000001;
        private const int Qualified = 100000002;
        private const int Disqualified = 100000003;

        public LeadLifecycle(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(LeadLifecycle))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;

            Entity target = (Entity)context.InputParameters["Target"];
            if (target == null) { return; }

            Entity preImage = context.PreEntityImages.Contains("PreImage")
                ? context.PreEntityImages["PreImage"] : null;

            if (context.MessageName == "Create")
            {
                ValidateCreate(target);
            }
            else
            {
                ValidateUpdate(context, target, preImage);
            }
        }

        // ===== BR01: capture a new Lead =====
        private static void ValidateCreate(Entity target)
        {
            // a new Lead always starts as New
            OptionSetValue status = target.GetAttributeValue<OptionSetValue>("statuscode");
            if (status != null && status.Value != New)
            {
                throw new InvalidPluginExecutionException("A new lead must start as New.");
            }

            // who is the person
            if (string.IsNullOrWhiteSpace(target.GetAttributeValue<string>("vn_lastname")))
            {
                throw new InvalidPluginExecutionException("Last name is required.");
            }

            // how we reach the person: at least one
            if (string.IsNullOrWhiteSpace(target.GetAttributeValue<string>("vn_email"))
                && string.IsNullOrWhiteSpace(target.GetAttributeValue<string>("vn_phone")))
            {
                throw new InvalidPluginExecutionException("Enter an email or a phone for the lead.");
            }

            // when we follow up
            if (target.GetAttributeValue<DateTime?>("vn_nextfollowupdate") == null)
            {
                throw new InvalidPluginExecutionException("Next follow-up date is required.");
            }
        }

        // ===== Lead update: status rules =====
        private static void ValidateUpdate(IPluginExecutionContext context, Entity target, Entity preImage)
        {
            // status before the save (PreImage) and after the save (Target, or unchanged)
            int oldStatus = preImage.GetAttributeValue<OptionSetValue>("statuscode").Value;
            int newStatus = target.Contains("statuscode")
                ? target.GetAttributeValue<OptionSetValue>("statuscode").Value
                : oldStatus;

            // a closed Lead is history: no edit, no reopen (BR07)
            if (oldStatus == Qualified || oldStatus == Disqualified)
            {
                throw new InvalidPluginExecutionException("This lead is closed and cannot be changed.");
            }

            // he can do Qualified only through the Qualify button
            // so the idea that this run just when the user do save with status Qualified 
            // so this plugin get Depth = 1 so this is not alowed
            // we just let user who click the qualify button that run the QualifyLead plugin wich take depth = 1
            // so this plugin take depth = 2 wich let him update the lead with status Qualified
            if (newStatus == Qualified && context.Depth == 1)
            {
                throw new InvalidPluginExecutionException("Use the Qualify button to qualify a lead.");
            }

            // a contacted Lead cannot go back to New
            if (oldStatus == Contacted && newStatus == New)
            {
                throw new InvalidPluginExecutionException("A contacted lead cannot go back to New.");
            }

            // ===== BR02: Mark Contacted =====
            if (newStatus == Contacted && oldStatus == New)
            {
                if (string.IsNullOrWhiteSpace(FinalText(target, preImage, "vn_nextstep")))
                {
                    throw new InvalidPluginExecutionException("Enter the next step before marking the lead as contacted.");
                }

                if (FinalDate(target, preImage, "vn_nextfollowupdate") == null)
                {
                    throw new InvalidPluginExecutionException("Enter the next follow-up date before marking the lead as contacted.");
                }
            }

            // ===== BR07: Disqualify =====
            if (newStatus == Disqualified)
            {
                // why we stop
                OptionSetValue reason = FinalChoice(target, preImage, "vn_disqualificationreason");
                if (reason == null)
                {
                    throw new InvalidPluginExecutionException("Choose a disqualification reason.");
                }

                // explanation, saved without extra spaces
                string comments = FinalText(target, preImage, "vn_disqualificationcomments");
                if (string.IsNullOrWhiteSpace(comments))
                {
                    throw new InvalidPluginExecutionException("Enter disqualification comments.");
                }
                target["vn_disqualificationcomments"] = comments.Trim();

                // Duplicate needs the other lead, and not itself
                if (reason.Value == 100000003) // duplicateof
                {
                    EntityReference duplicateOf = FinalLookup(target, preImage, "vn_duplicateof");
                    if (duplicateOf == null)
                    {
                        throw new InvalidPluginExecutionException("Choose the lead this one is a duplicate of.");
                    }
                    if (duplicateOf.Id == target.Id)
                    {
                        throw new InvalidPluginExecutionException("A lead cannot be a duplicate of itself.");
                    }
                }

                // now we check the required field of a disqualified lead
                // now we fill the statecode with Indactive 
                // and set the disqualiedon time to now
                target["statecode"] = new OptionSetValue(1);       // Inactive
                target["vn_disqualifiedon"] = DateTime.UtcNow;     // server UTC time
            }

            // ===== BR01 / BR02: an open Lead keeps its basics =====
            if (newStatus == New || newStatus == Contacted)
            {
                if (target.Contains("vn_lastname")
                    && string.IsNullOrWhiteSpace(target.GetAttributeValue<string>("vn_lastname")))
                {
                    throw new InvalidPluginExecutionException("Last name is required.");
                }

                if (string.IsNullOrWhiteSpace(FinalText(target, preImage, "vn_email"))
                    && string.IsNullOrWhiteSpace(FinalText(target, preImage, "vn_phone")))
                {
                    throw new InvalidPluginExecutionException("Keep an email or a phone on an open lead.");
                }

                if (FinalDate(target, preImage, "vn_nextfollowupdate") == null)
                {
                    throw new InvalidPluginExecutionException("An open lead needs a next follow-up date.");
                }

                if (newStatus == Contacted
                    && string.IsNullOrWhiteSpace(FinalText(target, preImage, "vn_nextstep")))
                {
                    throw new InvalidPluginExecutionException("A contacted lead needs a next step.");
                }
            }
        }

        // value after the save: from Target if changed, else from PreImage
        private static string FinalText(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column)) { return target.GetAttributeValue<string>(column); }
            return preImage?.GetAttributeValue<string>(column);
        }

        private static DateTime? FinalDate(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column)) { return target.GetAttributeValue<DateTime?>(column); }
            return preImage?.GetAttributeValue<DateTime?>(column);
        }

        private static OptionSetValue FinalChoice(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column)) { return target.GetAttributeValue<OptionSetValue>(column); }
            return preImage?.GetAttributeValue<OptionSetValue>(column);
        }

        private static EntityReference FinalLookup(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column)) { return target.GetAttributeValue<EntityReference>(column); }
            return preImage?.GetAttributeValue<EntityReference>(column);
        }
    }
}