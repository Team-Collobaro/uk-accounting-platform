'use client'

import WebsiteOnlyGuard from '@/components/desktop/WebsiteOnly'

// Presentation guard for /superadmin and /superadmin/login. Not authorization: the admin APIs
// enforce access on the server regardless of what this layout renders.
export default function SuperadminLayout({ children }: { children: React.ReactNode }) {
  return <WebsiteOnlyGuard>{children}</WebsiteOnlyGuard>
}
