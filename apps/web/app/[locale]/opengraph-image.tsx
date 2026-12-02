import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "RPSC Exam Prep";

/** Default share card for every page that doesn't define its own. */
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #334155 100%)",
        color: "white",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 36, color: "#fbbf24" }}>{SITE.name}</div>
      <div
        style={{ display: "flex", fontSize: 68, fontWeight: 700, marginTop: 24, lineHeight: 1.15 }}
      >
        Mock tests, notes and ranks for Rajasthan technical exams
      </div>
      <div style={{ display: "flex", fontSize: 32, color: "#cbd5e1", marginTop: 28 }}>
        RPSC Programmer · Assistant Computer Programmer · DoIT Informatics Assistant
      </div>
    </div>,
    size,
  );
}
