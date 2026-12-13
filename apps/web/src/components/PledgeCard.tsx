import type { Category } from "../api/types.ts"
import { experiencePhoto } from "../lib/experiencePhotos.ts"

/* "Commit to open" (Kaya, Dec 12, community moment): a partner adds a class once enough neighbors commit. Nobody pays
   unless it opens, and even then the concierge holds the seat and asks before paying. Counts are sample data. */
export function PledgeCard({ joined, onToggle, studio, cls, when, have, need, category }: { joined: readonly string[]; onToggle: (key:string) => void; studio: string; cls: string; when: string; have: number; need: number; category: Category }) {
  const key = studio + "/" + cls
  const inn = joined.includes(key)
  const n = have + (inn ? 1 : 0);
  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-[#e1e3e4] bg-white">
      <img className="h-[84px] w-full object-cover" src={experiencePhoto({ title: cls, category })} alt="" loading="lazy" />
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <span className="self-start rounded-full border-[1.5px] border-[#e0ccac] px-2.5 py-0.5 text-[12px] font-medium text-gold">Opens if {need} neighbors commit</span>
        <div><p className="text-[16px] font-medium leading-tight">{cls}</p><p className="mt-1 text-[12.5px] text-[#6b6b6b]">{studio} · {when}</p></div>
        <div>
          <div className="flex justify-between text-[12.5px]"><span>{n >= need ? "It’s happening" : `${n} of ${need} committed`}</span><span className="text-[#6b6b6b]">{Math.max(0, need - n)} to go</span></div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#f0f0f0]"><div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (n / need) * 100)}%`, background: n >= need ? "#1f8a4c" : "#8d6100" }} /></div>
        </div>
        {inn ? (
          <div className="mt-auto flex flex-col gap-1.5">
            <p className="text-[13px] font-medium text-good">You&rsquo;re in</p>
            <p className="text-[12.5px] text-[#6b6b6b]">Demo commitment only. No seats are held or charged.</p>
            <button onClick={() => onToggle(key)} className="self-start text-[12.5px] text-[#6b6b6b] underline underline-offset-4">Leave</button>
          </div>
        ) : (
          <button onClick={() => onToggle(key)} className="mt-auto h-10 rounded-full bg-[#000a14] text-[14px] font-medium text-white">Count me in</button>
        )}
      </div>
    </article>
  );
}
