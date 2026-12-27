'use client';
import { createContext, useContext } from 'react';

const Ready = createContext(true);
/** False when no database is connected or its migrations have not been applied, so forms stay closed instead of erroring. */
export const BackendProvider = ({ ready, children }: { ready: boolean; children: React.ReactNode }) => <Ready.Provider value={ready}>{children}</Ready.Provider>;
export const useBackendReady = () => useContext(Ready);
