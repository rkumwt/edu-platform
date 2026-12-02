import { ImageResponse } from "next/og";
import { getPublicProfile } from "@/lib/public-api";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Student profile";

/** Share card for /u/[username]. Private profiles get a plain card. */
export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const p = await getPublicProfile(username).catch(() => null);
  const show = p && !p.isPrivate;
  const exam = show ? p.exams?.[0] : undefined;
  const allTime = exam?.ranks.all_time;
  const stats: [string, string][] = exam
    ? [
        ["Tests", String(exam.testsTaken)],
        ["Avg score", exam.avgScore == null ? "—" : `${exam.avgScore}%`],
        ["Accuracy", exam.accuracy == null ? "—" : `${exam.accuracy}%`],
        ...(allTime
          ? ([["Rank", `#${allTime.rank} of ${allTime.total}`]] as [string, string][])
          : []),
      ]
    : [];

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #334155 100%)",
        color: "white",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 32, color: "#fbbf24" }}>RPSC Exam Prep</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 72, fontWeight: 700 }}>
          {show && p.fullName ? p.fullName : `@${p?.username ?? username}`}
        </div>
        <div style={{ display: "flex", fontSize: 36, color: "#cbd5e1", marginTop: 8 }}>
          {show ? `@${p.username}${exam ? ` · ${exam.name}` : ""}` : "Preparing for RPSC exams"}
        </div>
      </div>
      <div style={{ display: "flex", gap: 32 }}>
        {stats.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "20px 28px",
              borderRadius: 16,
              background: "rgba(255,255,255,0.08)",
            }}
          >
            <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{value}</div>
            <div style={{ display: "flex", fontSize: 24, color: "#94a3b8" }}>{label}</div>
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
