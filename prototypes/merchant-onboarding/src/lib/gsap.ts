"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

// GSAP is for the big moments (the go-live sequence, the pinned merchant scroll). Subtle interactions use Motion.
gsap.registerPlugin(useGSAP, SplitText, DrawSVGPlugin, ScrollTrigger);

export { gsap, useGSAP, SplitText, ScrollTrigger };
