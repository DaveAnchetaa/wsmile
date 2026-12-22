"use client"

import { createContext, useContext, useEffect } from "react"
import { ADMIN_BRANCHES, ADMIN_BRANCH_KEY, DEFAULT_ADMIN_BRANCH, getAdminBranch, persistAdminBranch } from "./admin-branch"

type Branch = { value: string; label: string }
const BranchContext = createContext<readonly Branch[]>(ADMIN_BRANCHES)

export function BranchProvider({ branches, children }: { branches: Branch[]; children: React.ReactNode }) {
  useEffect(() => {
    const current = getAdminBranch()
    if (!branches.some(branch => branch.value === current)) {
      persistAdminBranch(DEFAULT_ADMIN_BRANCH)
      window.dispatchEvent(new StorageEvent("storage", { key: ADMIN_BRANCH_KEY, newValue: DEFAULT_ADMIN_BRANCH }))
    }
  }, [branches])

  return <BranchContext.Provider value={branches}>{children}</BranchContext.Provider>
}

export function useBranches() {
  return useContext(BranchContext)
}
