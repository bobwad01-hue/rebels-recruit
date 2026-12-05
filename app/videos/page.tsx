import {redirect} from 'next/navigation';

// Retired video library; keep old bookmarks safe without reading or deleting saved data.
export default function VideosPage(){
  redirect('/dashboard');
}
