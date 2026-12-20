using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using Microsoft.Xrm.Sdk.Messages;
using System.Linq;
using System;

namespace VnextCrm.Plugins
{
    // EXT12: Add line / Remove line on the Opportunity
    // the lines and the money change only through here, the server computes every amount
    public class EditOpportunityLine : PluginBase
    {
        // vn_approvalrequest.vn_result
        private const int Pending = 100000000;
        private const int Approved = 100000001;
        private const int Superseded = 100000003;
        public EditOpportunityLine(string unsecureConfiguration, string secureConfiguration)
            : base(typeof(EditOpportunityLine))
        {
        }

        protected override void ExecuteDataversePlugin(ILocalPluginContext localPluginContext)
        {
            var context = localPluginContext.PluginExecutionContext;
            // the rep: every read and write uses his own rights
            IOrganizationService user = localPluginContext.PluginUserService;

            // ===== Inputs from the button =====
            // the deal (Wael Computers)
            EntityReference dealRef = (EntityReference)context.InputParameters["Target"];

            // one API for the 2 buttons: Add or Remove
            string operation = (string)context.InputParameters["Operation"];

            // the version of the deal the rep SAW when he opened it
            string expectedRowVersion = (string)context.InputParameters["ExpectedRowVersion"];

            // the line: a new ID made by the JS for Add, the existing line for Remove
            Guid lineId = (Guid)context.InputParameters["LineId"];

            // ===== Read the deal =====
                        // only what the checks need:
            // statecode = open or closed, vn_currentapproval = approval to cancel,
            // vn_commandsequence = +1 on every command (RowVersion comes by itself)
            // vn_total = the answer of a repeated command (safe retry below)
            Entity deal = user.Retrieve("vn_opportunity", dealRef.Id, new ColumnSet(
                "statecode", "vn_currentapproval", "vn_commandsequence", "vn_total"));


            // ===== Checks for every operation =====
            // the PDF has only Add and Remove (no Edit: Remove then Add)
            if (operation != "Add" && operation != "Remove")
            {
                throw new InvalidPluginExecutionException("Operation must be Add or Remove.");
            }

            // ===== Safe retry: was this exact command already done? =====
            // Wael: Karim clicked Add (10 Keyboard), the server saved line A, but the answer was lost;
            //       he clicks again and the JS sends the SAME LineId A -> answer "already done", change nothing
            // this must come BEFORE the RowVersion check: a retry still carries the old version
            QueryExpression findLine = new QueryExpression("vn_opportunityline")
            {
                ColumnSet = new ColumnSet("vn_opportunity")
            };
            findLine.Criteria.AddCondition("vn_opportunitylineid", ConditionOperator.Equal, lineId);
            Entity existing = user.RetrieveMultiple(findLine).Entities.FirstOrDefault();

            bool alreadyDone = false;
            if (operation == "Add" && existing != null)
            {
                // the ID belongs to a line of ANOTHER deal (Nour Shop): never accept it
                if (existing.GetAttributeValue<EntityReference>("vn_opportunity").Id != deal.Id)
                {
                    throw new InvalidPluginExecutionException("This line ID is already used on another deal.");
                }
                // same deal: the Add was already done
                alreadyDone = true;
            }
            if (operation == "Remove" && existing == null)
            {
                // the line is already gone: the Remove was already done (not a second money event)
                alreadyDone = true;
            }

            if (alreadyDone)
            {
                // answer like a normal success, with the Total of now, and write nothing
                Money currentTotal = deal.GetAttributeValue<Money>("vn_total");
                context.OutputParameters["LineId"] = lineId;
                context.OutputParameters["Total"] = currentTotal == null ? 0m : currentTotal.Value;
                context.OutputParameters["WasAlreadyApplied"] = true;
                context.OutputParameters["CorrelationId"] = context.CorrelationId.ToString();
                return;
            }

            // a Won / Lost deal is history: its lines cannot change
            if (deal.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
            {
                throw new InvalidPluginExecutionException("This deal is closed and its lines cannot be changed.");
            }

            // someone changed the deal after the rep opened it for the deal!!!!!
            if (deal.RowVersion != expectedRowVersion)
            {
                throw new InvalidPluginExecutionException("This deal was changed by someone else. Reload it and try again.");
            }

            // the sequence of the deal, +1 on every command
            // this be add +1 on every change on the deal
            int sequence = deal.GetAttributeValue<int>("vn_commandsequence");


            // Before start with the deal we have to check if this deal be already edited in the same time with another rep
            // in Ext11 we check it at the end because we just work with the deal itself
            // but here we create or edit a line of the deal so we maybe create or edit something based on deal that been edited by another rep
            // so we must check it before we start with the line
            // so we need a methode to check the row version of the deal 
            // we update the sequence number on it to see if it was changed 
            // a small update of the deal: only the sequence + 1 (Wael: 5 -> 6)
            Entity checkDeal = new Entity("vn_opportunity", deal.Id);
            checkDeal["vn_commandsequence"] = sequence + 1;

            // we fill the rowversion of the deal when we take it from the retrieve from the dataverse
            checkDeal.RowVersion = deal.RowVersion;

            // save only if the deal's RowVersion is still the same (same as SaveDeal in EXT11)
            UpdateRequest first = new UpdateRequest
            {
                Target = checkDeal,
                ConcurrencyBehavior = ConcurrencyBehavior.IfRowVersionMatches // check for rowversion
            };
            user.Execute(first);// do the update


            if (operation == "Add")
            {
                // ===== Add: the inputs only Add needs =====
                // Wael: Keyboard, 10, 0%

                // product and quantity are required to add a line
                if (!context.InputParameters.Contains("ProductId") || !context.InputParameters.Contains("Quantity"))
                {
                    throw new InvalidPluginExecutionException("Choose a product and a quantity.");
                }

                // which product (the Keyboard)
                Guid productId = (Guid)context.InputParameters["ProductId"];

                // how many (10)
                decimal quantity = (decimal)context.InputParameters["Quantity"];

                // discount % (0); not sent = 0
                decimal discount = context.InputParameters.Contains("DiscountPercent")
                    ? (decimal)context.InputParameters["DiscountPercent"]
                    : 0m;

                // quantity: more than 0, at most 10,000, at most 3 decimals (10.5 ok, 10.5555 refused)
                if (quantity <= 0 || quantity > 10000 || decimal.Round(quantity, 3) != quantity)
                {
                    throw new InvalidPluginExecutionException("Quantity must be more than 0 and at most 10,000, with at most 3 decimals.");
                }

                // discount: 0 to 30%, at most 2 decimals (10.5 ok, 10.555 refused)
                if (discount < 0 || discount > 30 || decimal.Round(discount, 2) != discount)
                {
                    throw new InvalidPluginExecutionException("Discount must be between 0 and 30%, with at most 2 decimals.");
                }

                // ----- 2b (read the product) -----
                                // ===== Read the product =====
                // what we copy onto the line: name, SKU, price (Wael: Keyboard, KEY-01, 25.0000)
                Entity product = user.Retrieve("vn_product", productId,
                    new ColumnSet("statecode", "vn_sku", "vn_name", "vn_unitprice"));

                // an inactive product cannot be sold any more (0 = Active)
                if (product.GetAttributeValue<OptionSetValue>("statecode").Value != 0)
                {
                    throw new InvalidPluginExecutionException("This product is inactive and cannot be added.");
                }

                // the snapshot: copied now, never changed later
                string sku = product.GetAttributeValue<string>("vn_sku");
                string name = product.GetAttributeValue<string>("vn_name");
                decimal unitPrice = product.GetAttributeValue<Money>("vn_unitprice").Value;

                // ----- 2c (compute the money and create the line)-----
                                // ===== Compute the money (BR17) =====
                // Wael, Laptop: 2 x 780 = 1,560.00 ; 10% = 156.00 ; net = 1,404.00
                // AwayFromZero: hon y3ni shuf:
                // 1.234 = 1.23 // 1.236 = 1.24 // 1.235 = 1.24 : 3al nes 3am ne3temed nzid 
                decimal gross = decimal.Round(quantity * unitPrice, 2, MidpointRounding.AwayFromZero); // before the discount (2jmali)
                                //            └─── el ra2am ───┘    │   └──── kif bel nos ────┘
                                //                                  └── 2 ar2am ba3d el fasle

                decimal discountAmount = decimal.Round(gross * discount / 100m, 2, MidpointRounding.AwayFromZero); 
                decimal net = gross - discountAmount; // after the discount (safi)

                // ===== Create the line =====
                // new Entity(table, id): the line gets the ID the JS sent, not a new one
                // why from the js:
                // Karim kabas Add Keyboard, w el internet wi2ef abel ma yeje el jaweb. Ma bye3ref: tsajjalet aw la2? 
                // Fa bi3id el kabse b nafs el LineId (7f3a...)
                Entity line = new Entity("vn_opportunityline", lineId);
                // the line's display name = the product name
                line["vn_name"] = name;
                // links: which deal (Wael Computers) and which product (Laptop)
                line["vn_opportunity"] = new EntityReference("vn_opportunity", deal.Id);
                line["vn_product"] = new EntityReference("vn_product", productId);
                // the snapshot of the product today
                line["vn_snapshotsku"] = sku;
                line["vn_snapshotname"] = name;
                line["vn_unitprice"] = new Money(unitPrice);
                // what the rep chose
                line["vn_quantity"] = quantity;
                line["vn_discountpercent"] = discount;
                // what the server computed
                line["vn_grossamount"] = new Money(gross);
                line["vn_discountamount"] = new Money(discountAmount);
                line["vn_netamount"] = new Money(net);
                user.Create(line);
            }
            else
            {
                // ===== Remove: find the line =====
                // Wael changed his mind: remove the Laptop line

                // look for the line by its ID (a query, so no error if it is not there)
                QueryExpression query = new QueryExpression("vn_opportunityline");
                query.ColumnSet = new ColumnSet("vn_opportunity"); // get the id of the deal in this line
                query.Criteria.AddCondition("vn_opportunitylineid", ConditionOperator.Equal, lineId);// also we get it from the js
                Entity line = user.RetrieveMultiple(query).Entities.FirstOrDefault();// get first one from the list(list it have one we use mutiple to get null not an error)

                // compare the id of the deal in this line with the id of the deal and the deal id sended by js (wich mean:
                // js send the id of the deal and the id od the line here we check the id of the linedeal itself with the deal that he send it to them)
                if (line == null || line.GetAttributeValue<EntityReference>("vn_opportunity").Id != deal.Id)
                {
                    throw new InvalidPluginExecutionException("This line is not on this deal any more. Reload the deal and try again.");
                }

                // ===== Delete the line =====
                user.Delete("vn_opportunityline", lineId);
            }

            // ----- part 4 (Total, MaxDiscount, approval, outputs) comes here -----

            // DEMO ONLY: if vn_DemoFault = EXT12, fail here -> the sequence bump and the line write above are undone
            DemoFault.Check(user, "EXT12");


                        // ===== Recompute the deal from its saved lines =====
            // Wael after Add Laptop: Keyboard 250 + Laptop 1,404 = 1,654, max discount 10
            // the new line is already in the list, the removed line is already gone

            // get all lines of this deal to get the total and the maximum discount to put them for the opportunity
            // every active line of this deal: only the net and the discount %
            QueryExpression lines = new QueryExpression("vn_opportunityline");
            lines.ColumnSet = new ColumnSet("vn_netamount", "vn_discountpercent");
            lines.Criteria.AddCondition("vn_opportunity", ConditionOperator.Equal, deal.Id);
            lines.Criteria.AddCondition("statecode", ConditionOperator.Equal, 0);// active lines

            // start from 0 (no lines = Total 0.00 and MaxDiscount 0.00)
            decimal total = 0m;
            decimal maxDiscount = 0m;

            // go through the lines one by one
            foreach (Entity l in user.RetrieveMultiple(lines).Entities)
            {
                // add this line's net to the total
                total = total + l.GetAttributeValue<Money>("vn_netamount").Value; // summation

                // keep the biggest discount %
                decimal d = l.GetAttributeValue<decimal>("vn_discountpercent");
                if (d > maxDiscount) // get the biggest discount through all these lines
                {
                    maxDiscount = d;
                }
            }

            // the limit of one deal
            if (total > 1000000000m)
            {
                throw new InvalidPluginExecutionException("The deal total cannot be more than 1,000,000,000.");
            }

            // Update the deal
            // save the new Total and MaxDiscount on the deal
            Entity totals = new Entity("vn_opportunity", deal.Id);
            totals["vn_total"] = new Money(total);
            totals["vn_maxdiscount"] = maxDiscount;
            user.Update(totals);

            // ----- 4b (approval) comes here -----
            // now we remove or add new lines on this deal : we must remove the approval of this deal if it exist before because we edit it so it need new approval o new things
            // rep can't edit the approval on a deal 
            // so like EXt11 we use the application user ("# VNEXT CRM Internal Writer") that we create to edit it 
                        // ===== Cancel the current approval =====
            // every real Add / Remove: the manager approved the OLD deal, not this one
            EntityReference current = deal.GetAttributeValue<EntityReference>("vn_currentapproval");

            // no approval on the deal: nothing to cancel
            if (current != null)
            {
                // the rep cannot write approval requests (protected, DM09): the internal writer does it
                Guid writerUserId = TransitionOpportunity.GetWriterUserId(user);// get the app user from Ext11 plugin
                if (writerUserId == Guid.Empty)
                {
                    throw new InvalidPluginExecutionException("The internal writer is not configured. Contact the administrator.");
                }
                // to update using new user (app user)
                IOrganizationService writer = localPluginContext.OrgSvcFactory.CreateOrganizationService(writerUserId);

                // read the request's result (Pending / Approved / Rejected ...)
                Entity request = writer.Retrieve("vn_approvalrequest", current.Id, new ColumnSet("vn_result"));
                int result = request.GetAttributeValue<OptionSetValue>("vn_result").Value;

                // Pending or Approved: no longer valid -> Superseded
                // Rejected / Cancelled: history, we do not touch it
                if (result == Pending || result == Approved) // not approved yet or it be approved
                {
                    Entity superseded = new Entity("vn_approvalrequest", current.Id);
                    superseded["vn_result"] = new OptionSetValue(Superseded); // change the result of the approval to superseded
                    writer.Update(superseded);
                }

                // in every case the deal no longer points to it
                Entity clear = new Entity("vn_opportunity", deal.Id);
                clear["vn_currentapproval"] = null;
                user.Update(clear);
            }

            // ----- 4c (outputs) -----

                        // ===== Outputs: what the JS gets back  =====
            // the line that was added or removed (Wael: the Laptop line)
            context.OutputParameters["LineId"] = lineId;

            // the new Total of the deal (Wael: 1,654.00 after Add Laptop, 250.00 after Remove)
            context.OutputParameters["Total"] = total;

            // false: this call really changed the deal
            // (a repeat with the old RowVersion never reaches here, the RowVersion check refuses it)
            context.OutputParameters["WasAlreadyApplied"] = false;// we attend this line so this thing is always false if we attend this line

            // to find this exact call in the logs (same as EXT11)
            context.OutputParameters["CorrelationId"] = context.CorrelationId.ToString();
        }
    }
}