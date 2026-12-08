/**
 * Shared light-dismiss contract for action popovers, not content accordions.
 * Native details can opt in with data-action-menu; ellipsis-only summaries
 * are also recognized for existing and future menus.
 * Controlled menus mark their wrapper and expanded toggle explicitly.
 */
const ELLIPSIS_ICON='.lucide-ellipsis,.lucide-ellipsis-vertical,.lucide-more-horizontal,.lucide-more-vertical';
type OpenActionMenu={root:HTMLElement;trigger:HTMLElement;close:()=>void};

export function getOpenActionMenus(doc:Document):OpenActionMenu[]{
 const menus:OpenActionMenu[]=[];
 for(const root of doc.querySelectorAll<HTMLDetailsElement>('details[open]')){
  const trigger=root.querySelector<HTMLElement>(':scope > summary');
  if(!trigger)continue;
  const label=(trigger.textContent||'').trim();
  if(!root.hasAttribute('data-action-menu')&&!trigger.querySelector(ELLIPSIS_ICON)&&! /^(?:\.\.\.|…|⋯|⋮)$/.test(label))continue;
  menus.push({root,trigger,close:()=>{root.open=false}});
 }
 for(const root of doc.querySelectorAll<HTMLElement>('[data-action-menu]:not(details)')){
  const trigger=root.querySelector<HTMLButtonElement>('[data-action-menu-trigger][aria-expanded="true"]');
  if(!trigger||trigger.disabled)continue;
  // Call the existing toggle, preserving its controlled React state.
  menus.push({root,trigger,close:()=>trigger.click()});
 }
 return menus;
}

export function installActionMenuDismissal(doc:Document):()=>void{
 const onPointerDown=(event:PointerEvent)=>{
  const path=event.composedPath();
  for(const menu of getOpenActionMenus(doc)){
   // Keep the menu open for its trigger, links, checkboxes and other controls.
   // Don't cancel the outside click or move focus away from its target.
   if(!path.includes(menu.root))menu.close();
  }
 };
 const onKeyDown=(event:KeyboardEvent)=>{
  if(event.key!=='Escape'||event.defaultPrevented)return;
  const menus=getOpenActionMenus(doc);
  if(!menus.length)return;
  const active=doc.activeElement;
  const modal=active?.closest('dialog[open], [role="dialog"][aria-modal="true"]');
  const eligible=modal?menus.filter(m=>modal.contains(m.root)):menus;
  if(!eligible.length)return;
  const focused=eligible.find(m=>active&&m.root.contains(active));
  const menu=focused||eligible[eligible.length-1];
  event.preventDefault();
  event.stopPropagation();
  menu.close();
  menu.trigger.focus();
 };
 doc.addEventListener('pointerdown',onPointerDown,true);
 doc.addEventListener('keydown',onKeyDown,true);
 return()=>{
  doc.removeEventListener('pointerdown',onPointerDown,true);
  doc.removeEventListener('keydown',onKeyDown,true);
 };
}
