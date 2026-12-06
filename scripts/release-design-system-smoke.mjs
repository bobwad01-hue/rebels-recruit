import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const g=read('app/globals.css'),p=read('app/polish.css'),shell=read('components/AppShell.tsx');
assert(!g.includes('button:not(:disabled):not([aria-disabled="true"]):hover'));assert(!g.includes('button:has(.lucide-archive)'));assert(!g.includes('button:not([aria-label]),a.font-bold'));
assert(p.includes('.rr-app-shell .btn:disabled')&&p.includes('--rr-disabled-bg'));assert(p.includes('.rr-app-shell .rr-nav-link[aria-current="page"]'));assert(p.includes('.rr-app-shell .rr-mobile-nav a[aria-current="page"]'));assert(p.includes('100dvh - 2rem'));
for(const cls of ['rr-stage-offer','rr-stage-visit','rr-stage-committed'])assert(p.includes('.'+cls+'{--stage-bg:'));
assert(shell.includes('rr-app-shell min-h-screen')&&shell.includes('rr-sidebar')&&shell.includes('rr-mobile-nav'));assert(read('components/PageHeader.tsx').includes('rr-page-header-actions'));assert(read('components/ProductUI.tsx').includes('rr-page-frame')&&read('components/ProductUI.tsx').includes('rr-state-panel'));
for(const path of ['components/QuickAddMenu.tsx','components/CalendarAttendanceModal.tsx'])assert(read(path).includes('rr-dialog-panel')&&read(path).includes('rr-dialog-close'));
console.log('Shared design tokens, scoped controls, disabled states, navigation, dialogs and semantic stage checks passed.');
