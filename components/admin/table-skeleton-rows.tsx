import { Skeleton } from "@/components/ui/skeleton"
import { TableCell, TableRow } from "@/components/ui/table"

export function TableSkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <TableRow key={row} aria-hidden="true">
      {Array.from({ length: columns }, (_, column) => (
        <TableCell key={column}>
          <Skeleton className={column === 0 ? "h-4 w-3/4" : column === columns - 1 ? "ml-auto h-8 w-16" : "h-4 w-2/3"} />
        </TableCell>
      ))}
    </TableRow>
  ))
}
