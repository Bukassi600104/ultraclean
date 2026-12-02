"use client";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CloseOutList } from "@/components/wallet/CeoSalesMoney";
export default function CloseOutPage() {
  return <div className="space-y-6"><DashboardHeader title="Old items to close out" subtitle="Settle each one so the farm money adds up" /><CloseOutList /></div>;
}
