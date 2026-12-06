import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');const loader=read('lib/load-own-recruiting-plan.ts');assert(loader.includes(".eq('parent_user_id',user.id).eq('athlete_user_id',athleteId).eq('status','active')"));assert(loader.includes("if(error||!access)return null"));assert(loader.includes('return loadRecruitingPlanFor(c,user.id,false)'));assert(loader.includes("m.kind!=='advisor_request'"));assert(read('app/parent/page.tsx').includes('events:trackedUpcoming.length,available:sharedUpcoming.length'));assert(read('app/parent/goals/page.tsx').includes('MONTHLY FOCUS'));assert(!read('app/parent/goals/page.tsx').includes('WeeklyRecruitingMomentum'));assert(read('app/players/[id]/page.tsx').includes('recentDatedActivity(interactions,5)'));assert(read('components/ConnectionsBoard.tsx').includes('.sort(headCoachFirst)')&&read('app/parent/connections/page.tsx').includes('readOnly allowHistory={false}'));console.log('Parent scoped shared plan, event counts, monthly focus, activity order and Connections checks passed.');
assert(read('app/parent/discover/page.tsx').includes('Compare Schools')&&read('app/parent/discover/page.tsx').includes('SchoolFitDetailsModal'));assert(read('app/parent/events/page.tsx').includes('My Athlete')&&read('app/parent/events/page.tsx').includes('RSVP: Going'));assert(read('components/ParentAthleteSwitcher.tsx').includes("url.pathname='/players/'+id"));

const player360=read('app/players/[id]/page.tsx');
assert(player360.includes('data-player360-column="main"')&&player360.includes('data-player360-column="context"'));
assert(player360.indexOf('Priority Schools (')<player360.indexOf('data-player360-column="context"'));
assert(player360.indexOf('PLAYER PROFILE')>player360.indexOf('data-player360-column="context"'));
assert(player360.includes('CollegeLogo')&&player360.includes('No upcoming events marked Going.'));
assert(player360.includes('activeCoachCount')&&player360.includes('["Planned Events", plannedEvents.length'));
assert(player360.includes('advisor && !preview.active')&&player360.includes('athleteView && !preview.active'));
console.log('Shared Player 360 column layout, planned events, compact activity and role controls checks passed.');

const sharedFocus=read('components/MonthlyFocus.tsx'),parentGame=read('app/parent/goals/page.tsx'),athleteGame=read('app/game-plan/page.tsx');
assert(parentGame.includes('title="Game Plan"')&&read('components/AppShell.tsx').includes("[parentHref('/parent/goals'),'Game Plan',Target]"));
assert(parentGame.includes('<MonthlyFocus')&&athleteGame.includes('<MonthlyFocus')&&parentGame.includes('name={name} readOnly'));
assert(sharedFocus.includes('return readOnly?<div')&&sharedFocus.includes('!readOnly&&<button')&&sharedFocus.includes('Previously selected'));
assert(parentGame.includes("m.kind!=='task'")&&parentGame.includes('Current Next Steps')&&parentGame.includes("parentCan(ctx,'view_game_plan')"));
assert(loader.includes('goalProgress,plannedEvents')&&athleteGame.includes('result.goalProgress'));
console.log('Shared Game Plan naming, monthly goal progress and read-only rendering checks passed.');

const supportRows=read('components/ParentSupportRows.tsx');
assert(read('app/parent/page.tsx').includes('<ParentSupportRows items={help} hrefFor={ph}/>')&&parentGame.includes('<ParentSupportRows items={support} hrefFor={ph}/>'));
assert(supportRows.includes('divide-y')&&supportRows.includes('ChevronRight'));
assert(sharedFocus.includes('readOnly&&rows.length===3?"xl:grid-cols-3"'));
assert(parentGame.includes('{moves.length>0&&nextStepsSection}')&&parentGame.includes('{!moves.length&&nextStepsSection}'));
assert(parentGame.indexOf('{moves.length>0&&nextStepsSection}')<parentGame.indexOf('CURRENT RECRUITING FOCUS')&&parentGame.indexOf('{!moves.length&&nextStepsSection}')>parentGame.indexOf('<MonthlyFocus'));
console.log('Parent Game Plan compact shared guidance, responsive goals and outstanding-task priority checks passed.');

const contextInfo=read('components/ContextInfo.tsx');
assert(parentGame.includes('<ContextInfo label="How recruiting recommendations work">')&&athleteGame.includes('<ContextInfo label="How recruiting recommendations work">')&&sharedFocus.includes('<ContextInfo label="How monthly goals and progress work">'));
assert(contextInfo.includes('aria-expanded={open}')&&contextInfo.includes('aria-controls={id}')&&contextInfo.includes("event.key==='Escape'")&&contextInfo.includes("'pointerdown'"));
assert(!parentGame.includes('<b>Your role:</b>')&&parentGame.includes('No outstanding Next Steps.'));
assert(sharedFocus.includes('carry||priorCount>0')&&!sharedFocus.includes('selected&&!isStageGoal(stage,g.title)')&&sharedFocus.includes('aria-pressed={selected}'));
assert(sharedFocus.includes('Progress temporarily unavailable.')&&sharedFocus.includes('Progress tracked manually.')&&sharedFocus.includes('role="progressbar"'));
assert(athleteGame.includes('Gmail replies are not imported')&&athleteGame.includes('Check Gmail before following up'));
console.log('Game Plan concise copy, accessible contextual help, goal notice and visible warnings checks passed.');

const parentOffers=read('app/parent/offers/page.tsx'),offerComparison=read('components/OfferComparison.tsx'),ownOffers=read('app/offers/page.tsx');
for(const page of [parentGame,read('app/parent/page.tsx')]){assert(page.includes("href:'/parent/offers?view=compare'")&&page.includes("href:'/parent/offers?view=deadlines'")&&page.includes("title:'Discuss your athlete’s top schools'"))}
assert(parentOffers.includes(".eq('parent_user_id',user.id).eq('athlete_user_id',athleteId).eq('status','active')")&&parentOffers.includes("if(error||!access)return <Unavailable/>"));
assert(parentOffers.indexOf("if(error||!access)return <Unavailable/>")<parentOffers.indexOf('const admin=createAdminClient()')&&parentOffers.includes(".eq('role','super_owner')"));
assert(parentOffers.includes('view={view} readOnly')&&!/\.upsert\(|\.insert\(|\.update\(|\.delete\(|<form\b|['"]use server['"]/.test(parentOffers));
assert(offerComparison.includes('!readOnly&&renderStatus')&&offerComparison.includes('!readOnly&&renderManage')&&offerComparison.includes('!readOnly&&<p')&&ownOffers.includes('renderStatus={o=>')&&ownOffers.includes('renderManage={o=>'));
assert(loader.includes("(parent?admin:c).from('athlete_school_offers')"));
assert(player360.includes('/parent/offers?view=deadlines')&&parentGame.includes("m.kind==='offer_deadline'?'/parent/offers?view=deadlines'"));
console.log('Parent offer destinations, scoped read-only projection, shared comparison and deadline checks passed.');

assert.doesNotMatch(read('app/parent/events/page.tsx'),/Why events matter:/,'Parent Events should not repeat instructional banners');
assert.match(read('app/parent/events/page.tsx'),/An RSVP is not proof of attendance/,'Retain the attendance data limitation');

const parentDiscoverCopy=read('app/parent/discover/page.tsx');assert(!parentDiscoverCopy.includes('<b>Keep in mind:</b>')&&!parentDiscoverCopy.includes('Same full school directory tools available to the athlete.')&&parentDiscoverCopy.includes('School matches reflect preferences, not coach interest.')&&parentDiscoverCopy.includes('<ContextInfo label="How school recommendations work">')&&parentDiscoverCopy.includes('Major matches use IPEDS program data. Unverified schools are listed separately.'));console.log('Parent Find Schools concise copy and visible data caveats checks passed.');

const scopeBoundary=read('components/AthleteContextBoundary.tsx');assert(scopeBoundary.includes('query.get(\'athlete\')')&&scopeBoundary.includes('<Page key={key}/>'));for(const route of ['page','connections/page','goals/page','journey/page','events/page','discover/page'])assert(read('app/parent/'+route+'.tsx').includes('<AthleteContextBoundary page='));assert(player360.includes('<AthleteContextBoundary page='));assert(read('app/parent/page.tsx').includes('href="/access-requests" className="btn !py-2"'));assert(parentDiscoverCopy.includes('JSON.stringify({locations,athleteId,previewRole,previewAthlete})'));assert(!read('app/api/maps/driving-times/route.ts').includes('permissions?.view_discovery'));assert(parentDiscoverCopy.includes('!athletePassed.has(s.id)')&&parentDiscoverCopy.includes('differentPool.filter')&&parentDiscoverCopy.includes('search_aliases'));assert(read('app/discover/page.tsx').includes("from '@/lib/discovery-variety'")&&parentDiscoverCopy.includes("from '@/lib/discovery-variety'"));const fitView=read('components/SchoolFitPreferences.tsx');assert(fitView.includes('showModal()')&&fitView.includes('Read-only ·')&&!fitView.includes('Only the athlete can update their preferences.')&&fitView.includes('max_annual_cost')&&fitView.includes('top_priorities')&&!/\.upsert\(|\.insert\(|\.update\(|\.delete\(|athlete_preference_signals/.test(fitView));assert(parentDiscoverCopy.includes('<SchoolFitPreferences')&&player360.includes('<SchoolFitPreferences'));console.log('Parent finalization context, selected-athlete travel, shared discovery criteria and read-only preferences checks passed.');

const fitCompact=fitView.slice(fitView.indexOf('return <>{compact?'),fitView.indexOf('<dialog ref='));assert(fitCompact.includes('<PriorityChips')&&fitCompact.includes('Maximum annual all-in cost')&&fitCompact.includes('Distance from home')&&!fitCompact.includes('Academic interests'));assert(fitView.includes("g.rows.length%2===1&&index===g.rows.length-1")&&fitView.includes('sm:col-span-2')&&fitView.includes("title:'Additional context',rows:[['Athlete notes'")&&fitView.includes("'Not set'")&&fitView.includes('aria-haspopup="dialog"'));const connectionCopy=read('app/parent/connections/page.tsx');assert(connectionCopy.includes('school and coach relationships.')&&!connectionCopy.includes('<b>Your role:</b>')&&!connectionCopy.includes('Review recruiting progress while keeping decisions')&&connectionCopy.includes("parentCan(ctx,'view_connections')")&&connectionCopy.includes('readOnly allowHistory={false}'));console.log('Fit Preferences final card and modal polish, concise Parent Connections and retained read-only access checks passed.');

const staffConnections=read('components/StaffConnectionsBoard.tsx'),workspaceTabs=read('components/WorkspaceTabs.tsx');assert(staffConnections.includes('resolveStaffAthleteScope(c,user.id,context,activeView)')&&staffConnections.includes('const ids=resolved.ids')&&staffConnections.includes('readOnly embedded')&&staffConnections.includes('By School')&&staffConnections.includes('By Coach')&&staffConnections.includes('By Athlete'));assert(staffConnections.includes("view==='schools'")&&staffConnections.includes("view==='coaches'")&&staffConnections.includes("view==='athletes'")&&staffConnections.includes('hrefContext={href=>contextHref(href,player)}')&&staffConnections.includes("initialFocus==='coaches'"));assert(workspaceTabs.includes('role="tablist"')&&workspaceTabs.includes('aria-selected={active}')&&workspaceTabs.includes('role="tabpanel"')&&workspaceTabs.includes('ArrowRight')&&workspaceTabs.includes('border-red-600'));console.log('Staff Connections scoped relationship tabs and keyboard navigation regression checks passed.');
