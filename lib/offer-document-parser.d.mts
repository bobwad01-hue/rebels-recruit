export function parseOfferText(text:string,schools:{id:string;name:string}[],selectedSchoolId?:string):{schoolId:string;fields:Record<string,number|string>;evidence:Record<string,string>;warnings:string[]};

export function readableOfferText(text:string):boolean;
