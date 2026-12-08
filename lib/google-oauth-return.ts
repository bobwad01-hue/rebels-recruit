export function safeGoogleReturnTo(value:string|null|undefined){
 if(!value||!value.startsWith('/')||value.startsWith('//')||/[\s\\\u0000-\u001f\u007f]/.test(value))return null;
 return value;
}
