"use client"

import { createContext, useContext } from "react"
import { ADMIN_BRANCHES } from "./admin-branch"

type Branch = { value: string; label: string }
const BranchContext = createContext<readonly Branch[]>(ADMIN_BRANCHES)

export function BranchProvider({ branches, children }: { branches: Branch[]; children: React.ReactNode }) {
  return <BranchContext.Provider value={branches}>{children}</BranchContext.Provider>
}

export function useBranches() {
  return useContext(BranchContext)
}
