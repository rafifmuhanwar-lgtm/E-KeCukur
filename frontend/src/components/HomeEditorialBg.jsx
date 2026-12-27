import React from 'react';

function DotGrid({ className = '', cols = 5, rows = 5 }) {
  const dots = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      dots.push(
        <span
          key={`${r}-${c}`}
          className="w-1.5 h-1.5 rounded-full bg-[#174F3B]/15"
        />
      );
    }
  }
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none grid gap-3 ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {dots}
    </div>
  );
}

export default function HomeEditorialBg() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      {/* ─── TOP HERO ORGANIC SAGE SWOOSHES ─── */}
      <svg
        viewBox="0 0 1440 760"
        fill="none"
        preserveAspectRatio="xMidYMin slice"
        className="absolute top-0 left-0 w-full h-[760px]"
      >
        {/* Top-left soft curved sage wave */}
        <path
          d="M-60 -20C140 10 240 130 165 260C115 348 15 372 -80 410V-20Z"
          fill="#DCE9DC"
          fillOpacity="0.72"
        />
        <path
          d="M-80 280C40 250 110 310 155 410C195 498 85 565 -80 610V280Z"
          fill="#EAF2E9"
          fillOpacity="0.85"
        />

        {/* Top-right layered dark sage swoosh framing phone mockup */}
        <path
          d="M1500 -30C1280 0 1160 115 1190 255C1216 375 1070 430 980 510C1140 600 1360 560 1500 480V-30Z"
          fill="#DCE9DC"
          fillOpacity="0.78"
        />
        <path
          d="M1500 40C1345 95 1295 215 1335 325C1368 415 1280 475 1205 510C1310 565 1425 535 1500 475V40Z"
          fill="#174F3B"
          fillOpacity="0.22"
        />
        <path
          d="M1500 110C1410 140 1375 215 1405 285C1430 342 1465 360 1500 375V110Z"
          fill="#103D2E"
          fillOpacity="0.26"
        />
      </svg>

      {/* Hero subtle dot grids */}
      <DotGrid className="hidden md:grid absolute top-[210px] left-[3%]" cols={5} rows={5} />
      <DotGrid className="hidden md:grid absolute top-[430px] right-[4%]" cols={4} rows={5} />

      {/* ─── UPPER-MID WAVE (PROBLEMS & FEATURES) ─── */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute top-[740px] left-0 w-full h-[900px]"
      >
        <path
          d="M-60 90C110 130 220 225 180 355C142 478 20 515 -60 560V90Z"
          fill="#D5E2D7"
          fillOpacity="0.58"
        />
        <path
          d="M1500 220C1315 245 1225 350 1255 480C1282 598 1395 660 1500 710V220Z"
          fill="#D9E5DC"
          fillOpacity="0.62"
        />
        <path
          d="M1500 340C1385 370 1340 440 1365 530C1388 610 1445 645 1500 665V340Z"
          fill="#6C9476"
          fillOpacity="0.22"
        />
      </svg>

      {/* Features subtle dot grids */}
      <DotGrid className="hidden lg:grid absolute top-[1480px] left-[2.5%]" cols={4} rows={6} />
      <DotGrid className="hidden lg:grid absolute top-[1780px] right-[2.5%]" cols={5} rows={5} />

      {/* ─── MID WAVE (PREVIEW SECTION) ─── */}
      <svg
        viewBox="0 0 1440 860"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute top-[2050px] left-0 w-full h-[860px]"
      >
        {/* Left flowing organic blob */}
        <path
          d="M-40 180C155 155 310 260 285 430C260 595 95 655 -40 710V180Z"
          fill="#D4E2D6"
          fillOpacity="0.68"
        />
        <path
          d="M-40 310C80 315 160 390 140 500C120 605 35 635 -40 655V310Z"
          fill="#5B8568"
          fillOpacity="0.22"
        />

        {/* Right flowing organic blob */}
        <path
          d="M1480 90C1295 140 1165 270 1205 445C1240 600 1370 655 1480 695V90Z"
          fill="#C9DACB"
          fillOpacity="0.65"
        />
        <path
          d="M1480 260C1355 295 1295 390 1320 495C1345 595 1420 620 1480 635V260Z"
          fill="#4A7659"
          fillOpacity="0.26"
        />
      </svg>

      {/* Preview subtle dot grids */}
      <DotGrid className="hidden lg:grid absolute top-[2650px] left-[3.5%]" cols={5} rows={4} />
      <DotGrid className="hidden lg:grid absolute top-[2820px] right-[3%]" cols={4} rows={5} />

      {/* ─── LOWER WAVE (HOW IT WORKS & PRICING) ─── */}
      <svg
        viewBox="0 0 1440 1000"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className="absolute top-[3300px] left-0 w-full h-[1000px]"
      >
        <path
          d="M-60 120C140 175 235 305 190 465C150 610 30 675 -60 725V120Z"
          fill="#D8E4DA"
          fillOpacity="0.6"
        />
        <path
          d="M1500 160C1320 205 1215 335 1245 505C1275 670 1390 735 1500 785V160Z"
          fill="#CDE0D0"
          fillOpacity="0.58"
        />
        <path
          d="M1500 360C1395 395 1350 480 1375 575C1400 665 1455 705 1500 730V360Z"
          fill="#3E6B4F"
          fillOpacity="0.2"
        />
      </svg>

      {/* ─── BOTTOM CTA ORGANIC WAVES ─── */}
      <svg
        viewBox="0 0 1440 680"
        fill="none"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-[200px] left-0 w-full h-[680px]"
      >
        <path
          d="M-60 220C120 250 220 355 180 495C145 610 30 650 -60 675V220Z"
          fill="#C9DACB"
          fillOpacity="0.62"
        />
        <path
          d="M-60 360C45 380 110 455 90 545C72 620 10 645 -60 660V360Z"
          fill="#285844"
          fillOpacity="0.22"
        />
        <path
          d="M1500 160C1320 210 1225 340 1265 495C1300 625 1405 660 1500 680V160Z"
          fill="#CFE0D1"
          fillOpacity="0.68"
        />
        <path
          d="M1500 320C1385 355 1345 450 1375 545C1400 620 1455 645 1500 660V320Z"
          fill="#285844"
          fillOpacity="0.24"
        />
      </svg>

      {/* Bottom dot grid */}
      <DotGrid className="hidden lg:grid absolute bottom-[520px] right-[5%]" cols={5} rows={4} />
    </div>
  );
}
