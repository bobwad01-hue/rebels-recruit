'use client';
import {createContext} from 'react';
export const AdvisorWorkspaceContext=createContext<{section:'next'|'insights'|'schools'|'coaches';allowedAthleteIds?:string[];organizationSummary?:{offers:number;commitments:number;topTargets:{label:string;value:string;href?:string}[]}}|null>(null);
