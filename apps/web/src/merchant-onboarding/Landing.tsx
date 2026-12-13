import Header from "./Header.tsx";
import Hero from "./Hero.tsx";
import HowItWorks from "./HowItWorks.tsx";
import WhoItsFor from "./WhoItsFor.tsx";
import Footer from "./Footer.tsx";

export default function Home() {
  return (
    <>
      <Header />
      <main className="flex flex-1 flex-col">
        <Hero />
        <HowItWorks />
        <WhoItsFor />
      </main>
      <Footer />
    </>
  );
}
