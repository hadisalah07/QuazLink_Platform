"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  Play,
  CheckCircle2,
  Clock,
  Plus,
  ExternalLink,
  AlertCircle,
  Workflow,
  Download,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { SpotlightCard } from "@/components/ui/SpotlightCard";
import { StaggeredText } from "@/components/ui/StaggeredText";
import { AnimatedList } from "@/components/ui/AnimatedList";
import { ActivityChart } from "@/components/dashboard/ActivityChart";
import { useLanguage } from "@/context/LanguageContext";
import { getJobs, getWorkflows, type Job, type WorkflowItem } from "@/lib/api";

export default function DashboardOverview() {
  const { isAr } = useLanguage();
  const [jobs, setJobs] = React.useState<Job[]>([]);
  const [workflows, setWorkflows] = React.useState<WorkflowItem[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    async function fetchData() {
      try {
        const [jobsData, workflowsData] = await Promise.all([
          getJobs().catch(() => []),
          getWorkflows().catch(() => []),
        ]);
        setJobs(jobsData);
        setWorkflows(workflowsData);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Compute real Stats
  const totalRuns = jobs.length;
  const completedJobs = jobs.filter((j) => j.status === "completed" || j.status === "success");
  const successRate = totalRuns > 0 ? ((completedJobs.length / totalRuns) * 100).toFixed(1) + "%" : "0%";
  const activeWorkflowsCount = workflows.filter((w) => w.active).length;

  let totalTime = 0;
  let timedJobs = 0;
  completedJobs.forEach((j) => {
    const startRef = j.startedAt || j.createdAt;
    if (startRef && j.completedAt) {
      const diff = new Date(j.completedAt).getTime() - new Date(startRef).getTime();
      // Exclude negative or multi-hour outlier delays (> 600s) from avg execution speed
      if (diff > 0 && diff <= 600_000) {
        totalTime += diff;
        timedJobs++;
      }
    }
  });
  const avgExecutionTime = timedJobs > 0 ? (totalTime / timedJobs / 1000).toFixed(1) + "s" : "0s";
  const ArrowIcon = isAr ? ChevronLeft : ChevronRight;

  return (
    <div className="flex flex-col space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <StaggeredText text={isAr ? "نظرة عامة" : "Overview"} className="text-3xl font-bold tracking-tight text-white" />
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/download"
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:text-white hover:bg-emerald-500/20 font-semibold px-4 py-2 shadow-sm transition-all duration-300 group cursor-pointer text-xs"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400 group-hover:-translate-y-0.5 transition-transform" />
            <span>{isAr ? "تحميل POS والتطبيقات" : "Download POS & Apps"}</span>
          </Link>
          <Link
            href="/workflows"
            className="inline-flex items-center gap-2 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:text-white font-semibold px-5 py-2 shadow-[0_0_20px_rgba(34,211,238,0.1)] hover:shadow-[0_0_30px_rgba(34,211,238,0.3)] hover:bg-cyan-500/20 hover:border-cyan-400 transition-all duration-300 group cursor-pointer text-xs"
          >
            <Plus className="w-4 h-4 text-cyan-400 group-hover:scale-110 group-hover:rotate-90 transition-transform duration-300" />
            <span>{isAr ? "Workflow جديد" : "New Workflow"}</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title={isAr ? "إجمالي التشغيلات" : "Total Runs"}
          value={loading ? "..." : totalRuns.toString()}
          icon={Activity}
          trend={totalRuns > 0 ? "+Live" : "0"}
        />
        <StatsCard
          title={isAr ? "نسبة النجاح" : "Success Rate"}
          value={loading ? "..." : successRate}
          icon={CheckCircle2}
          trend={parseFloat(successRate) >= 70 ? "+Good" : "0"}
        />
        <StatsCard
          title={isAr ? "Workflows نشطة" : "Active Workflows"}
          value={loading ? "..." : activeWorkflowsCount.toString()}
          icon={Play}
          trend={activeWorkflowsCount > 0 ? `+${activeWorkflowsCount} Active` : "0"}
        />
        <StatsCard
          title={isAr ? "متوسط وقت التنفيذ" : "Avg. Execution Time"}
          value={loading ? "..." : avgExecutionTime}
          icon={Clock}
          trend="0"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <SpotlightCard className="col-span-2 p-6 shadow-xl min-h-[350px]">
          <ActivityChart jobs={jobs} />
        </SpotlightCard>

        <SpotlightCard className="p-6 shadow-xl">
          <h2 className="font-semibold text-xl mb-4 text-white">
            {isAr ? "إجراءات سريعة" : "Quick Actions"}
          </h2>
          <AnimatedList className="space-y-3" delay={0.2}>
            <Link
              href="/download"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 hover:text-white hover:bg-emerald-500/20 hover:border-emerald-400/50 transition-all group text-sm font-semibold"
            >
              <span className="flex items-center gap-3">
                <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{isAr ? "تحميل برنامج الكاشير POS & ERP" : "Download POS & ERP Client"}</span>
              </span>
              <ArrowIcon className="w-4 h-4 text-emerald-400/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </Link>

            <Link
              href="/accounts"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 text-gray-200 hover:text-white hover:bg-white/10 hover:border-cyan-500/35 transition-all group text-sm font-medium"
            >
              <span className="flex items-center gap-3">
                <ExternalLink className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>{isAr ? "ربط حساب سوشيال جديد" : "Connect New Account"}</span>
              </span>
              <ArrowIcon className="w-4 h-4 text-gray-500 group-hover:text-cyan-400 transition-colors shrink-0" />
            </Link>

            <Link
              href="/runs?filter=failed"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 text-gray-200 hover:text-white hover:bg-white/10 hover:border-rose-500/35 transition-all group text-sm font-medium"
            >
              <span className="flex items-center gap-3">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{isAr ? "عرض سجل الأخطاء (Failed)" : "View Error Logs"}</span>
              </span>
              <ArrowIcon className="w-4 h-4 text-gray-500 group-hover:text-rose-400 transition-colors shrink-0" />
            </Link>

            <Link
              href="/workflows"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/10 text-gray-200 hover:text-white hover:bg-white/10 hover:border-purple-500/35 transition-all group text-sm font-medium"
            >
              <span className="flex items-center gap-3">
                <Workflow className="w-4 h-4 text-purple-400 shrink-0" />
                <span>{isAr ? "إدارة الأتمتة التلقائية (Workflows)" : "Manage Workflows"}</span>
              </span>
              <ArrowIcon className="w-4 h-4 text-gray-500 group-hover:text-purple-400 transition-colors shrink-0" />
            </Link>
          </AnimatedList>
        </SpotlightCard>
      </div>
    </div>
  );
}

function StatsCard({
  title,
  value,
  icon: Icon,
  trend,
}: {
  title: string;
  value: string;
  icon: React.ElementType;
  trend: string;
}) {
  const isPositive = trend.startsWith("+");
  const isNeutral = trend === "0";
  return (
    <SpotlightCard className="p-6 flex flex-col justify-between h-[140px]">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-medium text-gray-400">{title}</span>
        <Icon className="w-5 h-5 text-gray-500" />
      </div>
      <div className="flex items-baseline gap-2 mt-auto">
        <span className="text-3xl font-bold text-white tracking-tight">{value}</span>
        {!isNeutral && (
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              isPositive ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
            }`}
          >
            {trend}
          </span>
        )}
      </div>
    </SpotlightCard>
  );
}
