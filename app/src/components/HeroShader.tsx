"use client";

import { MeshGradient } from "@paper-design/shaders-react";
import { useReducedMotion } from "motion/react";

/** A WebGL shader takes literal colours, not CSS variables: the page canvas, two ambers and white. */
const COLORS = ["#f6f6f4", "#fdf0d5", "#f8cf7a", "#ffffff"];

/** The hero's moving background. Still under reduced motion; the CSS wash shows if WebGL is missing. */
export function HeroShader() {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden="true" className="hero-shader pointer-events-none absolute inset-0">
      <MeshGradient
        colors={COLORS}
        distortion={0.8}
        swirl={0.15}
        speed={reduce ? 0 : 0.3}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
