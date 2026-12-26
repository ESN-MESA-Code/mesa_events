// Open Graph images of the website in the ESN style (next/og): a field in
// one ESN colour, the title in Lato Black, the date, and the colour section
// logo on a white box. next/og reads woff/ttf, not woff2 – the woff files of
// @fontsource/lato (traced into the standalone build, next.config.ts).
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

// The files are traced explicitly (outputFileTracingIncludes, next.config.ts); without the comment
// the dynamic path makes the build trace the whole project into every function.
const file = (p: string) => readFile(join(/* turbopackIgnore: true */ process.cwd(), p));

async function assets() {
  const [black, regular, logo] = await Promise.all([
    file("node_modules/@fontsource/lato/files/lato-latin-900-normal.woff"),
    file("node_modules/@fontsource/lato/files/lato-latin-400-normal.woff"),
    file("public/esn-mesa-logo.png"),
  ]);
  return { black, regular, logo: `data:image/png;base64,${logo.toString("base64")}` };
}

export async function ogImage({ title, kicker, footer, bg, fg }: { title: string; kicker?: string; footer?: string; bg: string; fg: string }) {
  const { black, regular, logo } = await assets();
  const size = title.length > 60 ? 64 : title.length > 36 ? 80 : 96;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: bg, color: fg, padding: "64px 72px", fontFamily: "Lato" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {kicker && <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>{kicker}</div>}
          <div style={{ fontSize: size, fontWeight: 900, lineHeight: 1.02, maxWidth: 1000 }}>{title}</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ fontSize: 30, fontWeight: 400, maxWidth: 640 }}>{footer ?? ""}</div>
          <div style={{ display: "flex", background: "#FFFFFF", borderRadius: 24, padding: "10px 18px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- next/og renders plain img */}
            <img src={logo} width={252} height={140} alt="" />
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Lato", data: black, weight: 900, style: "normal" },
        { name: "Lato", data: regular, weight: 400, style: "normal" },
      ],
    }
  );
}
