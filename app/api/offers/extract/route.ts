import {NextResponse} from 'next/server';
// Retired: offers are now read locally in the athlete's browser.
export async function POST(){return NextResponse.json({error:'Offer reading now happens on your device. Refresh My Offers to use the local reader.'},{status:410,headers:{'Cache-Control':'no-store'}});}
