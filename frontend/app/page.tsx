'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LandingPage } from '@/components/landing/landing-page'
import { AuthScreen } from '@/components/auth-screen'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'

type View = 'landing' | 'auth' | 'app'

export default function Page() {
  const router = useRouter()
  const [view, setView] = useState<View>('landing')

  useEffect(() => {
    if (view === 'app') router.push('/dashboard')
  }, [view, router])

  if (view === 'app') {
    return null
  }

  if (view === 'auth') {
    return (
      <AuthScreen
        onAuthenticated={() => setView('app')}
        onBack={() => setView('landing')}
      />
    )
  }

  return (
    <LandingPage
      onGetStarted={() => setView('auth')}
      onLogin={() => setView('auth')}
    />
  )
}
