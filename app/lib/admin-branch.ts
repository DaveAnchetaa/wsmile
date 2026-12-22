export const ADMIN_BRANCH_KEY = "branch"
export const DEFAULT_ADMIN_BRANCH = "sm"
export const ADMIN_BRANCHES = [
  { label: "SM Branch", value: "sm" },
  { label: "Gateway 1", value: "gateway" },
] as const

export type AdminBranch = string

function isAdminBranch(value: string | null): value is AdminBranch {
  return (value !== null && /^branch-[a-z0-9-]{1,60}$/.test(value)) || ADMIN_BRANCHES.some((branch) => branch.value === value)
}

export function getAdminBranch(): AdminBranch {
  if (typeof window !== "undefined") {
    try {
      const savedBranch = window.localStorage.getItem(ADMIN_BRANCH_KEY)
      if (isAdminBranch(savedBranch)) return savedBranch
      persistAdminBranch(DEFAULT_ADMIN_BRANCH)
    } catch {
      // Use the default branch when storage is unavailable.
    }
  }

  return DEFAULT_ADMIN_BRANCH
}

export function persistAdminBranch(branch?: AdminBranch) {
  if (typeof window !== "undefined") {
    try {
      const savedBranch = window.localStorage.getItem(ADMIN_BRANCH_KEY)
      const branchToSave = branch ?? (isAdminBranch(savedBranch) ? savedBranch : DEFAULT_ADMIN_BRANCH)
      window.localStorage.setItem(ADMIN_BRANCH_KEY, branchToSave)
    } catch {
      // The current page can still use the selected branch when storage is unavailable.
    }
  }
}
