using Microsoft.Xrm.Sdk; // SDK of DATAVERSE
using Microsoft.Xrm.Sdk.Query; // for QueryExpression and ConditionOperator
using System;

namespace VnextCrm.Plugins
{
    public class MasterDataValidation : PluginBase
    {
        public MasterDataValidation(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(MasterDataValidation)) // call the constructor of the base class and he take the typeof the class and we use it to track the plugin execution
        {
        }

        // This method is called when the plugin is executed.
        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            // have all information about the current operation
            // (table name, Create/Update, the Target record being saved, the PreImage, the user, the stage).
            var context = localPluginContext.PluginExecutionContext;

            // Entity 
            //             Table vn_product
            // ┌──────────────┬────────┬──────────┬────────────┐
            // │ vn_productid │ vn_sku │ vn_name  │vn_unitprice│
            // ├──────────────┼────────┼──────────┼────────────┤
            // │ 7a3f...      │ NB-001 │ Notebook │ 2.5000     │  ← hayda Entity wa7ad
            // └──────────────┴────────┴──────────┴────────────┘

            //             Entity Object in C#
            //  ├── LogicalName = "vn_product"     ← esm el table
            //  ├── Id          = 7a3f...          ← el ID
            //  └── Attributes  = {                ← el columns (dictionary)
            //         "vn_sku":       "NB-001",
            //         "vn_name":      "Notebook",
            //         "vn_unitprice": 2.5000
            //      }

            // Another thing : we get it with Delete and Assign
            // EntityReference
            //  ├── LogicalName = "vn_product"
            //  └── Id          = 7a3f...

            // So here we check if the input paramters contain Target
            if (!context.InputParameters.Contains("Target"))
            {
                return;
            }
            // put it in a variable target
            Entity target = (Entity)context.InputParameters["Target"];

            // On Update, Target has only the changed columns.
            // PreImage is the saved row before the change (configured at registration)
            // I tell dataverse to give me the preimage of the record before the user press save
            // so i can see what is the old value or anything that i need 
            // so here i check if the preimage is available in the context
            Entity preImage = context.PreEntityImages.Contains("PreImage")
                ? context.PreEntityImages["PreImage"]
                : null;
            
            // The plugin run on 3 tables 
            // so we need code for each table
                        // One plug-in for three tables: send each record to its own checks.
            switch (target.LogicalName)
            {
                case "vn_product":
                    ValidateProduct(localPluginContext, target, preImage);
                    break;
                case "contact":
                    ValidateContact(localPluginContext, target, preImage);
                    break;
                case "account":
                    ValidateAccount(localPluginContext, target, preImage);
                break;
            }

            




        }

                // ---------- Product (BR14) ----------
        private static void ValidateProduct(ILocalPluginContext localPluginContext, Entity target, Entity preImage)
        {
            // Rule 1: SKU is trimmed, uppercase and not empty.
            if (target.Contains("vn_sku"))
            {
                string sku = target.GetAttributeValue<string>("vn_sku");

                if (string.IsNullOrWhiteSpace(sku))
                {
                    throw new InvalidPluginExecutionException("The product SKU is required.");
                }

                // Store the clean value: "nb-001 " becomes "NB-001".
                target["vn_sku"] = sku.Trim().ToUpper();

                // Rule 3: an SKU that is used on deal lines cannot change.
                // preImage is null on Create, so this only runs on Update.
                if (preImage != null)
                {
                    string oldSku = preImage.GetAttributeValue<string>("vn_sku");
                    string newSku = (string)target["vn_sku"];

                    // call the function to check if the product is in use or not
                    if (oldSku != newSku && IsProductInUse(localPluginContext, target.Id))
                    {
                        throw new InvalidPluginExecutionException($"The SKU {oldSku} is used on opportunity lines and cannot be changed.");
                    }
                }
            }

            // Rule 2: Unit Price must be greater than zero.
            // New value if it is changing, otherwise the saved value (PreImage).

            Money price; // for Dataverse currency values

            if (target.Contains("vn_unitprice"))
            {
                // get the value
                price = target.GetAttributeValue<Money>("vn_unitprice");
                if (price == null || price.Value <= 0) // check it 
                {
                    throw new InvalidPluginExecutionException("The product Unit Price must be greater than zero.");
                }
            }

            
        }

                // True if at least one opportunity line uses this product.
        private static bool IsProductInUse(ILocalPluginContext localPluginContext, Guid productId)
        {
            // SYSTEM service: sees every line, not only the lines the user can read.
            // el "connection" ma3 el database taba3 Dataverse. Fi functions: Retrieve, RetrieveMultiple, Create, Update, Delete

            // localPluginContext.OrgSvcFactory.CreateOrganizationService(null);
            // ekhla2 connection b esm user mo3ayyan
            // null = SYSTEM (byshuf kel shi, bala security)
            IOrganizationService system = localPluginContext.OrgSvcFactory.CreateOrganizationService(null);

            QueryExpression query = new QueryExpression("vn_opportunityline");// create a query on this table 
            query.ColumnSet = new ColumnSet(false); // select wich columns , we dont need a data we just need to know if it exist or not
            query.TopCount = 1; // I just need to know if there is at least one record
            // query.Criteria : where of the query 
            // I check for the lookup of the product id if it is used here in the opportunityLine with any opportunity on it
            query.Criteria.AddCondition("vn_product", ConditionOperator.Equal, productId); // check if it is equal to the id that we test it

            // Retrieve Multiple Records :
            // EntityCollection   ← RetrieveMultiple(query)
            //  ├── Entities          ← ⭐ el LIST taba3 el records (List<Entity>)
            //  │     ├── Entity (Line L1)
            //  │     └── ...
            //  ├── MoreRecords       ← fi aktar men li rja3o? (paging)
            //  ├── PagingCookie      ← la tjib el safa7a el jeye
            //  └── TotalRecordCount  ← el 3add (iza tlobto)

            // I choose records Entities
            // .count : how many Entity in the list(Entities)
            return system.RetrieveMultiple(query).Entities.Count > 0;
        }


        // Contact
                // ---------- Contact (BR08, BR09) ----------
        private static void ValidateContact(ILocalPluginContext localPluginContext, Entity target, Entity preImage)
        {
            bool isCreate = localPluginContext.PluginExecutionContext.MessageName == "Create";

            // C1: Last Name is required (on Create, and when it is changed on Update).
            if (isCreate || target.Contains("lastname"))
            {
                string lastName = target.GetAttributeValue<string>("lastname");
                if (string.IsNullOrWhiteSpace(lastName))
                {
                    throw new InvalidPluginExecutionException("The contact Last Name is required.");
                }
            }

            // C2: on Create, the contact must belong to an Account (Company Name).
            if (isCreate)
            {
                // EntityReference have the table and the id
                EntityReference company = target.GetAttributeValue<EntityReference>("parentcustomerid");
                // create contact without the company that belong to it xxxxxxxxx
                // create contact with lookup on different table not account table xxxxxxxxxx
                if (company == null || company.LogicalName != "account")
                {
                    throw new InvalidPluginExecutionException("The contact must belong to an Account (Company Name).");
                }
            }

            // C3: on Update, the Company (Account) cannot change.
            if (!isCreate && target.Contains("parentcustomerid"))
            {
                throw new InvalidPluginExecutionException("The Company of a contact cannot be changed after it is created.");
            }

            // C4: the contact needs an email or a phone (after the save).
            // i do check on the preimage because if he want to change like the email and be empty he can
            // but if the mobile and phone number are already empty we get empty connection with this contact 
            // so we need to check for record information before update
            string email = FinalText(target, preImage, "emailaddress1");
            string phone = FinalText(target, preImage, "telephone1");
            string mobile = FinalText(target, preImage, "mobilephone");

            // at least one information still exist to let us contact this person
            if (string.IsNullOrWhiteSpace(email) && string.IsNullOrWhiteSpace(phone) && string.IsNullOrWhiteSpace(mobile))
            {
                throw new InvalidPluginExecutionException("The contact needs an email or a phone number.");
            }

            // C5: the preferred method needs its value (Email needs an email, Phone needs a phone).
            OptionSetValue preferred = FinalChoice(target, preImage, "vn_preferredmethod");

            if (preferred != null && preferred.Value == 100000000 && string.IsNullOrWhiteSpace(email))
            {
                throw new InvalidPluginExecutionException("Preferred method is Email, but the contact has no email.");
            }

            if (preferred != null && preferred.Value == 100000001
                && string.IsNullOrWhiteSpace(phone) && string.IsNullOrWhiteSpace(mobile))
            {
                throw new InvalidPluginExecutionException("Preferred method is Phone, but the contact has no phone number.");
            }

        }

                // The value the record will have after the save:
        // the new value if it is in Target, otherwise the saved value (PreImage).
        private static string FinalText(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column))
            {
                return target.GetAttributeValue<string>(column);
            }
            return preImage?.GetAttributeValue<string>(column);
        }

                // Same idea as FinalText, for a choice column.
        private static OptionSetValue FinalChoice(Entity target, Entity preImage, string column)
        {
            if (target.Contains(column))
            {
                return target.GetAttributeValue<OptionSetValue>(column);
            }
            return preImage?.GetAttributeValue<OptionSetValue>(column);
        }

                // ---------- Account (BR08) ----------
        private static void ValidateAccount(ILocalPluginContext localPluginContext, Entity target, Entity preImage)
        {
            IOrganizationService system = localPluginContext.OrgSvcFactory.CreateOrganizationService(null);

            // A1: the Primary Contact must work for this account.
            // Idea:
            // i want to create new account 
            // in the account there is a primary contact 
            // wich is a person that i have it in my datavserse in table contact 
            // when i want to assign this contact to this account 
            // the contact table should have in his column of account_id be the same of this account to let us assign it 
            if (target.Contains("primarycontactid"))
            {
                EntityReference primary = target.GetAttributeValue<EntityReference>("primarycontactid");

                if (primary != null)
                {
                    // Read the chosen contact's Company.
                    // Primary is the refrence have the tbale and the id so i get the id : primary.Id
                    // Retreive to get one specific record
                    // I get the record
                    Entity contact = system.Retrieve("contact", primary.Id, new ColumnSet("parentcustomerid"));
                    //                                  table     ID           ayya columns
                    // Then i choose the Id of the parent wich is the Id of the account related
                    EntityReference contactCompany = contact.GetAttributeValue<EntityReference>("parentcustomerid");

                    // Now i have the id of the account that is related to this contact 
                    // and I have the id that the use tell me about it 
                    // so now i check the two if they are diffrent so what i do is
                    // to assign a primary contact that i connect to it but it is not for this company(account)
                    if (contactCompany == null || contactCompany.Id != target.Id)   
                    {
                        throw new InvalidPluginExecutionException("The Primary Contact must belong to this account.");
                    }
                }
            }

            // A2: an account with open opportunities cannot be deactivated.
            if (target.Contains("statecode"))
            {
                OptionSetValue state = target.GetAttributeValue<OptionSetValue>("statecode");

                // if he want to do deactivate wich is state.value == 1 
                // and this account is related to an active opportunity throw error
                if (state != null && state.Value == 1 && HasOpenOpportunities(system, target.Id))
                {
                    throw new InvalidPluginExecutionException("This account has open opportunities. Close them before deactivating the account.");
                }
            }
        }
                // True if at least one open opportunity is linked to this account.
        private static bool HasOpenOpportunities(IOrganizationService system, Guid accountId)
        {
            QueryExpression query = new QueryExpression("vn_opportunity");
            query.ColumnSet = new ColumnSet(false);
            query.TopCount = 1;

            // (deals hal sharke)
            query.Criteria.AddCondition("vn_account", ConditionOperator.Equal, accountId);
            // (maftu7a bas)
            query.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);

            return system.RetrieveMultiple(query).Entities.Count > 0; // if it return so this account have an open opportunity
        }
    }
}
