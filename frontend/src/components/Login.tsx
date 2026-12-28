import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  Droplets,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ShieldCheck,
  LoaderCircle,
  Activity,
  AlertTriangle,
} from 'lucide-react'

import { supabase } from '../services/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading) return

    setLoading(true)
    setError('')

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setError('Unable to sign in. Check your email and password.')
      }
    } catch {
      setError('Connection failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 lg:grid lg:grid-cols-2">

      <section className="hidden min-h-screen flex-col
        justify-between bg-gradient-to-br from-slate-950
        to-teal-900 p-12 text-white lg:flex">

        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-teal-500 p-4">
            <Droplets size={32} />
          </div>

          <div>
            <h1 className="text-2xl font-bold">AmanziWatch</h1>
            <p className="text-sm text-teal-200">
              Water Intelligence
            </p>
          </div>
        </div>

        <div className="max-w-xl">
          <div className="mb-6 inline-flex items-center
            gap-2 rounded-full bg-white/10 px-4 py-2
            text-sm text-teal-200">
            <Activity size={18} />
            Intelligent Water Monitoring
          </div>

          <h2 className="text-5xl font-bold leading-tight">
            Every drop matters.
          </h2>

          <p className="mt-6 text-lg leading-relaxed
            text-slate-300">
            Monitor community water resources, identify
            potential shortages and detect abnormal
            consumption through connected IoT sensors.
          </p>

          <div className="mt-10 space-y-5">
            {[
              'Real-time water level monitoring',
              'Predictive shortage warnings',
              'Potential leakage detection',
              'Community-based access control',
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3">
                <ShieldCheck size={21} className="text-teal-300" />
                <span className="text-sm">{feature}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-400">
          AmanziWatch v1.0 | Simulation Environment
        </p>
      </section>

      <section className="flex min-h-screen items-center
        justify-center p-5 sm:p-10">

        <div className="w-full max-w-md">

          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="rounded-xl bg-teal-600 p-3 text-white">
              <Droplets size={28} />
            </div>

            <div>
              <h1 className="text-xl font-bold">AmanziWatch</h1>
              <p className="text-xs text-slate-500">
                Water Intelligence
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200
            bg-white p-6 shadow-sm sm:p-9">

            <h2 className="text-3xl font-bold text-slate-900">
              Welcome back
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Sign in to your monitoring dashboard.
            </p>

            {error && (
              <div role="alert" className="mt-5 flex items-center
                gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                <AlertTriangle size={20} className="shrink-0" />
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-8 space-y-5">

              <div>
                <label htmlFor="email"
                  className="mb-2 block text-sm font-semibold">
                  Email address
                </label>

                <div className="flex items-center gap-3
                  rounded-xl border border-slate-300 px-4
                  focus-within:border-teal-600">

                  <Mail size={19} className="text-slate-400" />

                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="Enter your email"
                    autoComplete="email"
                    required
                    className="min-w-0 flex-1 bg-transparent
                      py-3.5 text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password"
                  className="mb-2 block text-sm font-semibold">
                  Password
                </label>

                <div className="flex items-center gap-3
                  rounded-xl border border-slate-300 px-4
                  focus-within:border-teal-600">

                  <LockKeyhole size={19} className="text-slate-400" />

                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="min-w-0 flex-1 bg-transparent
                      py-3.5 text-sm outline-none"
                  />

                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-slate-500"
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center
                  gap-2 rounded-xl bg-teal-700 py-3.5
                  text-sm font-semibold text-white
                  hover:bg-teal-800 disabled:opacity-60"
              >
                {loading && <LoaderCircle size={18} className="animate-spin" />}
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="mt-7 flex items-center justify-center
              gap-2 text-xs text-slate-500">
              <ShieldCheck size={17} className="text-teal-600" />
              Authorised personnel only
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-500">
            AmanziWatch | IoT Water Monitoring and Early-Warning System
          </p>
        </div>
      </section>
    </main>
  )
}