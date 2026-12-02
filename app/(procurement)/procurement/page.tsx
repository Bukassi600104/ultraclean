import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isProcurementRole } from "@/lib/manager-accounts";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProcurementWorkspace } from "@/components/wallet/ProcurementWorkspace";
export const dynamic = "force-dynamic";
export default async function Page() {
  const profile = await getCurrentUser();
  if (!profile || profile.suspended || !isProcurementRole(profile.role)) redirect("/login");
  return <AuthProvider><ProcurementWorkspace /></AuthProvider>;
}
