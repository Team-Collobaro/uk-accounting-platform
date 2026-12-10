import { NextRequest, NextResponse } from 'next/server'
import { getModuleMeta } from '@/lib/courseHtml'
import { requireRequestUser } from '@/lib/auth/request-user'
import { canAccessModule, previousModuleId } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'

export async function GET(req: NextRequest) {
  const moduleId = req.nextUrl.searchParams.get('moduleId')
  if (!moduleId || !MODULE_ID_PATTERN.test(moduleId)) {
    return NextResponse.json({ error: 'Valid moduleId required' }, { status: 400 })
  }

  try {
    const auth = await requireRequestUser(req)
    if (auth instanceof NextResponse) return auth
    const { user } = auth
    if (!await canAccessModule(user.id, moduleId)) {
      return NextResponse.json(
        { error: 'Complete the previous module assessment first', prerequisite: previousModuleId(moduleId) },
        { status: 403 }
      )
    }

    const meta = getModuleMeta(moduleId)
    return NextResponse.json(meta)
  } catch (err) {
    console.error('module-meta route error:', err)
    return NextResponse.json(null, { status: 500 })
  }
}
