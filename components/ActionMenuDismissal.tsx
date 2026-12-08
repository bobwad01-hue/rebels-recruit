'use client';
import {useEffect} from 'react';
import {installActionMenuDismissal} from '@/lib/action-menu-dismissal';
export default function ActionMenuDismissal(){
 useEffect(()=>installActionMenuDismissal(document),[]);
 return null;
}
