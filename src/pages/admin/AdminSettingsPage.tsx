import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Trash2, MoveHorizontal, MapPin, Globe, HelpCircle, Database } from 'lucide-react'
import { Breadcrumb } from '@/components/common/Breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useApp } from '@/context/AppContext'

export default function AdminSettingsPage() {
  const {
    countries,
    branchCounsellors,
    addCountry,
    removeCountry,
    addBranch,
    removeBranch,
    addCounsellor,
    removeCounsellor,
    shiftCounsellor,
    addToast
  } = useApp()

  const [activeTab, setActiveTab] = useState('countries')

  // Country inputs
  const [newCountryName, setNewCountryName] = useState('')

  // Branch inputs
  const [newBranchName, setNewBranchName] = useState('')
  const [selectedBranch, setSelectedBranch] = useState(
    Object.keys(branchCounsellors).sort()[0] || ''
  )

  // Modal / Dialog States
  const [addBranchOpen, setAddBranchOpen] = useState(false)
  const [addCounsellorOpen, setAddCounsellorOpen] = useState(false)
  const [shiftOpen, setShiftOpen] = useState(false)

  // Sub-actions inputs
  const [newCounsellorName, setNewCounsellorName] = useState('')
  const [counsellorToShift, setCounsellorToShift] = useState('')
  const [targetBranch, setTargetBranch] = useState('')

  // Handlers
  const handleAddCountry = (e: React.FormEvent) => {
    e.preventDefault()
    const name = newCountryName.trim()
    if (!name) return

    if (countries.some((c) => c.toLowerCase() === name.toLowerCase())) {
      addToast({ title: 'Country exists', description: `"${name}" is already in the list.`, variant: 'warning' })
      return
    }

    addCountry(name)
    setNewCountryName('')
  }

  const handleAddBranch = () => {
    const name = newBranchName.trim()
    if (!name) return

    if (name.toLowerCase() === 'accociate' || name.toLowerCase() === 'associate') {
      addToast({ title: 'Reserved Name', description: '"Associate" is a reserved branch type.', variant: 'error' })
      return
    }

    if (branchCounsellors[name]) {
      addToast({ title: 'Branch exists', description: `Branch "${name}" already exists.`, variant: 'warning' })
      return
    }

    addBranch(name)
    setSelectedBranch(name)
    setNewBranchName('')
    setAddBranchOpen(false)
  }

  const handleAddCounsellor = () => {
    const name = newCounsellorName.trim()
    if (!name || !selectedBranch) return

    const exists = (branchCounsellors[selectedBranch] || []).some(
      (c) => c.toLowerCase() === name.toLowerCase()
    )

    if (exists) {
      addToast({ title: 'Counsellor exists', description: `"${name}" is already a counsellor in ${selectedBranch}.`, variant: 'warning' })
      return
    }

    addCounsellor(selectedBranch, name)
    setNewCounsellorName('')
    setAddCounsellorOpen(false)
  }

  const handleShiftCounsellor = () => {
    if (!selectedBranch || !counsellorToShift || !targetBranch) return

    shiftCounsellor(selectedBranch, targetBranch, counsellorToShift)
    setShiftOpen(false)
    setCounsellorToShift('')
    setTargetBranch('')
  }

  const branchKeys = Object.keys(branchCounsellors).sort()

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumb items={[{ label: 'Modifications' }]} />
        <h1 className="text-2xl font-bold mt-2">Portal Modifications</h1>
        <p className="text-muted-foreground">Manage country lists, office branches, and active counselling teams</p>
      </div>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Master Data</CardTitle>
            <CardDescription>Import the full student sheet (CSV / Excel) into this portal.</CardDescription>
          </div>
          <Button asChild>
            <Link to="/admin/master-data">
              <Database className="h-4 w-4 mr-2" />
              Open Master Data
            </Link>
          </Button>
        </CardHeader>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="countries"><Globe className="h-4 w-4 mr-2" /> Countries</TabsTrigger>
          <TabsTrigger value="branches"><MapPin className="h-4 w-4 mr-2" /> Branches & Counsellors</TabsTrigger>
        </TabsList>

        {/* Tab 1: Manage Countries */}
        <TabsContent value="countries" className="mt-6">
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Active Countries</CardTitle>
                <CardDescription>Available locations for university filter mapping</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Country Name</TableHead>
                      <TableHead className="w-24 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {countries.map((country) => (
                      <TableRow key={country}>
                        <TableCell className="font-medium">{country}</TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                            onClick={() => removeCountry(country)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="text-base">Add Country</CardTitle>
                <CardDescription>Create a new country registry for university setup</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddCountry} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="countryName">Country Name</Label>
                    <Input
                      id="countryName"
                      value={newCountryName}
                      onChange={(e) => setNewCountryName(e.target.value)}
                      placeholder="e.g. Kazakhstan"
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    <Plus className="h-4 w-4 mr-2" /> Save Country
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Manage Branches & Counsellors */}
        <TabsContent value="branches" className="mt-6">
          <div className="grid gap-6 md:grid-cols-3">
            {/* Branches List panel */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-base">Branches</CardTitle>
                  <CardDescription>Office locations</CardDescription>
                </div>
                <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setAddBranchOpen(true)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y max-h-[500px] overflow-y-auto scrollbar-thin">
                  {branchKeys.map((branch) => (
                    <div
                      key={branch}
                      className={`flex items-center justify-between p-3.5 cursor-pointer transition-colors ${
                        selectedBranch === branch ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted/40'
                      }`}
                      onClick={() => setSelectedBranch(branch)}
                    >
                      <div className="flex items-center gap-2.5">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        <span>{branch}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full font-normal">
                          {(branchCounsellors[branch] || []).length}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:bg-destructive/10"
                          onClick={(e) => {
                            e.stopPropagation()
                            removeBranch(branch)
                            if (selectedBranch === branch) setSelectedBranch(branchKeys[0] || '')
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between p-3.5 bg-muted/30 text-muted-foreground cursor-not-allowed">
                    <div className="flex items-center gap-2.5">
                      <HelpCircle className="h-4 w-4" />
                      <span>Accociate (System)</span>
                    </div>
                    <span className="text-[10px] italic">Free-text input</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Counsellors list inside selected branch */}
            <Card className="md:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
                <div>
                  <CardTitle className="text-base">Counselling Team</CardTitle>
                  <CardDescription>
                    {selectedBranch ? `Active members assigned to ${selectedBranch} branch` : 'Select a branch from the left panel'}
                  </CardDescription>
                </div>
                {selectedBranch && (
                  <Button size="sm" onClick={() => setAddCounsellorOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" /> Add Counsellor
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                {!selectedBranch ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">Select a branch to view and edit its team.</div>
                ) : (branchCounsellors[selectedBranch] || []).length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm space-y-2">
                    <p>No counsellors registered in this branch.</p>
                    <Button variant="outline" size="sm" onClick={() => setAddCounsellorOpen(true)}>
                      Add First Counsellor
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead className="w-40 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(branchCounsellors[selectedBranch] || []).map((counsellor) => (
                        <TableRow key={counsellor}>
                          <TableCell className="font-medium">{counsellor}</TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-primary hover:bg-primary/10"
                              onClick={() => {
                                setCounsellorToShift(counsellor)
                                setTargetBranch('')
                                setShiftOpen(true)
                              }}
                            >
                              <MoveHorizontal className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:bg-destructive/10"
                              onClick={() => removeCounsellor(selectedBranch, counsellor)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Modal: Add Branch */}
      <Dialog open={addBranchOpen} onOpenChange={setAddBranchOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Branch</DialogTitle>
            <DialogDescription>Create a new office branch location for routing leads.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="branchName">Branch Office Name</Label>
              <Input
                id="branchName"
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                placeholder="e.g. Bangalore Office"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddBranchOpen(false)}>Cancel</Button>
            <Button onClick={handleAddBranch}>Add Branch</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Add Counsellor */}
      <Dialog open={addCounsellorOpen} onOpenChange={setAddCounsellorOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Counsellor</DialogTitle>
            <DialogDescription>Add a new team member to the {selectedBranch} branch.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="counsellorName">Counsellor Full Name</Label>
              <Input
                id="counsellorName"
                value={newCounsellorName}
                onChange={(e) => setNewCounsellorName(e.target.value)}
                placeholder="e.g. Rasiya Yusuf"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddCounsellorOpen(false)}>Cancel</Button>
            <Button onClick={handleAddCounsellor}>Add Team Member</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Shift Counsellor */}
      <Dialog open={shiftOpen} onOpenChange={setShiftOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Shift Counsellor</DialogTitle>
            <DialogDescription>
              Move {counsellorToShift} from {selectedBranch} to a different office branch.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Target Office Branch</Label>
              <Select value={targetBranch} onValueChange={setTargetBranch}>
                <SelectTrigger><SelectValue placeholder="Select target branch" /></SelectTrigger>
                <SelectContent>
                  {branchKeys
                    .filter((b) => b !== selectedBranch)
                    .map((branch) => (
                      <SelectItem key={branch} value={branch}>{branch}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShiftOpen(false)}>Cancel</Button>
            <Button onClick={handleShiftCounsellor} disabled={!targetBranch}>Shift Office Location</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
