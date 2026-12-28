import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'

import {
  Droplets,
  LoaderCircle,
  LogOut,
} from 'lucide-react'

import { supabase } from '../services/supabase'
import Login from './Login'
import App from '../App'

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (!mounted) return

      setSession(currentSession)
      setLoading(false)
      setError('')
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  async function handleLogout() {
    setSigningOut(true)
    setError('')

    try {
      const { error } = await supabase.auth.signOut({
        scope: 'local',
      })

      if (error) throw error

      setSession(null)
    } catch {
      setError('Unable to sign out. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col
        items-center justify-center gap-5 bg-slate-100">

        <div className="rounded-2xl bg-teal-600 p-5 text-white">
          <Droplets size={36} />
        </div>

        <h1 className="text-2xl font-bold">AmanziWatch</h1>

        <LoaderCircle size={26} className="animate-spin text-teal-600" />

        <p className="text-sm text-slate-500">
          Restoring your session...
        </p>
      </div>
    )
  }

  if (!session) {
    return <Login />
  }

  return (
    <>
      <App key={session.user.id} />

      <div className="fixed bottom-4 right-4 z-[60]">
        {error && (
          <p role="alert" className="mb-2 rounded-lg
            bg-red-50 p-3 text-xs text-red-700 shadow">
            {error}
          </p>
        )}

        <button
          onClick={handleLogout}
          disabled={signingOut}
          title={session.user.email}
          className="flex items-center gap-2 rounded-xl
            bg-slate-900 px-4 py-3 text-sm font-medium
            text-white shadow-lg hover:bg-slate-800
            disabled:opacity-60"
        >
          {signingOut
            ? <LoaderCircle size={17} className="animate-spin" />
            : <LogOut size={17} />}

          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </>
  )
}