"use client";
import Link from "next/link";
import { ExternalLink, Lock, Store } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BarContentEditor } from "@/components/admin/BarContentEditor";
import { StaffStatusEditor } from "@/components/admin/StaffStatusEditor";
import { Empty, PageHeader, Section } from "@/components/ui";
import { WaitPanels } from "@/components/WaitPanels";

export default function ManagePage() {
  const { profile, data, ready } = useApp();
  if (!ready) return <div className="card mt-6 h-64 animate-pulse" />;

  if (!profile || (profile.role !== "venue_admin" && profile.role !== "super_admin")) {
    return (
      <>
        <PageHeader title="Manage My Bar" />
        <Empty icon={<Lock size={28} />} title="Venue accounts only">
          This dashboard is for bar staff. Ask a platform admin to link your account to your bar.
        </Empty>
      </>
    );
  }
  if (profile.role === "super_admin" && !profile.assigned_bar_id) {
    return (
      <>
        <PageHeader title="Manage My Bar" />
        <Empty icon={<Store size={28} />} title="You're a Super Admin">
          Manage any bar from the{" "}
          <Link href="/admin" className="font-semibold text-amber-300">
            Platform Admin
          </Link>{" "}
          dashboard.
        </Empty>
      </>
    );
  }

  const bar = data.bars.find((b) => b.id === profile.assigned_bar_id);
  if (!bar) {
    return (
      <>
        <PageHeader title="Manage My Bar" />
        <Empty icon={<Store size={28} />} title="No bar linked">
          Your venue account isn&apos;t linked to a bar yet. A platform admin can assign one.
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Manage My Bar"
        subtitle={bar.name}
        right={
          <Link href={`/bars/${bar.id}`} className="btn-ghost px-3 py-2 text-xs">
            <ExternalLink size={14} /> View
          </Link>
        }
      />
      <StaffStatusEditor bar={bar} />
      <Section title="What customers see">
        <WaitPanels bar={bar} reports={data.waitReports.filter((r) => r.bar_id === bar.id)} />
      </Section>
      <Section title="Deals, events & menu">
        <BarContentEditor bar={bar} />
      </Section>
    </>
  );
}
