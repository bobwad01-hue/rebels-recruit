import {Suspense} from 'react';
import AppShell from '@/components/AppShell';
import AthleteEmailWorkspace from '@/components/AthleteEmailWorkspace';

export default function ComposeEmailPage(){
 return <AppShell><div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">
  <Suspense fallback={<div className="card p-6 muted">Loading email...</div>}><AthleteEmailWorkspace/></Suspense>
 </div></AppShell>;
}
