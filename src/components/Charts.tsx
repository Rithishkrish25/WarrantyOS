"use client";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area, PieChart, Pie, Cell, Legend,
} from "recharts";

const TEAL = "#0e7c72", AMBER = "#d99a26", INK = "#12263c", RED = "#b3372f";
const fmtClaims = (v: unknown, name: unknown): [string, string] =>
  name === "cost" ? ["₹" + Number(v).toLocaleString("en-IN"), "Claim cost"] : [String(v), "Claims"];
const tooltipStyle = { borderRadius: 10, border: "1px solid #e4ddd0", fontSize: 13 };

export function ModelFailureChart({ data }: { data: { model: string; claims: number; cost: number }[] }) {
  const short = data.map((d) => ({ ...d, name: d.model.replace("Aurevia ", "").split(" ").slice(0, 3).join(" ") }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={short} margin={{ top: 8, right: 8, left: -14, bottom: 28 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e9e2d2" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-18} textAnchor="end" interval={0} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={fmtClaims as never} />
        <Bar dataKey="claims" fill={TEAL} radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
export function MonthlyChart({ data }: { data: { month: string; claims: number; cost: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
        <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={TEAL} stopOpacity={0.35} /><stop offset="100%" stopColor={TEAL} stopOpacity={0.02} />
        </linearGradient></defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e9e2d2" vertical={false} />
        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} formatter={fmtClaims as never} />
        <Area type="monotone" dataKey="claims" stroke={TEAL} strokeWidth={2.5} fill="url(#g1)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
export function CategoryChart({ data }: { data: { category: string; claims: number }[] }) {
  const colors = [TEAL, AMBER, INK, "#5b8a72", "#c96f4a", "#7a6c9b", RED, "#4a7a96", "#98a24a", "#8a8d8f"];
  return (
    <ResponsiveContainer width="100%" height={280}>
      <PieChart>
        <Pie data={data} dataKey="claims" nameKey="category" innerRadius={58} outerRadius={92} paddingAngle={2}>
          {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
export function CentreChart({ data }: { data: { centre: string; jobs: number; closed: number }[] }) {
  const short = data.map((d) => ({ ...d, name: d.centre.replace("Aurevia Care — ", "") }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={short} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e9e2d2" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="jobs" name="Jobs" fill={INK} radius={[5, 5, 0, 0]} />
        <Bar dataKey="closed" name="Closed" fill={AMBER} radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
