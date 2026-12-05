"use client";

import { useRef, type ReactNode, type Ref } from "react";
import { Layers, Link2, ShieldCheck } from "lucide-react";
import { AnimatedBeam } from "./magicui/animated-beam";

/** SVG gradient stops take literal colours: the accent and the text colour of the dark surface. */
const BEAM = { start: "#f5b942", stop: "#ecebe4", path: "#3a4741" };

function Node({
  ref,
  icon,
  title,
  text,
  strong = false,
}: {
  ref: Ref<HTMLDivElement>;
  icon: ReactNode;
  title: string;
  text: string;
  strong?: boolean;
}) {
  return (
    <div className="relative z-10 flex w-28 flex-col items-center text-center sm:w-40">
      <div
        ref={ref}
        className={`flex items-center justify-center rounded-2xl border bg-panel ${
          strong ? "size-16 border-lamp text-lamp sm:size-20" : "size-12 border-rule text-paper sm:size-14"
        }`}
      >
        {icon}
      </div>
      <p className="mt-3 text-[0.9375rem] font-semibold text-paper">{title}</p>
      <p className="mt-0.5 text-[0.8125rem] leading-snug text-dim">{text}</p>
    </div>
  );
}

/** Who talks to whom on every swap: the pool asks the hook, the hook reads the frozen Chainlink round. */
export function FlowDiagram() {
  const box = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const hook = useRef<HTMLDivElement>(null);
  const manager = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={box}
      className="surface-dark panel relative flex items-start justify-between gap-2 overflow-hidden px-4 py-8 sm:px-12 sm:py-10"
    >
      <Node ref={feed} icon={<Link2 aria-hidden="true" className="size-5" />} title="Chainlink" text="EUR/USD fiyat akışı" />
      <Node
        ref={hook}
        strong
        icon={<ShieldCheck aria-hidden="true" className="size-7" />}
        title="Seans kancası"
        text="bandı uygular"
      />
      <Node
        ref={manager}
        icon={<Layers aria-hidden="true" className="size-5" />}
        title="Uniswap v4"
        text="PoolManager ve havuz"
      />
      <AnimatedBeam
        containerRef={box}
        fromRef={feed}
        toRef={hook}
        duration={4}
        pathColor={BEAM.path}
        pathOpacity={0.6}
        gradientStartColor={BEAM.start}
        gradientStopColor={BEAM.stop}
      />
      <AnimatedBeam
        containerRef={box}
        fromRef={manager}
        toRef={hook}
        reverse
        duration={4}
        pathColor={BEAM.path}
        pathOpacity={0.6}
        gradientStartColor={BEAM.start}
        gradientStopColor={BEAM.stop}
      />
    </div>
  );
}
