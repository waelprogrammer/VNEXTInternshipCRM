using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Messages;   // UpdateRequest (save the lead only if nobody changed it)
using Microsoft.Xrm.Sdk.Query;
using System;

namespace VnextCrm.Plugins
{
    public class QualifyLead : PluginBase
    {
        public QualifyLead(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(QualifyLead))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;

            EntityReference leadRef = (EntityReference)context.InputParameters["Target"];

            IOrganizationService user = localPluginContext.PluginUserService;

            // user.... : because just what the user can see we dont put system just he can do qualify for his leads
            Entity lead = user.Retrieve("vn_lead", leadRef.Id, new ColumnSet(
                "statecode", "statuscode", "ownerid",
                "vn_lastname", "vn_firstname", "vn_companyname", "vn_email", "vn_phone",
                "vn_need", "vn_nextstep", "vn_nextfollowupdate", "vn_budget",
                "vn_account", "vn_contact", "vn_opportunity"));

            int status = lead.GetAttributeValue<OptionSetValue>("statuscode").Value;

            // already qualified: return the old result (Return Information to the button we can use these info for example with js of the button)
            if (status == 100000002)
            {
                context.OutputParameters["AccountId"] = lead.GetAttributeValue<EntityReference>("vn_account").Id;
                context.OutputParameters["ContactId"] = lead.GetAttributeValue<EntityReference>("vn_contact").Id;
                context.OutputParameters["OpportunityId"] = lead.GetAttributeValue<EntityReference>("vn_opportunity").Id;
                context.OutputParameters["WasAlreadyQualified"] = true;
                context.OutputParameters["CorrelationId"] = context.CorrelationId.ToString();
                return;
            }

            // ===== Stale check: did someone change the lead after Karim opened it? (first conversion only) =====
            // Wael: 10:00 Karim opens the lead (Need: 10 Keyboard)
            //       10:01 Rami changes it (Need: 20 Laptop)
            //       10:02 Karim clicks Qualify on his OLD screen -> refuse: he must see the new data first
            // it comes AFTER the "already qualified" answer above: a retry carries an old version and that is fine
            string expectedRowVersion = null;
            if (context.InputParameters.Contains("ExpectedRowVersion"))
            {
                expectedRowVersion = (string)context.InputParameters["ExpectedRowVersion"];
            }
            if (string.IsNullOrWhiteSpace(expectedRowVersion))
            {
                throw new InvalidPluginExecutionException("Reload the lead and try again.");
            }

            // the Web API sends it as W/"2825743": keep only the number
            expectedRowVersion = expectedRowVersion.Replace("W/", "").Trim('"');

            if (lead.RowVersion != expectedRowVersion)
            {
                throw new InvalidPluginExecutionException("This lead was changed by someone else. Reload it and try again.");
            }

            // only Contacted can be qualified
            if (status != 100000001)
            {
                throw new InvalidPluginExecutionException("Only a Contacted lead can be qualified.");
            }

            // the lead must be ready
            RequireText(lead, "vn_companyname", "Company name");
            RequireText(lead, "vn_lastname", "Last name");
            RequireText(lead, "vn_need", "Business need");
            RequireText(lead, "vn_nextstep", "Next step");

            if (string.IsNullOrWhiteSpace(lead.GetAttributeValue<string>("vn_email"))
                && string.IsNullOrWhiteSpace(lead.GetAttributeValue<string>("vn_phone")))
            {
                throw new InvalidPluginExecutionException("Email or phone is required to qualify the lead.");
            }

            // if the lead doesn't have a next follow-up date
            // we use contains because it is a date no need to check if it is null or empty so we can simply use contains
            if (!lead.Contains("vn_nextfollowupdate"))
            {
                throw new InvalidPluginExecutionException("Next follow-up date is required to qualify the lead.");
            }

            //Inputs from the Qualify dialog

            string opportunityName = (string)context.InputParameters["OpportunityName"];

            DateTime expectedClose = (DateTime)context.InputParameters["ExpectedCloseDate"];

            // existing account chosen by the rep (optional)
            // Guid.Empty = "no account chosen" -> we will create a new one
            Guid existingAccountId = Guid.Empty;
            if (context.InputParameters.Contains("ExistingAccountId"))
            {
                existingAccountId = (Guid)context.InputParameters["ExistingAccountId"];
            }

            // existing contact chosen by the rep (optional)
            Guid existingContactId = Guid.Empty;
            if (context.InputParameters.Contains("ExistingContactId"))
            {
                existingContactId = (Guid)context.InputParameters["ExistingContactId"];
            }

            // Check the inputs

            // the deal must have a name
            if (string.IsNullOrWhiteSpace(opportunityName))
            {
                throw new InvalidPluginExecutionException("Opportunity name is required.");
            }

            // close date cannot be before today (.Date = without the time)
            if (expectedClose.Date < DateTime.UtcNow.Date)
            {
                throw new InvalidPluginExecutionException("Expected close date cannot be in the past.");
            }

            // a contact without its account is not allowed
            // (Account + Contact, Account only, or nothing: only these 3 paths)
            // not allowed : Contact Only without its Account
            // so check account is empty? and we have contact so this is not allowed
            if (existingAccountId == Guid.Empty && existingContactId != Guid.Empty)
            {
                throw new InvalidPluginExecutionException("An existing contact needs its existing account.");
            }

            // owner of the lead: new records will belong to him (BR05)
            EntityReference leadOwner = lead.GetAttributeValue<EntityReference>("ownerid");

            // Account: reuse or create
            Guid accountId;
            bool isNewAccount = false; // we need it later (primary contact)

            if (existingAccountId != Guid.Empty)
            {
                // REUSE: Retrieve as the user -> fails if he cannot see this account
                Entity account = user.Retrieve("account", existingAccountId, new ColumnSet("statecode"));

                // must be Active (statecode 0)
                if (account.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
                {
                    throw new InvalidPluginExecutionException("The selected account is not active.");
                }

                accountId = existingAccountId;
            }
            else
            {
                // CREATE: new account from the lead company name
                Entity account = new Entity("account");
                account["name"] = lead.GetAttributeValue<string>("vn_companyname").Trim();
                account["ownerid"] = leadOwner;

                accountId = user.Create(account); // Create returns the new Id
                isNewAccount = true;
            }

            // ===== Contact: reuse or create =====
            Guid contactId;

            if (existingContactId != Guid.Empty)
            {
                // REUSE: i get the info of the contact that he choose it 
                Entity contact = user.Retrieve("contact", existingContactId,new ColumnSet("statecode", "parentcustomerid"));

                // this contact must be Active (statecode 0)
                if (contact.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
                {
                    throw new InvalidPluginExecutionException("The selected contact is not active.");
                }

                // this contact must belong to the selected account
                EntityReference contactCompany = contact.GetAttributeValue<EntityReference>("parentcustomerid");
                if (contactCompany == null || contactCompany.Id != accountId)
                {
                    throw new InvalidPluginExecutionException("The selected contact does not belong to the selected account.");
                }

                contactId = existingContactId;
            }
            else
            {
                // CREATE: new contact from the lead person data, under the account
                Entity contact = new Entity("contact");
                contact["firstname"] = lead.GetAttributeValue<string>("vn_firstname");
                contact["lastname"] = lead.GetAttributeValue<string>("vn_lastname").Trim();
                contact["emailaddress1"] = lead.GetAttributeValue<string>("vn_email");
                contact["telephone1"] = lead.GetAttributeValue<string>("vn_phone");
                contact["parentcustomerid"] = new EntityReference("account", accountId);
                contact["ownerid"] = leadOwner;

                contactId = user.Create(contact);
            }

            // ===== If we Create a New Account we add to it the Primary contact (the one that is already exist or created now)=====
            if (isNewAccount)
            {
                Entity accountUpdate = new Entity("account", accountId);
                accountUpdate["primarycontactid"] = new EntityReference("contact", contactId);// Assign the contact to the account
                user.Update(accountUpdate); // update the account that we create it now
            }

            // ===== Create the Opportunity =====
            DateTime now = DateTime.UtcNow;

            Entity opportunity = new Entity("vn_opportunity");

            // from the dialog
            opportunity["vn_name"] = opportunityName.Trim();
            // in C# always date have date + time not like databverse have just Date only
            // wich mean i retreive date only but he contain in C# time 00:00 so here we choose just the Date from the Date
            opportunity["vn_expectedclosedate"] = expectedClose.Date;

            // customer
            opportunity["vn_account"] = new EntityReference("account", accountId);
            opportunity["vn_primarycontact"] = new EntityReference("contact", contactId);

            // from the lead
            opportunity["vn_originatinglead"] = new EntityReference("vn_lead", lead.Id);
            opportunity["ownerid"] = leadOwner;
            opportunity["vn_need"] = lead.GetAttributeValue<string>("vn_need");
            opportunity["vn_budget"] = lead.GetAttributeValue<Money>("vn_budget");
            opportunity["vn_nextstep"] = lead.GetAttributeValue<string>("vn_nextstep");
            opportunity["vn_nextfollowupdate"] = lead.GetAttributeValue<DateTime>("vn_nextfollowupdate");

            // initial values set by the server (DM06)
            opportunity["vn_stage"] = new OptionSetValue(100000000); // Qualify
            opportunity["vn_probability"] = 10;// increment with the stage
            opportunity["vn_total"] = new Money(0); // no lines yet
            opportunity["vn_maxdiscount"] = 0m; // m : for decimal
            opportunity["vn_commandsequence"] = 0; // to not let two user conflict
            opportunity["vn_stageenteredon"] = now;
            opportunity["vn_lastprogresson"] = now;

            // Then create the Opportunity
            Guid opportunityId = user.Create(opportunity);

            // the sales bar (BPF) of the new deal, at Qualify, created NOW (same transaction)
            // without it the bar shows only after the first Advance (Wael Bookshop had no bar after Qualify)
            // made by the internal writer: the rep has no Create right on the bar table (only the server moves it)
            Guid writerUserId = TransitionOpportunity.GetWriterUserId(user);
            if (writerUserId == Guid.Empty)
            {
                throw new InvalidPluginExecutionException("The internal writer is not configured. Contact the administrator.");
            }
            IOrganizationService writer = localPluginContext.OrgSvcFactory.CreateOrganizationService(writerUserId);
            TransitionOpportunity.SyncBpf(writer, opportunityId, 100000000, 1); // 100000000 = Qualify, 1 = Active

            // DEMO ONLY: if vn_DemoFault = EXT10, fail here -> the account, contact and deal above are undone
            DemoFault.Check(user, "EXT10");


            // Close the lead as Qualified + links (BR06)

            Entity leadUpdate = new Entity("vn_lead", lead.Id); // Update the Lead that we work with it
            leadUpdate["statecode"] = new OptionSetValue(1); // Inactive = the lead is closed
            leadUpdate["statuscode"] = new OptionSetValue(100000002); // Qualified = why it is closed
            leadUpdate["vn_account"] = new EntityReference("account", accountId); // link to the account
            leadUpdate["vn_contact"] = new EntityReference("contact", contactId); // link to the contact
            leadUpdate["vn_opportunity"] = new EntityReference("vn_opportunity", opportunityId); // link to the new deal
            leadUpdate["vn_qualifiedon"] = now; // when it was qualified (UTC)

            // save only if the lead is STILL the version we read at the start
            // Wael: Karim and Rami click Qualify at the same second: both pass the check above,
            //       but only the first save works; the second fails and its whole transaction is undone
            //       (no second account, contact or deal)
            leadUpdate.RowVersion = lead.RowVersion;
            UpdateRequest closeLead = new UpdateRequest
            {
                Target = leadUpdate,
                ConcurrencyBehavior = ConcurrencyBehavior.IfRowVersionMatches
            };
            user.Execute(closeLead); // save only these fields, with the user rights

            // Answer to the button to let him do something with these information
            context.OutputParameters["AccountId"] = accountId; // return the account Id
            context.OutputParameters["ContactId"] = contactId; // return the contact Id
            context.OutputParameters["OpportunityId"] = opportunityId; // return the deal Id, the button can open it
            context.OutputParameters["WasAlreadyQualified"] = false; // false = a new deal was created now
            context.OutputParameters["CorrelationId"] = context.CorrelationId.ToString(); // tracking number for the logs
        }

        private static void RequireText(Entity lead, string column, string label)
        {
            if (string.IsNullOrWhiteSpace(lead.GetAttributeValue<string>(column)))
            {
                throw new InvalidPluginExecutionException(label + " is required to qualify the lead.");
            }
        }
    }
}