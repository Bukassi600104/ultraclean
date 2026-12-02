export function farmPerformanceBackLink(pathname: string, search = "") {
  const destinations: Record<string,string[]> = {
    "/dashboard/farm/today": ["/dashboard/farm/performance"],
    "/manager/today": ["/manager/performance", "/performance"],
    "/today": ["/manager/performance", "/performance"],
  };
  const source = new URLSearchParams(search), destination = source.get("return_to");
  if (!destination || !destinations[pathname]?.includes(destination)) return null;
  const filters = new URLSearchParams();
  for (const key of ["from", "to", "period_id", "site_id", "batch_id"]) {
    const value = source.get(key);
    if (value) filters.set(key, value);
  }
  return {href: destination + (filters.size ? "?" + filters : ""), label: "Back to Batch Performance"};
}

export function dashboardBackLink(pathname: string) {
  if (pathname === "/dashboard" || !pathname.startsWith("/dashboard/")) return null;
  if(pathname==='/dashboard/farm/control'||pathname==='/dashboard/farm')return {href:'/dashboard',label:'Back to CEO Dashboard'};
  for (const [prefix, href, label] of [
    ["/dashboard/managers/", "/dashboard/managers", "Back to Manage Accounts"],
    ["/dashboard/wallet/", "/dashboard/wallet", "Back to Wallet"],
    ["/dashboard/dba/products/", "/dashboard/dba/products", "Back to Products"],
    ["/dashboard/blog/", "/dashboard/blog", "Back to Blog"],
    ["/dashboard/leads/", "/dashboard/leads", "Back to Leads"],
    ["/dashboard/farm/sales/", "/dashboard/farm/sales", "Back to Sales"],
    ["/dashboard/farm/", "/dashboard/farm/control", "Back to Farm"],
    ["/dashboard/ultratidy/", "/dashboard/ultratidy", "Back to UltraTidy"],
    ["/dashboard/dba/", "/dashboard/dba", "Back to DBA"],
  ]) if (pathname.startsWith(prefix)) return { href, label };
  return { href: "/dashboard", label: "Back to CEO Dashboard" };
}

// Plain names for every page, used by Back buttons ("Back to Daily Reports").
const PAGE_LABELS: Record<string,string> = {
  "/dashboard": "CEO Dashboard", "/dashboard/wallet": "Wallet", "/dashboard/wallet/statement": "Daily statement", "/dashboard/wallet/close-out": "Old items to close out",
  "/dashboard/funds": "Funds", "/dashboard/managers": "Manage Accounts", "/dashboard/settings": "Settings",
  "/dashboard/leads": "Leads", "/dashboard/appointments": "Appointments", "/dashboard/blog": "Blog", "/dashboard/blog/new": "New post",
  "/dashboard/courses": "Courses", "/dashboard/dba": "DBA", "/dashboard/dba/products": "Products", "/dashboard/dba/sales": "DBA sales",
  "/dashboard/ultratidy": "UltraTidy", "/dashboard/ultratidy/expenses": "UltraTidy expenses", "/dashboard/ultratidy/inflow": "UltraTidy money in", "/dashboard/ultratidy/inventory": "UltraTidy stock",
  "/dashboard/properties": "Properties", "/dashboard/content": "Content",
  "/dashboard/farm": "Farm", "/dashboard/farm/control": "Farm", "/dashboard/farm/daily-reports": "Daily Reports",
  "/dashboard/farm/operational-requests": "Requests", "/dashboard/farm/purchases": "Purchases", "/dashboard/farm/sales": "Sales",
  "/dashboard/farm/expenses": "Expenses", "/dashboard/farm/inventory": "Stock & deaths", "/dashboard/farm/feed-stock": "Feed",
  "/dashboard/farm/daily-feed": "Daily feeding", "/dashboard/farm/health": "Health", "/dashboard/farm/batches": "Ponds & pens",
  "/dashboard/farm/performance": "Growth", "/dashboard/farm/today": "Daily records", "/dashboard/farm/stores": "Store counts",
  "/dashboard/farm/supplies": "Supplies", "/dashboard/farm/credit": "Customers", "/dashboard/farm/history": "Old farm records",
  "/dashboard/farm/configuration": "Farm settings", "/dashboard/farm/support": "Support access",
  "/manager": "Farm Overview", "/manager/wallet": "My wallet", "/manager/sales": "Sales", "/manager/expenses": "Expenses", "/manager/daily-report": "Daily Report",
  "/manager/daily-report/history": "Report history", "/manager/operational-requests": "Requests", "/manager/purchases": "Purchases",
  "/manager/stock": "Stock", "/manager/inventory": "Stock", "/manager/mortality": "Deaths", "/manager/feed-stock": "Feed",
  "/manager/daily-feed": "Daily feeding", "/manager/health": "Health", "/manager/performance": "Growth", "/manager/today": "Daily records",
  "/manager/stores": "Store counts", "/manager/supplies": "Supplies", "/manager/credit": "Customers", "/manager/cash": "Money",
  "/manager/records": "Records", "/property": "Property Overview", "/content": "Content Overview",
};
export function pageLabel(path: string) {
  // The farm app is also served without the /manager prefix on its own domain.
  const known = PAGE_LABELS[path] ?? PAGE_LABELS["/manager" + (path === "/" ? "" : path)];
  if (known) return known;
  for (const [prefix, label] of [["/dashboard/managers/", "Manager report"], ["/dashboard/leads/", "Lead"], ["/dashboard/farm/sales/", "Sales"],
    ["/manager/sales/", "Sales"], ["/sales/", "Sales"], ["/manager/expenses/", "Expenses"], ["/expenses/", "Expenses"], ["/property/", "Property"], ["/content/", "Content"]])
    if (path.startsWith(prefix)) return label;
  return "previous page";
}

export function isDashboardDestinationActive(pathname: string, href: string, destinations: string[]) {
  const matches = destinations.filter(path => pathname === path || (path !== "/dashboard" && pathname.startsWith(path + "/")));
  const closest=matches.sort((a, b) => b.length - a.length)[0];
  return (closest || (pathname==='/dashboard/farm'||pathname.startsWith('/dashboard/farm/')?'/dashboard/farm/control':undefined)) === href;
}

export function farmManagerPrefix(pathname:string|null){return pathname&&/^\/manager(?:\/|$)/.test(pathname)?"/manager":"";}

export function operationalBackLink(pathname: string, app: "manager" | "property" | "content") {
  if (app !== "manager") return pathname === `/${app}` || pathname === `/${app}/login` ? null : {href:`/${app}`,label:`Back to ${app === "property" ? "Property" : "Content"} Overview`};
  const prefix = farmManagerPrefix(pathname), path = pathname.slice(prefix.length) || "/";
  if (path === "/" || path === "/login") return null;
  for (const [section,label] of [["sales","Sales"],["expenses","Expenses"],["daily-report","Daily Report"]]) {
    if (path.startsWith(`/${section}/`)) return {href:`${prefix}/${section}`,label:`Back to ${label}`};
  }
  return {href:prefix || "/",label:"Back to Farm Overview"};
}
