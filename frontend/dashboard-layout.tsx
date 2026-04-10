import Sidebar from '@/components/Sidebar'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-gray-950">
      <Sidebar/>
      <main className="flex-1 overflow-y-auto">
        <div className="px-6 py-6">
          {children}
        </div>
      </main>
    </div>
  )
}
