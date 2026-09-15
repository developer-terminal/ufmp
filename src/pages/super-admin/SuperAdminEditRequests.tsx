import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Lock, RefreshCw, X } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { SearchInput } from '@/components/common/SearchInput'
import { StatCard } from '@/components/common/StatCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApp } from '@/context/AppContext'
import { apiRequest } from '@/utils/api'
import { formatDate } from '@/utils/format'
import type { StudentEditRequest } from '@/types'

function mapEditRequest(doc: Record<string, unknown>): StudentEditRequest {
  const requestType = String(doc.requestType || '') === 'fee-totals' ? 'fee-totals' : 'student-edit'
  return {
    id: String(doc._id || doc.id || ''),
    studentId: String(doc.studentId || ''),
    studentName: String(doc.studentName || ''),
    sdmId: String(doc.sdmId || ''),
    requestType,
    requestedByName: String(doc.requestedByName || 'Administrator'),
    requestedByEmail: String(doc.requestedByEmail || ''),
    requestedById: doc.requestedById ? String(doc.requestedById) : undefined,
    status: (doc.status as StudentEditRequest['status']) || 'pending',
    requestDate: String(doc.requestDate || doc.createdAt || new Date().toISOString()),
    processedAt: doc.processedAt ? String(doc.processedAt) : undefined,
    processedBy: doc.processedBy ? String(doc.processedBy) : undefined,
    notes: doc.notes ? String(doc.notes) : undefined,
  }
}

export default function SuperAdminEditRequests() {
  const { addToast } = useApp()
  const [requests, setRequests] = useState<StudentEditRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('pending')
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadRequests = useCallback(async () => {
    setLoading(true)
    try {
      const data = await apiRequest<Record<string, unknown>[]>('/api/edit-requests')
      setRequests((Array.isArray(data) ? data : []).map(mapEditRequest))
    } catch {
      setRequests([])
      addToast({ title: 'Failed to load', description: 'Could not load edit requests.', variant: 'error' })
    } finally {
      setLoading(false)
    }
  }, [addToast])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  const pending = useMemo(() => requests.filter((r) => r.status === 'pending'), [requests])
  const processed = useMemo(() => requests.filter((r) => r.status !== 'pending'), [requests])

  const filtered = useMemo(() => {
    const source = tab === 'pending' ? pending : processed
    const q = search.trim().toLowerCase()
    if (!q) return source
    return source.filter((r) =>
      r.studentName.toLowerCase().includes(q) ||
      r.sdmId.toLowerCase().includes(q) ||
      r.requestedByName.toLowerCase().includes(q) ||
      r.requestedByEmail.toLowerCase().includes(q) ||
      String(r.notes || '').toLowerCase().includes(q) ||
      String(r.requestType || '').toLowerCase().includes(q),
    )
  }, [tab, pending, processed, search])

  const processRequest = async (id: string, status: 'approved' | 'rejected') => {
    setBusyId(id)
    try {
      const updated = await apiRequest<Record<string, unknown>>(`/api/edit-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      const mapped = mapEditRequest(updated)
      setRequests((curr) => curr.map((r) => (r.id === id ? mapped : r)))
      addToast({
        title: status === 'approved' ? 'Edit Approved' : 'Edit Rejected',
        description: status === 'approved'
          ? mapped.requestType === 'fee-totals'
            ? 'Admin can now correct locked fee totals once.'
            : 'Admin can now edit this student once.'
          : 'Request has been rejected.',
        variant: status === 'approved' ? 'success' : 'info',
      })
    } catch (err: any) {
      addToast({ title: 'Update failed', description: err.message || 'Could not update request.', variant: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const statusBadge = (status: StudentEditRequest['status']) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-0">Pending</Badge>
      case 'approved':
        return <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-0">Approved</Badge>
      case 'rejected':
        return <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-0">Rejected</Badge>
      case 'used':
        return <Badge className="bg-slate-500/15 text-slate-700 dark:text-slate-300 border-0">Used</Badge>
    }
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Edit Requests' }]} />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Lock className="h-6 w-6 text-indigo-500" />
            Student Edit Requests
          </h1>
          <p className="text-muted-foreground">Approve or reject admin requests to edit student records or locked fee totals</p>
        </div>
        <Button variant="outline" onClick={() => void loadRequests()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="Pending Requests" value={pending.length} icon={Lock} variant="warning" />
        <StatCard title="Approved" value={requests.filter((r) => r.status === 'approved').length} icon={Check} variant="success" />
        <StatCard title="Rejected / Used" value={requests.filter((r) => r.status === 'rejected' || r.status === 'used').length} icon={X} variant="primary" />
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Request Queue</CardTitle>
            <CardDescription>Admins need your approval to edit a student record, or to change Currency / Payment Status / Total Due / Received / Pending</CardDescription>
          </div>
          <SearchInput value={search} onChange={setSearch} placeholder="Search student or admin..." className="w-full sm:w-72" />
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
              <TabsTrigger value="processed">Processed ({processed.length})</TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="mt-4">
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>SDM ID</TableHead>
                      <TableHead>Requested By</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Requested On</TableHead>
                      <TableHead>Status</TableHead>
                      {tab === 'pending' ? <TableHead className="text-right">Actions</TableHead> : <TableHead>Processed</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">Loading requests...</TableCell>
                      </TableRow>
                    ) : filtered.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                          {tab === 'pending' ? 'No pending edit requests.' : 'No processed requests yet.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filtered.map((req) => (
                        <TableRow key={req.id}>
                          <TableCell className="font-medium">{req.studentName}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="whitespace-nowrap">
                              {req.requestType === 'fee-totals' ? 'Fee totals' : 'Student record'}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{req.sdmId || '—'}</TableCell>
                          <TableCell>
                            <div className="text-sm font-medium">{req.requestedByName}</div>
                            <div className="text-xs text-muted-foreground">{req.requestedByEmail || '—'}</div>
                          </TableCell>
                          <TableCell className="text-sm max-w-[220px]">
                            <span className="line-clamp-2" title={req.notes || ''}>{req.notes || '—'}</span>
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap">{formatDate(req.requestDate)}</TableCell>
                          <TableCell>{statusBadge(req.status)}</TableCell>
                          {tab === 'pending' ? (
                            <TableCell className="text-right">
                              <div className="inline-flex gap-2">
                                <Button
                                  size="sm"
                                  disabled={busyId === req.id}
                                  onClick={() => void processRequest(req.id, 'approved')}
                                >
                                  <Check className="h-4 w-4 mr-1" /> Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === req.id}
                                  onClick={() => void processRequest(req.id, 'rejected')}
                                >
                                  <X className="h-4 w-4 mr-1" /> Reject
                                </Button>
                              </div>
                            </TableCell>
                          ) : (
                            <TableCell className="text-sm text-muted-foreground">
                              {req.processedBy || '—'}
                              {req.processedAt ? ` · ${formatDate(req.processedAt)}` : ''}
                            </TableCell>
                          )}
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
