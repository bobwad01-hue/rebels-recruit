'use client';
import {createContext} from 'react';
export const AdvisorWorkspaceContext=createContext<{section:'next'|'insights'|'schools'|'coaches';allowedAthleteIds?:string[]}|null>(null);
