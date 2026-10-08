import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import {
  ISOLATED_UNIVERSITY,
  partitionFromPathname,
  type UniversityPartition,
} from '@/utils/universityPartition'
import type { StudentListParams } from '@/types/studentList'

/** List/stats filters for main portal vs isolated Tver (TSMU) section. */
export function useUniversityPartition(): {
  partition: UniversityPartition
  isTsmu: boolean
  listParams: Pick<StudentListParams, 'university' | 'excludeUniversity'>
  universityLabel: string
} {
  const { pathname } = useLocation()
  const partition = partitionFromPathname(pathname)
  const isTsmu = partition === 'tsmu'

  const listParams = useMemo(() => (
    isTsmu
      ? { university: ISOLATED_UNIVERSITY.code, excludeUniversity: undefined }
      : { university: undefined, excludeUniversity: ISOLATED_UNIVERSITY.code }
  ), [isTsmu])

  return {
    partition,
    isTsmu,
    listParams,
    universityLabel: isTsmu ? ISOLATED_UNIVERSITY.name : 'All universities (excluding Tver)',
  }
}

export function filterUniversitiesForPartition<T extends { code?: string; name?: string; id?: string }>(
  universities: T[],
  partition: UniversityPartition,
): T[] {
  if (partition === 'tsmu') {
    return universities.filter((u) =>
      u.code?.toUpperCase() === ISOLATED_UNIVERSITY.code
      || u.id === ISOLATED_UNIVERSITY.id
      || String(u.name || '').toLowerCase().includes('tver state medical'),
    )
  }
  return universities.filter((u) =>
    u.code?.toUpperCase() !== ISOLATED_UNIVERSITY.code
    && u.id !== ISOLATED_UNIVERSITY.id
    && !String(u.name || '').toLowerCase().includes('tver state medical'),
  )
}
