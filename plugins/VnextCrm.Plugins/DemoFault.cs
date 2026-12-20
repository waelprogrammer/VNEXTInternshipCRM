using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;
using System.Linq;

namespace VnextCrm.Plugins
{
    // DEMO ONLY (BRD 8.4 "forced fault"): show the mentor that a failure AFTER the first write saves nothing
    // the admin puts a point name in the environment variable vn_DemoFault:
    //   EXT10 -> Qualify fails after the deal is created   (no account, contact, deal; lead stays Contacted)
    //   EXT11 -> Advance/Won/Lost fails after the deal save (stage and bar stay the same)
    //   EXT12 -> Add/Remove Line fails after the line write (no line, Total and sequence unchanged)
    // empty = normal work (this is how it must stay in production)
    internal static class DemoFault
    {
        private const string Variable = "vn_DemoFault";

        // throw on purpose if the switch is set to this point
        internal static void Check(IOrganizationService user, string point)
        {
            if (ReadVariable(user) == point)
            {
                throw new InvalidPluginExecutionException("Demo fault after the first write (" + point + "). Nothing was saved.");
            }
        }

        // current value first, else the default value; no variable -> empty (same as GetWriterUserId)
        private static string ReadVariable(IOrganizationService user)
        {
            QueryExpression query = new QueryExpression("environmentvariabledefinition");
            query.ColumnSet = new ColumnSet("defaultvalue");
            query.Criteria.AddCondition("schemaname", ConditionOperator.Equal, Variable);
            LinkEntity value = query.AddLink("environmentvariablevalue", "environmentvariabledefinitionid",
                "environmentvariabledefinitionid", JoinOperator.LeftOuter);
            value.Columns = new ColumnSet("value");
            value.EntityAlias = "v";

            Entity definition = user.RetrieveMultiple(query).Entities.FirstOrDefault();
            if (definition == null)
            {
                return "";
            }

            AliasedValue current = definition.GetAttributeValue<AliasedValue>("v.value");
            string text = current != null ? (string)current.Value : definition.GetAttributeValue<string>("defaultvalue");
            return (text ?? "").Trim();
        }
    }
}
