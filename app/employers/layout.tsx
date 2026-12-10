'use client'

import WebsiteOnlyGuard from '@/components/desktop/WebsiteOnly'

// Presentation guard for the public /employers directory. Its page is a server component that
// queries the database on the server for every request; this client layout cannot prevent that.
export default function EmployersLayout({ children }: { children: React.ReactNode }) {
  return <WebsiteOnlyGuard>{children}</WebsiteOnlyGuard>
}
