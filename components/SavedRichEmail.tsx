'use client';
import {createElement,useEffect,useState,type ReactNode,type CSSProperties} from 'react';
import {emailFontCss,emailSizeCss,emailColorCss} from '@/lib/email-fonts';

// Only reconstruct known email formatting as React elements. The detached template
// is inert: it is never appended to the page and its HTML is never injected into
// the visible DOM. No images, embedded content, script, event handlers or arbitrary CSS.
const allowed=new Set(['p','div','br','b','strong','i','em','u','s','span','ul','ol','li','a','font']);
const dropped=new Set(['script','style','iframe','object','embed','img','svg','math','video','audio','link','meta','template','form','input','button','textarea','select','noscript']);
function safeLink(value:string):string|null{
 try{const url=new URL(value);return ['https:','http:','mailto:'].includes(url.protocol)?url.href:null}catch{return null}
}
function safeStyle(el:HTMLElement):CSSProperties{
 const style:CSSProperties={};
 const family=emailFontCss(el.style.fontFamily||el.getAttribute('face')||'');
 const size=emailSizeCss(el.style.fontSize||el.getAttribute('size')||'');
 const color=emailColorCss(el.style.color||el.getAttribute('color')||'');
 if(family)style.fontFamily=family;
 if(size)style.fontSize=size;
 if(color)style.color=color;
 return style;
}
function readNodes(parent:ParentNode,prefix:string,depth=0):ReactNode[]{
 if(depth>80)return [];
 return Array.from(parent.childNodes).map((node,index)=>{
  if(node.nodeType===Node.TEXT_NODE)return node.textContent;
  if(node.nodeType!==Node.ELEMENT_NODE)return null;
  const el=node as HTMLElement,tag=el.tagName.toLowerCase(),key=prefix+'-'+index;
  if(dropped.has(tag))return null;
  const children=readNodes(el,key,depth+1);
  if(!allowed.has(tag))return children;
  if(tag==='br')return createElement('br',{key});
  if(tag==='a'){
   const href=safeLink(el.getAttribute('href')||'');
   return href?createElement('a',{key,href,target:'_blank',rel:'noopener noreferrer',style:{color:'#1556ad',textDecoration:'underline'}},children):createElement('span',{key},children);
  }
  const style=safeStyle(el);
  if(tag==='ul'||tag==='ol'){style.listStyleType=tag==='ul'?'disc':'decimal';style.paddingLeft='28px';style.margin='0 0 1.5em'}
  if(tag==='li')style.margin=0;
  if(tag==='p')style.margin='0 0 1.5em';
  if(tag==='b'||tag==='strong')style.fontWeight=700;
  if(tag==='i'||tag==='em')style.fontStyle='italic';
  if(tag==='u')style.textDecoration='underline';
  if(tag==='s')style.textDecoration='line-through';
  return createElement(tag==='font'?'span':tag,{key,style},children);
 });
}
export default function SavedRichEmail({html,text}:{html:string;text:string}){
 const [parsed,setParsed]=useState<{html:string;nodes:ReactNode[]}|null>(null);
 useEffect(()=>{try{const template=document.createElement('template');template.innerHTML=html;setParsed({html,nodes:readNodes(template.content,'email')})}catch{setParsed(null)}},[html]);
 if(parsed?.html!==html||!parsed.nodes.length)return <div className="whitespace-pre-wrap break-words leading-6">{text}</div>;
 return <div className="break-words text-sm text-slate-800" style={{fontFamily:'Arial, Helvetica, sans-serif',fontSize:'16px',lineHeight:1.5,overflowWrap:'anywhere'}}>{parsed.nodes}</div>;
}
