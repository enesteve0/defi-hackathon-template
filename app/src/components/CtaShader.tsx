"use client";

import { Dithering } from "@paper-design/shaders-react";
import { useReducedMotion } from "motion/react";

/** A slow dithered texture behind the closing call (a WebGL shader takes literal colours). */
export function CtaShader() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden="true" className="cta-shader pointer-events-none absolute inset-0">
      <Dithering
        colorBack="#0b0f0d"
        colorFront="#4a3814"
        shape="warp"
        type="4x4"
        size={2.5}
        speed={reduce ? 0 : 0.35}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
