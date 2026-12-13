/* Every desktop page change eases in instead of cutting (Kaya, Dec 13: "switching between pages feels abrupt").
   A template remounts on each navigation, so this runs once per page. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="os-page">{children}</div>;
}
