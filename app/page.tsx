import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCircle2,
  Compass, FileSpreadsheet, Handshake, Mail, ShieldCheck, Sparkles,
  Target, Upload, Users, Building2, ListChecks, TrendingUp,
  UserRoundCheck, Menu, LayoutDashboard, ClipboardCheck, School, FileText, History,
} from 'lucide-react';
import PublicProductTour from '@/components/PublicProductTour';

export const metadata: Metadata = {
  title: 'RLTNL Recruiting | Recruiting Happens in the Follow-Through',
  description: 'Recruiting happens in the follow-through. RLTNL Recruiting helps travel softball organizations, high school teams, athletes, families and advisors manage coach relationships, send recruiting emails through optional Gmail integration, compare scholarship offers and plan next steps.',
};

const steps = [
  { number: '01', title: 'Find your fit', description: 'Discover colleges that align with your academic, athletic, financial and personal goals.', icon: Compass },
  { number: '02', title: 'Build relationships', description: 'Connect with college coaches, organize school relationships and track recruiting interest.', icon: Handshake },
  { number: '03', title: 'Show up prepared', description: 'Prepare for camps, showcases and campus visits. Capture what you learn and identify next steps.', icon: CalendarDays },
  { number: '04', title: 'Follow through', description: 'Send personalized recruiting emails through Gmail, log coach responses and stay on top of follow-ups.', icon: Mail },
  { number: '05', title: 'Track the journey', description: 'Track recruiting progress, evaluate scholarship offers and make an informed college decision.', icon: TrendingUp },
];
function SectionEyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-black uppercase tracking-[.2em] text-[#D01C29]">{children}</p>;
}
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-3 max-w-3xl text-[clamp(2rem,4vw,3.25rem)] font-black leading-[1.08] tracking-[-.045em] text-slate-950">{children}</h2>;
}
function SectionDescription({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">{children}</p>;
}
function PreviewChrome({ children, label }: { children: React.ReactNode; label: string }) {
  return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_22px_65px_-38px_rgba(16,24,40,.35)]">
    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-3">
      <div className="flex items-center gap-1.5" aria-hidden="true"><span className="h-2 w-2 rounded-full bg-slate-300"/><span className="h-2 w-2 rounded-full bg-slate-300"/><span className="h-2 w-2 rounded-full bg-slate-300"/></div>
      <span className="text-[10px] font-black uppercase tracking-[.14em] text-slate-500">{label}</span>
      <span className="w-8" />
    </div>{children}
  </div>;
}
function HeroPreview() {
  return <div className="relative mx-auto w-full max-w-[540px]">
    <div className="pointer-events-none absolute -right-4 -top-5 h-32 w-32 rounded-full bg-red-100/80 blur-3xl" aria-hidden="true" />
    <PreviewChrome label="Game Plan">
      <div className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3"><div><div className="text-[11px] font-bold text-[#D01C29]">RECRUITING GAME PLAN</div><h3 className="mt-1 text-xl font-black tracking-tight">Know your next step.</h3></div><div className="rounded-xl bg-red-50 p-3 text-[#D01C29]"><Target size={23}/></div></div>
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {[['Schools','12'],['Connections','8'],['Next steps','3']].map(([name,value])=><div key={name} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"><p className="text-[10px] font-semibold text-slate-500">{name}</p><p className="mt-1 text-2xl font-black">{value}</p></div>)}
        </div>
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50/70 p-3.5">
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wide text-[#D01C29]"><Sparkles size={15}/> Your next best move</div>
          <p className="mt-2 text-sm font-bold text-slate-900">Follow up after your prospect camp</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">Capture what you learned and keep the conversation going.</p>
          <div className="mt-3 inline-flex items-center gap-1 text-xs font-black text-[#D01C29]">Open event follow-up <ArrowRight size={13}/></div>
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3 rounded-lg border border-slate-100 p-3"><div className="rounded-lg bg-slate-100 p-2 text-slate-600"><Mail size={17}/></div><div className="min-w-0 flex-1"><p className="text-xs font-bold">Review a coach reply</p><p className="text-[11px] text-slate-500">Keep the relationship moving</p></div><span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">Review</span></div>
          <div className="flex items-center gap-3 rounded-lg border border-slate-100 p-3"><div className="rounded-lg bg-slate-100 p-2 text-slate-600"><CalendarDays size={17}/></div><div className="min-w-0 flex-1"><p className="text-xs font-bold">Prepare for an upcoming event</p><p className="text-[11px] text-slate-500">Arrive with a plan</p></div><ArrowRight size={15} className="text-slate-400"/></div>
        </div>
      </div>
    </PreviewChrome>
  </div>;
}

function RoleCard({ icon: Icon, title, tagline, description, items }: { icon: typeof Users; title: string; tagline: string; description: string; items: string[] }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#D01C29]"><Icon size={22}/></div><h3 className="mt-5 text-lg font-black">{title}</h3><p className="mt-2 text-sm font-black text-[#D01C29]">{tagline}</p><p className="mt-2 text-sm leading-6 text-slate-600 lg:min-h-[96px]">{description}</p><ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">{items.map(item=><li key={item} className="flex gap-2 text-xs font-semibold leading-5 text-slate-700"><Check size={15} className="mt-0.5 shrink-0 text-[#D01C29]"/>{item}</li>)}</ul></article>;
}

export default function Home() {
  return <div className="min-h-screen bg-white text-slate-950">
    <a href="#main" className="rr-skip-link">Skip to content</a>
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/" aria-label="RLTNL Recruiting home" className="flex shrink-0 items-center">
          <img src="/RLTNL%20Recruiting%20Horizontal.png" alt="RLTNL Recruiting" className="h-auto w-[128px] object-contain sm:w-[170px] md:w-[205px]"/>
        </Link>
        <div className="hidden items-center gap-5 lg:flex">
          <a href="#features" className="text-sm font-bold text-slate-600 transition hover:text-[#D01C29]">Features</a>
          <a href="#how-it-works" className="text-sm font-bold text-slate-600 transition hover:text-[#D01C29]">How It Works</a>
          <a href="#organizations" className="text-sm font-bold text-slate-600 transition hover:text-[#D01C29]">Organizations</a>
          <Link href="/signup" className="text-sm font-bold text-slate-600 transition hover:text-[#D01C29]">Join Your Team</Link>
          <Link href="/login" className="text-sm font-bold text-slate-600 transition hover:text-[#D01C29]">Sign In</Link>
          <Link href="/demo" className="btn btn-red px-4 py-2.5 text-sm">Request a Demo <ArrowRight size={15}/></Link>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <Link href="/demo" className="btn btn-red px-3 py-2 text-xs sm:text-sm"><span className="sm:hidden">Demo</span><span className="hidden sm:inline">Request a Demo</span> <ArrowRight size={14}/></Link>
          <details className="group relative">
            <summary aria-label="Open navigation menu" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 text-slate-800 [&::-webkit-details-marker]:hidden"><Menu size={21}/></summary>
            <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-[220px] rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {[['Features','#features'],['How It Works','#how-it-works'],['Organizations','#organizations'],['Join Your Team','/signup'],['Sign In','/login']].map(([name,href])=><a key={name} href={href} className="block rounded-lg px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 hover:text-[#D01C29]">{name}</a>)}
            </div>
          </details>
        </div>
      </nav>
    </header>

    <main id="main">
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-white to-slate-50">
        <div className="mx-auto grid max-w-7xl items-center gap-9 px-5 pb-14 pt-11 sm:gap-12 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1.03fr_.97fr] lg:gap-16">
          <div>
            <SectionEyebrow>Recruiting built on relationships</SectionEyebrow>
            <h1 className="mt-5 max-w-[660px] text-[clamp(2.55rem,6.1vw,5.1rem)] font-black leading-[1.04] tracking-[-.055em]">Recruiting happens in the <span className="text-[#D01C29]">follow-through.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600 sm:text-xl">Getting noticed is only the beginning. RLTNL helps athletes, families and advisors turn coach conversations, camps and recruiting activity into stronger relationships and clear next steps.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/demo" className="btn btn-red w-full justify-center px-5 py-3 text-sm sm:w-auto">Bring RLTNL to Your Organization <ArrowRight size={17}/></Link>
              <Link href="/signup" className="btn w-full justify-center px-5 py-3 text-sm sm:w-auto">Have a Team Code? Join <ArrowUpRight size={16}/></Link>
            </div>
            <p className="mt-4 max-w-xl text-xs leading-5 text-slate-500">New to RLTNL? Request a demo for your organization or high school team. A team invitation is required to sign up. Already invited? Join using your team code.</p>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#D01C29]"/> Athletes first</span><span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#D01C29]"/> Families supported</span><span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#D01C29]"/> Advisors connected</span><span className="flex items-center gap-1.5"><CheckCircle2 size={15} className="text-[#D01C29]"/> Organizations informed</span></div>
          </div>
          <HeroPreview/>
        </div>
      </section>

      <section id="organizations" className="scroll-mt-20 border-y border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[1fr_.95fr] lg:gap-14">
          <div>
            <SectionEyebrow>For travel clubs and high school teams</SectionEyebrow>
            <SectionTitle>Give your recruiting program a connected system.</SectionTitle>
            <SectionDescription>Help advisors stay aligned, give athletes a consistent process, and see recruiting activity across your organization without piecing it together from spreadsheets and group texts.</SectionDescription>
            <ul className="mt-7 space-y-3">{[
              ['Simpler onboarding','Invite athletes and families using team signup codes.'],
              ['More consistent advisor coverage','Assign advisors to athletes and coordinate coach conversations, follow-ups and support.'],
              ['Better organization visibility','See recruiting progress, activity and outcomes across teams in one place.'],
            ].map(([title,desc])=><li key={title} className="flex gap-3"><CheckCircle2 size={19} className="mt-1 shrink-0 text-[#D01C29]"/><div><p className="text-sm font-black">{title}</p><p className="mt-1 text-sm leading-6 text-slate-600">{desc}</p></div></li>)}</ul>
            <Link href="/demo" className="btn btn-red mt-8 px-5 py-3">Request an Organization Demo <ArrowRight size={17}/></Link>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex items-center gap-3"><div className="rounded-xl bg-red-50 p-3 text-[#D01C29]"><Building2 size={24}/></div><div><p className="text-xs font-black uppercase tracking-wide text-[#D01C29]">Organization recruiting</p><h3 className="text-xl font-black">From teams to follow-through.</h3></div></div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                {icon:Users,title:'Team onboarding',desc:'Invitations and role-based access'},
                {icon:ListChecks,title:'Advisor coverage',desc:'Assignments and recruiting support'},
                {icon:ClipboardCheck,title:'Recruiting Board',desc:'Progress across your athletes'},
                {icon:School,title:'Reports and outcomes',desc:'Visibility for organization leaders'},
              ].map(({icon:Icon,title,desc})=><div key={title} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><Icon size={20} className="text-[#D01C29]"/><h4 className="mt-3 text-sm font-black">{title}</h4><p className="mt-1 text-xs leading-5 text-slate-600">{desc}</p></div>)}
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24">
        <SectionEyebrow>Inside RLTNL Recruiting</SectionEyebrow>
        <SectionTitle>See the system behind the follow-through.</SectionTitle>
        <SectionDescription>Explore how athletes plan next steps, manage relationships, send recruiting emails and track their journey, with guidance from their support teams.</SectionDescription>
        <div className="mt-9"><PublicProductTour/></div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 bg-slate-950 text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <p className="text-[11px] font-black uppercase tracking-[.2em] text-red-300">The recruiting lifecycle</p>
          <h2 className="mt-3 max-w-3xl text-[clamp(2rem,4vw,3.2rem)] font-black leading-[1.08] tracking-[-.04em]">Every step matters. Especially the next one.</h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">One connected journey, from exploring schools to making a decision.</p>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map(({number,title,description,icon:Icon})=><div key={number} className="rounded-2xl border border-white/15 bg-white/[.055] p-5"><div className="flex items-center justify-between"><span className="text-xs font-black text-red-300">{number}</span><Icon size={21} className="text-slate-300"/></div><h3 className="mt-7 text-lg font-black">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-300">{description}</p></div>)}
          </div>
        </div>
      </section>

      <section id="recruiting-email" className="scroll-mt-20 border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl items-start gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.9fr_1.1fr] lg:gap-14">
          <div>
            <SectionEyebrow>Recruiting communications</SectionEyebrow>
            <SectionTitle>Build relationships. Keep the conversation going.</SectionTitle>
            <SectionDescription>Recruiting is more than getting noticed. Connect your Gmail account, communicate directly with college coaches and keep your recruiting conversations organized in one place.</SectionDescription>
            <div className="mt-7 flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <ShieldCheck size={24} className="mt-0.5 shrink-0 text-[#D01C29]"/>
              <div><h3 className="text-sm font-black">You're always in control.</h3><p className="mt-2 text-sm leading-6 text-slate-600">Connecting Gmail is optional and separate from signing in. RLTNL requests only permission to send emails on your behalf, and you decide when each message is sent. You can disconnect Gmail and revoke access at any time.</p><Link href="/privacy" className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-red-700 hover:underline">Learn more in our Privacy Policy <ArrowRight size={14}/></Link></div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {icon:Mail,title:'Connected Gmail',desc:'Send personalized recruiting emails directly from your own Gmail account.'},
              {icon:FileText,title:'Email templates & drafts',desc:'Start with recruiting templates or write your own. Save unfinished messages in your browser and continue later.'},
              {icon:History,title:'Communication history',desc:'Automatically record outgoing recruiting emails and manually log coach responses in your recruiting history.'},
              {icon:ListChecks,title:'Purposeful follow-through',desc:'Know when to reach out, what to communicate and what to do next.'},
            ].map(({icon:Icon,title,desc})=><article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#D01C29]"><Icon size={22}/></div><h3 className="mt-4 text-base font-black">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{desc}</p></article>)}
          </div>
        </div>
      </section>

      <section id="roles" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8 sm:py-24">
        <SectionEyebrow>One platform. Connected roles.</SectionEyebrow>
        <SectionTitle>Everyone has a role. Everyone stays connected.</SectionTitle>
        <SectionDescription>From athletes managing their next steps to advisors providing guidance and organizations tracking progress, RLTNL brings the recruiting process together while keeping athletes in control of their information.</SectionDescription>
        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RoleCard icon={Target} title="Athletes" tagline="Own your journey." description="Build relationships, pursue opportunities and take control of your recruiting future." items={['Discover colleges that fit your goals','Email coaches and manage relationships','Know your next best recruiting move','Prepare for camps and visits','Compare offers and make informed decisions','Quickly copy profile details into college questionnaires']}/>
          <RoleCard icon={Users} title="Parents & guardians" tagline="Support the journey." description="Stay informed and help your athlete navigate important decisions without taking over." items={['Stay connected to recruiting progress','Understand upcoming priorities and events','Evaluate scholarship offers and college costs','Support your athlete without taking over']}/>
          <RoleCard icon={UserRoundCheck} title="Advisors" tagline="Guide the journey." description="Provide direction, advocate for your athletes and help them turn recruiting opportunities into meaningful next steps." items={['Monitor assigned athletes’ recruiting progress','Review recorded recruiting communications','Recommend schools and next steps','Identify athletes who need additional support']}/>
          <RoleCard icon={Building2} title="Organization admins" tagline="Connect the journey." description="Unify your recruiting program and give every athlete a consistent foundation for success." items={['Track recruiting progress across teams','Manage athlete and advisor assignments','Visualize recruiting pipelines','Analyze recruiting activity and outcomes']}/>
        </div>
      </section>

      <section id="scholarship-offers" className="scroll-mt-20 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.9fr_1.1fr] lg:gap-14">
          <div>
            <SectionEyebrow>Make an informed decision</SectionEyebrow>
            <SectionTitle>An offer is more than a number.</SectionTitle>
            <SectionDescription>Compare scholarship offers side by side. Understand academic and athletic aid, estimated college costs and the financial implications of each opportunity before making your decision.</SectionDescription>
            <p className="mt-6 text-base font-black leading-7">Compare the opportunity. Understand the investment. Choose your future.</p>
          </div>
          <PreviewChrome label="Compare Offers">
            <div className="p-4 sm:p-6">
              <h3 className="text-xl font-black">Compare Offers</h3><p className="mt-1 text-xs text-slate-500">Illustrative financial comparison</p>
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[310px] text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50"><tr><th scope="col" className="p-3 text-slate-500">Estimated costs &amp; aid</th><th scope="col" className="p-3 text-right font-black">College A</th><th scope="col" className="p-3 text-right font-black">College B</th></tr></thead>
                  <tbody>{[
                    ['Annual cost','$38,000','$42,000'],['Athletic aid','$10,000','$14,000'],['Academic aid','$15,000','$12,000'],['Annual net cost','$13,000','$16,000'],['Four-year estimate','$52,000','$64,000'],
                  ].map(([label,one,two],i)=><tr key={label} className={'border-t border-slate-200 '+(i===3?'bg-red-50 font-black text-slate-950':i===4?'bg-slate-50 font-bold':'text-slate-700')}><th scope="row" className="p-3 text-left">{label}</th><td className="whitespace-nowrap p-3 text-right tabular-nums">{one}</td><td className="whitespace-nowrap p-3 text-right tabular-nums">{two}</td></tr>)}</tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">Examples only. Four-year estimates assume annual costs and aid remain unchanged; actual costs, eligibility and renewal terms may vary.</p>
            </div>
          </PreviewChrome>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4"><div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center sm:p-5"><FileSpreadsheet className="mx-auto text-slate-700" size={26}/><p className="mt-3 text-xs font-black sm:text-sm">Your history</p><p className="mt-1 text-[11px] leading-4 text-slate-500">Schools · Coaches · Activity</p></div><ArrowRight size={20} className="text-[#D01C29]"/><div className="min-w-0 rounded-xl border border-red-200 bg-red-50 p-3 text-center sm:p-5"><Upload className="mx-auto text-[#D01C29]" size={26}/><p className="mt-3 text-xs font-black sm:text-sm">RLTNL Recruiting</p><p className="mt-1 text-[11px] leading-4 text-slate-500">Review · Import · Continue</p></div></div>
              <p className="mt-4 text-center text-xs leading-5 text-slate-500">Guided recruiting-history import supports Excel and CSV files with review before import.</p>
            </div>
          </div>
          <div className="order-1 lg:order-2">
            <SectionEyebrow>Bring your recruiting history</SectionEyebrow><SectionTitle>You don't have to start over.</SectionTitle>
            <SectionDescription>Already using spreadsheets to track schools, coaches and recruiting activity? Bring the work you've done into RLTNL Recruiting and keep your momentum.</SectionDescription>
            <p className="mt-5 text-base font-black">Your recruiting history should move with you.</p>
          </div>
        </div>
      </section>

      <section className="bg-[#D01C29] text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 text-center sm:px-8 sm:py-20">
          <p className="text-[11px] font-black uppercase tracking-[.2em] text-red-100">Ready for the next step?</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-[clamp(2rem,4vw,3.3rem)] font-black leading-[1.1] tracking-[-.04em]">RLTNL: Relationships lead to the next level.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-red-50">Bring RLTNL Recruiting to your travel or club organization or high school team, or join an existing team with your signup code.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/demo" className="btn w-full border-white bg-white px-6 py-3 text-sm font-black text-slate-950 sm:w-auto">Request an Organization Demo <ArrowRight size={17}/></Link>
            <Link href="/signup" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/70 px-6 py-3 text-sm font-black text-white transition-colors hover:bg-white/10 sm:w-auto">Have a Team Code? Join Now <ArrowUpRight size={17}/></Link>
          </div>
        </div>
      </section>
    </main>
    <footer className="border-t border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <img src="/RLTNL%20Recruiting%20Horizontal.png" alt="RLTNL Recruiting" className="h-auto w-[180px] object-contain"/>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-semibold text-slate-500"><a href="#features" className="hover:text-slate-900">Features</a><a href="#organizations" className="hover:text-slate-900">Organizations</a><Link href="/demo" className="hover:text-slate-900">Request a Demo</Link><Link href="/login" className="hover:text-slate-900">Sign In</Link><Link href="/signup" className="hover:text-slate-900">Join Your Team</Link><Link href="/privacy" className="hover:text-slate-900">Privacy Policy</Link><Link href="/terms" className="hover:text-slate-900">Terms of Service</Link><a href="mailto:bobwad01@gmail.com" className="hover:text-slate-900">Contact / Support</a></div>
    </div><div className="mx-auto max-w-7xl border-t border-slate-100 px-5 py-4 text-xs text-slate-500 sm:px-8">© {new Date().getFullYear()} RLTNL. All rights reserved.</div></footer>
  </div>;
}
