using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;   // for ColumnSet (read only the columns we need)
using System;

namespace VnextCrm.Plugins
{
    // PL03: protects the history of Tasks and Phone Calls
    // a completed / cancelled activity is history: nobody edits, reopens, deletes or reassigns it
    // Wael: Karim called Wael Computers about the Laptop price and marked it Completed
    //       -> later he cannot change the notes or reopen it
    public class ActivityGuard : PluginBase
    {
        // statecode of Task and PhoneCall (same numbers in both tables)
        private const int Open = 0;          // still work to do so we can edit it
        // 1 = Completed, 2 = Canceled -> anything not Open is closed (history) we can't edit this task

        // the only tables an activity can be "Regarding" (what it is about)
        // Wael: "Call Wael Computers" is regarding the deal, the lead, the account or the contact
        private static readonly string[] RegardingTables = {
            "vn_lead", "vn_opportunity", "account", "contact" };

        // the key that WF01 puts on its generated Task (so a retry does not create it twice)
        private const string AutomationKey = "vn_automationkey";

        public ActivityGuard(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(ActivityGuard))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;
            // the person who did the write (to read data with his rights)
            IOrganizationService user = localPluginContext.PluginUserService;

            // task or phonecall
            string table = context.PrimaryEntityName;
            // Create / Update / Delete / Assign / SetState / SetStateDynamicEntity
            string message = context.MessageName;

            // ----- rule 1 (closed = locked) comes here -----
                        // ===== Rule 1: a closed activity is history =====
            // Wael: Karim's call to Wael Computers is Completed
            //       -> he cannot edit it, delete it, give it to Rami or reopen it

            // setState : change the statecode it is an old one today we can update it normally
            // SetStateDynamicEntity : ajdad men setState bas metla 
            if (message == "Update" || message == "Delete" || message == "Assign"
                || message == "SetState" || message == "SetStateDynamicEntity")
            {
                // which activity is being changed (each message keeps the ID in a different place)
                Guid activityId = GetActivityId(context, message);

                // read its status NOW from the database (the Target may not contain statecode)
                Entity current = user.Retrieve(table, activityId, new ColumnSet("statecode"));

                // 0 = Open; 1 = Completed and 2 = Canceled are history
                if (current.GetAttributeValue<OptionSetValue>("statecode").Value != Open)
                {
                    throw new InvalidPluginExecutionException("This activity is completed or cancelled and cannot be changed.");
                }
            }

            // Delete, Assign and SetState carry no columns: nothing more to check
            if (message != "Create" && message != "Update")
            {
                return;
            }

            // ----- rule 2 (Regarding), rule 3 (key), rule 4 (dates) come here -----
                        // from here: only Create and Update -> the Target is an Entity with the columns
            Entity changes = (Entity)context.InputParameters["Target"];

            // ===== Rule 2: the activity must be about a lead, a deal, an account or a contact =====
            // Create: always check (it must be filled)
            // Update: check only if Karim changed the Regarding (else it is the old valid one)
            if (message == "Create" || changes.Contains("regardingobjectid"))
            {
                EntityReference regarding = changes.GetAttributeValue<EntityReference>("regardingobjectid");

                // empty, or a table that is not in our list (Wael: the Keyboard product)
                if (regarding == null || Array.IndexOf(RegardingTables, regarding.LogicalName) < 0)
                {
                    throw new InvalidPluginExecutionException("An activity must be about a lead, a deal, an account or a contact.");
                }

                // Karim must be able to see this record: read it with his rights
                // if he has no access, Dataverse refuses here and nothing is saved
                user.Retrieve(regarding.LogicalName, regarding.Id, new ColumnSet(false));
            }

                        // ===== Rule 3: the WF01 key of a generated Task never changes =====
            // WF01 puts it when it creates the Task (Create is allowed);
            // after that nobody edits or clears it, or a retry of WF01 would create a second Task
            if (table == "task" && message == "Update" && changes.Contains(AutomationKey))
            {
                throw new InvalidPluginExecutionException("The automation key of a generated task cannot be changed.");
            }

            // ===== Rule 4: the dates make sense =====
            // the new values (null if not sent in this write)
            DateTime? start = changes.GetAttributeValue<DateTime?>("scheduledstart");
            DateTime? due = changes.GetAttributeValue<DateTime?>("scheduledend"); // to see the value of it if it is null
            bool startChanged = changes.Contains("scheduledstart");
            bool dueChanged = changes.Contains("scheduledend"); // for update if it have the due 

            // a Phone Call needs a due date (Create: must be (create + due == null refuse); Update: cannot be cleared (contain due and it is null refuse))
            if (table == "phonecall" && due == null && (message == "Create" || dueChanged))
            {
                throw new InvalidPluginExecutionException("A phone call needs a due date.");
            }
            // Update with only ONE date changed: take the other one from the database
            // he want to change one value the start or the end we want to check it based on what the other value on the dataverse
            if (message == "Update" && startChanged != dueChanged) // if they are diffrent or one is null
            {
                Entity old = user.Retrieve(table, changes.Id, new ColumnSet("scheduledstart", "scheduledend"));
                if (!startChanged)
                {
                    start = old.GetAttributeValue<DateTime?>("scheduledstart");
                }
                if (!dueChanged)
                {
                    due = old.GetAttributeValue<DateTime?>("scheduledend");
                }
            }

            // start must not be after the due date (Wael: start 10 Jan, due 5 Jan = wrong)
            if (start != null && due != null && start > due)
            {
                throw new InvalidPluginExecutionException("The start date must be before the due date.");
            }
        }

                // Find the ID of the activity, because each message keeps it in a different place
        // Update:              Target = Entity (the changed columns + the ID)
        // Delete / Assign:     Target = EntityReference (only the ID)
        // SetState (Reopen):   EntityMoniker = EntityReference (only the ID)
        private static Guid GetActivityId(IPluginExecutionContext context, string message)
        {
            if (message == "Update")
            {
                return ((Entity)context.InputParameters["Target"]).Id;
            }
            if (message == "SetState" || message == "SetStateDynamicEntity")
            {
                // Iza SetState, el ID mesh bel Target, howwe bel EntityMoniker
                return ((EntityReference)context.InputParameters["EntityMoniker"]).Id;
            }
            return ((EntityReference)context.InputParameters["Target"]).Id;
        }
    }
}