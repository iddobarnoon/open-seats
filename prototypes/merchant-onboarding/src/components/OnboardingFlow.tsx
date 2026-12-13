"use client";

import dynamic from "next/dynamic";

// The flow restores a draft from localStorage, so it renders on the client only.
const Inner = dynamic(() => import("@/components/OnboardingFlowInner"), {
  ssr: false,
  loading: () => <div className="mx-auto w-full max-w-5xl px-6 py-16 text-sm text-label">Loading…</div>,
});

export default function OnboardingFlow() {
  return <Inner />;
}
