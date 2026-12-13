import { Suspense } from "react";
import OnboardingFlow from "@/components/OnboardingFlow";

// The onboarding runs full-screen with its own minimal chrome, like Airbnb's host flow.
export default function OnboardingPage() {
  return (
    <main className="flex min-h-screen flex-1 flex-col">
      <Suspense fallback={null}>
        <OnboardingFlow />
      </Suspense>
    </main>
  );
}
